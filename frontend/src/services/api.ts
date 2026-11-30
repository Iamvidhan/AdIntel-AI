import type { AdvertiserSummary, SearchResults } from "../types/ad";

const API_BASE = "/api/v1";

export async function initiateSearch(params: {
  query: string;
  country: string;
  status: string;
  format: string;
  provider?: string;
}): Promise<{ job_id: string; status: string; provider: string }> {
  const payload: Record<string, string> = {
    query: params.query,
    country: params.country,
    status: params.status,
    format: params.format,
  };
  if (params.provider && params.provider !== "auto") {
    payload.provider = params.provider;
  }
  const res = await fetch(`${API_BASE}/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Search failed");
  }
  return res.json();
}

export async function fetchSearchResults(jobId: string): Promise<SearchResults> {
  const res = await fetch(`${API_BASE}/search/${jobId}/results`);
  if (!res.ok) throw new Error("Failed to fetch search results");
  return res.json();
}

export async function fetchAdvertisers(): Promise<AdvertiserSummary[]> {
  const res = await fetch(`${API_BASE}/advertisers`);
  if (!res.ok) throw new Error("Failed to load advertisers");
  const data = await res.json();
  return data.advertisers;
}

export async function compareCompetitors(advertiserIds: string[]) {
  const res = await fetch(`${API_BASE}/competitors/compare`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ advertiser_ids: advertiserIds }),
  });
  if (!res.ok) throw new Error("Comparison failed");
  return res.json();
}

export async function generateAdDrafts(payload: {
  brand_name: string;
  industry: string;
  product_description: string;
  target_audience: string;
  tone: string;
}) {
  const res = await fetch(`${API_BASE}/ai/draft`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Draft generation failed");
  return res.json();
}

export async function fetchWatchlists() {
  const res = await fetch(`${API_BASE}/watchlists`);
  if (!res.ok) throw new Error("Failed to fetch watchlists");
  return res.json();
}

export async function addWatchlist(advertiserId: string, frequency = "daily") {
  const res = await fetch(`${API_BASE}/watchlists`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ advertiser_id: advertiserId, frequency }),
  });
  if (!res.ok) throw new Error("Failed to add watchlist");
  return res.json();
}

export async function fetchProviderCapabilities() {
  const res = await fetch(`${API_BASE}/providers/capabilities`);
  if (!res.ok) throw new Error("Failed to load provider capabilities");
  return res.json();
}

export async function fetchTelemetry(jobId?: string) {
  const url = jobId
    ? `${API_BASE}/telemetry?job_id=${encodeURIComponent(jobId)}`
    : `${API_BASE}/telemetry`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load telemetry");
  return res.json();
}
