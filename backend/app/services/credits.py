import math
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import CreditAccount, CreditTransaction, PlanConfig, Subscription


def calculate_export_credits(duration_seconds: float, resolution: str, fmt: str) -> int:
    """Previewing & editing are free. Subtitle downloads are free. MP4 exports cost 1 credit per 60s (min 1)."""
    if fmt in ("srt", "vtt"):
        return 0
    base = max(1, math.ceil(max(1.0, duration_seconds) / 60.0))
    if resolution == "4k":
        return base * 2
    return base


async def get_user_plan(db: AsyncSession, user_id: str) -> PlanConfig:
    res = await db.execute(
        select(Subscription)
        .where(Subscription.user_id == user_id, Subscription.status == "active")
        .order_by(Subscription.updated_at.desc())
    )
    sub = res.scalars().first()
    plan_code = sub.plan_code if sub else "free"
    plan = await db.get(PlanConfig, plan_code)
    if not plan:
        plan = await db.get(PlanConfig, "free")
    if not plan:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Plan configuration missing")
    return plan


async def ensure_credit_account(db: AsyncSession, user_id: str) -> CreditAccount:
    res = await db.execute(select(CreditAccount).where(CreditAccount.user_id == user_id))
    acct = res.scalar_one_or_none()
    if not acct:
        acct = CreditAccount(user_id=user_id, available_credits=3, used_credits=0, lifetime_granted=3)
        db.add(acct)
        await db.flush()
    return acct


async def assert_export_allowed(
    db: AsyncSession,
    user_id: str,
    duration_seconds: float,
    resolution: str,
    fmt: str,
) -> int:
    plan = await get_user_plan(db, user_id)
    if fmt == "mp4":
        if duration_seconds > plan.max_duration_seconds:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Video duration ({int(duration_seconds)}s) exceeds {plan.name} plan limit ({plan.max_duration_seconds}s). Upgrade your plan.",
            )
        if resolution == "4k" and not plan.allow_4k:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"4K export is not enabled on the {plan.name} plan.",
            )
        if resolution == "1080p" and plan.max_resolution == "720p":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"1080p export requires Creator plan or higher (current plan: {plan.name}).",
            )

    needed = calculate_export_credits(duration_seconds, resolution, fmt)
    if needed > 0:
        acct = await ensure_credit_account(db, user_id)
        if acct.available_credits < needed:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail=f"Insufficient credits: need {needed}, have {acct.available_credits}.",
            )
    return needed


async def apply_credit_delta(
    db: AsyncSession,
    *,
    user_id: str,
    delta: int,
    tx_type: str,
    idempotency_key: str,
    description: str,
    export_id: Optional[str] = None,
    metadata: Optional[dict] = None,
) -> CreditTransaction:
    existing = await db.execute(
        select(CreditTransaction).where(CreditTransaction.idempotency_key == idempotency_key)
    )
    found = existing.scalar_one_or_none()
    if found:
        return found

    acct = await ensure_credit_account(db, user_id)
    new_balance = acct.available_credits + delta
    if new_balance < 0:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail="Insufficient credits for deduction",
        )

    acct.available_credits = new_balance
    if delta < 0:
        acct.used_credits += abs(delta)
    elif tx_type in ("signup_grant", "subscription_grant", "admin_adjustment"):
        acct.lifetime_granted += delta

    tx = CreditTransaction(
        user_id=user_id,
        credit_account_id=acct.id,
        export_id=export_id,
        delta=delta,
        balance_after=new_balance,
        tx_type=tx_type,
        idempotency_key=idempotency_key,
        description=description,
        meta=metadata or {},
    )
    db.add(tx)
    await db.flush()
    return tx
