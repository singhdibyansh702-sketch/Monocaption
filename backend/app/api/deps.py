from typing import Optional

from fastapi import Depends, Header, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import decode_token
from app.db.database import get_db
from app.db.models import CreditAccount, Profile, Subscription


async def get_current_user(
    authorization: Optional[str] = Header(default=None),
    token: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> Profile:
    raw_token: Optional[str] = None
    if authorization and authorization.lower().startswith("bearer "):
        raw_token = authorization.split(" ", 1)[1].strip()
    elif token:
        raw_token = token.strip()

    if not raw_token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required")

    payload = decode_token(raw_token, expected_purpose="access")
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject")

    user = await db.get(Profile, user_id)
    if not user and payload.get("email"):
        # Auto-provision profile on first Supabase Auth JWT login
        user = Profile(
            id=user_id,
            email=str(payload["email"]).lower(),
            full_name=str(payload.get("user_metadata", {}).get("full_name", "")),
            role="user",
        )
        db.add(user)
        await db.flush()
        db.add(CreditAccount(user_id=user.id, available_credits=3, used_credits=0, lifetime_granted=3))
        db.add(Subscription(user_id=user.id, plan_code="free", status="active"))
        await db.commit()
        await db.refresh(user)

    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User account unavailable")
    return user


async def require_admin(user: Profile = Depends(get_current_user)) -> Profile:
    if user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Administrator access required")
    return user
