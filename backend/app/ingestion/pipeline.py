from __future__ import annotations

from app.contracts.schemas import JobStatus, SearchQuery
from app.intelligence.classifier import classify_advertisement
from app.models.database import (
    AIEnrichment,
    AdObservation,
    Advertisement,
    AsyncSessionLocal,
    RawRecord,
    SearchJob,
    SearchResult,
    utcnow,
)
from app.processing.deduplication import find_existing_ad
from app.processing.entity_resolution import resolve_advertiser
from app.processing.normalizer import normalise_raw_ad
from app.providers import select_provider


async def _set_job_status(
    job_id: str,
    status: JobStatus,
    total_found: int | None = None,
    processed_count: int | None = None,
    error_message: str | None = None,
) -> None:
    async with AsyncSessionLocal() as session:
        job = await session.get(SearchJob, job_id)
        if not job:
            return
        job.status = status.value
        job.updated_at = utcnow()
        if total_found is not None:
            job.total_found = total_found
        if processed_count is not None:
            job.processed_count = processed_count
        if error_message is not None:
            job.error_message = error_message
        await session.commit()


async def run_search_pipeline(job_id: str, query: SearchQuery) -> None:
    try:
        await _set_job_status(job_id, JobStatus.COLLECTING)
        provider_id, provider = await select_provider(query)

        raw_ads = []
        async for raw in provider.search(query):
            raw_ads.append(raw)

        await _set_job_status(job_id, JobStatus.NORMALISING, total_found=len(raw_ads))

        processed = 0
        enrichment_targets: list[str] = []

        async with AsyncSessionLocal() as session:
            for raw in raw_ads:
                session.add(
                    RawRecord(
                        source=raw.source,
                        source_ad_id=raw.source_ad_id,
                        payload=raw.raw_payload or raw.model_dump(),
                    )
                )
                norm = normalise_raw_ad(raw)
                adv = await resolve_advertiser(
                    session,
                    name=norm["advertiser_name"],
                    page_id=norm["page_id"],
                    industry=norm["industry"],
                )
                existing = await find_existing_ad(
                    session, norm["source"], norm["source_ad_id"], norm["content_hash"]
                )

                if existing:
                    ad = existing
                    ad.status = norm["status"]
                    ad.ended_at = norm["ended_at"]
                    ad.observed_at = utcnow()
                    # Fill in a title or media found on a later search, but never
                    # replace resolved media with the fallback Google page link.
                    if norm["headline"]:
                        ad.headline = norm["headline"]
                    url = norm["media_url"]
                    if url and not (ad.media_url and url.startswith("https://adstransparency.google.com/")):
                        ad.media_url = url
                else:
                    ad = Advertisement(
                        advertiser_id=adv.id,
                        source=norm["source"],
                        source_ad_id=norm["source_ad_id"],
                        primary_text=norm["primary_text"],
                        headline=norm["headline"],
                        format=norm["format"],
                        media_url=norm["media_url"],
                        cta=norm["cta"],
                        status=norm["status"],
                        started_at=norm["started_at"],
                        ended_at=norm["ended_at"],
                        platforms=norm["platforms"],
                        country=norm["country"],
                        language=norm["language"],
                        content_hash=norm["content_hash"],
                        collection_method="fixture" if provider_id == "fixture" else "api",
                        coverage="fixture" if provider_id == "fixture" else "partial",
                    )
                    session.add(ad)
                    await session.flush()

                session.add(
                    AdObservation(ad_id=ad.id, status=ad.status, source=ad.source)
                )
                from sqlalchemy import select
                existing_sr = (
                    await session.execute(
                        select(SearchResult).where(
                            SearchResult.job_id == job_id,
                            SearchResult.ad_id == ad.id,
                        )
                    )
                ).scalar_one_or_none()
                if not existing_sr:
                    session.add(SearchResult(job_id=job_id, ad_id=ad.id))
                if ad.id not in enrichment_targets:
                    enrichment_targets.append(ad.id)
                processed += 1

            await session.commit()

        await _set_job_status(job_id, JobStatus.ENRICHING, processed_count=processed)

        async with AsyncSessionLocal() as session:
            from app.models.database import Advertiser
            from sqlalchemy import select
            for ad_id in enrichment_targets:
                ad = await session.get(Advertisement, ad_id)
                if not ad:
                    continue
                if not (ad.primary_text or ad.headline):
                    continue  # no text to analyse; don't invent labels
                adv = await session.get(Advertiser, ad.advertiser_id)
                enr = classify_advertisement(
                    primary_text=ad.primary_text,
                    headline=ad.headline,
                    cta=ad.cta,
                    industry=adv.industry if adv else None,
                    language=ad.language,
                )
                existing_enr = (
                    await session.execute(
                        select(AIEnrichment).where(AIEnrichment.ad_id == ad.id)
                    )
                ).scalar_one_or_none()
                if not existing_enr:
                    session.add(
                        AIEnrichment(
                            ad_id=ad.id,
                            labels=enr.model_dump(exclude={"evidence", "model_version"}),
                            evidence=[e.model_dump() for e in enr.evidence],
                            model_version=enr.model_version,
                        )
                    )
            await session.commit()

        await _set_job_status(job_id, JobStatus.AGGREGATING, processed_count=processed)
        await _set_job_status(job_id, JobStatus.COMPLETED, processed_count=processed)

    except PermissionError as exc:
        await _set_job_status(job_id, JobStatus.ACCESS_RESTRICTED, error_message=str(exc))
    except Exception as exc:
        await _set_job_status(job_id, JobStatus.FAILED, error_message=str(exc))