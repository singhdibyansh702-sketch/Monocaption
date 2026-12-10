import hashlib
import hmac
import json
from datetime import datetime, timedelta, timezone
from typing import Any, Dict

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.security import verify_razorpay_signature
from app.db.database import get_db
from app.db.models import (
    AdminLog,
    CreditTransaction,
    PaymentEvent,
    PlanConfig,
    Profile,
    Subscription,
)
from app.schemas.billing import (
    CreateCheckoutRequest,
    CreditSummaryResponse,
    PlanConfigResponse,
    VerifyCheckoutRequest,
)
from app.services.credits import apply_credit_delta, ensure_credit_account, get_user_plan

router = APIRouter(prefix="/api/billing", tags=["billing"])


@router.get("/plans", response_model=list[PlanConfigResponse])
async def list_plans(db: AsyncSession = Depends(get_db)):
    plans = (
        await db.execute(select(PlanConfig).where(PlanConfig.is_active == True).order_by(PlanConfig.price_inr.asc()))
    ).scalars().all()
    return [
        PlanConfigResponse(
            code=p.code,
            name=p.name,
            price_inr=p.price_inr,
            monthly_credits=p.monthly_credits,
            max_duration_seconds=p.max_duration_seconds,
            max_resolution=p.max_resolution,
            max_file_size_mb=p.max_file_size_mb,
            allow_4k=p.allow_4k,
            is_active=p.is_active,
        )
        for p in plans
    ]


@router.get("/summary", response_model=CreditSummaryResponse)
async def billing_summary(
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    settings = get_settings()
    acct = await ensure_credit_account(db, user.id)
    plan = await get_user_plan(db, user.id)
    sub = (
        await db.execute(
            select(Subscription)
            .where(Subscription.user_id == user.id)
            .order_by(Subscription.updated_at.desc())
        )
    ).scalars().first()
    txs = (
        await db.execute(
            select(CreditTransaction)
            .where(CreditTransaction.user_id == user.id)
            .order_by(CreditTransaction.created_at.desc())
            .limit(50)
        )
    ).scalars().all()

    return CreditSummaryResponse(
        available_credits=acct.available_credits,
        used_credits=acct.used_credits,
        lifetime_granted=acct.lifetime_granted,
        plan_code=plan.code,
        plan_name=plan.name,
        subscription_status=sub.status if sub else "active",
        renewal_date=sub.current_period_end if sub else None,
        razorpay_configured=bool(settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET),
        transactions=[
            {
                "id": t.id,
                "delta": t.delta,
                "balance_after": t.balance_after,
                "tx_type": t.tx_type,
                "description": t.description,
                "export_id": t.export_id,
                "created_at": t.created_at,
            }
            for t in txs
        ],
    )


@router.post("/checkout")
async def create_checkout(
    payload: CreateCheckoutRequest,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    settings = get_settings()
    plan = await db.get(PlanConfig, payload.plan_code)
    if not plan or not plan.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found")
    if plan.price_inr <= 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Free plan does not require checkout")

    if not settings.RAZORPAY_KEY_ID or not settings.RAZORPAY_KEY_SECRET:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Razorpay payment gateway credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured.",
        )

    auth = (settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)
    async with httpx.AsyncClient(timeout=20.0) as client:
        if plan.razorpay_plan_id:
            resp = await client.post(
                "https://api.razorpay.com/v1/subscriptions",
                auth=auth,
                json={
                    "plan_id": plan.razorpay_plan_id,
                    "total_count": 12,
                    "customer_notify": 1,
                    "notes": {"user_id": user.id, "plan_code": plan.code},
                },
            )
            kind = "subscription"
        else:
            resp = await client.post(
                "https://api.razorpay.com/v1/orders",
                auth=auth,
                json={
                    "amount": plan.price_inr * 100,
                    "currency": "INR",
                    "receipt": f"mcs_{user.id[:8]}_{plan.code}",
                    "notes": {"user_id": user.id, "plan_code": plan.code},
                },
            )
            kind = "order"

    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Razorpay gateway error: {resp.text[:300]}",
        )
    rz_data = resp.json()
    return {
        "checkout_type": kind,
        "key_id": settings.RAZORPAY_KEY_ID,
        "plan_code": plan.code,
        "plan_name": plan.name,
        "amount_paise": plan.price_inr * 100,
        "currency": "INR",
        "razorpay_id": rz_data.get("id"),
        "user_email": user.email,
        "user_name": user.full_name,
    }


