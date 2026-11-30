from __future__ import annotations

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.models.database import init_db


@pytest.fixture(autouse=True)
async def setup_db():
    await init_db()


@pytest.mark.asyncio
async def test_health_and_capabilities():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        r = await client.get("/api/v1/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"
        assert r.json()["browser_collection_enabled"] is False

        caps = await client.get("/api/v1/providers/capabilities")
        assert caps.status_code == 200
        ids = {p["provider_id"] for p in caps.json()["providers"]}
        assert {"meta_library", "playwright", "puppeteer", "fixture"}.issubset(ids)


@pytest.mark.asyncio
async def test_browser_providers_blocked_by_default():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        r = await client.post(
            "/api/v1/search",
            json={"query": "Astrologer", "country": "IN", "provider": "playwright"},
        )
        assert r.status_code == 403


@pytest.mark.asyncio
async def test_end_to_end_search_compare_and_draft():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # 1. Initiate search (uses fixture provider in IN)
        search_resp = await client.post(
            "/api/v1/search",
            json={"query": "Astrology", "country": "IN", "provider": "fixture"},
        )
        assert search_resp.status_code == 202
        job_id = search_resp.json()["job_id"]

        # 2. Check results (FastAPI BackgroundTasks runs synchronously in ASGI test transport or quickly)
        res = await client.get(f"/api/v1/search/{job_id}/results")
        assert res.status_code == 200
        data = res.json()
        assert data["total_ads"] >= 3
        assert data["total_advertisers"] >= 3

        # Verify unavailable metrics are strictly null, never 0
        first_ad = data["items"][0]
        assert first_ad["performance"]["spend"] is None
        assert first_ad["performance"]["ctr"] is None
        assert first_ad["performance"]["conversions"] is None
        assert first_ad["ai_enrichment"]["assessment_type"] == "ai_inferred"

        # 3. Compare advertisers
        advs = await client.get("/api/v1/advertisers")
        adv_ids = [a["id"] for a in advs.json()["advertisers"][:3]]
        cmp_resp = await client.post(
            "/api/v1/competitors/compare",
            json={"advertiser_ids": adv_ids},
        )
        assert cmp_resp.status_code == 200, cmp_resp.text
        assert cmp_resp.json()["advertiser_count"] == len(adv_ids)

        # 4. Generate AI draft
        draft_resp = await client.post(
            "/api/v1/ai/draft",
            json={
                "brand_name": "Nakshatra AI",
                "industry": "Astrology",
                "product_description": "Personalised Vedic astrology consultations",
                "target_audience": "Young professionals",
            },
        )
        assert draft_resp.status_code == 200
        assert len(draft_resp.json()["drafts"]) >= 2


@pytest.mark.asyncio
async def test_domain_active_ads_search():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        search_resp = await client.post(
            "/api/v1/search",
            json={"query": "https://www.astrotalk.com", "country": "IN", "status": "active", "provider": "fixture"},
        )
        assert search_resp.status_code == 202
        job_id = search_resp.json()["job_id"]

        res = await client.get(f"/api/v1/search/{job_id}/results")
        assert res.status_code == 200
        data = res.json()
        assert data["total_ads"] >= 1
        assert all(item["delivery"]["status"] == "active" for item in data["items"])

        # Verify telemetry endpoint & Scrapingdog capability registration
        tel = await client.get("/api/v1/telemetry")
        assert tel.status_code == 200
        tel_data = tel.json()
        assert tel_data["live_analytics"]["total_ads"] >= 1
        assert "data_completeness_pct" in tel_data["infrastructure_telemetry"]

        caps = await client.get("/api/v1/providers/capabilities")
        ids = {p["provider_id"] for p in caps.json()["providers"]}
        assert "scrapingdog" in ids

