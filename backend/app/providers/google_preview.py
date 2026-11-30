"""Best-effort title and media lookup for Google Ads Transparency previews.

Google's preview format is undocumented and may change. On any failure the ad
keeps its "View ad on Google" link.
"""
from __future__ import annotations

import logging
import re
from urllib.parse import urlsplit

import httpx

logger = logging.getLogger(__name__)

PREVIEW_HOST = "displayads-formats.googleusercontent.com"

VIDEO_ID_PATTERNS = [
    re.compile(p)
    for p in (
        r"""(?:yt_video_id|video_videoId|video_id)['"]?\s*[:=]\s*['"]([\w-]{11})['"]""",
        r"ytimg\.com/vi(?:_webp)?/([\w-]{11})/",
        r"youtube(?:-nocookie)?\.com/(?:embed/|watch\?v=)([\w-]{11})(?![\w-])",
    )
]
IMAGE_PATTERN = re.compile(r"https://tpc\.googlesyndication\.com/archive/simgad/\d+")


def _unescape(text: str) -> str:
    """Decode the JavaScript string escapes (possibly nested) in a preview file."""
    for _ in range(2):
        text = re.sub(
            r"\\+(?:x([0-9a-fA-F]{2})|u([0-9a-fA-F]{4}))",
            lambda m: chr(int(m.group(1) or m.group(2), 16)),
            text,
        )
        text = text.replace("\\/", "/").replace("\\'", "'").replace('\\"', '"')
    return text


def find_video_id(preview: str) -> str | None:
    text = _unescape(preview)
    for pattern in VIDEO_ID_PATTERNS:
        match = pattern.search(text)
        if match:
            return match.group(1)
    return None


async def resolve_preview(client: httpx.AsyncClient, link: str | None, fmt: str) -> dict:
    """Return any of {"media_url", "headline"} that can be found for one ad."""
    parts = urlsplit(link or "")
    # Only fetch Google's preview host; never follow an arbitrary URL.
    if parts.scheme != "https" or parts.netloc != PREVIEW_HOST:
        return {}
    try:
        # Keep the link unchanged: removing uiFeatures can stop Google rendering it.
        resp = await client.get(link)
        resp.raise_for_status()
    except httpx.HTTPError as exc:
        logger.warning("Ad preview fetch failed: %s", type(exc).__name__)
        return {}

    if fmt == "image":
        match = IMAGE_PATTERN.search(_unescape(resp.text))
        return {"media_url": match.group(0)} if match else {}
    if fmt != "video":
        return {}

    video_id = find_video_id(resp.text)
    if not video_id:
        logger.warning("No YouTube video ID found in an ad preview")
        return {}
    result = {"media_url": f"https://www.youtube.com/embed/{video_id}"}
    try:
        meta = await client.get(
            "https://www.youtube.com/oembed",
            params={"url": f"https://www.youtube.com/watch?v={video_id}", "format": "json"},
        )
        meta.raise_for_status()
        if meta.json().get("title"):
            result["headline"] = meta.json()["title"]
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("YouTube title lookup failed: %s", type(exc).__name__)
    return result