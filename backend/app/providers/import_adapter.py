from __future__ import annotations

from typing import AsyncIterator

from app.contracts.schemas import ProviderCapabilities, RawAdvertisement, SearchQuery


class ImportAdapter:
    """CSV/JSON dataset ingestion adapter."""

    def __init__(self, records: list[dict] | None = None) -> None:
        self._records = records or []

    async def capabilities(self) -> ProviderCapabilities:
        return ProviderCapabilities(
            provider_id="import",
            display_name="CSV/JSON Import Adapter",
            enabled=True,
            authorised=True,
            supported_countries=["ALL"],
            supports_commercial_india=True,
            supports_active_status=True,
            supports_media_urls=True,
            notes="Ingests user-supplied CSV or JSON advertisement datasets.",
        )

    async def health_check(self) -> bool:
        return True

    async def search(self, query: SearchQuery) -> AsyncIterator[RawAdvertisement]:
        q = query.query.strip().lower()
        for row in self._records:
            text = f"{row.get('advertiser_name', '')} {row.get('primary_text', '')} {row.get('headline', '')}".lower()
            if q == "*" or q in text:
                yield RawAdvertisement(source="import", **row)
