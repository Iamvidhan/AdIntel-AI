from __future__ import annotations

from typing import AsyncIterator

import httpx

from app.config import settings
from app.contracts.schemas import ProviderCapabilities, RawAdvertisement, SearchQuery


class PuppeteerAdapter:
    """Alternative Chromium browser collection via Puppeteer + Node.js. Disabled by default."""

    async def capabilities(self) -> ProviderCapabilities:
        enabled = settings.enable_browser_collection
        return ProviderCapabilities(
            provider_id="puppeteer",
            display_name="Puppeteer Chromium Worker",
            enabled=enabled,
            authorised=enabled,
            supported_countries=["IN", "US", "GB", "ALL"],
            supports_commercial_india=True,
            supports_active_status=True,
            supports_media_urls=True,
            notes="Alternative browser adapter. Must remain disabled unless explicitly authorised.",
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
                "Puppeteer browser collection is disabled (ENABLE_BROWSER_COLLECTION=false)."
            )
        async with httpx.AsyncClient(timeout=60.0) as client:
            resp = await client.post(
                f"{settings.browser_worker_url}/collect",
                json={"engine": "puppeteer", "query": query.model_dump()},
            )
            resp.raise_for_status()
            items = resp.json().get("items", [])

        for item in items:
            yield RawAdvertisement(source="puppeteer", **item)
