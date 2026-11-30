from __future__ import annotations

import hashlib
import re

from app.contracts.schemas import RawAdvertisement


def clean_text(text: str | None) -> str | None:
    if not text:
        return None
    cleaned = re.sub(r"\s+", " ", text).strip()
    return cleaned or None


def compute_content_hash(raw: RawAdvertisement) -> str:
    parts = [
        (raw.advertiser_name or "").strip().lower(),
        (clean_text(raw.headline) or "").lower(),
        (clean_text(raw.primary_text) or "").lower(),
        (raw.format or "other").lower(),
    ]
    digest = hashlib.sha256("|".join(parts).encode("utf-8")).hexdigest()
    return digest


def detect_language(text: str | None) -> str | None:
    if not text:
        return None
    # Devanagari Unicode block detection for Hindi
    if any("\u0900" <= ch <= "\u097f" for ch in text):
        return "hi"
    return "en"


def normalise_raw_ad(raw: RawAdvertisement) -> dict:
    primary_text = clean_text(raw.primary_text)
    headline = clean_text(raw.headline)
    lang = raw.language or detect_language(primary_text or headline)
    fmt = raw.format.lower() if raw.format else "other"
    if fmt not in {"video", "image", "carousel", "other"}:
        fmt = "other"

    return {
        "source": raw.source,
        "source_ad_id": raw.source_ad_id,
        "advertiser_name": raw.advertiser_name.strip(),
        "page_id": raw.page_id,
        "industry": raw.industry,
        "primary_text": primary_text,
        "headline": headline,
        "format": fmt,
        "media_url": raw.media_url,
        "cta": clean_text(raw.cta),
        "status": raw.status.lower() if raw.status else "unknown",
        "started_at": raw.started_at,
        "ended_at": raw.ended_at,
        "platforms": [p.lower() for p in raw.platforms],
        "country": raw.country.upper(),
        "language": lang,
        "content_hash": compute_content_hash(raw),
    }
