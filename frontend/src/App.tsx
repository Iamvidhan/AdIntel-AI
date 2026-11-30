import { useEffect, useState } from "react";
import {
  Activity,
  BarChart3,
  Eye,
  Layers,
  Search,
  Sparkles,
  ShieldAlert,
} from "lucide-react";
import {
  addWatchlist,
  compareCompetitors,
  fetchAdvertisers,
  fetchProviderCapabilities,
  fetchSearchResults,
  fetchTelemetry,
  fetchWatchlists,
  generateAdDrafts,
  initiateSearch,
} from "./services/api";
import type { AdvertiserSummary, NormalisedAd, SearchResults } from "./types/ad";
import LiveAnalytics from "./components/LiveAnalytics";

type Tab = "discover" | "compare" | "watchlists" | "drafting" | "telemetry" | "providers";

export default function App() {
  const [tab, setTab] = useState<Tab>("discover");
  const [query, setQuery] = useState("astrotalk.com");
  const [country, setCountry] = useState("IN");
  const [statusFilter, setStatusFilter] = useState("active");
  const [formatFilter, setFormatFilter] = useState("all");
  const [providerFilter, setProviderFilter] = useState("scrapingdog");
  const [jobStatus, setJobStatus] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResults | null>(null);
  const [selectedAd, setSelectedAd] = useState<NormalisedAd | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [advertisers, setAdvertisers] = useState<AdvertiserSummary[]>([]);
  const [selectedAdvIds, setSelectedAdvIds] = useState<string[]>([]);
  const [comparison, setComparison] = useState<any>(null);

  const [watchlists, setWatchlists] = useState<any[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [telemetry, setTelemetry] = useState<any>(null);

  const [brandName, setBrandName] = useState("Nakshatra AI");
  const [industry, setIndustry] = useState("Astrology");
  const [productDesc, setProductDesc] = useState(
    "Personalised Vedic astrology and career guidance consultations"
  );
  const [targetAudience, setTargetAudience] = useState("Young professionals");
  const [tone, setTone] = useState("Trustworthy and empathetic");
  const [draftResult, setDraftResult] = useState<any>(null);

  const loadAuxData = async (activeJobId?: string) => {
    try {
      const targetJobId = activeJobId ?? results?.job_id;
      const [advList, wl, caps, tel] = await Promise.all([
        fetchAdvertisers(),
        fetchWatchlists(),
        fetchProviderCapabilities(),
        fetchTelemetry(targetJobId),
      ]);
      setAdvertisers(advList);
      setWatchlists(wl.watchlists || []);
      setProviders(caps.providers || []);
      setTelemetry(tel);
    } catch {
      // Backend may not be running yet
    }
  };

  useEffect(() => {
    loadAuxData();
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setJobStatus("QUEUED");
    try {
      const job = await initiateSearch({
        query,
        country,
        status: statusFilter,
        format: formatFilter,
        provider: providerFilter,
      });
      const evtSource = new EventSource(`/api/v1/jobs/${job.job_id}/events`);
      evtSource.onmessage = async (event) => {
        const payload = JSON.parse(event.data);
        setJobStatus(payload.status);
        if (payload.status === "COMPLETED") {
          evtSource.close();
          const res = await fetchSearchResults(job.job_id);
          setResults(res);
          loadAuxData(job.job_id);
        } else if (
          ["FAILED", "ACCESS_RESTRICTED", "CANCELLED"].includes(payload.status)
        ) {
          evtSource.close();
          setError(payload.error_message || `Job ended with ${payload.status}`);
        }
      };
      evtSource.onerror = async () => {
        evtSource.close();
        const res = await fetchSearchResults(job.job_id);
        setResults(res);
        setJobStatus(res.status);
      };
    } catch (err: any) {
      setError(err.message);
      setJobStatus(null);
    }
  };

  const handleCompare = async () => {
    if (selectedAdvIds.length < 2) return;
    const data = await compareCompetitors(selectedAdvIds);
    setComparison(data);
  };

  const handleDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await generateAdDrafts({
      brand_name: brandName,
      industry,
      product_description: productDesc,
      target_audience: targetAudience,
      tone,
    });
    setDraftResult(res);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <Layers className="h-6 w-6 text-blue-700" />
            <span className="text-lg font-bold text-slate-900">AdIntel AI</span>
            <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
              v1.0
            </span>
          </div>
          <nav className="flex gap-1">
            {(
              [
                ["discover", "Discovery", Search],
                ["compare", "Competitors", BarChart3],
                ["watchlists", "Watchlists", Eye],
                ["drafting", "AI Drafting", Sparkles],
                ["telemetry", "Live Analytics", Activity],
                ["providers", "Data Sources", ShieldAlert],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  tab === id
                    ? "bg-blue-700 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {tab === "discover" && (
          <div className="space-y-6">
            <form
              onSubmit={handleSearch}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Enter domain, brand, or keyword (e.g. astrotalk.com, Skincare)"
                className="min-w-[240px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              />
              <select
                value={providerFilter}
                onChange={(e) => setProviderFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                title="Data Source Provider"
              >
                <option value="scrapingdog">Scrapingdog SERP API</option>
                <option value="playwright">Playwright (Chromium)</option>
                <option value="puppeteer">Puppeteer (Chromium)</option>
              </select>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="IN">India (IN)</option>
                <option value="US">United States (US)</option>
                <option value="GB">United Kingdom (GB)</option>
                <option value="ALL">All Countries</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="all">All Status</option>
                <option value="active">Active Only</option>
                <option value="inactive">Inactive</option>
              </select>
              <select
                value={formatFilter}
                onChange={(e) => setFormatFilter(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="all">All Formats</option>
                <option value="video">Video</option>
                <option value="image">Image</option>
                <option value="carousel">Carousel</option>
              </select>
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Search
              </button>
              {jobStatus && (
                <span className="ml-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                  Job: {jobStatus}
                </span>
              )}
            </form>

            {results && (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 text-center">
                    <div className="text-2xl font-extrabold text-blue-900">
                      {results.total_ads}
                    </div>
                    <div className="text-xs text-slate-500">Advertisements</div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 text-center">
                    <div className="text-2xl font-extrabold text-blue-900">
                      {results.total_advertisers}
                    </div>
                    <div className="text-xs text-slate-500">Advertisers</div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 text-center">
                    <div className="text-2xl font-extrabold text-blue-900">
                      {results.active_observed}
                    </div>
                    <div className="text-xs text-slate-500">Active Observed</div>
                  </div>
                </div>

                <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
                  <strong>Data Transparency:</strong> Private metrics (
                  {results.unavailable_metrics.join(", ")}) are unavailable for
                  competitor ads and strictly represented as <code>null</code>.
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {results.items.map((ad) => (
                    <div
                      key={ad.id}
                      onClick={() => setSelectedAd(ad)}
                      className="cursor-pointer rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-400"
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span className="font-bold text-slate-900">
                          {ad.creative.headline || "Untitled Ad"}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-bold uppercase ${
                            ad.delivery.status === "active"
                              ? "bg-green-100 text-green-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {ad.delivery.status}
                        </span>
                      </div>
                      <p className="mb-2 line-clamp-2 text-sm text-slate-600">
                        {ad.creative.primary_text}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">
                          {ad.advertiser.name}
                        </span>
                        <span>· {ad.creative.format}</span>
                        <span>· {ad.delivery.platforms.join(", ")}</span>
                        {ad.ai_enrichment && (
                          <span className="rounded bg-blue-50 px-2 py-0.5 text-blue-700">
                            AI: {ad.ai_enrichment.marketing_angle}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {selectedAd && (
              <div className="rounded-xl border border-blue-200 bg-white p-5 shadow-md">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-base font-bold">
                    Evidence-Backed Analysis — {selectedAd.advertiser.name}
                  </h3>
                  <button
                    onClick={() => setSelectedAd(null)}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    Close
                  </button>
                </div>
                <p className="mb-3 text-sm text-slate-700">
                  {selectedAd.creative.primary_text}
                </p>
                {selectedAd.ai_enrichment && (
                  <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                    <div>
                      <strong>Angle:</strong>{" "}
                      {selectedAd.ai_enrichment.marketing_angle}
                    </div>
                    <div>
                      <strong>Funnel:</strong>{" "}
                      {selectedAd.ai_enrichment.funnel_stage}
                    </div>
                    <div>
                      <strong>Appeal:</strong>{" "}
                      {selectedAd.ai_enrichment.emotional_appeal}
                    </div>
                    <div>
                      <strong>Offer:</strong>{" "}
                      {selectedAd.ai_enrichment.offer || "None detected"}
                    </div>
                    <div>
                      <strong>Hook:</strong>{" "}
                      {selectedAd.ai_enrichment.creative_hook}
                    </div>
                    <div>
                      <strong>Assessment:</strong>{" "}
                      <code>{selectedAd.ai_enrichment.assessment_type}</code>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === "compare" && (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-bold">
              Competitor Comparison (Select 2+ Advertisers)
            </h2>
            <div className="flex flex-wrap gap-2">
              {advertisers.map((adv) => {
                const checked = selectedAdvIds.includes(adv.id);
                return (
                  <button
                    key={adv.id}
                    onClick={() =>
                      setSelectedAdvIds((prev) =>
                        checked
                          ? prev.filter((x) => x !== adv.id)
                          : [...prev, adv.id]
                      )
                    }
                    className={`rounded-lg border px-3 py-1.5 text-sm ${
                      checked
                        ? "border-blue-700 bg-blue-50 font-semibold text-blue-800"
                        : "border-slate-300 text-slate-700"
                    }`}
                  >
                    {adv.name}
                  </button>
                );
              })}
            </div>
            <button
              onClick={handleCompare}
              disabled={selectedAdvIds.length < 2}
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              Compare Selected
            </button>

            {comparison && (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b bg-slate-50">
                      <th className="p-2">Advertiser</th>
                      <th className="p-2">Total Ads</th>
                      <th className="p-2">Active</th>
                      <th className="p-2">Activity Share</th>
                      <th className="p-2">Avg Longevity (d)</th>
                      <th className="p-2">Offer Freq</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.comparisons.map((c: any) => (
                      <tr key={c.advertiser_id} className="border-b">
                        <td className="p-2 font-semibold">{c.name}</td>
                        <td className="p-2">{c.metrics.total_ads}</td>
                        <td className="p-2">{c.metrics.active_observed}</td>
                        <td className="p-2">
                          {c.metrics.activity_share_pct ?? 0}%
                        </td>
                        <td className="p-2">
                          {c.metrics.average_longevity_days ?? "N/A"}
                        </td>
                        <td className="p-2">{c.metrics.offer_frequency_pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2 text-xs text-slate-500">
                  {comparison.methodology_note}
                </p>
              </div>
            )}
          </div>
        )}

        {tab === "watchlists" && (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-bold">Competitor Watchlists</h2>
            <div className="flex flex-wrap gap-2">
              {advertisers.map((adv) => (
                <button
                  key={adv.id}
                  onClick={async () => {
                    await addWatchlist(adv.id);
                    loadAuxData();
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs hover:bg-slate-50"
                >
                  + Watch {adv.name}
                </button>
              ))}
            </div>
            <ul className="divide-y text-sm">
              {watchlists.map((w) => (
                <li key={w.id} className="flex justify-between py-2">
                  <span className="font-medium">{w.advertiser_name}</span>
                  <span className="text-xs text-slate-500">
                    Frequency: {w.frequency}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {tab === "drafting" && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <form
              onSubmit={handleDraft}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-5"
            >
              <h2 className="text-base font-bold">AI Advertisement Drafting</h2>
              <input
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="Brand Name"
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
              <input
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
                placeholder="Industry"
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
              <textarea
                value={productDesc}
                onChange={(e) => setProductDesc(e.target.value)}
                placeholder="Product / Offer Description"
                rows={3}
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
              <input
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                placeholder="Target Audience"
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
              <input
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                placeholder="Tone"
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white"
              >
                Generate Original Drafts
              </button>
            </form>

            <div className="space-y-3">
              {draftResult &&
                draftResult.drafts.map((d: any, idx: number) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-white p-4"
                  >
                    <div className="mb-1 text-xs font-bold uppercase text-blue-700">
                      {d.angle}
                    </div>
                    <div className="font-bold text-slate-900">{d.headline}</div>
                    <p className="my-1.5 text-sm text-slate-600">
                      {d.primary_text}
                    </p>
                    <div className="text-xs font-semibold text-slate-700">
                      CTA: {d.cta}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {tab === "telemetry" && (
          telemetry ? (
            <LiveAnalytics
              telemetry={telemetry}
              onRefresh={() => loadAuxData(results?.job_id)}
              activeQuery={results ? query : undefined}
            />
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              Loading live analytics... Make sure the backend server is running.
            </div>
          )
        )}

        {tab === "providers" && (
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-base font-bold">
              Configured Data Providers & Coverage
            </h2>
            <div className="space-y-2">
              {providers
                .filter((p) =>
                  ["scrapingdog", "playwright", "puppeteer"].includes(p.provider_id)
                )
                .map((p) => (
                <div
                  key={p.provider_id}
                  className="flex items-start justify-between rounded-lg border p-3 text-sm"
                >
                  <div>
                    <div className="font-bold">{p.display_name}</div>
                    <div className="text-xs text-slate-500">{p.notes}</div>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 text-xs font-bold ${
                      p.enabled
                        ? "bg-green-100 text-green-800"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {p.enabled ? "ENABLED" : "DISABLED"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
