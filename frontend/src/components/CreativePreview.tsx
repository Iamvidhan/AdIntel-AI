import { useState } from "react";
import { ImageOff, Monitor, Smartphone, Sparkles } from "lucide-react";
import type { NormalisedAd } from "../types/ad";
import { Action } from "./Controls";

export function CreativeMedia({ ad, compact = false }: { ad: NormalisedAd; compact?: boolean }) {
  const [failed, setFailed] = useState(false);
  const url = ad.creative.media_url;
  const video = ad.creative.format.toLowerCase() === "video" || /\.(mp4|webm|ogv)([?#]|$)/i.test(url ?? "");

  if (url?.startsWith("https://www.youtube.com/embed/")) {
    return (
      <iframe
        className="creative-media"
        style={{ width: "100%", aspectRatio: "16 / 9", border: 0 }}
        src={url}
        title={ad.creative.headline ?? `Video ad by ${ad.advertiser.name}`}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
        allow="encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
      />
    );
  }

  if (url?.startsWith("https://adstransparency.google.com/")) {
    return (
      <a className="media-placeholder" href={url} target="_blank" rel="noopener noreferrer">
        View ad on Google ↗
      </a>
    );
  }

  if (!url || failed) {
    return <div className="media-placeholder"><ImageOff size={19} /> Creative media unavailable</div>;
  }
  if (video) {
    return <video className="creative-media" aria-label={`Video creative by ${ad.advertiser.name}`} src={url} controls={!compact} muted={compact} playsInline preload="metadata" onError={() => setFailed(true)} />;
  }
  return <img className="creative-media" src={url} alt={`Creative by ${ad.advertiser.name}`} loading="lazy" onError={() => setFailed(true)} />;
}

export function DraftPreview({ brand, headline, copy, cta }: { brand: string; headline: string; copy: string; cta: string }) {
  const [mobile, setMobile] = useState(true);
  return (
    <div className="draft-preview">
      <div className="preview-device-controls" aria-label="Preview width">
        <Action hint="Preview a narrow mobile feed" aria-label="Mobile preview" aria-pressed={mobile} className="icon-action" onClick={() => setMobile(true)}><Smartphone size={17} /></Action>
        <Action hint="Preview a wider desktop feed" aria-label="Desktop preview" aria-pressed={!mobile} className="icon-action" onClick={() => setMobile(false)}><Monitor size={17} /></Action>
      </div>
      <article className={`feed-ad ${mobile ? "feed-ad-mobile" : ""}`}>
        <header><span className="feed-avatar">{brand.slice(0, 1).toUpperCase()}</span><div><strong>{brand}</strong><small>Sponsored</small></div></header>
        <p>{copy}</p>
        <div className="feed-placeholder"><Sparkles size={25} /><span>Creative placeholder</span></div>
        <footer><strong>{headline}</strong>{cta && <span>{cta}</span>}</footer>
      </article>
    </div>
  );
}