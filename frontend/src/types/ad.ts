export interface EvidenceItem {
  field: string;
  excerpt: string;
}

export interface AIEnrichment {
  industry?: string | null;
  marketing_objective?: string | null;
  marketing_angle: string;
  funnel_stage: string;
  emotional_appeal: string;
  target_audience?: string | null;
  offer?: string | null;
  cta_detected?: string | null;
  creative_hook?: string | null;
  language?: string | null;
  evidence: EvidenceItem[];
  assessment_type: "ai_inferred";
  model_version: string;
}

export interface NormalisedAd {
  id: string;
  source: string;
  source_ad_id: string;
  advertiser: {
    id?: string | null;
    name: string;
    page_id?: string | null;
  };
  creative: {
    primary_text?: string | null;
    headline?: string | null;
    format: string;
    media_url?: string | null;
    cta?: string | null;
  };
  delivery: {
    status: string;
    started_at?: string | null;
    ended_at?: string | null;
    platforms: string[];
  };
  performance: {
    spend: number | null;
    impressions: number | null;
    ctr: number | null;
    conversions: number | null;
  };
  provenance: {
    observed_at: string;
    collection_method: string;
    coverage: string;
  };
  ai_enrichment?: AIEnrichment | null;
}

export interface SearchResults {
  job_id: string;
  status: string;
  total_ads: number;
  total_advertisers: number;
  active_observed: number;
  unavailable_metrics: string[];
  items: NormalisedAd[];
}

export interface AdvertiserSummary {
  id: string;
  name: string;
  page_id?: string | null;
  industry?: string | null;
}
