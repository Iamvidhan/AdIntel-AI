from __future__ import annotations

from typing import AsyncIterator

from app.config import settings
from app.contracts.schemas import ProviderCapabilities, RawAdvertisement, SearchQuery


class MetaMarketingAdapter:
    """User-authorised Meta Marketing API adapter for owned ad accounts."""

    async def capabilities(self) -> ProviderCapabilities:
        has_token = bool(settings.meta_access_token)
        return ProviderCapabilities(
            provider_id="meta_marketing",
            display_name="Meta Marketing API (Owned Accounts)",
            enabled=has_token,
            authorised=has_token,
            supported_countries=["ALL"],
            supports_commercial_india=True,
            supports_active_status=True,
            supports_media_urls=True,
            notes="Only accessible for user-authorised advertising accounts, not arbitrary competitors.",
        )

    async def health_check(self) -> bool:
        return bool(settings.meta_access_token)

    async def search(self, query: SearchQuery) -> AsyncIterator[RawAdvertisement]:
        if not settings.meta_access_token:
            raise PermissionError("META_ACCESS_TOKEN is required for Meta Marketing API.")
        if False:  # pragma: no cover
            yield  # type: ignore[misc]
