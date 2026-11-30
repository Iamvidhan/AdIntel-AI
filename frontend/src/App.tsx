import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Activity,
  ArrowDownRight,
  ChevronRight,
  Command,
  Compass,
  SlidersHorizontal,
  AlertCircle,
  BarChart3,
  Check,
  Copy,
  Eye,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Loader2,
  Megaphone,
  Moon,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Sun,
  Video,
  X,
  Zap,
} from "lucide-react";
import {
  addWatchlist,
  compareCompetitors,
  fetchAdvertisers,
  fetchSearchResults,
  fetchTelemetry,
  fetchWatchlists,
  generateAdDrafts,
  initiateSearch,
} from "./services/api";
import type { AdvertiserSummary, NormalisedAd, SearchResults } from "./types/ad";
import LiveAnalytics from "./components/LiveAnalytics";
import type { TelemetryData } from "./components/LiveAnalytics";
import { Action, PreviewDialog } from "./components/Controls";
import { CreativeMedia, DraftPreview } from "./components/CreativePreview";
import { DiscoveryHero, DiscoveryStart, suggestedQueries } from "./components/Discovery";

/* ----------------------------- Types ----------------------------- */

type Tab = "discover" | "compare" | "watchlists" | "drafting" | "telemetry";

interface Watchlist {
  id: string;
  advertiser_name: string;
  frequency: string;
}

interface ComparisonRow {
  advertiser_id: string;
  name: string;
  metrics: {
    total_ads: number;
    active_observed: number;
    activity_share_pct?: number | null;
    average_longevity_days?: number | null;
    offer_frequency_pct: number;
  };
}

interface Comparison {
  comparisons: ComparisonRow[];
  methodology_note?: string;
}

interface Draft {
  angle: string;
  headline: string;
  primary_text: string;
  cta: string;
}

/* ---------------------------- Constants -------------------------- */

const TABS: { id: Tab; label: string; icon: typeof Search }[] = [
  { id: "discover", label: "Discovery", icon: Search },
  { id: "compare", label: "Competitors", icon: BarChart3 },
  { id: "watchlists", label: "Watchlists", icon: Eye },
  { id: "drafting", label: "AI Drafting", icon: Sparkles },
  { id: "telemetry", label: "Live Analytics", icon: Activity },
];

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const FORMAT_OPTIONS = [
  { value: "all", label: "All formats" },
  { value: "video", label: "Video" },
  { value: "image", label: "Image" },
  { value: "carousel", label: "Carousel" },
];

const TERMINAL_FAIL = ["FAILED", "ACCESS_RESTRICTED", "CANCELLED"];

const inputCls =
  "w-full rounded-xl border border-slate-200 [.dark_&]:border-slate-800 bg-white [.dark_&]:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 [.dark_&]:text-slate-100 placeholder:text-slate-400 shadow-sm transition focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-100 [.dark_&]:focus:ring-indigo-900/60";

const primaryBtn = "primary-action";

/* ------------------------- Small components ---------------------- */

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-slate-200/80 [.dark_&]:border-slate-800 bg-white [.dark_&]:bg-slate-900 shadow-sm ${className}`}>
      {children}
    </div>
  );
}

function SectionHeader({
  title,
  subtitle,
  icon,
}: {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-start gap-3">
      {icon && (
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 [.dark_&]:bg-indigo-500/10 text-indigo-600 [.dark_&]:text-indigo-400">
          {icon}
        </div>
      )}
      <div>
        <h2 className="text-base font-bold text-slate-900 [.dark_&]:text-slate-100">{title}</h2>
        {subtitle && <p className="text-sm text-slate-500 [.dark_&]:text-slate-400">{subtitle}</p>}
      </div>
    </div>
  );
}

function EmptyState({
  icon,
  title,
  hint,
}: {
  icon: ReactNode;
  title: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 [.dark_&]:border-slate-700 bg-white/60 [.dark_&]:bg-slate-900/60 px-6 py-14 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 [.dark_&]:bg-slate-800 text-slate-400">
        {icon}
      </div>
      <div className="text-sm font-semibold text-slate-700 [.dark_&]:text-slate-200">{title}</div>
      {hint && <div className="mt-1 max-w-sm text-xs text-slate-500 [.dark_&]:text-slate-400">{hint}</div>}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  tint,
}: {
  label: string;
  value: number | string;
  icon: ReactNode;
  tint: string;
}) {
  return (
    <Card className="flex items-center gap-4 p-4">
      <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${tint}`}>{icon}</div>
      <div>
        <div className="text-2xl font-extrabold leading-none tracking-tight text-slate-900 [.dark_&]:text-slate-100">
          {value}
        </div>
        <div className="mt-1 text-xs font-medium text-slate-500 [.dark_&]:text-slate-400">{label}</div>
      </div>
    </Card>
  );
}

