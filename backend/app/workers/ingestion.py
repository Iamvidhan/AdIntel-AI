from __future__ import annotations

import asyncio

from app.contracts.schemas import SearchQuery
from app.ingestion.pipeline import run_search_pipeline
from app.workers.celery_app import celery_app


@celery_app.task(name="adintel.ingest_search", bind=True, max_retries=3)
def ingest_search_task(self, job_id: str, query_dict: dict) -> dict:
    query = SearchQuery(**query_dict)
    asyncio.run(run_search_pipeline(job_id, query))
    return {"job_id": job_id, "status": "dispatched"}
