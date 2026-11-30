from __future__ import annotations

from celery import Celery

from app.config import settings

celery_app = Celery(
    "adintel",
    broker=settings.redis_url,
    backend=settings.redis_url,
    include=["app.workers.ingestion", "app.workers.enrichment"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,
    task_acks_late=True,
    task_default_retry_delay=5,
)
