import { useState } from "react";
import { Action } from "./Controls";
import { RefreshCw, TrendingUp, PieChart, Target, Megaphone } from "lucide-react";

export interface TelemetryData {
  live_analytics: {
    total_ads: number;
    active_ads: number;
    total_advertisers: number;
    format_distribution: Record<string, number>;
    platform_distribution?: Record<string, number>;
    funnel_distribution?: Record<string, number>;
    top_ctas?: Record<string, number>;
    emotional_appeals?: Record<string, number>;
    top_marketing_angles: Record<string, number>;
  };
  infrastructure_telemetry: {
    data_completeness_pct: number;
    drafts_generated: number;
  };
}

interface Props {
  telemetry: TelemetryData;
  onRefresh: () => void;
  activeQuery?: string;
  refreshing: boolean;
  refreshFailed: boolean;
}

const FORMAT_COLORS: Record<string, string> = {
  video: "#1d4ed8",
  image: "#0ea5e9",
  carousel: "#8b5cf6",
  other: "#94a3b8",
};

const PLATFORM_LABELS: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  google_serp: "Google Search (SERP)",
  audience_network: "Audience Network",
};

const FUNNEL_COLORS: Record<string, string> = {
  awareness: "bg-sky-500",
  consideration: "bg-blue-600",
  conversion: "bg-emerald-600",
};

