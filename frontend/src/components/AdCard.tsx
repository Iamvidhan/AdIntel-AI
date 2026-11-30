import { Bookmark } from "lucide-react";
import type { NormalisedAd } from "../types/ad";
import { Action } from "./Controls";
import { CreativeMedia } from "./CreativePreview";

export function AdCard({ ad, watched, pending, onWatch, onOpen }: {
  ad: NormalisedAd; watched: boolean; pending: boolean; onWatch: () => void; onOpen: () => void;
}) {
  const headline = ad.creative.headline || ad.advertiser.name;
  const watchLabel = watched ? "Watching" : pending ? "Saving…" : "Watch advertiser";
  return <article className="library-card result-card">
    <div className="result-media"><CreativeMedia ad={ad} compact /></div>
    <div className="card-copy">
      <small>{ad.advertiser.name} · {ad.delivery.status}</small>
      <h3><Action hint="Open creative and delivery details" onClick={onOpen}>{headline}</Action></h3>
      <p className="line-clamp-2">{ad.creative.primary_text}</p>
      <small>{[ad.creative.format, ...ad.delivery.platforms, ad.ai_enrichment?.marketing_angle].filter(Boolean).join(" · ")}</small>
      {ad.advertiser.id && <Action className="watch-action" disabled={pending || watched} hint={watchLabel} onClick={onWatch}><Bookmark size={14}/>{watchLabel}</Action>}
    </div>
  </article>;
}
