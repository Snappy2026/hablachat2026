import datetime
import logging
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session as DBSession

from app.auth import (
    create_access_token, hash_password, verify_password,
    require_auth, require_master_admin
)
from app.database import get_db
from app.models import Client, BotSetting
from app.phones import assert_number_available
from app.routers.settings import (
    delete_profile_for_client,
    owned_profiles,
    plan_for_client,
    roster_entry,
    save_profile_for_client,
    set_profile_line,
    sync_account_phone,
    VALID_PLANS,
)
from app.schemas import (
    ClientRegister, ClientOut, OnboardingStatusOut, OnboardingCompleteRequest
)

logger = logging.getLogger("onboarding_router")
router = APIRouter(prefix="/api/onboarding", tags=["Client Onboarding"])


def get_setting(db: DBSession, key: str, default: str) -> str:
    s = db.query(BotSetting).filter(BotSetting.key == key).first()
    return s.value if s else default


def _store_plan(db: DBSession, plan_type: str, client: Client = None):
    """Save the plan on this account only."""
    plan = (plan_type or "").strip()
    if plan not in VALID_PLANS or client is None:
        return
    client.plan_type = plan
    db.commit()


@router.get("/status", response_model=OnboardingStatusOut)
def get_onboarding_status(db: DBSession = Depends(get_db)):
    """Check if any client has completed onboarding."""
    client = db.query(Client).filter(Client.status == "active").first()

    if client and client.onboarded_at:
        return OnboardingStatusOut(
            is_onboarded=True,
            client=ClientOut.model_validate(client)
        )

    # Check for partially registered (not yet completed)
    if client and not client.onboarded_at:
        return OnboardingStatusOut(
            is_onboarded=False,
            client=ClientOut.model_validate(client)
        )

    return OnboardingStatusOut(is_onboarded=False, client=None)


@router.get("/weekly-charge")
def get_weekly_charge(db: DBSession = Depends(get_db)):
    """Get the admin-configured subscription charges (Independent Weekly/Monthly & Agency 2-5 Girls)."""
    def _num(key: str, default: float) -> float:
        try:
            v = float(get_setting(db, key, str(default)))
            return v if v > 0 else default
        except Exception:
            return default

    ind_weekly = _num("weekly_charge", 45.00)
    ind_monthly = _num("independent_monthly", 130.00)
    agency_monthly = _num("agency_monthly", 390.00)
    return {
        "weekly_charge": ind_weekly,
        "independent_weekly": ind_weekly,
        "independent_monthly": ind_monthly,
        "agency_monthly": agency_monthly,
        "currency": "GBP",
        "symbol": "£",
    }


@router.post("/weekly-charge", dependencies=[Depends(require_master_admin)])
def update_weekly_charge(payload: dict, db: DBSession = Depends(get_db)):
    """Master Admin: Set Independent (weekly/monthly) & Agency (2-5 girls monthly) subscription prices."""
    mapping = {
        "weekly_charge": payload.get("independent_weekly", payload.get("weekly_charge")),
        "independent_monthly": payload.get("independent_monthly"),
        "agency_monthly": payload.get("agency_monthly"),
    }
    for key, val in mapping.items():
        if val is None or val == "":
            continue
        str_val = str(val)
        setting = db.query(BotSetting).filter(BotSetting.key == key).first()
        if not setting:
            db.add(BotSetting(key=key, value=str_val))
        else:
            setting.value = str_val
    db.commit()
    return {"status": "ok", **get_weekly_charge(db)}


@router.post("/register", response_model=ClientOut)
def register_business(payload: ClientRegister, db: DBSession = Depends(get_db)):
    """
    Step 1: Register basic business details.
    Creates or updates the client record.
    """
    # Check if email already registered
    existing = db.query(Client).filter(Client.email == payload.email).first()
    if existing:
        # Update existing registration
        existing.model_name = payload.model_name
        existing.address = payload.address
        existing.postcode = payload.postcode
        if payload.passcode:
            existing.password_hash = hash_password(payload.passcode)
            existing.passcode = "••••"
        db.commit()
        db.refresh(existing)
        _store_plan(db, payload.plan_type, existing)
        return existing

    weekly_charge = float(get_setting(db, "weekly_charge", "45.00"))

    try:
        raw_pass = payload.passcode or "1234"
        client = Client(
            model_name=payload.model_name,
            email=payload.email,
            address=payload.address,
            postcode=payload.postcode,
            password_hash=hash_password(raw_pass),
            passcode="••••",
            weekly_charge=weekly_charge,
            status="active"
        )
        db.add(client)
        db.commit()
        db.refresh(client)
        _store_plan(db, payload.plan_type, client)

        logger.info(f"New client registered: {client.model_name} ({client.email})")
        return client
    except Exception as err:
        db.rollback()
        logger.warning(f"Registration DB save warning: {err}")
        existing = db.query(Client).filter(Client.email == payload.email).first()
        if existing:
            return existing
        raise HTTPException(status_code=500, detail=str(err))


