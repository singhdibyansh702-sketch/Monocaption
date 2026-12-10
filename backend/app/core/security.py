import base64
import hashlib
import hmac
import secrets
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Any, Deque, Dict, Optional

import jwt
from fastapi import HTTPException, status

from app.core.config import get_settings


def hash_password(password: str) -> str:
    """Hash a password with scrypt and a 16-byte random salt."""
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return f"scrypt${base64.b64encode(salt).decode()}${base64.b64encode(derived).decode()}"


def verify_password(password: str, stored_hash: Optional[str]) -> bool:
    if not stored_hash:
        return False
    try:
        scheme, salt_b64, hash_b64 = stored_hash.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(hash_b64)
        derived = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=len(expected))
        return hmac.compare_digest(derived, expected)
    except Exception:
        return False


def create_access_token(user_id: str, email: str, role: str = "user") -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "email": email,
        "role": role,
        "purpose": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)).timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def create_password_reset_token(user_id: str, email: str) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "email": email,
        "purpose": "password_reset",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=30)).timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def decode_token(token: str, expected_purpose: str = "access") -> Dict[str, Any]:
    settings = get_settings()
    # Try local JWT first, then Supabase JWT secret if configured
    secrets_to_try = [settings.JWT_SECRET]
    if settings.SUPABASE_JWT_SECRET:
        secrets_to_try.append(settings.SUPABASE_JWT_SECRET)

    last_error: Optional[Exception] = None
    for secret in secrets_to_try:
        try:
            payload = jwt.decode(
                token,
                secret,
                algorithms=[settings.JWT_ALGORITHM],
                options={"verify_aud": False},
            )
            purpose = payload.get("purpose")
            if expected_purpose == "access":
                # Supabase tokens lack 'purpose', local access tokens have purpose='access'
                if purpose is not None and purpose != "access":
                    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token purpose")
            elif purpose != expected_purpose:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token purpose")
            return payload
        except HTTPException:
            raise
        except Exception as exc:
            last_error = exc

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication token",
    ) from last_error


def sign_storage_token(storage_key: str, operation: str, user_id: str, expires_in: int = 900) -> Dict[str, Any]:
    settings = get_settings()
    exp = int(time.time()) + expires_in
    msg = f"{operation}:{storage_key}:{user_id}:{exp}".encode("utf-8")
    sig = hmac.new(settings.SIGNED_URL_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return {"exp": exp, "sig": sig}


def verify_storage_token(storage_key: str, operation: str, user_id: str, exp: int, sig: str) -> bool:
    if int(time.time()) > exp:
        return False
    settings = get_settings()
    msg = f"{operation}:{storage_key}:{user_id}:{exp}".encode("utf-8")
    expected = hmac.new(settings.SIGNED_URL_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, sig)


def verify_razorpay_signature(body_bytes: bytes, signature: str, secret: str) -> bool:
    if not secret or not signature:
        return False
    expected = hmac.new(secret.encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int = 60, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        q = self._hits[key]
        cutoff = now - self.window_seconds
        while q and q[0] < cutoff:
            q.popleft()
        if len(q) >= self.max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please retry shortly.",
            )
        q.append(now)


auth_rate_limiter = SlidingWindowRateLimiter(max_requests=30, window_seconds=60)
job_rate_limiter = SlidingWindowRateLimiter(max_requests=30, window_seconds=60)
