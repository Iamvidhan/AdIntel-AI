from __future__ import annotations

from typing import AsyncIterator

import httpx

from app.config import settings
from app.contracts.schemas import ProviderCapabilities, RawAdvertisement, SearchQuery


class MetaAdLibraryAdapter:
    """Official Meta Ad Library API adapter (requires META_ACCESS_TOKEN)."""

    BASE_URL = "https://graph.facebook.com"

    async def capabilities(self) -> ProviderCapabilities:
        has_token = bool(settings.meta_access_token)
        return ProviderCapabilities(
            provider_id="meta_library",
            display_name="Meta Ad Library API",
            enabled=has_token,
            authorised=has_token,
            supported_countries=["EU", "GB", "US", "BR"],
            supports_commercial_india=False,
            supports_active_status=True,
            supports_media_urls=False,
            notes=(
                "Official Meta Ads Archive API. Broad commercial India ads are outside "
                "documented API coverage unless political/issue or EU-regulated."
            ),
        )

    async def health_check(self) -> bool:
        return bool(settings.meta_access_token)

    async def search(self, query: SearchQuery) -> AsyncIterator[RawAdvertisement]:
        if not settings.meta_access_token:
            raise PermissionError("META_ACCESS_TOKEN is not configured.")

        url = f"{self.BASE_URL}/{settings.meta_graph_api_version}/ads_archive"
        params = {
            "access_token": settings.meta_access_token,
            "search_terms": query.query,
            "ad_reached_countries": f'["{query.country.upper()}"]',
            "ad_active_status": query.status.upper() if query.status != "all" else "ALL",
            "fields": (
                "id,page_id,page_name,ad_creative_bodies,ad_creative_link_titles,"
                "ad_delivery_start_time,ad_delivery_stop_time,publisher_platforms"
            ),
            "limit": min(query.limit, 100),
        }

        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            payload = resp.json()

        for row in payload.get("data", []):
            bodies = row.get("ad_creative_bodies") or []
            titles = row.get("ad_creative_link_titles") or []
            yield RawAdvertisement(
                source="meta_library",
                source_ad_id=str(row["id"]),
                advertiser_name=row.get("page_name") or "Unknown Advertiser",
                page_id=str(row["page_id"]) if row.get("page_id") else None,
                primary_text=bodies[0] if bodies else None,
                headline=titles[0] if titles else None,
                format="other",
                status="active" if not row.get("ad_delivery_stop_time") else "inactive",
                started_at=row.get("ad_delivery_start_time"),
                ended_at=row.get("ad_delivery_stop_time"),
                platforms=[p.lower() for p in row.get("publisher_platforms", [])],
                country=query.country.upper(),
                raw_payload=row,
            )