@router.post("/complete", response_model=ClientOut)
def complete_onboarding(payload: OnboardingCompleteRequest, db: DBSession = Depends(get_db)):
    """
    Final step: Mark client as fully onboarded.
    Saves video URL, phone number, and sets onboarded_at timestamp.
    Purges any previous demo conversations / review items for a clean slate.
    """
    client = db.query(Client).filter(Client.status == "active").order_by(Client.id.desc()).first()
    if not client:
        raise HTTPException(status_code=404, detail="No registered client found. Please complete Step 1 first.")

    import json
    if payload.entrance_video_url:
        client.entrance_video_url = payload.entrance_video_url

    if payload.photo_urls is not None:
        client.photo_urls = json.dumps(payload.photo_urls)

    if payload.phone_number:
        client.phone_number = assert_number_available(db, payload.phone_number, client.id)
        client.twilio_number_sid = payload.twilio_number_sid
        client.country_code = payload.country_code

    client.onboarded_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(client)

    logger.info(f"Client onboarding complete: {client.model_name} → {client.phone_number}")
    return client


@router.get("/client", response_model=ClientOut)
def get_current_client(db: DBSession = Depends(get_db)):
    """Get the current active client profile."""
    client = db.query(Client).filter(Client.status == "active").order_by(Client.id.desc()).first()
    if not client:
        raise HTTPException(status_code=404, detail="No client profile found.")
    return client


@router.get("/clients", dependencies=[Depends(require_master_admin)])
def get_all_clients(db: DBSession = Depends(get_db)):
    """Master Admin: Get list of all registered clients and models with membership history."""
    from datetime import datetime, timezone
    clients = db.query(Client).order_by(Client.id.desc()).all()
    now = datetime.now(timezone.utc)
    result = []
    for c in clients:
        joined = c.created_at or c.onboarded_at
        days_member = 0
        if joined:
            j_aware = joined if joined.tzinfo else joined.replace(tzinfo=timezone.utc)
            days_member = max(0, (now - j_aware).days)
        weeks_member = round(days_member / 7, 1) if days_member else 0
        months_member = round(days_member / 30.44, 1) if days_member else 0
        entry = roster_entry(db, c)
        result.append({
            "id": c.id,
            "model_name": c.model_name,
            "email": c.email,
            "phone_number": c.phone_number or "",
            "status": c.status,
            "onboarded_at": c.onboarded_at.isoformat() if c.onboarded_at else None,
            "created_at": c.created_at.isoformat() if c.created_at else None,
            "days_member": days_member,
            "weeks_member": weeks_member,
            "months_member": months_member,
            "passcode": "••••",
            **entry,
        })
    return result


@router.post("/clients/{client_id}/status", dependencies=[Depends(require_master_admin)])
def update_client_status(client_id: int, payload: dict, db: DBSession = Depends(get_db)):
    """Master Admin: Suspend or Reactivate a model account."""
    new_status = payload.get("status", "active")
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found.")
    client.status = new_status
    db.commit()
    return {"status": "ok", "client_id": client_id, "new_status": new_status}


@router.post("/clients/{client_id}/phone", dependencies=[Depends(require_master_admin)])
def update_client_phone(client_id: int, payload: dict, db: DBSession = Depends(get_db)):
    """Master Admin: Reassign or update line for a model."""
    new_phone = (payload.get("phone_number") or "").strip()
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found.")
    old_phone = client.phone_number or ""
    if not new_phone:
        client.phone_number = None
        db.commit()
        sync_account_phone(db, client, "", old_phone)
        return {"status": "ok", "client_id": client_id, "new_phone": ""}
    client.phone_number = assert_number_available(db, new_phone, client.id)
    db.commit()
    sync_account_phone(db, client, client.phone_number, old_phone)
    return {"status": "ok", "client_id": client_id, "new_phone": client.phone_number}


@router.post("/clients/{client_id}/passcode", dependencies=[Depends(require_master_admin)])
def update_client_passcode(client_id: int, payload: dict, db: DBSession = Depends(get_db)):
    """Master Admin: Set or update passcode/PIN for a model account."""
    new_passcode = (payload.get("passcode") or "").strip()
    if len(new_passcode) < 4:
        raise HTTPException(status_code=400, detail="Passcode must be at least 4 characters.")
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found.")
    client.password_hash = hash_password(new_passcode)
    client.passcode = "••••"
    db.commit()
    return {"status": "ok", "client_id": client_id}


