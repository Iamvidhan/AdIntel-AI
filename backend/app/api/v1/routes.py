import asyncio
import json
from typing import AsyncIterator

from fastapi import APIRouter, BackgroundTasks, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select

from app.analytics.metrics import compute_advertiser_metrics
from app.competitors.comparison import compare_advertisers
from app.config import settings
from app.contracts.schemas import (
    AIAnalyseRequest,
    AIDraftRequest,
    AIEnrichmentContract,
    AdvertiserRef,
    CompetitorCompareRequest,
    CreativeInfo,
    DeliveryInfo,
    EvidenceItem,
    JobStatus,
    JobStatusResponse,
    NormalisedAdvertisement,
    PerformanceMetrics,
    ProvenanceInfo,
    SearchJobResponse,
    SearchQuery,
    SearchResultsResponse,
    WatchlistCreateRequest,
)
from app.ingestion.pipeline import run_search_pipeline
from app.intelligence.classifier import classify_advertisement
from app.intelligence.drafting import generate_ad_drafts
from app.models.database import (
    AIEnrichment,
    AdObservation,
    Advertisement,
    Advertiser,
    AsyncSessionLocal,
    GeneratedDraft,
    RawRecord,
    SearchJob,
    SearchResult,
    Watchlist,
)
from app.providers import list_capabilities, select_provider

router = APIRouter()


def _to_normalised_ad(
    ad: Advertisement,
    adv: Advertiser,
    enr: AIEnrichment | None,
) -> NormalisedAdvertisement:
    enrichment_contract = None
    if enr:
        enrichment_contract = AIEnrichmentContract(
            **enr.labels,
            evidence=[EvidenceItem(**e) for e in (enr.evidence or [])],
            model_version=enr.model_version,
        )
    return NormalisedAdvertisement(
        id=ad.id,
        source=ad.source,
        source_ad_id=ad.source_ad_id,
        advertiser=AdvertiserRef(id=adv.id, name=adv.name, page_id=adv.page_id),
        creative=CreativeInfo(
            primary_text=ad.primary_text,
            headline=ad.headline,
            format=ad.format,
            media_url=ad.media_url,
            cta=ad.cta,
        ),
        delivery=DeliveryInfo(
            status=ad.status,
            started_at=ad.started_at,
            ended_at=ad.ended_at,
            platforms=ad.platforms or [],
        ),
        performance=PerformanceMetrics(),  # Unavailable metrics strictly null
        provenance=ProvenanceInfo(
            observed_at=ad.observed_at,
            collection_method=ad.collection_method,
            coverage=ad.coverage,  # type: ignore[arg-type]
        ),
        ai_enrichment=enrichment_contract,
    )


@router.get("/health")
async def health_check() -> dict:
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "browser_collection_enabled": settings.enable_browser_collection,
    }


@router.get("/providers/capabilities")
async def get_provider_capabilities() -> dict:
    caps = await list_capabilities()
    return {"providers": [c.model_dump() for c in caps]}


@router.post("/search", status_code=status.HTTP_202_ACCEPTED, response_model=SearchJobResponse)
async def initiate_search(
    query: SearchQuery,
    background_tasks: BackgroundTasks,
) -> SearchJobResponse:
    try:
        provider_id, _ = await select_provider(query)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    async with AsyncSessionLocal() as session:
        job = SearchJob(
            query=query.query,
            country=query.country.upper(),
            filters=query.model_dump(),
            provider=provider_id,
            status=JobStatus.QUEUED.value,
        )
        session.add(job)
        await session.commit()
        await session.refresh(job)
        job_id = job.id

    if settings.use_celery:
        from app.workers.ingestion import ingest_search_task
        ingest_search_task.delay(job_id, query.model_dump())
    else:
        background_tasks.add_task(run_search_pipeline, job_id, query)

    return SearchJobResponse(
        job_id=job_id,
        status=JobStatus.QUEUED,
        provider=provider_id,
        message="Search job queued for asynchronous ingestion.",
    )


