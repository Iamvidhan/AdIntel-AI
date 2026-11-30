from __future__ import annotations

from app.contracts.schemas import ProviderCapabilities, SearchQuery
from app.providers.base import AdProvider
from app.providers.fixtures import FixtureAdapter
from app.providers.import_adapter import ImportAdapter
from app.providers.licensed import LicensedProviderAdapter
from app.providers.meta_library import MetaAdLibraryAdapter
from app.providers.meta_marketing import MetaMarketingAdapter
from app.providers.playwright import PlaywrightAdapter
from app.providers.puppeteer import PuppeteerAdapter
from app.providers.scrapingdog import ScrapingdogAdapter

PROVIDERS: dict[str, type] = {
    "meta_library": MetaAdLibraryAdapter,
    "meta_marketing": MetaMarketingAdapter,
    "scrapingdog": ScrapingdogAdapter,
    "playwright": PlaywrightAdapter,
    "puppeteer": PuppeteerAdapter,
    "licensed": LicensedProviderAdapter,
    "import": ImportAdapter,
    "fixture": FixtureAdapter,
}


def get_provider(provider_id: str) -> AdProvider:
    cls = PROVIDERS.get(provider_id)
    if cls is None:
        raise ValueError(f"Unknown provider: {provider_id}")
    return cls()


async def list_capabilities() -> list[ProviderCapabilities]:
    caps: list[ProviderCapabilities] = []
    for pid in PROVIDERS:
        adapter = get_provider(pid)
        caps.append(await adapter.capabilities())
    return caps


async def select_provider(query: SearchQuery) -> tuple[str, AdProvider]:
    """Select an authorised, available provider for the given search query."""
    if query.provider:
        adapter = get_provider(query.provider)
        cap = await adapter.capabilities()
        if not cap.enabled or not cap.authorised:
            raise PermissionError(f"Provider '{query.provider}' is not enabled or authorised.")
        return query.provider, adapter

    # Prefer meta_library if configured and country is supported, then scrapingdog, otherwise fixture
    meta_adapter = MetaAdLibraryAdapter()
    meta_cap = await meta_adapter.capabilities()
    if meta_cap.enabled and meta_cap.authorised:
        if query.country.upper() in meta_cap.supported_countries:
            return "meta_library", meta_adapter

    sd_adapter = ScrapingdogAdapter()
    sd_cap = await sd_adapter.capabilities()
    if sd_cap.enabled and sd_cap.authorised:
        return "scrapingdog", sd_adapter

    return "fixture", FixtureAdapter()