function StatusBadge({ status }: { status: string }) {
  const active = status === "active";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
        active ? "bg-emerald-50 [.dark_&]:bg-emerald-500/10 text-emerald-700 [.dark_&]:text-emerald-300" : "bg-slate-100 [.dark_&]:bg-slate-800 text-slate-500 [.dark_&]:text-slate-400"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${active ? "bg-emerald-500" : "bg-slate-400"}`}
      />
      {status}
    </span>
  );
}

function FormatIcon({ format, className = "h-4 w-4" }: { format: string; className?: string }) {
  const f = format.toLowerCase();
  if (f === "video") return <Video className={className} />;
  if (f === "carousel") return <LayoutGrid className={className} />;
  return <ImageIcon className={className} />;
}

function Segmented({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap rounded-xl bg-slate-100 [.dark_&]:bg-slate-800 p-1">
      {options.map((o) => (
        <Action
          key={o.value}
          hint={`Filter by ${o.label.toLowerCase()}`}
          aria-pressed={value === o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
            value === o.value
              ? "bg-white [.dark_&]:bg-slate-900 text-indigo-700 [.dark_&]:text-indigo-300 shadow-sm"
              : "text-slate-500 [.dark_&]:text-slate-400 hover:text-slate-800 [.dark_&]:hover:text-slate-100"
          }`}
        >
          {o.label}
        </Action>
      ))}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-slate-600 [.dark_&]:text-slate-300">{label}</span>
      {children}
    </label>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const copied = copyState === "copied";
  useEffect(() => {
    if (copyState === "idle") return;
    const timer = window.setTimeout(() => setCopyState("idle"), 1800);
    return () => window.clearTimeout(timer);
  }, [copyState]);
  return (
    <Action
      type="button"
      hint="Copy the full draft to your clipboard"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopyState("copied");
        } catch {
          setCopyState("failed");
        }
      }}
      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 [.dark_&]:text-slate-400 transition hover:bg-slate-100 [.dark_&]:hover:bg-slate-800 hover:text-slate-800 [.dark_&]:hover:text-slate-100"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600 [.dark_&]:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
      <span aria-live="polite">{copied ? "Copied" : copyState === "failed" ? "Copy failed" : "Copy"}</span>
    </Action>
  );
}

function AdCardSkeleton() {
  return (
    <Card className="animate-pulse space-y-3 p-5">
      <div className="flex justify-between">
        <div className="h-4 w-1/2 rounded bg-slate-200 [.dark_&]:bg-slate-700" />
        <div className="h-4 w-14 rounded-full bg-slate-200 [.dark_&]:bg-slate-700" />
      </div>
      <div className="h-3 w-full rounded bg-slate-100 [.dark_&]:bg-slate-800" />
      <div className="h-3 w-4/5 rounded bg-slate-100 [.dark_&]:bg-slate-800" />
      <div className="h-3 w-1/3 rounded bg-slate-100 [.dark_&]:bg-slate-800" />
    </Card>
  );
}

