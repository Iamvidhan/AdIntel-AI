from __future__ import annotations

from datetime import datetime, timezone
from typing import AsyncIterator
import asyncio

import httpx

from app.config import settings
from app.contracts.schemas import ProviderCapabilities, RawAdvertisement, SearchQuery
from app.providers.google_preview import resolve_preview


# Google geo codes. Countries not listed are rejected; "ALL" sends no region.
REGIONS = {"IN": "2356", "US": "2840", "GB": "2826"}


def _to_date(value) -> str | None:
    """Convert a Unix timestamp to ISO format; keep other values as text."""
    if value in (None, ""):
        return None
    try:
        return datetime.fromtimestamp(int(value), tz=timezone.utc).isoformat()
    except (ValueError, TypeError, OverflowError, OSError):
        return str(value)


class ScrapingdogAdapter:
    """
    Scrapingdog Google Ads Transparency adapter for competitor ad discovery.
    Requires SCRAPINGDOG_API_KEY in server-side environment.
    """

    BASE_URL = "https://api.scrapingdog.com/google/ads_transparency"

    async def capabilities(self) -> ProviderCapabilities:
        has_key = bool(settings.scrapingdog_api_key)
        return ProviderCapabilities(
            provider_id="scrapingdog",
            display_name="Scrapingdog Google Ads Transparency",
            enabled=has_key,
            authorised=has_key,
            supported_countries=["IN", "US", "GB", "ALL"],
            supports_commercial_india=True,
            supports_active_status=False,
            supports_media_urls=True,
            notes=(
                "Google Ads Transparency Center data via Scrapingdog API. "
                "Requires SCRAPINGDOG_API_KEY."
            ),
        )

    async def health_check(self) -> bool:
        return bool(settings.scrapingdog_api_key)

    async def search(self, query: SearchQuery) -> AsyncIterator[RawAdvertisement]:
        if not settings.scrapingdog_api_key:
            raise PermissionError(
                "SCRAPINGDOG_API_KEY is not configured. Add it to .env to enable ad collection."
            )

        raw_q = query.query.strip()
        # One request only (5 credits). Pagination is not followed.
        params = {"api_key": settings.scrapingdog_api_key, "num": min(query.limit, 40)}

        if raw_q.startswith("AR") and raw_q[2:3].isdigit():
            params["advertiser_id"] = raw_q.replace(" ", "")
        else:
            domain = raw_q.lower().replace("https://", "").replace("http://", "")
            params["text"] = domain.removeprefix("www.").split("/")[0]

        country = query.country.upper()
        if country != "ALL":
            if country not in REGIONS:
                raise ValueError(f"No region code configured for country: {country}")
            params["region"] = REGIONS[country]

        if query.format in {"video", "image"}:
            params["creative_format"] = query.format
        elif query.format != "all":
            return  # this API has no carousel/other filter

        if query.date_from:
            params["start_date"] = query.date_from.replace("-", "")[:8]
        if query.date_to:
            params["end_date"] = query.date_to.replace("-", "")[:8]

        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.get(self.BASE_URL, params=params)
        if resp.status_code in {401, 403}:
            raise PermissionError("Scrapingdog API key rejected or quota exceeded.")
        if resp.is_error:
            # raise_for_status() would put the API key (part of the URL) in the error text
            raise RuntimeError(f"Scrapingdog request failed with status {resp.status_code}.")
        payload = resp.json()

        # Only real ad creatives. Never present search results as ads.
        items = (payload.get("ad_creatives") or [])[: query.limit]

        limit = asyncio.Semaphore(5)
        async with httpx.AsyncClient(timeout=10.0) as preview_client:

            async def lookup(item: dict) -> dict:
                async with limit:
                    fmt = str(item.get("format") or "").lower()
                    return await resolve_preview(preview_client, item.get("link"), fmt)

            previews = await asyncio.gather(*(lookup(item) for item in items))

        for item, preview in zip(items, previews):
            creative_id = item.get("ad_creative_id")
            if not creative_id:
                continue
            fmt = str(item.get("format") or "").lower()
            yield RawAdvertisement(
                source="scrapingdog",
                source_ad_id=creative_id,
                advertiser_name=item.get("advertiser") or item.get("advertiser_id") or raw_q,
                page_id=item.get("advertiser_id"),
                format=fmt if fmt in {"video", "image"} else "other",
                headline=preview.get("headline"),
                media_url=preview.get("media_url") or (
                    f"https://adstransparency.google.com/advertiser/{item['advertiser_id']}/creative/{creative_id}"
                    if item.get("advertiser_id") else None
                ),
                status="unknown",
                started_at=_to_date(item.get("first_shown")),
                ended_at=_to_date(item.get("last_shown")),
                platforms=["google"],
                country=country,
                raw_payload=item,
            )