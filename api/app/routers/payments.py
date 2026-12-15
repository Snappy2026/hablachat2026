from fastapi import APIRouter, HTTPException, Depends, Request
from pydantic import BaseModel
from typing import Optional
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.auth import create_access_token, require_master_admin
from app.database import get_db
from app.models import Client, BotSetting, Payment
from app.config import settings
import uuid, datetime, requests, logging

router = APIRouter(prefix="/api/payments", tags=["payments"])
logger = logging.getLogger("payments")

PAYMENTS_ENABLED = True

PLAN_LABELS = {
    "independent_weekly": "Independent weekly",
    "weekly": "Independent weekly",
    "independent_monthly": "Independent monthly",
    "agency_monthly": "Agency monthly",
}


def get_setting(db: Session, key: str, default: str) -> str:
    s = db.query(BotSetting).filter(BotSetting.key == key).first()
    return s.value if s else default


def _plan_label(plan_type: Optional[str]) -> str:
    key = (plan_type or "").strip()
    return PLAN_LABELS.get(key, key.replace("_", " ").title() if key else "Subscription")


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


def _record_stripe_payment(db: Session, sess: dict, client: Optional[Client]) -> Optional[Payment]:
    """Upsert a Payment row from a paid Stripe Checkout Session."""
    session_id = (sess.get("id") or "").strip()
    if not session_id.startswith("cs_"):
        return None
    existing = db.query(Payment).filter(Payment.stripe_session_id == session_id).first()
    if existing:
        return existing

    meta = sess.get("metadata") or {}
    plan_type = (meta.get("plan_type") or (client.plan_type if client else "") or "").strip()
    if client and plan_type and not client.plan_type:
        client.plan_type = plan_type

    email = (
        (sess.get("customer_details", {}) or {}).get("email")
        or sess.get("customer_email")
        or (client.email if client else None)
        or ""
    ).strip() or None

    pi = sess.get("payment_intent")
    if isinstance(pi, dict):
        pi = pi.get("id")
    pi = (pi or "").strip() or None

    amount = sess.get("amount_total")
    try:
        amount_pence = int(amount) if amount is not None else 0
    except (TypeError, ValueError):
        amount_pence = 0

    payment = Payment(
        client_id=client.id if client else None,
        email=email,
        model_name=client.model_name if client else None,
        plan_type=plan_type or None,
        amount_pence=amount_pence,
        currency=(sess.get("currency") or "gbp").lower(),
        status="paid",
        stripe_session_id=session_id,
        stripe_payment_intent=pi,
        paid_at=datetime.datetime.utcnow(),
    )
    db.add(payment)
    db.commit()
    db.refresh(payment)
    return payment


def _payment_row(p: Payment) -> dict:
    return {
        "id": p.id,
        "client_id": p.client_id,
        "email": p.email,
        "model_name": p.model_name,
        "plan_type": p.plan_type or "",
        "plan_label": _plan_label(p.plan_type),
        "amount_pence": p.amount_pence or 0,
        "amount": round((p.amount_pence or 0) / 100.0, 2),
        "currency": (p.currency or "gbp").upper(),
        "status": p.status or "paid",
        "refundable": bool(p.stripe_payment_intent) and (p.status or "paid") == "paid",
        "stripe_session_id": p.stripe_session_id,
        "paid_at": p.paid_at.isoformat() if p.paid_at else None,
        "refunded_at": p.refunded_at.isoformat() if p.refunded_at else None,
    }


class CheckoutRequest(BaseModel):
    client_id: int
    email: Optional[str] = None
    payment_method: str = "card"  # card, apple_pay, google_pay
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
    _record_stripe_payment(db, sess, client)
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
        _record_stripe_payment(db, sess, None)
        return {"status": "unmatched"}
    if not client.paid_at:
        _activate_paid_client(db, client)
    _record_stripe_payment(db, sess, client)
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


@router.get("/received")
def list_received_payments(
    db: Session = Depends(get_db),
    _user: dict = Depends(require_master_admin),
):
    """Master: payments received + legacy paid accounts without a Stripe row."""
    rows = (
        db.query(Payment)
        .order_by(Payment.id.desc())
        .limit(200)
        .all()
    )
    payments = [_payment_row(p) for p in rows]
    known_client_ids = {p.client_id for p in rows if p.client_id}
    known_emails = {(p.email or "").lower() for p in rows if p.email}

    legacy = []
    for c in (
        db.query(Client)
        .filter(Client.paid_at.isnot(None))
        .order_by(Client.paid_at.desc())
        .limit(200)
        .all()
    ):
        if c.id in known_client_ids:
            continue
        if (c.email or "").lower() in known_emails:
            continue
        legacy.append({
            "id": f"legacy-{c.id}",
            "client_id": c.id,
            "email": c.email,
            "model_name": c.model_name,
            "plan_type": c.plan_type or "",
            "plan_label": _plan_label(c.plan_type),
            "amount_pence": 0,
            "amount": None,
            "currency": "GBP",
            "status": "paid",
            "refundable": False,
            "stripe_session_id": None,
            "paid_at": c.paid_at.isoformat() if c.paid_at else None,
            "refunded_at": None,
            "legacy": True,
        })

    combined = payments + legacy
    combined.sort(key=lambda r: r.get("paid_at") or "", reverse=True)

    paid_total = sum(p["amount_pence"] for p in payments if p["status"] == "paid")
    refunded_total = sum(p["amount_pence"] for p in payments if p["status"] == "refunded")
    return {
        "payments": combined,
        "summary": {
            "count": len(combined),
            "paid_count": sum(1 for p in combined if p["status"] == "paid"),
            "refunded_count": sum(1 for p in payments if p["status"] == "refunded"),
            "received_gbp": round(paid_total / 100.0, 2),
            "refunded_gbp": round(refunded_total / 100.0, 2),
        },
    }


@router.post("/{payment_id}/refund")
def refund_payment(
    payment_id: int,
    db: Session = Depends(get_db),
    _user: dict = Depends(require_master_admin),
):
    """Master: full Stripe refund + mark client unpaid/cancelled."""
    payment = db.query(Payment).filter(Payment.id == payment_id).first()
    if not payment:
        raise HTTPException(status_code=404, detail="Payment not found.")
    if (payment.status or "") == "refunded":
        return {"status": "ok", "payment": _payment_row(payment), "already_refunded": True}
    if not payment.stripe_payment_intent:
        raise HTTPException(
            status_code=400,
            detail="No Stripe payment intent on this record — refund in Stripe Dashboard.",
        )

    res = requests.post(
        "https://api.stripe.com/v1/refunds",
        headers={
            "Authorization": f"Bearer {settings.STRIPE_SECRET_KEY}",
            "Content-Type": "application/x-www-form-urlencoded",
        },
        data={"payment_intent": payment.stripe_payment_intent},
        timeout=15,
    )
    if res.status_code not in (200, 201):
        detail = "Stripe refund failed."
        try:
            err = res.json()
            detail = (err.get("error") or {}).get("message") or detail
        except Exception:
            pass
        raise HTTPException(status_code=400, detail=detail)

    refund = res.json()
    payment.status = "refunded"
    payment.stripe_refund_id = refund.get("id")
    payment.refunded_at = datetime.datetime.utcnow()

    if payment.client_id:
        client = db.query(Client).filter(Client.id == payment.client_id).first()
        if client:
            client.paid_at = None
            if (client.status or "").lower() == "active":
                client.status = "cancelled"

    db.commit()
    db.refresh(payment)
    return {"status": "ok", "payment": _payment_row(payment), "refund_id": refund.get("id")}
