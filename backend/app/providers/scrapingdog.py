from __future__ import annotations

from typing import AsyncIterator

import httpx

from app.config import settings
from app.contracts.schemas import ProviderCapabilities, RawAdvertisement, SearchQuery


class ScrapingdogAdapter:
    """
    Scrapingdog SERP API adapter for live search-engine & competitor ad/landing-page discovery.
    Requires SCRAPINGDOG_API_KEY in server-side environment.
    """

    BASE_URL = "https://api.scrapingdog.com/google"

    async def capabilities(self) -> ProviderCapabilities:
        has_key = bool(settings.scrapingdog_api_key)
        return ProviderCapabilities(
            provider_id="scrapingdog",
            display_name="Scrapingdog SERP API",
            enabled=has_key,
            authorised=has_key,
            supported_countries=["IN", "US", "GB", "ALL"],
            supports_commercial_india=True,
            supports_active_status=False,
            supports_media_urls=False,
            notes=(
                "Live Google SERP & sponsored-result discovery via Scrapingdog API. "
                "Requires SCRAPINGDOG_API_KEY."
            ),
        )

    async def health_check(self) -> bool:
        return bool(settings.scrapingdog_api_key)

    async def search(self, query: SearchQuery) -> AsyncIterator[RawAdvertisement]:
        if not settings.scrapingdog_api_key:
            raise PermissionError(
                "SCRAPINGDOG_API_KEY is not configured. Add it to .env to enable live SERP collection."
            )

        raw_q = query.query.strip()
        clean_domain = (
            raw_q.replace("https://", "")
            .replace("http://", "")
            .replace("www.", "")
            .split("/")[0]
        )
        country_code = "in" if query.country.upper() in {"IN", "ALL"} else query.country.lower()

        params = {
            "api_key": settings.scrapingdog_api_key,
            "query": clean_domain,
            "results": min(query.limit, 20),
            "country": country_code,
        }

        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.get(self.BASE_URL, params=params)
            if resp.status_code in {401, 403}:
                raise PermissionError("Scrapingdog API key rejected or quota exceeded.")
            resp.raise_for_status()
            payload = resp.json()

        # Extract paid/sponsored ads if present, plus top organic brand SERP results
        paid_ads = payload.get("ads") or payload.get("sponsored_results") or []
        organic = payload.get("organic_results") or []

        count = 0
        for idx, item in enumerate(paid_ads):
            yield RawAdvertisement(
                source="scrapingdog",
                source_ad_id=f"sd_ad_{clean_domain}_{idx}",
                advertiser_name=item.get("displayed_link") or clean_domain,
                primary_text=item.get("description") or item.get("snippet"),
                headline=item.get("title"),
                format="other",
                media_url=item.get("link"),
                cta="Visit Site",
                status="active",
                platforms=["google_serp"],
                country=query.country.upper(),
                raw_payload=item,
            )
            count += 1
            if count >= query.limit:
                return

        for idx, item in enumerate(organic):
            if count >= query.limit:
                return
            yield RawAdvertisement(
                source="scrapingdog",
                source_ad_id=f"sd_serp_{clean_domain}_{idx}",
                advertiser_name=item.get("displayed_link") or clean_domain,
                primary_text=item.get("snippet") or item.get("description"),
                headline=item.get("title"),
                format="other",
                media_url=item.get("link"),
                cta="Learn More",
                status="active",
                platforms=["google_serp"],
                country=query.country.upper(),
                raw_payload=item,
            )
            count += 1
