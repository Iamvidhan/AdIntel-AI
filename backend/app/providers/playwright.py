from __future__ import annotations

from typing import AsyncIterator

import httpx

from app.config import settings
from app.contracts.schemas import ProviderCapabilities, RawAdvertisement, SearchQuery


class PlaywrightAdapter:
    """Authorised Chromium browser collection via Playwright. Disabled by default."""

    async def capabilities(self) -> ProviderCapabilities:
        enabled = settings.enable_browser_collection
        return ProviderCapabilities(
            provider_id="playwright",
            display_name="Playwright Chromium Worker",
            enabled=enabled,
            authorised=enabled,
            supported_countries=["IN", "US", "GB", "ALL"],
            supports_commercial_india=True,
            supports_active_status=True,
            supports_media_urls=True,
            notes="Must remain disabled unless collection is explicitly authorised.",
        )

    async def health_check(self) -> bool:
        if not settings.enable_browser_collection:
            return False
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                r = await client.get(f"{settings.browser_worker_url}/health")
                return r.status_code == 200
        except Exception:
            return False

    async def search(self, query: SearchQuery) -> AsyncIterator[RawAdvertisement]:
        if not settings.enable_browser_collection:
            raise PermissionError(
                "Playwright browser collection is disabled (ENABLE_BROWSER_COLLECTION=false)."
            )
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                f"{settings.browser_worker_url}/collect",
                json={"engine": "playwright", "query": query.model_dump()},
            )
            if resp.status_code == 403:
                detail = resp.json().get("error", "Access restricted by target site.")
                raise PermissionError(detail)
            resp.raise_for_status()
            items = resp.json().get("items", [])

        for item in items:
            yield RawAdvertisement(source="playwright", **item)
