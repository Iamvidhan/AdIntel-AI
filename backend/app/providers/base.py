from __future__ import annotations

from typing import AsyncIterator, Protocol

from app.contracts.schemas import ProviderCapabilities, RawAdvertisement, SearchQuery


class AdProvider(Protocol):
    async def capabilities(self) -> ProviderCapabilities: ...

    def search(self, query: SearchQuery) -> AsyncIterator[RawAdvertisement]: ...

    async def health_check(self) -> bool: ...