@router.get("/jobs/{job_id}", response_model=JobStatusResponse)
async def get_job_status(job_id: str) -> JobStatusResponse:
    async with AsyncSessionLocal() as session:
        job = await session.get(SearchJob, job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Search job not found")
        return JobStatusResponse(
            job_id=job.id,
            status=JobStatus(job.status),
            query=job.query,
            country=job.country,
            provider=job.provider,
            total_found=job.total_found,
            processed_count=job.processed_count,
            error_message=job.error_message,
            created_at=job.created_at,
            updated_at=job.updated_at,
        )


@router.get("/jobs/{job_id}/events")
async def stream_job_events(job_id: str) -> StreamingResponse:
    async def event_stream() -> AsyncIterator[str]:
        terminal = {
            JobStatus.COMPLETED.value,
            JobStatus.FAILED.value,
            JobStatus.CANCELLED.value,
            JobStatus.ACCESS_RESTRICTED.value,
        }
        for _ in range(60):
            async with AsyncSessionLocal() as session:
                job = await session.get(SearchJob, job_id)
                if not job:
                    yield f"event: error\ndata: {json.dumps({'detail': 'Job not found'})}\n\n"
                    return
                payload = {
                    "job_id": job.id,
                    "status": job.status,
                    "total_found": job.total_found,
                    "processed_count": job.processed_count,
                    "error_message": job.error_message,
                }
                yield f"data: {json.dumps(payload)}\n\n"
                if job.status in terminal:
                    return
            await asyncio.sleep(0.3)

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@router.get("/search/{job_id}/results", response_model=SearchResultsResponse)
async def get_search_results(job_id: str) -> SearchResultsResponse:
    async with AsyncSessionLocal() as session:
        job = await session.get(SearchJob, job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Search job not found")

        res = await session.execute(
            select(SearchResult).where(SearchResult.job_id == job_id)
        )
        ad_ids = [sr.ad_id for sr in res.scalars().all()]
        if not ad_ids:
            return SearchResultsResponse(
                job_id=job.id,
                status=JobStatus(job.status),
                total_ads=0,
                total_advertisers=0,
                active_observed=0,
                items=[],
            )

        ads_res = await session.execute(
            select(Advertisement).where(Advertisement.id.in_(ad_ids))
        )
        ads = list(ads_res.scalars().all())
        adv_ids = list({a.advertiser_id for a in ads})

        adv_res = await session.execute(
            select(Advertiser).where(Advertiser.id.in_(adv_ids))
        )
        adv_map = {a.id: a for a in adv_res.scalars().all()}

        enr_res = await session.execute(
            select(AIEnrichment).where(AIEnrichment.ad_id.in_(ad_ids))
        )
        enr_map = {e.ad_id: e for e in enr_res.scalars().all()}

        items = [
            _to_normalised_ad(ad, adv_map[ad.advertiser_id], enr_map.get(ad.id))
            for ad in ads
            if ad.advertiser_id in adv_map
        ]

        return SearchResultsResponse(
            job_id=job.id,
            status=JobStatus(job.status),
            total_ads=len(items),
            total_advertisers=len(adv_ids),
            active_observed=sum(1 for a in ads if a.status == "active"),
            items=items,
        )


@router.get("/ads/{ad_id}")
async def get_ad_detail(ad_id: str) -> dict:
    async with AsyncSessionLocal() as session:
        ad = await session.get(Advertisement, ad_id)
        if not ad:
            raise HTTPException(status_code=404, detail="Advertisement not found")
        adv = await session.get(Advertiser, ad.advertiser_id)
        enr = (
            await session.execute(select(AIEnrichment).where(AIEnrichment.ad_id == ad.id))
        ).scalar_one_or_none()
        obs_res = await session.execute(
            select(AdObservation)
            .where(AdObservation.ad_id == ad.id)
            .order_by(AdObservation.observed_at.desc())
        )
        observations = [
            {"status": o.status, "source": o.source, "observed_at": o.observed_at.isoformat()}
            for o in obs_res.scalars().all()
        ]
        normalised = _to_normalised_ad(ad, adv, enr)  # type: ignore[arg-type]
        return {"advertisement": normalised.model_dump(), "observations": observations}


@router.get("/advertisers")
async def list_advertisers() -> dict:
    async with AsyncSessionLocal() as session:
        res = await session.execute(select(Advertiser).order_by(Advertiser.name))
        advertisers = [
            {
                "id": a.id,
                "name": a.name,
                "page_id": a.page_id,
                "industry": a.industry,
            }
            for a in res.scalars().all()
        ]
        return {"advertisers": advertisers}


@router.get("/advertisers/{advertiser_id}/analytics")
async def get_advertiser_analytics(advertiser_id: str) -> dict:
    async with AsyncSessionLocal() as session:
        adv = await session.get(Advertiser, advertiser_id)
        if not adv:
            raise HTTPException(status_code=404, detail="Advertiser not found")
        ads_res = await session.execute(
            select(Advertisement).where(Advertisement.advertiser_id == advertiser_id)
        )
        ads = list(ads_res.scalars().all())
        ad_ids = [a.id for a in ads]
        enrichments: dict[str, AIEnrichment] = {}
        if ad_ids:
            enr_res = await session.execute(
                select(AIEnrichment).where(AIEnrichment.ad_id.in_(ad_ids))
            )
            enrichments = {e.ad_id: e for e in enr_res.scalars().all()}

        metrics = compute_advertiser_metrics(ads, enrichments)
        return {
            "advertiser": {"id": adv.id, "name": adv.name, "industry": adv.industry},
            "metrics": metrics,
        }


@router.post("/competitors/compare")
async def compare_competitors(req: CompetitorCompareRequest) -> dict:
    async with AsyncSessionLocal() as session:
        return await compare_advertisers(session, req.advertiser_ids, country=req.country)


@router.post("/ai/analyse")
async def analyse_ads(req: AIAnalyseRequest) -> dict:
    async with AsyncSessionLocal() as session:
        ads_res = await session.execute(
            select(Advertisement).where(Advertisement.id.in_(req.ad_ids))
        )
        ads = list(ads_res.scalars().all())
        results = []
        for ad in ads:
            adv = await session.get(Advertiser, ad.advertiser_id)
            contract = classify_advertisement(
                primary_text=ad.primary_text,
                headline=ad.headline,
                cta=ad.cta,
                industry=adv.industry if adv else None,
                language=ad.language,
            )
            results.append({"ad_id": ad.id, "analysis": contract.model_dump()})
        return {"analyses": results}


@router.post("/ai/draft")
async def draft_ads(req: AIDraftRequest) -> dict:
    async with AsyncSessionLocal() as session:
        ads_res = await session.execute(select(Advertisement).limit(100))
        ads = list(ads_res.scalars().all())
        enr_res = await session.execute(select(AIEnrichment).limit(100))
        enr_map = {e.ad_id: e for e in enr_res.scalars().all()}

        market_ads = [
            {
                "headline": a.headline,
                "primary_text": a.primary_text,
                "cta": a.cta,
                "marketing_angle": enr_map[a.id].labels.get("marketing_angle") if a.id in enr_map else None,
            }
            for a in ads
        ]
        result = generate_ad_drafts(req, market_ads)
        execution_mode = "sync"
        if settings.use_celery:
            from app.workers.enrichment import draft_ads_task
            task = draft_ads_task.delay(req.model_dump(), market_ads)
            result["celery_task_id"] = task.id
            execution_mode = "celery"
        result["execution_mode"] = execution_mode

        draft_record = GeneratedDraft(
            prompt=req.model_dump(),
            output=result,
            model_version=result["model_version"],
        )
        session.add(draft_record)
        await session.commit()
        return result


@router.get("/telemetry")
async def get_telemetry(job_id: str | None = None) -> dict:
    """Live analytics and infrastructure telemetry (PRD Section 8.3)."""
    async with AsyncSessionLocal() as session:
        jobs = list((await session.execute(select(SearchJob))).scalars().all())
        if job_id:
            sr_res = await session.execute(
                select(SearchResult).where(SearchResult.job_id == job_id)
            )
            ad_ids = [sr.ad_id for sr in sr_res.scalars().all()]
            if ad_ids:
                ads = list(
                    (await session.execute(select(Advertisement).where(Advertisement.id.in_(ad_ids)))).scalars().all()
                )
                adv_ids = list({a.advertiser_id for a in ads})
                advertisers = list(
                    (await session.execute(select(Advertiser).where(Advertiser.id.in_(adv_ids)))).scalars().all()
                ) if adv_ids else []
                enrichments = list(
                    (await session.execute(select(AIEnrichment).where(AIEnrichment.ad_id.in_(ad_ids)))).scalars().all()
                )
            else:
                ads, advertisers, enrichments = [], [], []
        else:
            ads = list((await session.execute(select(Advertisement))).scalars().all())
            advertisers = list((await session.execute(select(Advertiser))).scalars().all())
            enrichments = list((await session.execute(select(AIEnrichment))).scalars().all())

        drafts = list((await session.execute(select(GeneratedDraft))).scalars().all())
        raw_count = len((await session.execute(select(RawRecord))).scalars().all())

    from collections import Counter

    job_status_counts = Counter(j.status for j in jobs)
    provider_counts = Counter(a.source for a in ads)
    format_counts = Counter(a.format for a in ads)
    platform_counts = Counter(p for a in ads for p in (a.platforms or []))
    cta_counts = Counter(a.cta for a in ads if a.cta)
    angle_counts = Counter(
        e.labels.get("marketing_angle")
        for e in enrichments
        if e.labels.get("marketing_angle")
    )
    funnel_counts = Counter(
        e.labels.get("funnel_stage")
        for e in enrichments
        if e.labels.get("funnel_stage")
    )
    appeal_counts = Counter(
        e.labels.get("emotional_appeal")
        for e in enrichments
        if e.labels.get("emotional_appeal")
    )

    total_ads = len(ads)
    active_ads = sum(1 for a in ads if a.status == "active")
    ads_with_text = sum(1 for a in ads if a.primary_text)
    completeness_pct = round((ads_with_text / total_ads) * 100, 1) if total_ads else 0.0
    duplicate_rate_pct = (
        round(((raw_count - total_ads) / raw_count) * 100, 1)
        if raw_count > total_ads and raw_count > 0
        else 0.0
    )

    return {
        "live_analytics": {
            "total_ads": total_ads,
            "active_ads": active_ads,
            "total_advertisers": len(advertisers),
            "provider_breakdown": dict(provider_counts),
            "format_distribution": dict(format_counts),
            "platform_distribution": dict(platform_counts),
            "funnel_distribution": dict(funnel_counts),
            "top_ctas": dict(cta_counts.most_common(5)),
            "emotional_appeals": dict(appeal_counts.most_common(5)),
            "top_marketing_angles": dict(angle_counts.most_common(5)),
        },
        "infrastructure_telemetry": {
            "total_jobs": len(jobs),
            "queue_depth": job_status_counts.get("QUEUED", 0) + job_status_counts.get("COLLECTING", 0),
            "completed_jobs": job_status_counts.get("COMPLETED", 0),
            "restricted_jobs": job_status_counts.get("ACCESS_RESTRICTED", 0),
            "failed_jobs": job_status_counts.get("FAILED", 0),
            "raw_records_ingested": raw_count,
            "duplicate_rate_pct": duplicate_rate_pct,
            "data_completeness_pct": completeness_pct,
            "drafts_generated": len(drafts),
            "celery_enabled": settings.use_celery,
            "browser_collection_enabled": settings.enable_browser_collection,
            "scrapingdog_configured": bool(settings.scrapingdog_api_key),
        },
    }


@router.get("/watchlists")
async def list_watchlists() -> dict:
    async with AsyncSessionLocal() as session:
        res = await session.execute(select(Watchlist))
        watchlists = res.scalars().all()
        items = []
        for w in watchlists:
            adv = await session.get(Advertiser, w.advertiser_id)
            items.append(
                {
                    "id": w.id,
                    "advertiser_id": w.advertiser_id,
                    "advertiser_name": adv.name if adv else "Unknown",
                    "frequency": w.frequency,
                    "last_checked_at": w.last_checked_at.isoformat() if w.last_checked_at else None,
                    "created_at": w.created_at.isoformat(),
                }
            )
        return {"watchlists": items}


@router.post("/watchlists", status_code=status.HTTP_201_CREATED)
async def add_watchlist(req: WatchlistCreateRequest) -> dict:
    async with AsyncSessionLocal() as session:
        adv = await session.get(Advertiser, req.advertiser_id)
        if not adv:
            raise HTTPException(status_code=404, detail="Advertiser not found")
        w = Watchlist(advertiser_id=req.advertiser_id, frequency=req.frequency)
        session.add(w)
        await session.commit()
        await session.refresh(w)
        return {
            "id": w.id,
            "advertiser_id": w.advertiser_id,
            "advertiser_name": adv.name,
            "frequency": w.frequency,
            "created_at": w.created_at.isoformat(),
        }