export default function LiveAnalytics({ telemetry, onRefresh, activeQuery, refreshing, refreshFailed }: Props) {
  const [hoveredFormat, setHoveredFormat] = useState<string | null>(null);
  const [selectedFormat, setSelectedFormat] = useState<string | null>(null);
  const { live_analytics: live, infrastructure_telemetry: infra } = telemetry;

  const activePct =
    live.total_ads > 0 ? Math.round((live.active_ads / live.total_ads) * 100) : 0;

  const formatEntries = Object.entries(live.format_distribution).filter(([, v]) => v > 0);
  const formatTotal = formatEntries.reduce((acc, [, v]) => acc + v, 0);

  let cumulativePct = 0;
  const donutSegments = formatEntries.map(([fmt, count]) => {
    const pct = formatTotal > 0 ? (count / formatTotal) * 100 : 0;
    const startPct = cumulativePct;
    cumulativePct += pct;
    return {
      fmt,
      count,
      pct: Math.round(pct),
      color: FORMAT_COLORS[fmt] || "#64748b",
      strokeDasharray: `${pct} ${100 - pct}`,
      strokeDashoffset: 25 - startPct,
    };
  });

  const activeFormat = donutSegments.find((segment) => segment.fmt === (hoveredFormat ?? selectedFormat));

  const platformEntries = Object.entries(live.platform_distribution || {});
  const maxPlatformCount = Math.max(1, ...platformEntries.map(([, c]) => c));

  const funnelEntries = Object.entries(live.funnel_distribution || {});
  const funnelTotal = funnelEntries.reduce((acc, [, c]) => acc + c, 0);

  const angleEntries = Object.entries(live.top_marketing_angles);
  const maxAngleCount = Math.max(1, ...angleEntries.map(([, c]) => c));

  const ctaEntries = Object.entries(live.top_ctas || {});
  const appealEntries = Object.entries(live.emotional_appeals || {});

  return (
    <div className="analytics-view view-enter space-y-6">
      {/* Analytical Window Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-blue-700" />
            <h2 className="text-lg font-bold text-slate-900">
              Market &amp; Competitor Analytics Window
            </h2>
            {activeQuery && (
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                Search: {activeQuery}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Understand what formats, channels, funnel stages, and offers are driving your market.
          </p>
        </div>
        <Action
          hint="Refresh the latest analytics from the server"
          onClick={onRefresh}
          disabled={refreshing}
          className="flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? "Refreshing…" : "Refresh analytics"}
        </Action>
      </div>

      {refreshFailed && <p role="status" className="text-sm text-rose-600 [.dark_&]:text-rose-300">Refresh failed. Showing the last loaded analytics.</p>}

      {/* KPI Summary Row */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Ads Analysed</div>
          <div className="mt-1 text-2xl font-extrabold text-blue-900">
            {live.total_ads}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Across {live.total_advertisers} competing brands
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Currently Running</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-emerald-700">
              {live.active_ads}
            </span>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
              {activePct}% active
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">Live observed campaigns</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Ad Copy Completeness</div>
          <div className="mt-1 text-2xl font-extrabold text-blue-900">
            {infra.data_completeness_pct}%
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Ads with full messaging captured
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">AI Campaign Drafts</div>
          <div className="mt-1 text-2xl font-extrabold text-violet-700">
            {infra.drafts_generated}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Ready-to-test original concepts
          </div>
        </div>
      </div>

      {/* Row 1: Creative Format Pie/Donut Chart + Channel Reach Bar Graph */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Creative Format Mix
              </h3>
              <p className="text-xs text-slate-500">
                Share of Video, Image, and Carousel ads in the market
              </p>
            </div>
            <PieChart className="h-4 w-4 text-slate-400" />
          </div>

          {formatTotal === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Run a search in Discovery to see creative format distribution.
            </div>
          ) : (
            <div className="flex flex-col items-center gap-6 sm:flex-row">
              <div className="relative h-40 w-40 shrink-0">
                <svg viewBox="0 0 42 42" className="h-full w-full -rotate-90">
                  <circle
                    cx="21"
                    cy="21"
                    r="15.915"
                    fill="transparent"
                    stroke="var(--soft)"
                    strokeWidth="6"
                  />
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.fmt}
                      cx="21"
                      cy="21"
                      r="15.915"
                      fill="transparent"
                      stroke={seg.color}
                      strokeWidth={activeFormat?.fmt === seg.fmt ? "7.2" : "6"}
                      strokeDasharray={seg.strokeDasharray}
                      strokeDashoffset={seg.strokeDashoffset}
                      className="cursor-pointer transition-all duration-200"
                      onMouseEnter={() => setHoveredFormat(seg.fmt)}
                      onMouseLeave={() => setHoveredFormat(null)}
                    />
                  ))}
                </svg>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-xl font-extrabold text-slate-900">
                    {activeFormat ? `${activeFormat.pct}%` : formatTotal}
                  </span>
                  <span className="text-[10px] font-medium uppercase text-slate-500">
                    {activeFormat?.fmt || "Total Ads"}
                  </span>
                </div>
              </div>

              <div className="w-full space-y-2.5">
                {donutSegments.map((seg) => (
                  <Action
                    key={seg.fmt}
                    hint={`${seg.fmt}: ${seg.count} ads, ${seg.pct}% of results. Select to highlight.`}
                    aria-pressed={selectedFormat === seg.fmt}
                    onClick={() => setSelectedFormat((current) => current === seg.fmt ? null : seg.fmt)}
                    onMouseEnter={() => setHoveredFormat(seg.fmt)}
                    onMouseLeave={() => setHoveredFormat(null)}
                    className="chart-legend-action flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-sm"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="font-medium capitalize text-slate-700">
                        {seg.fmt}
                      </span>
                    </div>
                    <div className="font-semibold text-slate-900">
                      {seg.count} <span className="text-slate-400">({seg.pct}%)</span>
                    </div>
                  </Action>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Where Competitors Advertise (Channel Reach) */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Where Competitors Advertise
              </h3>
              <p className="text-xs text-slate-500">
                Channel &amp; placement breakdown across observed ads
              </p>
            </div>
            <Megaphone className="h-4 w-4 text-slate-400" />
          </div>

          {platformEntries.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No placement data yet. Search a domain or brand to populate channels.
            </div>
          ) : (
            <div className="space-y-3.5">
              {platformEntries.map(([platform, count]) => {
                const widthPct = Math.round((count / maxPlatformCount) * 100);
                return (
                  <div key={platform} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        {PLATFORM_LABELS[platform] || platform}
                      </span>
                      <span className="font-bold text-slate-900">{count} ads</span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Marketing Angles + Funnel Stage & Top CTAs */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Dominant Marketing Strategies
              </h3>
              <p className="text-xs text-slate-500">
                Top messaging angles competitors use to win customers
              </p>
            </div>
            <Target className="h-4 w-4 text-slate-400" />
          </div>

          {angleEntries.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Run a search to analyse competitor messaging angles.
            </div>
          ) : (
            <div className="space-y-3">
              {angleEntries.map(([angle, count]) => {
                const widthPct = Math.round((count / maxAngleCount) * 100);
                return (
                  <div key={angle} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-700">{angle}</span>
                      <span className="font-semibold text-blue-800">{count} ads</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-sky-500 transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Funnel Focus & Top Calls-to-Action */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Campaign Funnel Focus
            </h3>
            <p className="mb-3 text-xs text-slate-500">
              Are competitors pushing direct sales or warming up audiences?
            </p>
            {funnelTotal === 0 ? (
              <div className="text-xs text-slate-400">No funnel data yet.</div>
            ) : (
              <div className="space-y-2">
                <div className="flex h-5 w-full overflow-hidden rounded-full bg-slate-100">
                  {funnelEntries.map(([stage, count]) => {
                    const pct = Math.round((count / funnelTotal) * 100);
                    return (
                      <div
                        key={stage}
                        className={`${FUNNEL_COLORS[stage] || "bg-slate-500"} flex items-center justify-center text-[10px] font-bold text-white`}
                        style={{ width: `${pct}%` }}
                        title={`${stage}: ${pct}%`}
                      >
                        {pct >= 15 ? `${pct}%` : ""}
                      </div>
                    );
                  })}
                </div>
                <div className="flex flex-wrap gap-3 text-xs">
                  {funnelEntries.map(([stage, count]) => (
                    <span key={stage} className="capitalize text-slate-600">
                      <strong className="text-slate-900">{stage}:</strong> {count} ads
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-sm font-bold text-slate-900">
              Most Used Calls-to-Action &amp; Emotional Hooks
            </h3>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {ctaEntries.map(([cta, count]) => (
                <span
                  key={cta}
                  className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800"
                >
                  {cta} · {count}
                </span>
              ))}
              {appealEntries.map(([appeal, count]) => (
                <span
                  key={appeal}
                  className="rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-medium text-violet-800"
                >
                  {appeal} · {count}
                </span>
              ))}
              {ctaEntries.length === 0 && appealEntries.length === 0 && (
                <span className="text-xs text-slate-400">
                  Run a search to see top CTAs and emotional hooks.
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
