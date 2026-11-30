from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.database import Advertisement


async def find_existing_ad(
    session: AsyncSession, source: str, source_ad_id: str, content_hash: str
) -> Advertisement | None:
    stmt = select(Advertisement).where(
        Advertisement.source == source,
        Advertisement.source_ad_id == source_ad_id,
    )
    res = await session.execute(stmt)
    existing = res.scalar_one_or_none()
    if existing:
        return existing

    # Scrapingdog creative IDs are unique, and these ads have no text, so a
    # content hash would wrongly merge all video ads from one advertiser.
    if source == "scrapingdog":
        return None

    # Fallback check by content hash within the same source
    stmt_hash = select(Advertisement).where(
        Advertisement.source == source,
        Advertisement.content_hash == content_hash,
    )
    res_hash = await session.execute(stmt_hash)
    return res_hash.scalar_one_or_none()
