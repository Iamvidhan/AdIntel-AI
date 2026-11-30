from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.analytics.metrics import compute_advertiser_metrics
from app.models.database import AIEnrichment, Advertisement, Advertiser


async def compare_advertisers(
    session: AsyncSession,
    advertiser_ids: list[str],
    country: str | None = None,
) -> dict:
    adv_res = await session.execute(
        select(Advertiser).where(Advertiser.id.in_(advertiser_ids))
    )
    advertisers = {a.id: a for a in adv_res.scalars().all()}

    ad_stmt = select(Advertisement).where(Advertisement.advertiser_id.in_(advertiser_ids))
    if country:
        ad_stmt = ad_stmt.where(Advertisement.country == country.upper())
    ads_res = await session.execute(ad_stmt)
    all_ads = list(ads_res.scalars().all())

    ad_ids = [a.id for a in all_ads]
    enrichments: dict[str, AIEnrichment] = {}
    if ad_ids:
        enr_res = await session.execute(
            select(AIEnrichment).where(AIEnrichment.ad_id.in_(ad_ids))
        )
        enrichments = {e.ad_id: e for e in enr_res.scalars().all()}

    market_active_total = sum(1 for a in all_ads if a.status == "active")

    comparisons = []
    for adv_id in advertiser_ids:
        adv = advertisers.get(adv_id)
        if not adv:
            continue
        adv_ads = [a for a in all_ads if a.advertiser_id == adv_id]
        metrics = compute_advertiser_metrics(
            adv_ads, enrichments, market_active_total=market_active_total
        )
        comparisons.append(
            {
                "advertiser_id": adv.id,
                "name": adv.name,
                "industry": adv.industry,
                "metrics": metrics,
            }
        )

    return {
        "advertiser_count": len(comparisons),
        "market_active_total": market_active_total,
        "comparisons": comparisons,
        "methodology_note": (
            "Activity share is calculated strictly within the observed comparison cohort. "
            "Private performance metrics (spend, CTR, CPA, ROAS) are unavailable and reported as null."
        ),
    }
