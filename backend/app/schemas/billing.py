from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class PlanConfigResponse(BaseModel):
    code: str
    name: str
    price_inr: int
    monthly_credits: int
    max_duration_seconds: int
    max_resolution: str
    max_file_size_mb: int
    allow_4k: bool
    is_active: bool


class PlanConfigUpdateRequest(BaseModel):
    name: Optional[str] = None
    price_inr: Optional[int] = Field(default=None, ge=0)
    monthly_credits: Optional[int] = Field(default=None, ge=0)
    max_duration_seconds: Optional[int] = Field(default=None, gt=0)
    max_resolution: Optional[str] = None
    max_file_size_mb: Optional[int] = Field(default=None, gt=0)
    allow_4k: Optional[bool] = None
    razorpay_plan_id: Optional[str] = None
    is_active: Optional[bool] = None


class CreateCheckoutRequest(BaseModel):
    plan_code: str = Field(..., min_length=2, max_length=40)


class VerifyCheckoutRequest(BaseModel):
    plan_code: str
    razorpay_payment_id: str
    razorpay_subscription_id: Optional[str] = None
    razorpay_order_id: Optional[str] = None
    razorpay_signature: str


class AdminCreditAdjustRequest(BaseModel):
    delta: int
    reason: str = Field(..., min_length=3, max_length=300)


class CreditSummaryResponse(BaseModel):
    available_credits: int
    used_credits: int
    lifetime_granted: int
    plan_code: str
    plan_name: str
    subscription_status: str
    renewal_date: Optional[datetime] = None
    razorpay_configured: bool = False
    transactions: List[Dict[str, Any]] = Field(default_factory=list)