@router.post("/verify")
async def verify_checkout(
    payload: VerifyCheckoutRequest,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    settings = get_settings()
    if not settings.RAZORPAY_KEY_SECRET:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Razorpay secret not configured")

    plan = await db.get(PlanConfig, payload.plan_code)
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found")

    if payload.razorpay_subscription_id:
        signed_str = f"{payload.razorpay_payment_id}|{payload.razorpay_subscription_id}"
    elif payload.razorpay_order_id:
        signed_str = f"{payload.razorpay_order_id}|{payload.razorpay_payment_id}"
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing Razorpay order or subscription ID")

    expected = hmac.new(
        settings.RAZORPAY_KEY_SECRET.encode("utf-8"),
        signed_str.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(expected, payload.razorpay_signature):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid Razorpay payment signature")

    await _activate_plan_for_user(
        db,
        user_id=user.id,
        plan=plan,
        razorpay_subscription_id=payload.razorpay_subscription_id,
        idempotency_key=f"rzp_pay_{payload.razorpay_payment_id}",
    )
    await db.commit()
    return {"ok": True, "plan_code": plan.code, "credits_granted": plan.monthly_credits}


async def _activate_plan_for_user(
    db: AsyncSession,
    *,
    user_id: str,
    plan: PlanConfig,
    razorpay_subscription_id: str | None,
    idempotency_key: str,
) -> None:
    now = datetime.now(timezone.utc)
    sub = (
        await db.execute(select(Subscription).where(Subscription.user_id == user_id).order_by(Subscription.updated_at.desc()))
    ).scalars().first()
    if not sub:
        sub = Subscription(user_id=user_id, plan_code=plan.code, status="active")
        db.add(sub)
    sub.plan_code = plan.code
    sub.status = "active"
    if razorpay_subscription_id:
        sub.razorpay_subscription_id = razorpay_subscription_id
    sub.current_period_start = now
    sub.current_period_end = now + timedelta(days=30)

    await apply_credit_delta(
        db,
        user_id=user_id,
        delta=plan.monthly_credits,
        tx_type="subscription_grant",
        idempotency_key=idempotency_key,
        description=f"{plan.name} plan credit allocation",
        metadata={"plan_code": plan.code},
    )


@router.post("/webhook/razorpay")
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: str = Header(default=""),
    db: AsyncSession = Depends(get_db),
):
    settings = get_settings()
    if not settings.RAZORPAY_WEBHOOK_SECRET:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Webhook secret not configured")

    raw_body = await request.body()
    if not verify_razorpay_signature(raw_body, x_razorpay_signature, settings.RAZORPAY_WEBHOOK_SECRET):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Razorpay webhook signature")

    payload: Dict[str, Any] = json.loads(raw_body.decode("utf-8"))
    event_type = payload.get("event", "unknown")
    event_id = (
        request.headers.get("x-razorpay-event-id")
        or hashlib.sha256(raw_body).hexdigest()
    )

    existing_evt = (await db.execute(select(PaymentEvent).where(PaymentEvent.event_id == event_id))).scalar_one_or_none()
    if existing_evt and existing_evt.status == "processed":
        return {"ok": True, "duplicate": True}

    notes = (
        payload.get("payload", {})
        .get("payment", {})
        .get("entity", {})
        .get("notes", {})
    ) or (
        payload.get("payload", {})
        .get("subscription", {})
        .get("entity", {})
        .get("notes", {})
    )
    user_id = notes.get("user_id") if isinstance(notes, dict) else None
    plan_code = notes.get("plan_code") if isinstance(notes, dict) else None

    evt = existing_evt or PaymentEvent(
        user_id=user_id,
        provider="razorpay",
        event_id=event_id,
        event_type=event_type,
        signature_verified=True,
        payload=payload,
        status="received",
    )
    if not existing_evt:
        db.add(evt)
        await db.flush()

    if event_type in ("payment.captured", "subscription.activated", "subscription.charged") and user_id and plan_code:
        plan = await db.get(PlanConfig, plan_code)
        user = await db.get(Profile, user_id)
        if plan and user:
            rz_sub_id = (
                payload.get("payload", {})
                .get("subscription", {})
                .get("entity", {})
                .get("id")
            )
            await _activate_plan_for_user(
                db,
                user_id=user.id,
                plan=plan,
                razorpay_subscription_id=rz_sub_id,
                idempotency_key=f"rzp_evt_{event_id}",
            )
    elif event_type in ("subscription.cancelled", "subscription.halted") and user_id:
        sub = (
            await db.execute(select(Subscription).where(Subscription.user_id == user_id).order_by(Subscription.updated_at.desc()))
        ).scalars().first()
        if sub:
            sub.status = "cancelled" if event_type == "subscription.cancelled" else "halted"

    evt.status = "processed"
    evt.processed_at = datetime.now(timezone.utc)
    db.add(
        AdminLog(
            target_user_id=user_id,
            action=f"razorpay_webhook:{event_type}",
            level="info",
            details={"event_id": event_id, "plan_code": plan_code},
        )
    )
    await db.commit()
    return {"ok": True, "event_id": event_id}
