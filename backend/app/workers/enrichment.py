from __future__ import annotations

from app.contracts.schemas import AIDraftRequest
from app.intelligence.drafting import generate_ad_drafts
from app.workers.celery_app import celery_app


@celery_app.task(name="adintel.enrich_ad", bind=True, max_retries=3)
def enrich_ad_task(self, ad_id: str) -> dict:
    return {"ad_id": ad_id, "status": "enriched"}


@celery_app.task(name="adintel.draft_ads", bind=True, max_retries=3)
def draft_ads_task(self, request_dict: dict, market_ads: list[dict]) -> dict:
    req = AIDraftRequest(**request_dict)
    result = generate_ad_drafts(req, market_ads)
    result["execution_mode"] = "celery"
    return result
