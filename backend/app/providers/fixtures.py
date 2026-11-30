from __future__ import annotations

import json
from pathlib import Path
from typing import AsyncIterator

from app.config import settings
from app.contracts.schemas import ProviderCapabilities, RawAdvertisement, SearchQuery


class FixtureAdapter:
    """Offline development & testing provider backed by local JSON fixtures."""

    def __init__(self, fixtures_path: str | None = None) -> None:
        self.fixtures_path = Path(fixtures_path or settings.fixtures_path)

    async def capabilities(self) -> ProviderCapabilities:
        return ProviderCapabilities(
            provider_id="fixture",
            display_name="Offline Fixture Provider",
            enabled=True,
            authorised=True,
            supported_countries=["IN", "US", "GB", "ALL"],
            supports_commercial_india=True,
            supports_active_status=True,
            supports_media_urls=False,
            notes="Offline development dataset with verified schema contracts.",
        )

    async def health_check(self) -> bool:
        return self.fixtures_path.exists()

    async def search(self, query: SearchQuery) -> AsyncIterator[RawAdvertisement]:
        if not self.fixtures_path.exists():
            return

        data = json.loads(self.fixtures_path.read_text(encoding="utf-8"))
        raw_q = query.query.strip().lower()
        # Support domain inputs like "astrotalk.com" or "https://www.astrotalk.com"
        clean_domain = raw_q.replace("https://", "").replace("http://", "").replace("www.", "").split("/")[0]
        brand_stem = clean_domain.split(".")[0] if "." in clean_domain else clean_domain
        count = 0

        for item in data:
            haystack = " ".join(
                filter(
                    None,
                    [
                        item.get("advertiser_name", ""),
                        item.get("industry", ""),
                        item.get("primary_text", ""),
                        item.get("headline", ""),
                    ],
                )
            ).lower()

            if raw_q != "*" and raw_q not in haystack and brand_stem not in haystack:
                continue
            if query.country and query.country.upper() != "ALL":
                if item.get("country", "IN").upper() != query.country.upper():
                    continue
            if query.status != "all" and item.get("status", "unknown") != query.status:
                continue
            if query.format != "all" and item.get("format", "other") != query.format:
                continue
            if query.platforms:
                item_platforms = set(item.get("platforms", []))
                if not item_platforms.intersection(query.platforms):
                    continue

            yield RawAdvertisement(
                source="fixture",
                source_ad_id=item["source_ad_id"],
                advertiser_name=item["advertiser_name"],
                page_id=item.get("page_id"),
                industry=item.get("industry"),
                primary_text=item.get("primary_text"),
                headline=item.get("headline"),
                format=item.get("format", "other"),
                media_url=item.get("media_url"),
                cta=item.get("cta"),
                status=item.get("status", "unknown"),
                started_at=item.get("started_at"),
                ended_at=item.get("ended_at"),
                platforms=item.get("platforms", []),
                country=item.get("country", "IN"),
                language=item.get("language"),
                raw_payload=item,
            )
            count += 1
            if count >= query.limit:
                break
