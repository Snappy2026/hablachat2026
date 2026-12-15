from fastapi import APIRouter, HTTPException, Depends, Request
from pydantic import BaseModel
from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.auth import create_access_token
from app.database import get_db
from app.models import Client, BotSetting
from app.config import settings
import uuid, datetime, requests, logging

router = APIRouter(prefix="/api/payments", tags=["payments"])
logger = logging.getLogger("payments")

PAYMENTS_ENABLED = True

def get_setting(db: Session, key: str, default: str) -> str:
    s = db.query(BotSetting).filter(BotSetting.key == key).first()
    return s.value if s else default


def _activate_paid_client(db: Session, client: Client) -> Client:
    """Mark a client paid without wiping her working SIM until she sets a new one."""
    client.status = "active"
    client.paid_at = datetime.datetime.utcnow()
    client.trial_ends_at = None
    client.onboarded_at = client.onboarded_at or datetime.datetime.utcnow()
    db.commit()
    db.refresh(client)
    return client


def _find_client_for_checkout(db: Session, sess: dict) -> Optional[Client]:
    meta = sess.get("metadata") or {}
    raw_id = meta.get("client_id") or sess.get("client_reference_id")
    if raw_id is not None and str(raw_id).isdigit():
        client = db.query(Client).filter(Client.id == int(raw_id)).first()
        if client:
            return client
    cust_email = (
        (sess.get("customer_details", {}) or {}).get("email")
        or sess.get("customer_email")
        or ""
    ).strip()
    if cust_email:
        return db.query(Client).filter(func.lower(Client.email) == cust_email.lower()).first()
    return None

class CheckoutRequest(BaseModel):
    client_id: int
    email: Optional[str] = None
    payment_method: str = "card" # card, apple_pay, google_pay
    card_last4: Optional[str] = "4242"
    plan_type: str = "weekly"
    amount: float = 0.05
    currency: str = "GBP"

class SubscriptionResponse(BaseModel):
    status: str
    transaction_id: str
    amount: float
    currency: str
    plan: str
    active: bool
    created_at: str

@router.post("/create-checkout-session")
def create_checkout_session(payload: CheckoutRequest, db: Session = Depends(get_db)):
    """Create a live Stripe Checkout Session for the selected Independent or Agency plan."""
    if not PAYMENTS_ENABLED:
        return {"checkout_url": None, "payments_enabled": False}
    try:
        url = "https://api.stripe.com/v1/checkout/sessions"
        headers = {
            "Authorization": f"Bearer {settings.STRIPE_SECRET_KEY}",
            "Content-Type": "application/x-www-form-urlencoded"
        }
        plan_key_map = {
            "independent_weekly": ("weekly_charge", 45.00, "HablaChat - Independent Weekly"),
            "weekly": ("weekly_charge", 45.00, "HablaChat - Independent Weekly"),
            "independent_monthly": ("independent_monthly", 130.00, "HablaChat - Independent Monthly"),
            "agency_monthly": ("agency_monthly", 100.00, "HablaChat - Agency Monthly (per model)"),
        }
        setting_key, default_val, plan_label = plan_key_map.get(
            payload.plan_type, ("weekly_charge", 0.30, "HablaChat - Weekly Membership")
        )
        charge_str = get_setting(db, setting_key, str(default_val))
        try:
            val = float(charge_str)
            if val < 0.30:
                val = 0.30
            charge_pence = int(round(val * 100))
        except Exception:
            charge_pence = int(round(default_val * 100))

        data = {
            "payment_method_types[]": "card",
            "line_items[0][price_data][currency]": "gbp",
            "line_items[0][price_data][product_data][name]": plan_label,
            "line_items[0][price_data][product_data][description]": "24/7 AI Enquiry Manager (WhatsApp & SMS)",
            "line_items[0][price_data][unit_amount]": charge_pence,
            "line_items[0][quantity]": 1,
            "mode": "payment",
            "client_reference_id": str(payload.client_id),
            "metadata[client_id]": str(payload.client_id),
            "metadata[plan_type]": payload.plan_type or "",
            "success_url": "https://www.hablachat.app/?view=dashboard&tab=settings&status=success&session_id={CHECKOUT_SESSION_ID}",
            "cancel_url": "https://www.hablachat.app/?view=onboarding&status=cancel"
        }
        if payload.email and "@" in payload.email:
            data["customer_email"] = payload.email
        res = requests.post(url, headers=headers, data=data, timeout=10)
        if res.status_code == 200:
            sess = res.json()
            return {"checkout_url": sess.get("url"), "session_id": sess.get("id")}
        else:
            print("Stripe API error:", res.text)
            return {"checkout_url": None, "error": res.json()}
    except Exception as e:
        print("Stripe session error:", str(e))
        return {"checkout_url": None, "error": str(e)}

