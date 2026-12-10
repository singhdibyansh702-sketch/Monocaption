from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.security import (
    auth_rate_limiter,
    create_access_token,
    create_password_reset_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.db.database import get_db
from app.db.models import CreditAccount, CreditTransaction, Profile, Subscription
from app.schemas.auth import (
    AuthResponse,
    LoginRequest,
    PasswordResetConfirmRequest,
    PasswordResetRequest,
    ProfileUpdateRequest,
    SignupRequest,
    UserResponse,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _user_out(user: Profile) -> UserResponse:
    return UserResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        theme_preference=user.theme_preference,
        is_active=user.is_active,
        created_at=user.created_at,
    )


@router.post("/signup", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
async def signup(payload: SignupRequest, request: Request, db: AsyncSession = Depends(get_db)):
    auth_rate_limiter.check(f"signup:{request.client.host if request.client else 'unknown'}")
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid email address")

    existing = (await db.execute(select(Profile).where(Profile.email == email))).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists")

    user = Profile(
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role="user",
        theme_preference="system",
    )
    db.add(user)
    await db.flush()

    acct = CreditAccount(user_id=user.id, available_credits=3, used_credits=0, lifetime_granted=3)
    db.add(acct)
    await db.flush()

    db.add(
        CreditTransaction(
            user_id=user.id,
            credit_account_id=acct.id,
            delta=3,
            balance_after=3,
            tx_type="signup_grant",
            idempotency_key=f"signup_{user.id}",
            description="Free starter credits on signup",
        )
    )
    db.add(Subscription(user_id=user.id, plan_code="free", status="active"))
    await db.commit()
    await db.refresh(user)

    token = create_access_token(user.id, user.email, user.role)
    return AuthResponse(access_token=token, user=_user_out(user))


@router.post("/login", response_model=AuthResponse)
async def login(payload: LoginRequest, request: Request, db: AsyncSession = Depends(get_db)):
    auth_rate_limiter.check(f"login:{request.client.host if request.client else 'unknown'}")
    email = payload.email.strip().lower()
    user = (await db.execute(select(Profile).where(Profile.email == email))).scalar_one_or_none()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

    token = create_access_token(user.id, user.email, user.role)
    return AuthResponse(access_token=token, user=_user_out(user))


@router.post("/logout")
async def logout(user: Profile = Depends(get_current_user)):
    return {"ok": True, "user_id": user.id}


@router.get("/me", response_model=UserResponse)
async def get_me(user: Profile = Depends(get_current_user)):
    return _user_out(user)


@router.patch("/me", response_model=UserResponse)
async def update_me(
    payload: ProfileUpdateRequest,
    user: Profile = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.theme_preference is not None:
        user.theme_preference = payload.theme_preference
    await db.commit()
    await db.refresh(user)
    return _user_out(user)


@router.post("/password-reset/request")
async def request_password_reset(payload: PasswordResetRequest, db: AsyncSession = Depends(get_db)):
    email = payload.email.strip().lower()
    user = (await db.execute(select(Profile).where(Profile.email == email))).scalar_one_or_none()
    settings = get_settings()
    response = {
        "ok": True,
        "message": "If an account exists for that email, password reset instructions have been issued.",
    }
    if user and settings.APP_ENV == "development":
        # Only expose reset token directly in development when no SMTP provider is configured
        response["dev_reset_token"] = create_password_reset_token(user.id, user.email)
    return response


@router.post("/password-reset/confirm")
async def confirm_password_reset(payload: PasswordResetConfirmRequest, db: AsyncSession = Depends(get_db)):
    data = decode_token(payload.token, expected_purpose="password_reset")
    user = await db.get(Profile, data.get("sub"))
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    user.password_hash = hash_password(payload.new_password)
    await db.commit()
    return {"ok": True, "message": "Password updated successfully"}
