from __future__ import annotations

from typing import AsyncIterator

from app.contracts.schemas import ProviderCapabilities, RawAdvertisement, SearchQuery


class LicensedProviderAdapter:
    """Commercial advertising dataset provider adapter."""

    async def capabilities(self) -> ProviderCapabilities:
        return ProviderCapabilities(
            provider_id="licensed",
            display_name="Licensed Commercial Dataset Provider",
            enabled=False,
            authorised=False,
            supported_countries=["IN", "US", "GB", "ALL"],
            supports_commercial_india=True,
            supports_active_status=True,
            supports_media_urls=True,
            notes="Requires commercial API credentials from a licensed data provider.",
        )

    async def health_check(self) -> bool:
        return False

    async def search(self, query: SearchQuery) -> AsyncIterator[RawAdvertisement]:
        raise PermissionError("No licensed provider credentials configured.")
        if False:  # pragma: no cover
            yield  # type: ignore[misc]