@router.post("/checkout", response_model=SubscriptionResponse)
def process_checkout(payload: CheckoutRequest, db: Session = Depends(get_db)):
    client = db.query(Client).filter(Client.id == payload.client_id).first()
    if not client:
        client = db.query(Client).first()
        if client:
            client.status = "active"
            db.commit()

    tx_id = f"sub_live_{uuid.uuid4().hex[:12]}"
    return SubscriptionResponse(
        status="success",
        transaction_id=tx_id,
        amount=payload.amount,
        currency=payload.currency,
        plan="Weekly AI Messaging Pass (£0.50/wk)",
        active=True,
        created_at=datetime.datetime.utcnow().isoformat()
    )

@router.get("/verify-session")
def verify_checkout_session(session_id: str, db: Session = Depends(get_db)):
    """Verify Stripe Checkout Session server-side before issuing an authenticated member token."""
    if not session_id or not session_id.startswith("cs_"):
        raise HTTPException(status_code=400, detail="Invalid Stripe session ID.")
    res = requests.get(
        f"https://api.stripe.com/v1/checkout/sessions/{session_id}",
        headers={"Authorization": f"Bearer {settings.STRIPE_SECRET_KEY}"},
        timeout=10,
    )
    if res.status_code != 200:
        raise HTTPException(status_code=400, detail="Could not verify Stripe session.")
    sess = res.json()
    if sess.get("payment_status") != "paid":
        raise HTTPException(status_code=402, detail="Payment has not been completed.")
    cust_email = (sess.get("customer_details", {}) or {}).get("email") or sess.get("customer_email") or ""
    client = _find_client_for_checkout(db, sess)
    if client and not client.paid_at:
        _activate_paid_client(db, client)
    elif client:
        client.status = "active"
        db.commit()
    token = create_access_token(
        role="member",
        client_id=client.id if client else None,
        email=cust_email or (client.email if client else None),
    )
    return {
        "status": "ok",
        "paid": True,
        "role": "member",
        "email": cust_email or (client.email if client else None),
        "model_name": client.model_name if client else None,
        "access_token": token,
    }


@router.post("/stripe-webhook")
async def stripe_webhook(request: Request, db: Session = Depends(get_db)):
    """
    Backup paid activation if the browser never hits verify-session.
    Re-fetches the Checkout Session from Stripe so forged posts cannot mark paid.
    """
    try:
        payload = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON")
    event_type = payload.get("type") or ""
    if event_type != "checkout.session.completed":
        return {"status": "ignored", "event": event_type}
    obj = (payload.get("data") or {}).get("object") or {}
    session_id = obj.get("id") or ""
    if not session_id.startswith("cs_"):
        return {"status": "ignored", "reason": "no_session"}
    res = requests.get(
        f"https://api.stripe.com/v1/checkout/sessions/{session_id}",
        headers={"Authorization": f"Bearer {settings.STRIPE_SECRET_KEY}"},
        timeout=10,
    )
    if res.status_code != 200:
        logger.warning("Stripe webhook could not re-fetch session %s", session_id)
        raise HTTPException(status_code=400, detail="Could not verify Stripe session.")
    sess = res.json()
    if sess.get("payment_status") != "paid":
        return {"status": "ignored", "reason": "not_paid"}
    client = _find_client_for_checkout(db, sess)
    if not client:
        logger.warning("Stripe webhook: no client for session %s", session_id)
        return {"status": "unmatched"}
    if not client.paid_at:
        _activate_paid_client(db, client)
    return {"status": "ok", "client_id": client.id}


@router.get("/status/{client_id}")
def get_subscription_status(client_id: int, db: Session = Depends(get_db)):
    client = db.query(Client).filter(Client.id == client_id).first()
    is_active = (client.status == "active") if client else True
    charge_str = get_setting(db, "weekly_charge", "0.05")
    try:
        price = float(charge_str)
    except Exception:
        price = 0.05
    return {
        "client_id": client_id,
        "active": is_active,
        "plan": "Weekly AI Membership",
        "price_per_week": price,
        "currency": "GBP"
    }
