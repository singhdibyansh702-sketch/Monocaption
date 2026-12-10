from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_admin
from app.db.database import get_db
from app.db.models import (
    AdminLog,
    CreditAccount,
    Export,
    PlanConfig,
    Profile,
    RenderJob,
    Subscription,
)
from app.schemas.billing import AdminCreditAdjustRequest, PlanConfigUpdateRequest
from app.services.credits import apply_credit_delta

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/overview")
async def admin_overview(
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    total_users = (await db.execute(select(func.count(Profile.id)))).scalar_one()
    active_subs = (
        await db.execute(
            select(Subscription).where(Subscription.status == "active", Subscription.plan_code != "free")
        )
    ).scalars().all()
    paid_count = len(active_subs)
    free_count = max(0, total_users - paid_count)

    plans_by_code = {p.code: p for p in (await db.execute(select(PlanConfig))).scalars().all()}
    mrr_inr = sum(plans_by_code[s.plan_code].price_inr for s in active_subs if s.plan_code in plans_by_code)

    total_exports = (
        await db.execute(select(func.count(Export.id)).where(Export.status == "completed"))
    ).scalar_one()
    transcription_jobs = (
        await db.execute(select(func.count(RenderJob.id)).where(RenderJob.job_type == "transcription"))
    ).scalar_one()
    render_jobs_count = (
        await db.execute(select(func.count(RenderJob.id)).where(RenderJob.job_type == "export"))
    ).scalar_one()
    failed_jobs = (
        await db.execute(select(func.count(RenderJob.id)).where(RenderJob.status == "failed"))
    ).scalar_one()

    return {
        "total_users": total_users,
        "active_subscribers": paid_count,
        "free_users": free_count,
        "paid_users": paid_count,
        "mrr_inr": mrr_inr,
        "total_exports": total_exports,
        "transcription_jobs": transcription_jobs,
        "rendering_jobs": render_jobs_count,
        "failed_jobs": failed_jobs,
    }


@router.get("/users")
async def admin_users(
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    users = (await db.execute(select(Profile).order_by(Profile.created_at.desc()).limit(200))).scalars().all()
    items = []
    for u in users:
        acct = (await db.execute(select(CreditAccount).where(CreditAccount.user_id == u.id))).scalar_one_or_none()
        sub = (
            await db.execute(
                select(Subscription).where(Subscription.user_id == u.id).order_by(Subscription.updated_at.desc())
            )
        ).scalars().first()
        items.append(
            {
                "id": u.id,
                "email": u.email,
                "full_name": u.full_name,
                "role": u.role,
                "is_active": u.is_active,
                "plan_code": sub.plan_code if sub else "free",
                "subscription_status": sub.status if sub else "active",
                "available_credits": acct.available_credits if acct else 0,
                "used_credits": acct.used_credits if acct else 0,
                "created_at": u.created_at,
            }
        )
    return items


@router.post("/users/{user_id}/credits")
async def admin_adjust_credits(
    user_id: str,
    payload: AdminCreditAdjustRequest,
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    target = await db.get(Profile, user_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target user not found")

    import uuid
    tx = await apply_credit_delta(
        db,
        user_id=target.id,
        delta=payload.delta,
        tx_type="admin_adjustment",
        idempotency_key=f"adm_{admin.id}_{uuid.uuid4().hex[:10]}",
        description=f"Admin adjustment: {payload.reason}",
        metadata={"admin_id": admin.id},
    )
    db.add(
        AdminLog(
            admin_user_id=admin.id,
            target_user_id=target.id,
            action="admin_credit_adjustment",
            level="info",
            details={"delta": payload.delta, "reason": payload.reason, "balance_after": tx.balance_after},
        )
    )
    await db.commit()
    return {"ok": True, "user_id": target.id, "balance_after": tx.balance_after}


@router.get("/subscriptions")
async def admin_subscriptions(
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    subs = (
        await db.execute(select(Subscription).order_by(Subscription.updated_at.desc()).limit(200))
    ).scalars().all()
    items = []
    for s in subs:
        u = await db.get(Profile, s.user_id)
        items.append(
            {
                "id": s.id,
                "user_id": s.user_id,
                "user_email": u.email if u else "",
                "plan_code": s.plan_code,
                "status": s.status,
                "razorpay_subscription_id": s.razorpay_subscription_id,
                "current_period_end": s.current_period_end,
                "updated_at": s.updated_at,
            }
        )
    return items


@router.patch("/plans/{plan_code}")
async def admin_update_plan(
    plan_code: str,
    payload: PlanConfigUpdateRequest,
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    plan = await db.get(PlanConfig, plan_code)
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found")

    for field_name, val in payload.model_dump(exclude_unset=True).items():
        setattr(plan, field_name, val)

    db.add(
        AdminLog(
            admin_user_id=admin.id,
            action="plan_config_updated",
            level="info",
            details={"plan_code": plan_code, "changes": payload.model_dump(exclude_unset=True)},
        )
    )
    await db.commit()
    await db.refresh(plan)
    return plan


@router.get("/jobs")
async def admin_jobs(
    job_type: str | None = None,
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(RenderJob).order_by(RenderJob.created_at.desc()).limit(200)
    if job_type in ("transcription", "export"):
        stmt = select(RenderJob).where(RenderJob.job_type == job_type).order_by(RenderJob.created_at.desc()).limit(200)
    jobs = (await db.execute(stmt)).scalars().all()
    return [
        {
            "id": j.id,
            "project_id": j.project_id,
            "user_id": j.user_id,
            "job_type": j.job_type,
            "status": j.status,
            "progress": j.progress,
            "attempts": j.attempts,
            "worker_id": j.worker_id,
            "error_message": j.error_message,
            "created_at": j.created_at,
            "completed_at": j.completed_at,
        }
        for j in jobs
    ]


@router.get("/logs")
async def admin_logs(
    admin: Profile = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
):
    logs = (
        await db.execute(select(AdminLog).order_by(AdminLog.created_at.desc()).limit(200))
    ).scalars().all()
    return [
        {
            "id": l.id,
            "admin_user_id": l.admin_user_id,
            "target_user_id": l.target_user_id,
            "action": l.action,
            "level": l.level,
            "details": l.details,
            "created_at": l.created_at,
        }
        for l in logs
    ]
