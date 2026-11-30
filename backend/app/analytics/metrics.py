from __future__ import annotations

from datetime import date, datetime
from collections import Counter

from app.models.database import AIEnrichment, Advertisement


def _parse_date(val: str | None) -> date | None:
    if not val:
        return None
    try:
        return datetime.fromisoformat(val[:10]).date()
    except ValueError:
        return None


def compute_advertiser_metrics(
    ads: list[Advertisement],
    enrichments: dict[str, AIEnrichment],
    market_active_total: int | None = None,
) -> dict:
    total = len(ads)
    active_ads = [a for a in ads if a.status == "active"]
    active_count = len(active_ads)

    formats = Counter(a.format for a in ads)
    format_distribution = {
        fmt: round((cnt / total) * 100, 1) if total else 0.0
        for fmt, cnt in formats.items()
    }

    platforms = Counter(p for a in ads for p in (a.platforms or []))

    today = date.today()
    durations: list[int] = []
    for a in ads:
        start = _parse_date(a.started_at)
        end = _parse_date(a.ended_at) or today
        if start:
            durations.append(max(0, (end - start).days))
    avg_longevity_days = round(sum(durations) / len(durations), 1) if durations else None

    analysed_count = sum(1 for a in ads if a.id in enrichments)
    offers_count = sum(
        1
        for a in ads
        if a.id in enrichments and enrichments[a.id].labels.get("offer")
    )
    offer_frequency = round((offers_count / analysed_count) * 100, 1) if analysed_count else 0.0

    angles = Counter(
        enrichments[a.id].labels.get("marketing_angle")
        for a in ads
        if a.id in enrichments and enrichments[a.id].labels.get("marketing_angle")
    )

    activity_share = (
        round((active_count / market_active_total) * 100, 1)
        if market_active_total and market_active_total > 0
        else None
    )

    return {
        "total_ads": total,
        "active_observed": active_count,
        "average_longevity_days": avg_longevity_days,
        "format_distribution_pct": format_distribution,
        "platform_counts": dict(platforms),
        "offer_frequency_pct": offer_frequency,
        "marketing_angles": dict(angles),
        "activity_share_pct": activity_share,
        "unavailable_metrics": {
            "spend": None,
            "impressions": None,
            "ctr": None,
            "cpc": None,
            "cpa": None,
            "conversions": None,
            "roas": None,
        },
    }
