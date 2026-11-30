from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.database import Advertiser


async def resolve_advertiser(
    session: AsyncSession,
    name: str,
    page_id: str | None = None,
    industry: str | None = None,
) -> Advertiser:
    if page_id:
        stmt = select(Advertiser).where(Advertiser.page_id == page_id)
        res = await session.execute(stmt)
        adv = res.scalar_one_or_none()
        if adv:
            if industry and not adv.industry:
                adv.industry = industry
            return adv

    stmt = select(Advertiser).where(Advertiser.name == name)
    res = await session.execute(stmt)
    adv = res.scalar_one_or_none()
    if adv:
        if page_id and not adv.page_id:
            adv.page_id = page_id
        if industry and not adv.industry:
            adv.industry = industry
        return adv

    adv = Advertiser(name=name, page_id=page_id, industry=industry)
    session.add(adv)
    await session.flush()
    return adv
