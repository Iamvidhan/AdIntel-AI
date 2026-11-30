import { chromium, type Browser, type BrowserContext } from "playwright";

export interface CollectQuery {
  query: string;
  country?: string;
  status?: string;
  limit?: number;
}

export interface CollectedAd {
  source_ad_id: string;
  advertiser_name: string;
  page_id?: string | null;
  primary_text?: string | null;
  headline?: string | null;
  format: string;
  media_url?: string | null;
  cta?: string | null;
  status: string;
  started_at?: string | null;
  ended_at?: string | null;
  platforms: string[];
  country: string;
  raw_payload: Record<string, unknown>;
}

export interface CollectResult {
  restricted: boolean;
  reason?: string;
  items: CollectedAd[];
}

/**
 * Extracts a clean search keyword from a domain or URL (e.g. "https://www.astrotalk.com/app" -> "astrotalk.com").
 */
export function normalizeDomainOrQuery(raw: string): string {
  const trimmed = raw.trim();
  try {
    if (trimmed.includes("://")) {
      const u = new URL(trimmed);
      return u.hostname.replace(/^www\./i, "");
    }
  } catch {
    // Not a full URL, continue
  }
  return trimmed.replace(/^www\./i, "").split("/")[0].trim();
}

export async function collectMetaAdLibrary(query: CollectQuery): Promise<CollectResult> {
  const country = (query.country || "IN").toUpperCase();
  const activeStatus = query.status === "inactive" ? "inactive" : query.status === "all" ? "all" : "active";
  const limit = Math.min(query.limit || 25, 100);
  const searchTerm = normalizeDomainOrQuery(query.query);

  const targetUrl =
    `https://www.facebook.com/ads/library/?active_status=${activeStatus}` +
    `&ad_type=all&country=${country === "ALL" ? "ALL" : country}` +
    `&q=${encodeURIComponent(searchTerm)}&search_type=keyword_unordered`;

  let browser: Browser | null = null;
  let context: BrowserContext | null = null;

  try {
    browser = await chromium.launch({ headless: true });
    context = await browser.newContext({
      viewport: { width: 1366, height: 900 },
      locale: "en-US",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(25000);

    await page.goto(targetUrl, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(3500);

    // Check for login wall, CAPTCHA, or access restriction — never bypass!
    const bodyText = (await page.locator("body").innerText().catch(() => "")) || "";
    const lowerText = bodyText.toLowerCase();
    if (
      lowerText.includes("log in to facebook") && !lowerText.includes("ad library") ||
      lowerText.includes("security check") ||
      lowerText.includes("captcha") ||
      lowerText.includes("you must log in") ||
      lowerText.includes("temporarily blocked")
    ) {
      return {
        restricted: true,
        reason: "Meta Ad Library presented an authentication or anti-bot gate. Collection stopped.",
        items: [],
      };
    }

    // Scroll gently to load initial active ad cards
    for (let i = 0; i < 3; i++) {
      await page.mouse.wheel(0, 1400);
      await page.waitForTimeout(1200);
    }

    // Extract rendered ad cards from the public Ad Library DOM
    const extracted = await page.evaluate((maxItems: number) => {
      const results: Array<{
        source_ad_id: string;
        advertiser_name: string;
        primary_text: string | null;
        headline: string | null;
        format: string;
        media_url: string | null;
        cta: string | null;
        status: string;
        started_at: string | null;
        platforms: string[];
      }> = [];

      const textBlocks = Array.from(document.querySelectorAll("div")).filter((el) => {
        const t = el.innerText || "";
        return t.includes("Library ID:") && t.length > 40 && t.length < 4000;
      });

      const seenIds = new Set<string>();
      for (const block of textBlocks) {
        if (results.length >= maxItems) break;
        const text = block.innerText || "";
        const idMatch = text.match(/Library ID:\s*(\d+)/i);
        if (!idMatch) continue;
        const libId = idMatch[1];
        if (seenIds.has(libId)) continue;
        seenIds.add(libId);

        const startedMatch = text.match(/Started running on\s+([A-Za-z0-9,\s]+)/i);
        const isActive = /\bActive\b/i.test(text);
        const lines = text
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean);

        const advertiserName =
          lines.find(
            (l) =>
              !l.startsWith("Library ID") &&
              !l.startsWith("Started running") &&
              !l.startsWith("Active") &&
              !l.startsWith("Inactive") &&
              !l.startsWith("Sponsored") &&
              l.length > 1 &&
              l.length < 80
          ) || "Unknown Advertiser";

        const hasVideo = block.querySelectorAll("video").length > 0;
        const img = block.querySelector("img");
        const video = block.querySelector("video");
        const mediaUrl = video?.getAttribute("src") || img?.getAttribute("src") || null;

        const bodyLines = lines.filter(
          (l) =>
            l !== advertiserName &&
            !l.startsWith("Library ID") &&
            !l.startsWith("Started running") &&
            l !== "Active" &&
            l !== "Inactive" &&
            l !== "Sponsored" &&
            l !== "See ad details"
        );

        results.push({
          source_ad_id: libId,
          advertiser_name: advertiserName,
          primary_text: bodyLines.slice(0, 3).join(" ").slice(0, 600) || null,
          headline: bodyLines[0]?.slice(0, 120) || null,
          format: hasVideo ? "video" : img ? "image" : "other",
          media_url: mediaUrl,
          cta: null,
          status: isActive ? "active" : "inactive",
          started_at: startedMatch ? startedMatch[1].trim() : null,
          platforms: ["facebook", "instagram"],
        });
      }
      return results;
    }, limit);

    return {
      restricted: false,
      items: extracted.map((item) => ({
        ...item,
        ended_at: null,
        country,
        raw_payload: { ...item, targetUrl },
      })),
    };
  } finally {
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
  }
}