def _client_or_404(db: DBSession, client_id: int) -> Client:
    client = db.query(Client).filter(Client.id == client_id).first()
    if not client:
        raise HTTPException(status_code=404, detail="Client not found.")
    return client


@router.post("/clients/{client_id}/plan", dependencies=[Depends(require_master_admin)])
def update_client_plan(client_id: int, payload: dict, db: DBSession = Depends(get_db)):
    """Master Admin: Set this account's plan without changing anyone else's."""
    client = _client_or_404(db, client_id)
    plan = (payload.get("plan_type") or "").strip()
    if plan not in VALID_PLANS:
        raise HTTPException(status_code=400, detail="Choose a weekly, monthly, or agency plan.")
    client.plan_type = plan
    db.commit()
    return {"status": "ok", "client_id": client_id, "plan_type": plan, "plan_label": roster_entry(db, client)["plan_label"]}


@router.get("/clients/{client_id}/profiles", dependencies=[Depends(require_master_admin)])
def get_client_profiles(client_id: int, db: DBSession = Depends(get_db)):
    """Master Admin: This account's setup, including each girl on an agency login."""
    client = _client_or_404(db, client_id)
    plan = plan_for_client(db, client)
    profiles = owned_profiles(db, client)
    multi = plan == "agency_monthly"
    if not multi:
        profiles = profiles[:1]
    summary = roster_entry(db, client)
    return {
        "client_id": client.id,
        "model_name": client.model_name,
        "plan_type": plan,
        "phone_number": client.phone_number or "",
        "multi_girl": multi,
        "profiles": profiles[:5],
        "girls": summary["girls"],
        "missing": summary["missing"],
        "ready": summary["ready"],
    }


@router.post("/clients/{client_id}/profiles", dependencies=[Depends(require_master_admin)])
def save_client_profile(client_id: int, payload: dict, db: DBSession = Depends(get_db)):
    """Master Admin: Save one girl's setup onto her account only."""
    client = _client_or_404(db, client_id)
    profile, owned, multi = save_profile_for_client(db, client, payload, sync_global=False)
    return {"status": "ok", "profile": profile, "profiles": owned, "multi_girl": multi}


@router.delete("/clients/{client_id}/profiles/{profile_id}", dependencies=[Depends(require_master_admin)])
def remove_client_profile(client_id: int, profile_id: str, db: DBSession = Depends(get_db)):
    """Master Admin: Remove one girl from an agency account."""
    client = _client_or_404(db, client_id)
    kept = delete_profile_for_client(db, client, profile_id)
    return {"status": "ok", "profiles": kept}


@router.post("/clients/{client_id}/profiles/{profile_id}/line", dependencies=[Depends(require_master_admin)])
def update_client_profile_line(client_id: int, profile_id: str, payload: dict, db: DBSession = Depends(get_db)):
    """Master Admin: Set the line the bot matches for this girl."""
    client = _client_or_404(db, client_id)
    target, owned = set_profile_line(db, client, profile_id, payload.get("line_number") or "")
    return {
        "status": "ok",
        "profile_id": target.get("id"),
        "line_number": target.get("line_number") or "",
        "phone_number": client.phone_number or "",
        "profiles": owned,
    }


@router.post("/login")
def login_account(payload: dict, db: DBSession = Depends(get_db)):
    """Authenticate either Master Admin (by master passcode) or a Member (by email + PIN/password)."""
    import os
    email = (payload.get("email") or "").strip().lower()
    passcode = (payload.get("passcode") or "").strip()

    if not passcode:
        raise HTTPException(status_code=400, detail="Please enter your password or PIN.")

    master_pass = get_setting(db, "master_admin_passcode", os.getenv("MASTER_ADMIN_PASSCODE", "197666666"))
    if verify_password(passcode, master_pass) and not email:
        token = create_access_token(role="master_admin", email="admin@hablachat.app")
        return {
            "status": "ok",
            "role": "master_admin",
            "model_name": "Master Admin",
            "access_token": token,
        }

    if not email:
        raise HTTPException(status_code=400, detail="Please enter your registered email address.")

    from sqlalchemy import func
    client = db.query(Client).filter(func.lower(Client.email) == email).first()
    stored_secret = (client.password_hash or client.passcode or "") if client else ""
    if not client or not verify_password(passcode, stored_secret):
        raise HTTPException(status_code=401, detail="Incorrect email or password/PIN.")

    if (client.status or "").lower() == "suspended":
        raise HTTPException(status_code=403, detail="Your account is suspended. Please contact support.")

    token = create_access_token(role="member", client_id=client.id, email=client.email)
    return {
        "status": "ok",
        "role": "member",
        "client_id": client.id,
        "model_name": client.model_name,
        "email": client.email,
        "access_token": token,
    }
