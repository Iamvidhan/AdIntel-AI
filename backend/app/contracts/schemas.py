from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Literal
from pydantic import BaseModel, Field


class JobStatus(str, Enum):
    QUEUED = "QUEUED"
    COLLECTING = "COLLECTING"
    NORMALISING = "NORMALISING"
    ENRICHING = "ENRICHING"
    AGGREGATING = "AGGREGATING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    PARTIAL = "PARTIAL"
    CANCELLED = "CANCELLED"
    ACCESS_RESTRICTED = "ACCESS_RESTRICTED"


class SearchQuery(BaseModel):
    query: str = Field(..., min_length=1, max_length=200)
    country: str = Field(default="IN", min_length=2, max_length=5)
    platforms: list[str] = Field(default_factory=list)
    status: Literal["all", "active", "inactive"] = "all"
    format: Literal["all", "video", "image", "carousel", "other"] = "all"
    date_from: str | None = None
    date_to: str | None = None
    sort_by: Literal["recent", "duration"] = "recent"
    provider: str | None = None
    limit: int = Field(default=50, ge=1, le=250)


class ProviderCapabilities(BaseModel):
    provider_id: str
    display_name: str
    enabled: bool
    authorised: bool
    supported_countries: list[str]
    supports_commercial_india: bool
    supports_active_status: bool
    supports_media_urls: bool
    notes: str


class RawAdvertisement(BaseModel):
    source: str
    source_ad_id: str
    advertiser_name: str
    page_id: str | None = None
    industry: str | None = None
    primary_text: str | None = None
    headline: str | None = None
    format: str = "other"
    media_url: str | None = None
    cta: str | None = None
    status: str = "unknown"
    started_at: str | None = None
    ended_at: str | None = None
    platforms: list[str] = Field(default_factory=list)
    country: str = "IN"
    language: str | None = None
    raw_payload: dict[str, Any] = Field(default_factory=dict)


class AdvertiserRef(BaseModel):
    id: str | None = None
    name: str
    page_id: str | None = None


class CreativeInfo(BaseModel):
    primary_text: str | None = None
    headline: str | None = None
    format: str = "other"
    media_url: str | None = None
    cta: str | None = None


class DeliveryInfo(BaseModel):
    status: str = "unknown"
    started_at: str | None = None
    ended_at: str | None = None
    platforms: list[str] = Field(default_factory=list)


class PerformanceMetrics(BaseModel):
    """Unavailable metrics must be represented as null, never zero."""
    spend: float | None = None
    impressions: int | None = None
    ctr: float | None = None
    conversions: int | None = None


class ProvenanceInfo(BaseModel):
    observed_at: datetime
    collection_method: str
    coverage: Literal["full", "partial", "fixture"] = "partial"


class EvidenceItem(BaseModel):
    field: str
    excerpt: str


class AIEnrichmentContract(BaseModel):
    industry: str | None = None
    marketing_objective: str | None = None
    marketing_angle: str
    funnel_stage: str
    emotional_appeal: str
    target_audience: str | None = None
    offer: str | None = None
    cta_detected: str | None = None
    creative_hook: str | None = None
    language: str | None = None
    evidence: list[EvidenceItem] = Field(default_factory=list)
    assessment_type: Literal["ai_inferred"] = "ai_inferred"
    model_version: str = "heuristic-v1"


class NormalisedAdvertisement(BaseModel):
    id: str
    source: str
    source_ad_id: str
    advertiser: AdvertiserRef
    creative: CreativeInfo
    delivery: DeliveryInfo
    performance: PerformanceMetrics = Field(default_factory=PerformanceMetrics)
    provenance: ProvenanceInfo
    ai_enrichment: AIEnrichmentContract | None = None


class SearchJobResponse(BaseModel):
    job_id: str
    status: JobStatus
    provider: str
    message: str


class JobStatusResponse(BaseModel):
    job_id: str
    status: JobStatus
    query: str
    country: str
    provider: str
    total_found: int = 0
    processed_count: int = 0
    error_message: str | None = None
    created_at: datetime
    updated_at: datetime


class SearchResultsResponse(BaseModel):
    job_id: str
    status: JobStatus
    total_ads: int
    total_advertisers: int
    active_observed: int
    unavailable_metrics: list[str] = Field(
        default_factory=lambda: ["spend", "impressions", "ctr", "cpc", "cpa", "conversions", "roas"]
    )
    items: list[NormalisedAdvertisement]


class CompetitorCompareRequest(BaseModel):
    advertiser_ids: list[str] = Field(..., min_length=2, max_length=10)
    country: str | None = None
    days: int = Field(default=30, ge=1, le=365)


class AIAnalyseRequest(BaseModel):
    ad_ids: list[str] = Field(..., min_length=1, max_length=50)


class AIDraftRequest(BaseModel):
    brand_name: str = Field(..., min_length=1, max_length=120)
    industry: str = Field(..., min_length=1, max_length=120)
    product_description: str = Field(..., min_length=5, max_length=1000)
    target_audience: str = Field(default="General consumers", max_length=300)
    tone: str = Field(default="Trustworthy and engaging", max_length=120)
    reference_query: str | None = None


class WatchlistCreateRequest(BaseModel):
    advertiser_id: str
    frequency: Literal["hourly", "daily", "weekly"] = "daily"