/* ------------------------------ App ------------------------------ */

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
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [comparing, setComparing] = useState(false);

  const [watchlists, setWatchlists] = useState<Watchlist[]>([]);
  const [pendingWatch, setPendingWatch] = useState<string[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryData | null>(null);
  const [analyticsStatus, setAnalyticsStatus] = useState<"loading" | "ready" | "failed">("loading");
  const analyticsRequest = useRef(0);

  const [brandName, setBrandName] = useState("Nakshatra AI");
  const [industry, setIndustry] = useState("Astrology");
  const [productDesc, setProductDesc] = useState(
    "Personalised Vedic astrology and career guidance consultations"
  );
  const [targetAudience, setTargetAudience] = useState("Young professionals");
  const [tone, setTone] = useState("Trustworthy and empathetic");
  const [draftResult, setDraftResult] = useState<{ drafts: Draft[]; brand: string } | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [draftPreview, setDraftPreview] = useState<Draft | null>(null);
  const [samplePreview, setSamplePreview] = useState(false);
  const [resultQuery, setResultQuery] = useState("");
  const queryInput = useRef<HTMLInputElement>(null);
  const focusSearchOnNavigation = useRef(false);
  const macKeyboard = /Mac|iPhone|iPad/.test(navigator.platform);

  const focusSearchInput = useCallback(() => {
    const input = queryInput.current;
    if (!input) return;

    input.focus({ preventScroll: true });
    input.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }, []);

  const jumpToSearch = useCallback(() => {
    if (tab === "discover") {
      focusSearchInput();
    } else {
      focusSearchOnNavigation.current = true;
      setTab("discover");
    }
  }, [tab, focusSearchInput]);

  useEffect(() => {
    if (tab === "discover" && focusSearchOnNavigation.current) {
      focusSearchOnNavigation.current = false;
      focusSearchInput();
    }
  }, [tab, focusSearchInput]);

  const evtRef = useRef<EventSource | null>(null);

  const [dark, setDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("adintel-theme");
      if (saved) return saved === "dark";
    } catch {
      /* storage unavailable */
    }
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    document.body.style.backgroundColor = dark ? "#020617" : "";
    try {
      localStorage.setItem("adintel-theme", dark ? "dark" : "light");
    } catch {
      /* storage unavailable */
    }
  }, [dark]);

  const searching = jobStatus !== null && jobStatus !== "COMPLETED" && !TERMINAL_FAIL.includes(jobStatus);

  const refreshAnalytics = useCallback(async (jobId?: string) => {
    const requestId = ++analyticsRequest.current;
    setAnalyticsStatus("loading");
    try {
      const data: TelemetryData = await fetchTelemetry(jobId);
      if (requestId !== analyticsRequest.current) return;
      setTelemetry(data);
      setAnalyticsStatus("ready");
    } catch {
      if (requestId === analyticsRequest.current) setAnalyticsStatus("failed");
    }
  }, []);

  const loadAuxData = useCallback(async (jobId?: string) => {
    const [advList, lists] = await Promise.allSettled([
      fetchAdvertisers(), fetchWatchlists(), refreshAnalytics(jobId),
    ]);
    if (advList.status === "fulfilled") setAdvertisers(advList.value);
    if (lists.status === "fulfilled") setWatchlists(lists.value.watchlists || []);
  }, [refreshAnalytics]);

  useEffect(() => { void loadAuxData(); }, [loadAuxData]);

  // Close any open event stream when the component unmounts
  useEffect(() => () => evtRef.current?.close(), []);

  useEffect(() => {
    const handleSearchShortcut = (event: KeyboardEvent) => {
      const matchingModifier = macKeyboard ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
      if (event.key.toLowerCase() !== "k" || !matchingModifier || event.altKey || event.shiftKey ||
          event.isComposing || selectedAd || draftPreview || samplePreview) return;

      event.preventDefault();
      if (!event.repeat) jumpToSearch();
    };
    window.addEventListener("keydown", handleSearchShortcut);
    return () => window.removeEventListener("keydown", handleSearchShortcut);
  }, [jumpToSearch, macKeyboard, selectedAd, draftPreview, samplePreview]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searching || !query.trim()) return;
    const submittedQuery = query.trim();
    evtRef.current?.close();
    setError(null);
    setSelectedAd(null);
    setJobStatus("QUEUED");
    try {
      const job = await initiateSearch({
        query: submittedQuery,
        country,
        status: statusFilter,
        format: formatFilter,
        provider: providerFilter,
      });
      const evtSource = new EventSource(`/api/v1/jobs/${job.job_id}/events`);
      evtRef.current = evtSource;
      evtSource.onmessage = async (event) => {
        const payload = JSON.parse(event.data);
        if (payload.status === "COMPLETED") {
          evtSource.close();
          try {
            const res = await fetchSearchResults(job.job_id);
            setResultQuery(submittedQuery);
            setResults(res);
            loadAuxData(job.job_id);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to fetch results");
          } finally {
            setJobStatus("COMPLETED");
          }
        } else if (TERMINAL_FAIL.includes(payload.status)) {
          evtSource.close();
          setJobStatus(payload.status);
          setError(payload.error_message || `Job ended with ${payload.status}`);
        } else {
          setJobStatus(payload.status);
        }
      };
      evtSource.onerror = async () => {
        evtSource.close();
        try {
          const res = await fetchSearchResults(job.job_id);
          if (res.status !== "COMPLETED") {
            setJobStatus(null);
            setError("The search connection ended before results were ready. Run the search again to reconnect.");
            return;
          }
          setResultQuery(submittedQuery);
          setResults(res);
          setJobStatus(res.status);
          loadAuxData(job.job_id);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Connection lost");
          setJobStatus(null);
        }
      };
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed");
      setJobStatus(null);
    }
  };

  const handleCompare = async () => {
    if (selectedAdvIds.length < 2) return;
    setError(null);
    setComparing(true);
    try {
      setComparison(await compareCompetitors(selectedAdvIds));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Comparison failed");
    } finally {
      setComparing(false);
    }
  };

  const handleDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDrafting(true);
    try {
      const res = await generateAdDrafts({
        brand_name: brandName,
        industry,
        product_description: productDesc,
        target_audience: targetAudience,
        tone,
      });
      setDraftResult({ drafts: res.drafts, brand: brandName.trim() || "Your brand" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Draft generation failed");
    } finally {
      setDrafting(false);
    }
  };

  const currentTab = TABS.find((item) => item.id === tab)!;

  /* ------------------------------ UI ------------------------------ */

  return (
    <div className="workspace">
      <aside className="workspace-sidebar">
        <div className="brand">
          <span className="brand-mark"><Layers size={21} /></span>
          <span>AdIntel<span className="brand-ai"> AI</span><small>Market intelligence</small></span>
        </div>
        <nav className="workspace-nav" aria-label="Workspace">
          <p className="eyebrow">Workspace</p>
          {TABS.map(({ id, label, icon: Icon }) => (
            <Action key={id} hint={`Open ${label}`} onClick={() => { setError(null); setTab(id); }}
              aria-current={tab === id ? "page" : undefined} className="nav-action">
              <Icon size={18} /><span>{label}</span>{tab === id && <ChevronRight className="nav-arrow" size={15} />}
            </Action>
          ))}
        </nav>
      </aside>

      <header className="workspace-header">
        <div className="breadcrumbs"><Compass size={17} /><span>Workspace</span><ChevronRight size={14} /><strong>{currentTab.label}</strong></div>
        <div className="header-actions">
          <Action className="shortcut-action" aria-label="Jump to ad search"
            aria-keyshortcuts={macKeyboard ? "Meta+K" : "Control+K"}
            hint={macKeyboard ? "Jump to search with Command + K" : "Jump to search with Ctrl + K"}
            onClick={jumpToSearch}>
            <Search size={15} /><span>Jump to search</span><kbd>{macKeyboard ? <Command size={11} /> : "Ctrl"} K</kbd>
          </Action>
          <Action className="icon-action" onClick={() => setDark((value) => !value)}
            hint={dark ? "Switch to light mode" : "Switch to dark mode"}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </Action>
        </div>
      </header>

      <main className="workspace-main">
        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 [.dark_&]:border-red-500/30 bg-red-50 [.dark_&]:bg-red-500/10 px-4 py-3 text-sm text-red-800 [.dark_&]:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="flex-1">{error}</span>
            <Action hint="Dismiss this message" onClick={() => setError(null)} aria-label="Dismiss error">
              <X className="h-4 w-4 text-red-500 hover:text-red-800" />
            </Action>
          </div>
        )}

        {/* ------------------------- Discovery ------------------------- */}
        {tab === "discover" && (
          <div className="view-enter discovery-layout">
            <DiscoveryHero />

            <Card className="search-panel">
              <form onSubmit={handleSearch} className="space-y-4">
                <div className="search-panel-heading">
                  <div className="search-panel-icon"><Search size={20} /></div>
                  <div><h2>Search the ad library</h2><p>Enter a brand, domain, or keyword to get started.</p></div>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      ref={queryInput}
                      aria-label="Brand, domain, or keyword"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Enter domain, brand, or keyword (e.g. astrotalk.com, Skincare)"
                      className={`${inputCls} scroll-mt-20 pl-10`}
                    />
                  </div>
                  <Action hint={searching ? "Search is running" : query.trim() ? "Find ads using the selected filters" : "Enter a search term to continue"} type="submit" disabled={searching || !query.trim()} className={primaryBtn}>
                    {searching ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Searching…
                      </>
                    ) : (
                      <>
                        <Zap className="h-4 w-4" />
                        Search ads
                      </>
                    )}
                  </Action>
                </div>

                <div className="suggestions">
                  <span>Try a search</span>
                  {suggestedQueries.map((item) => (
                    <Action key={item} className="suggestion-action" hint={`Use ${item} as your search term`} onClick={() => { setQuery(item); queryInput.current?.focus(); }}>
                      {item}<ArrowDownRight size={13} />
                    </Action>
                  ))}
                </div>

                <div className="filter-row flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-slate-100 [.dark_&]:border-slate-800 pt-4">
                  <SlidersHorizontal className="filter-icon" size={17} aria-hidden="true" />
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500 [.dark_&]:text-slate-400">Status</span>
                    <Segmented label="Status" value={statusFilter} onChange={setStatusFilter} options={STATUS_OPTIONS} />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500 [.dark_&]:text-slate-400">Format</span>
                    <Segmented label="Format" value={formatFilter} onChange={setFormatFilter} options={FORMAT_OPTIONS} />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500 [.dark_&]:text-slate-400">Country</span>
                    <select
                      aria-label="Country"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="rounded-xl border border-slate-200 [.dark_&]:border-slate-800 bg-white [.dark_&]:bg-slate-900 px-3 py-1.5 text-xs font-medium focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-100 [.dark_&]:focus:ring-indigo-900/60"
                    >
                      <option value="IN">India (IN)</option>
                      <option value="US">United States (US)</option>
                      <option value="GB">United Kingdom (GB)</option>
                      <option value="ALL">All Countries</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500 [.dark_&]:text-slate-400">Source</span>
                    <select
                      aria-label="Source provider"
                      value={providerFilter}
                      onChange={(e) => setProviderFilter(e.target.value)}
                      title="Data Source Provider"
                      className="rounded-xl border border-slate-200 [.dark_&]:border-slate-800 bg-white [.dark_&]:bg-slate-900 px-3 py-1.5 text-xs font-medium focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-100 [.dark_&]:focus:ring-indigo-900/60"
                    >
                      <option value="scrapingdog">Scrapingdog SERP API</option>
                      <option value="playwright">Playwright (Chromium)</option>
                      <option value="puppeteer">Puppeteer (Chromium)</option>
                    </select>
                  </div>
                  {jobStatus && (
                    <span
                      role="status"
                      className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                        jobStatus === "COMPLETED"
                          ? "bg-emerald-50 [.dark_&]:bg-emerald-500/10 text-emerald-700 [.dark_&]:text-emerald-300"
                          : TERMINAL_FAIL.includes(jobStatus)
                          ? "bg-red-50 [.dark_&]:bg-red-500/10 text-red-700 [.dark_&]:text-red-300"
                          : "bg-indigo-50 [.dark_&]:bg-indigo-500/10 text-indigo-700 [.dark_&]:text-indigo-300"
                      }`}
                    >
                      {searching && <Loader2 className="h-3 w-3 animate-spin" />}
                      Job: {jobStatus}
                    </span>
                  )}
                </div>
              </form>
            </Card>

            {/* Loading skeletons */}
            {searching && !results && (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {[0, 1, 2, 3].map((i) => (
                  <AdCardSkeleton key={i} />
                ))}
              </div>
            )}

            {!results && !searching && <DiscoveryStart onPreview={() => setSamplePreview(true)} />}

            {results && (
              <>
                <div className="results-heading" aria-live="polite">
                  <div><h2>Ad results</h2><p>{results.total_ads} {results.total_ads === 1 ? "ad" : "ads"} found for “{resultQuery}”</p></div>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <StatCard
                    label="Advertisements"
                    value={results.total_ads}
                    icon={<Megaphone className="h-5 w-5" />}
                    tint="bg-indigo-50 [.dark_&]:bg-indigo-500/10 text-indigo-600 [.dark_&]:text-indigo-400"
                  />
                  <StatCard
                    label="Advertisers"
                    value={results.total_advertisers}
                    icon={<Layers className="h-5 w-5" />}
                    tint="bg-violet-50 [.dark_&]:bg-violet-500/10 text-violet-600 [.dark_&]:text-violet-400"
                  />
                  <StatCard
                    label="Active observed"
                    value={results.active_observed}
                    icon={<Activity className="h-5 w-5" />}
                    tint="bg-emerald-50 [.dark_&]:bg-emerald-500/10 text-emerald-600 [.dark_&]:text-emerald-400"
                  />
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-amber-200 [.dark_&]:border-amber-500/30 bg-amber-50/80 [.dark_&]:bg-amber-500/10 px-4 py-3 text-xs text-amber-900 [.dark_&]:text-amber-200">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <p>
                    <strong>Data transparency:</strong> private metrics (
                    {results.unavailable_metrics.join(", ")}) are unavailable for competitor ads and
                    are strictly represented as <code className="rounded bg-amber-100 [.dark_&]:bg-amber-500/20 px-1">null</code>.
                  </p>
                </div>

                {results.items.length === 0 ? (
                  <EmptyState
                    icon={<Search className="h-6 w-6" />}
                    title="No ads matched these filters"
                    hint="Try widening status, format or country."
                  />
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {results.items.map((ad) => (
                      <Action
                        key={ad.id}
                        hint={`Preview creative and analysis from ${ad.advertiser.name}`}
                        onClick={() => setSelectedAd(ad)}
                        className="group rounded-2xl border border-slate-200/80 [.dark_&]:border-slate-800 bg-white [.dark_&]:bg-slate-900 p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 [.dark_&]:hover:border-indigo-500 hover:shadow-lg hover:shadow-indigo-100/60 [.dark_&]:hover:shadow-none focus:outline-none focus:ring-4 focus:ring-indigo-100 [.dark_&]:focus:ring-indigo-900/60"
                      >
                        {ad.creative.media_url && <div className="result-media"><CreativeMedia ad={ad} compact /></div>}
                        <div className="mb-2 flex items-start justify-between gap-3">
                          <span className="line-clamp-1 font-bold text-slate-900 [.dark_&]:text-slate-100 group-hover:text-indigo-700 [.dark_&]:group-hover:text-indigo-300">
                            {ad.creative.headline || "Untitled Ad"}
                          </span>
                          <StatusBadge status={ad.delivery.status} />
                        </div>
                        <p className="mb-3 line-clamp-2 text-sm leading-relaxed text-slate-600 [.dark_&]:text-slate-300">
                          {ad.creative.primary_text}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 [.dark_&]:text-slate-400">
                          <span className="font-semibold text-slate-800 [.dark_&]:text-slate-100">{ad.advertiser.name}</span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 [.dark_&]:bg-slate-800 px-2 py-0.5 font-medium capitalize text-slate-600 [.dark_&]:text-slate-300">
                            <FormatIcon format={ad.creative.format} className="h-3 w-3" />
                            {ad.creative.format}
                          </span>
                          {ad.delivery.platforms.length > 0 && (
                            <span className="text-slate-400">{ad.delivery.platforms.join(" · ")}</span>
                          )}
                          {ad.ai_enrichment && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 [.dark_&]:bg-violet-500/10 px-2 py-0.5 font-semibold text-violet-700 [.dark_&]:text-violet-300">
                              <Sparkles className="h-3 w-3" />
                              {ad.ai_enrichment.marketing_angle}
                            </span>
                          )}
                        </div>
                      </Action>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ------------------------- Competitors ------------------------ */}
        {tab === "compare" && (
          <Card className="view-enter p-5 sm:p-6">
            <SectionHeader
              title="Competitor comparison"
              subtitle="Select two or more advertisers to compare their ad activity."
              icon={<BarChart3 className="h-5 w-5" />}
            />

            {advertisers.length === 0 ? (
              <EmptyState
                icon={<BarChart3 className="h-6 w-6" />}
                title="No advertisers yet"
                hint="Run a search in Discovery first so there are advertisers to compare."
              />
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {advertisers.map((adv) => {
                    const checked = selectedAdvIds.includes(adv.id);
                    return (
                      <Action
                        key={adv.id}
                        hint={checked ? `Remove ${adv.name} from this comparison` : `Add ${adv.name} to this comparison`}
                        aria-pressed={checked}
                        onClick={() =>
                          setSelectedAdvIds((prev) =>
                            checked ? prev.filter((x) => x !== adv.id) : [...prev, adv.id]
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-sm transition ${
                          checked
                            ? "border-indigo-600 bg-indigo-50 [.dark_&]:bg-indigo-500/10 font-semibold text-indigo-800 [.dark_&]:text-indigo-300"
                            : "border-slate-200 [.dark_&]:border-slate-800 bg-white [.dark_&]:bg-slate-900 text-slate-700 [.dark_&]:text-slate-200 hover:border-slate-300 [.dark_&]:hover:border-slate-600 hover:bg-slate-50 [.dark_&]:hover:bg-slate-800"
                        }`}
                      >
                        {checked && <Check className="h-3.5 w-3.5" />}
                        {adv.name}
                      </Action>
                    );
                  })}
                </div>

                <div className="mt-4 flex items-center gap-3">
                  <Action
                    hint={selectedAdvIds.length < 2 ? "Select at least two advertisers" : "Compare the selected advertisers"}
                    onClick={handleCompare}
                    disabled={selectedAdvIds.length < 2 || comparing}
                    className={primaryBtn}
                  >
                    {comparing && <Loader2 className="h-4 w-4 animate-spin" />}
                    Compare selected
                  </Action>
                  <span className="text-xs text-slate-500 [.dark_&]:text-slate-400">{selectedAdvIds.length} selected</span>
                </div>
              </>
            )}

            {comparison && (
              <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 [.dark_&]:border-slate-800">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="bg-slate-50 [.dark_&]:bg-slate-800/50 text-xs font-semibold uppercase tracking-wide text-slate-500 [.dark_&]:text-slate-400">
                      <th className="px-4 py-3">Advertiser</th>
                      <th className="px-4 py-3">Total ads</th>
                      <th className="px-4 py-3">Active</th>
                      <th className="px-4 py-3">Activity share</th>
                      <th className="px-4 py-3">Avg longevity</th>
                      <th className="px-4 py-3">Offer freq.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 [.dark_&]:divide-slate-800">
                    {comparison.comparisons.map((c) => {
                      const share = c.metrics.activity_share_pct;
                      return (
                        <tr key={c.advertiser_id} className="transition hover:bg-slate-50/70 [.dark_&]:hover:bg-slate-800/50">
                          <td className="px-4 py-3 font-semibold text-slate-900 [.dark_&]:text-slate-100">{c.name}</td>
                          <td className="px-4 py-3 tabular-nums">{c.metrics.total_ads}</td>
                          <td className="px-4 py-3 tabular-nums">{c.metrics.active_observed}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100 [.dark_&]:bg-slate-800">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500"
                                  style={{ width: `${Math.max(0, Math.min(100, share ?? 0))}%` }}
                                />
                              </div>
                              <span className="text-xs tabular-nums text-slate-600 [.dark_&]:text-slate-300">{share == null ? "N/A" : `${share}%`}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {c.metrics.average_longevity_days != null
                              ? `${c.metrics.average_longevity_days} d`
                              : "N/A"}
                          </td>
                          <td className="px-4 py-3 tabular-nums">{c.metrics.offer_frequency_pct}%</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {comparison.methodology_note && (
                  <p className="border-t border-slate-100 [.dark_&]:border-slate-800 bg-slate-50/60 [.dark_&]:bg-slate-800/40 px-4 py-3 text-xs text-slate-500 [.dark_&]:text-slate-400">
                    {comparison.methodology_note}
                  </p>
                )}
              </div>
            )}
          </Card>
        )}

        {/* ------------------------- Watchlists ------------------------- */}
        {tab === "watchlists" && (
          <Card className="view-enter p-5 sm:p-6">
            <SectionHeader
              title="Competitor watchlists"
              subtitle="Track advertisers automatically and get fresh data on a schedule."
              icon={<Eye className="h-5 w-5" />}
            />

            {advertisers.length === 0 ? (
              <EmptyState
                icon={<Eye className="h-6 w-6" />}
                title="Nothing to watch yet"
                hint="Advertisers appear here after you run a search."
              />
            ) : (
              <div className="flex flex-wrap gap-2">
                {advertisers.map((adv) => (
                  <Action
                    key={adv.id}
                    hint={`Add ${adv.name} to your watchlist`}
                    disabled={pendingWatch.includes(adv.id)}
                    onClick={async () => {
                      setPendingWatch((ids) => [...ids, adv.id]);
                      setError(null);
                      try {
                        await addWatchlist(adv.id);
                        const updated = await fetchWatchlists();
                        setWatchlists(updated.watchlists || []);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Failed to add watchlist");
                      } finally {
                        setPendingWatch((ids) => ids.filter((id) => id !== adv.id));
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 [.dark_&]:border-slate-800 bg-white [.dark_&]:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 [.dark_&]:text-slate-200 transition hover:border-indigo-300 [.dark_&]:hover:border-indigo-500 hover:bg-indigo-50 [.dark_&]:hover:bg-indigo-500/10 hover:text-indigo-700 [.dark_&]:hover:text-indigo-300"
                  >
                    {pendingWatch.includes(adv.id) ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                    Watch {adv.name}
                  </Action>
                ))}
              </div>
            )}

            <div className="mt-6">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 [.dark_&]:text-slate-400">
                Currently watching ({watchlists.length})
              </h3>
              {watchlists.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 [.dark_&]:border-slate-700 px-4 py-6 text-center text-sm text-slate-500 [.dark_&]:text-slate-400">
                  Your watchlist is empty.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 [.dark_&]:divide-slate-800 overflow-hidden rounded-xl border border-slate-200 [.dark_&]:border-slate-800">
                  {watchlists.map((w) => (
                    <li key={w.id} className="flex items-center justify-between bg-white [.dark_&]:bg-slate-900 px-4 py-3">
                      <span className="flex items-center gap-2 text-sm font-semibold text-slate-900 [.dark_&]:text-slate-100">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        {w.advertiser_name}
                      </span>
                      <span className="rounded-full bg-slate-100 [.dark_&]:bg-slate-800 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-600 [.dark_&]:text-slate-300">
                        {w.frequency}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        )}

        {/* ------------------------- AI Drafting ------------------------ */}
        {tab === "drafting" && (
          <div className="view-enter grid grid-cols-1 gap-6 lg:grid-cols-5">
            <Card className="p-5 sm:p-6 lg:col-span-2">
              <SectionHeader
                title="AI ad drafting"
                subtitle="Generate original ad copy from your campaign brief."
                icon={<Sparkles className="h-5 w-5" />}
              />
              <form onSubmit={handleDraft} className="space-y-4">
                <Field label="Brand name">
                  <input
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder="Brand name"
                    className={inputCls}
                  />
                </Field>
                <Field label="Industry">
                  <input
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    placeholder="Industry"
                    className={inputCls}
                  />
                </Field>
                <Field label="Product / offer description">
                  <textarea
                    value={productDesc}
                    onChange={(e) => setProductDesc(e.target.value)}
                    placeholder="Product / offer description"
                    rows={3}
                    className={`${inputCls} resize-none`}
                  />
                </Field>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  <Field label="Target audience">
                    <input
                      value={targetAudience}
                      onChange={(e) => setTargetAudience(e.target.value)}
                      placeholder="Target audience"
                      className={inputCls}
                    />
                  </Field>
                  <Field label="Tone">
                    <input
                      value={tone}
                      onChange={(e) => setTone(e.target.value)}
                      placeholder="Tone"
                      className={inputCls}
                    />
                  </Field>
                </div>
                <Action hint="Generate variants from this campaign brief" type="submit" disabled={drafting} className={`${primaryBtn} w-full`}>
                  {drafting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Generate original drafts
                    </>
                  )}
                </Action>
              </form>
            </Card>

            <div className="space-y-4 lg:col-span-3">
              {drafting && !draftResult && (
                <>
                  <AdCardSkeleton />
                  <AdCardSkeleton />
                </>
              )}
              {!draftResult && !drafting && (
                <EmptyState
                  icon={<Sparkles className="h-6 w-6" />}
                  title="Your drafts will appear here"
                  hint="Fill in the brief and generate a set of ad variants, one per marketing angle."
                />
              )}
              {draftResult?.drafts.map((d, idx) => (
                <Card key={idx} className="p-5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="rounded-full bg-violet-50 [.dark_&]:bg-violet-500/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-violet-700 [.dark_&]:text-violet-300">
                      {d.angle}
                    </span>
                    <div className="flex items-center gap-2">
                      <Action className="secondary-action compact-action" hint="See this draft in a sponsored feed layout" onClick={() => setDraftPreview(d)}><Eye size={15} /> Preview</Action>
                    <CopyButton text={`${d.headline}\n\n${d.primary_text}\n\nCTA: ${d.cta}`} />
                    </div>
                  </div>
                  <div className="text-base font-bold text-slate-900 [.dark_&]:text-slate-100">{d.headline}</div>
                  <p className="my-2 text-sm leading-relaxed text-slate-600 [.dark_&]:text-slate-300">{d.primary_text}</p>
                  <span className="inline-flex items-center rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white">
                    {d.cta}
                  </span>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* ------------------------ Live analytics ---------------------- */}
        {tab === "telemetry" &&
          (telemetry ? (
            <LiveAnalytics
              telemetry={telemetry}
              onRefresh={() => refreshAnalytics(results?.job_id)}
              refreshing={analyticsStatus === "loading"}
              refreshFailed={analyticsStatus === "failed"}
              activeQuery={results ? resultQuery : undefined}
            />
          ) : (
            <div className="view-enter space-y-4">
              <EmptyState
                icon={analyticsStatus === "loading" ? <Loader2 className="h-6 w-6 animate-spin" /> : <Activity className="h-6 w-6" />}
                title={analyticsStatus === "loading" ? "Loading live analytics…" : "Live analytics could not be loaded"}
              />
              {analyticsStatus === "failed" && (
                <Action className="secondary-action" hint="Try loading analytics again" onClick={() => refreshAnalytics(results?.job_id)}>Retry analytics</Action>
              )}
            </div>
          ))}
      </main>

      {samplePreview && (
        <PreviewDialog title="Sample ad" eyebrow="Illustrative preview" onClose={() => setSamplePreview(false)}>
          <DraftPreview brand="Northline Coffee" headline="Your morning, freshly roasted"
            copy="Find a roast for the way you brew. Explore rotating small-batch coffees, delivered to your door."
            cta="Explore roasts" />
        </PreviewDialog>
      )}
      {draftPreview && (
        <PreviewDialog title="Draft preview" eyebrow={draftPreview.angle} onClose={() => setDraftPreview(null)}>
          <DraftPreview brand={draftResult?.brand ?? "Your brand"} headline={draftPreview.headline} copy={draftPreview.primary_text} cta={draftPreview.cta} />
        </PreviewDialog>
      )}
      {selectedAd && (
        <PreviewDialog title={selectedAd.advertiser.name} eyebrow="Creative & analysis" onClose={() => setSelectedAd(null)}>
            <div className="space-y-5">
              <CreativeMedia key={selectedAd.id} ad={selectedAd} />
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <StatusBadge status={selectedAd.delivery.status} />
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 [.dark_&]:bg-slate-800 px-2 py-0.5 text-xs font-medium capitalize text-slate-600 [.dark_&]:text-slate-300">
                    <FormatIcon format={selectedAd.creative.format} className="h-3 w-3" />
                    {selectedAd.creative.format}
                  </span>
                </div>
                {selectedAd.creative.headline && (
                  <div className="font-bold text-slate-900 [.dark_&]:text-slate-100">{selectedAd.creative.headline}</div>
                )}
                <p className="mt-1 text-sm leading-relaxed text-slate-700 [.dark_&]:text-slate-200">
                  {selectedAd.creative.primary_text}
                </p>
                {selectedAd.creative.cta && (
                  <span className="mt-2 inline-block rounded-lg bg-slate-900 px-3 py-1 text-xs font-semibold text-white [.dark_&]:bg-slate-100 [.dark_&]:text-slate-900">
                    {selectedAd.creative.cta}
                  </span>
                )}
              </div>

              <dl className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 [.dark_&]:bg-slate-800/50 p-4 text-xs">
                <div>
                  <dt className="font-semibold text-slate-500 [.dark_&]:text-slate-400">Platforms</dt>
                  <dd className="mt-0.5 text-slate-800 [.dark_&]:text-slate-100">
                    {selectedAd.delivery.platforms.join(", ") || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-500 [.dark_&]:text-slate-400">Started</dt>
                  <dd className="mt-0.5 text-slate-800 [.dark_&]:text-slate-100">{selectedAd.delivery.started_at ?? "—"}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-500 [.dark_&]:text-slate-400">Source</dt>
                  <dd className="mt-0.5 text-slate-800 [.dark_&]:text-slate-100">{selectedAd.source}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-500 [.dark_&]:text-slate-400">Coverage</dt>
                  <dd className="mt-0.5 text-slate-800 [.dark_&]:text-slate-100">{selectedAd.provenance.coverage}</dd>
                </div>
              </dl>

              {selectedAd.ai_enrichment ? (
                <div>
                  <div className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900 [.dark_&]:text-slate-100">
                    <Sparkles className="h-4 w-4 text-violet-600 [.dark_&]:text-violet-400" />
                    AI enrichment
                    <code className="ml-auto rounded bg-violet-50 [.dark_&]:bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 [.dark_&]:text-violet-300">
                      {selectedAd.ai_enrichment.assessment_type}
                    </code>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      ["Angle", selectedAd.ai_enrichment.marketing_angle],
                      ["Funnel", selectedAd.ai_enrichment.funnel_stage],
                      ["Appeal", selectedAd.ai_enrichment.emotional_appeal],
                      ["Offer", selectedAd.ai_enrichment.offer || "None detected"],
                      ["Hook", selectedAd.ai_enrichment.creative_hook || "—"],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded-xl border border-slate-200 [.dark_&]:border-slate-800 p-3">
                        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                          {k}
                        </div>
                        <div className="mt-0.5 text-sm font-medium text-slate-900 [.dark_&]:text-slate-100">{v}</div>
                      </div>
                    ))}
                  </div>

                  {selectedAd.ai_enrichment.evidence?.length > 0 && (
                    <div className="mt-4">
                      <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500 [.dark_&]:text-slate-400">
                        Evidence
                      </div>
                      <ul className="space-y-2">
                        {selectedAd.ai_enrichment.evidence.map((ev, i) => (
                          <li
                            key={i}
                            className="rounded-lg border-l-4 border-violet-300 [.dark_&]:border-violet-700 bg-violet-50/60 [.dark_&]:bg-violet-500/10 px-3 py-2 text-xs text-slate-700 [.dark_&]:text-slate-200"
                          >
                            <span className="font-semibold text-violet-700 [.dark_&]:text-violet-300">{ev.field}: </span>
                            {ev.excerpt}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-slate-300 [.dark_&]:border-slate-700 px-4 py-6 text-center text-sm text-slate-500 [.dark_&]:text-slate-400">
                  No AI enrichment available for this ad yet.
                </p>
              )}
            </div>
        </PreviewDialog>
      )}
    </div>
  );
}
