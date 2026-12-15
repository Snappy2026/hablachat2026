import datetime
import hmac
import logging
import re
import secrets
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session as DBSession

from app.auth import (
    create_access_token, hash_password, verify_password,
    require_auth, require_master_admin
)
from app.database import get_db
from app.models import Affiliate, Client, BotSetting
from app.phones import assert_number_available, assign_trial_line, is_open_trial, TRIAL_LINE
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

TRIAL_HOURS = 24
TRIAL_SETTING = "trial_link_token"
TRIAL_ORIGIN = "https://www.hablachat.app"


def get_setting(db: DBSession, key: str, default: str) -> str:
    s = db.query(BotSetting).filter(BotSetting.key == key).first()
    return s.value if s else default


def _tokens_match(left: str, right: str) -> bool:
    if not left or not right or len(left) != len(right):
        return False
    return hmac.compare_digest(left, right)


def _ensure_trial_token(db: DBSession, rotate: bool = False) -> str:
    setting = db.query(BotSetting).filter(BotSetting.key == TRIAL_SETTING).first()
    if rotate or setting is None or not (setting.value or "").strip():
        token = secrets.token_urlsafe(18)
        if setting is None:
            db.add(BotSetting(key=TRIAL_SETTING, value=token))
        else:
            setting.value = token
        db.commit()
        return token
    return setting.value


def _trial_url(token: str) -> str:
    return f"{TRIAL_ORIGIN}/?trial={token}"


def _affiliate_code(db: DBSession, name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "", (name or "").lower())[:20] or "ref"
    code = base
    n = 2
    while db.query(Affiliate).filter(Affiliate.code == code).first():
        code = f"{base}{n}"
        n += 1
    return code


def _attach_affiliate(db: DBSession, client: Client, code: str):
    """Keep the first referrer. Ignore codes that were not created in super admin."""
    code = (code or "").strip().lower()
    if not code or client is None or client.affiliate_code:
        return
    if not db.query(Affiliate).filter(Affiliate.code == code).first():
        return
    client.affiliate_code = code
    db.commit()


def _affiliate_summary(db: DBSession):
    clients = db.query(Client).all()
    rows = []
    for aff in db.query(Affiliate).order_by(Affiliate.id.desc()).all():
        referred = [c for c in clients if (c.affiliate_code or "") == aff.code]
        rows.append({
            "id": aff.id,
            "name": aff.name,
            "code": aff.code,
            "url": f"{TRIAL_ORIGIN}/?ref={aff.code}",
            "clicks": aff.clicks or 0,
            "signups": len(referred),
            "trials": sum(1 for c in referred if c.trial_ends_at and not c.paid_at),
            "paid": sum(1 for c in referred if c.paid_at),
            "people": [
                {
                    "name": c.model_name,
                    "email": c.email,
                    "plan": c.plan_type or "",
                    "paid": bool(c.paid_at),
                    "trial": bool(c.trial_ends_at and not c.paid_at),
                    "status": c.status or "active",
                }
                for c in referred
            ],
        })
    return rows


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
    """Get the admin-configured subscription charges (Independent Weekly/Monthly & Agency per model)."""
    def _num(key: str, default: float) -> float:
        try:
            v = float(get_setting(db, key, str(default)))
            return v if v > 0 else default
        except Exception:
            return default

    # Migrate old flat agency packages to £100 / month each model
    agency_raw = (get_setting(db, "agency_monthly", "100.00") or "").strip()
    if agency_raw in ("370", "370.0", "370.00", "390", "390.0", "390.00"):
        setting = db.query(BotSetting).filter(BotSetting.key == "agency_monthly").first()
        if setting:
            setting.value = "100.00"
        else:
            db.add(BotSetting(key="agency_monthly", value="100.00"))
        db.commit()

    ind_weekly = _num("weekly_charge", 45.00)
    ind_monthly = _num("independent_monthly", 130.00)
    agency_monthly = _num("agency_monthly", 100.00)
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
    """Master Admin: Set Independent (weekly/monthly) & Agency (£/month each model) subscription prices."""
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


@router.get("/trial-link", dependencies=[Depends(require_master_admin)])
def get_trial_link(db: DBSession = Depends(get_db)):
    """Master Admin: the 24-hour link to give out. Every trial uses the house line."""
    token = _ensure_trial_token(db)
    return {"url": _trial_url(token), "hours": TRIAL_HOURS, "phone": "07562859247"}


@router.post("/trial-link", dependencies=[Depends(require_master_admin)])
def rotate_trial_link(db: DBSession = Depends(get_db)):
    """Master Admin: replace the link so the previous one stops working."""
    token = _ensure_trial_token(db, rotate=True)
    return {"url": _trial_url(token), "hours": TRIAL_HOURS, "phone": "07562859247"}


@router.get("/affiliates", dependencies=[Depends(require_master_admin)])
def list_affiliates(db: DBSession = Depends(get_db)):
    """Master Admin: referral links and who they brought in."""
    return _affiliate_summary(db)


@router.post("/affiliates", dependencies=[Depends(require_master_admin)])
def create_affiliate(payload: dict, db: DBSession = Depends(get_db)):
    """Master Admin: make a link for one referrer."""
    name = (payload.get("name") or "").strip()
    if not name:
        raise HTTPException(status_code=400, detail="Enter the referrer's name.")
    aff = Affiliate(name=name[:80], code=_affiliate_code(db, name), clicks=0)
    db.add(aff)
    db.commit()
    return {"status": "ok", "affiliates": _affiliate_summary(db)}


@router.delete("/affiliates/{affiliate_id}", dependencies=[Depends(require_master_admin)])
def delete_affiliate(affiliate_id: int, db: DBSession = Depends(get_db)):
    """Master Admin: remove a referral link. Signups already recorded stay on those accounts."""
    aff = db.query(Affiliate).filter(Affiliate.id == affiliate_id).first()
    if not aff:
        raise HTTPException(status_code=404, detail="That referral link was not found.")
    db.delete(aff)
    db.commit()
    return {"status": "ok", "affiliates": _affiliate_summary(db)}


@router.post("/affiliate-click")
def record_affiliate_click(payload: dict, db: DBSession = Depends(get_db)):
    """Count one visit from a referral link. Unknown codes are ignored."""
    code = (payload.get("code") or "").strip().lower()
    aff = db.query(Affiliate).filter(Affiliate.code == code).first() if code else None
    if not aff:
        return {"recorded": False}
    aff.clicks = (aff.clicks or 0) + 1
    db.commit()
    return {"recorded": True}


@router.post("/claim-trial")
def claim_trial(payload: dict, db: DBSession = Depends(get_db)):
    """Open a 24-hour account from a trial link. Payment is not taken."""
    token = (payload.get("token") or "").strip()
    if not _tokens_match(token, get_setting(db, TRIAL_SETTING, "")):
        raise HTTPException(status_code=403, detail="This trial link is not valid.")

    model_name = (payload.get("model_name") or "").strip()
    email = (payload.get("email") or "").strip()
    passcode = (payload.get("passcode") or "").strip()
    if not model_name or "@" not in email:
        raise HTTPException(status_code=400, detail="Enter your name and email.")
    if not passcode:
        raise HTTPException(status_code=400, detail="Choose a password or PIN.")

    from sqlalchemy import func
    client = db.query(Client).filter(func.lower(Client.email) == email.lower()).first()
    if client and client.paid_at:
        access = create_access_token(role="member", client_id=client.id, email=client.email)
        return {
            "status": "ok",
            "role": "member",
            "client_id": client.id,
            "model_name": client.model_name,
            "email": client.email,
            "access_token": access,
            "already_paid": True,
        }

    ends = datetime.datetime.utcnow() + datetime.timedelta(hours=TRIAL_HOURS)
    if client is None:
        client = Client(
            model_name=model_name,
            email=email,
            address="Configured in Setup",
            postcode="UK",
            password_hash=hash_password(passcode),
            passcode="••••",
            weekly_charge=float(get_setting(db, "weekly_charge", "45.00")),
            status="active",
            trial_ends_at=ends,
        )
        db.add(client)
    else:
        client.model_name = model_name
        client.password_hash = hash_password(passcode)
        client.passcode = "••••"
        client.status = "active"
        client.trial_ends_at = ends
    db.commit()
    db.refresh(client)
    _store_plan(db, payload.get("plan_type") or "", client)
    _attach_affiliate(db, client, payload.get("affiliate_code") or "")
    assign_trial_line(db, client)
    sync_account_phone(db, client, TRIAL_LINE, "")
    access = create_access_token(
        role="member",
        client_id=client.id,
        email=client.email,
        ttl_seconds=TRIAL_HOURS * 3600,
    )
    return {
        "status": "ok",
        "role": "member",
        "client_id": client.id,
        "model_name": client.model_name,
        "email": client.email,
        "access_token": access,
        "trial_ends_at": ends.isoformat() + "Z",
        "phone_number": "07562859247",
    }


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
        _attach_affiliate(db, existing, payload.affiliate_code)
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
            status="pending"
        )
        db.add(client)
        db.commit()
        db.refresh(client)
        _store_plan(db, payload.plan_type, client)
        _attach_affiliate(db, client, payload.affiliate_code)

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
    from app.routers.settings import public_girl

    client = _client_or_404(db, client_id)
    plan = plan_for_client(db, client)
    profiles = owned_profiles(db, client)
    multi = plan == "agency_monthly"
    if not multi:
        profiles = profiles[:1]
    # Read-only view — do not call roster_entry() here (it can rewrite settings and stall the setup UI).
    phone = client.phone_number or ""
    view = []
    for p in profiles[:5]:
        row = dict(p)
        if not (row.get("line_number") or "").strip() and phone:
            row["line_number"] = phone
        view.append(row)
    girls = [public_girl(p, phone, require_own_line=len(view) > 1) for p in view]
    missing = []
    for girl in girls:
        for item in girl["missing"]:
            if item not in missing:
                missing.append(item)
    return {
        "client_id": client.id,
        "model_name": client.model_name,
        "plan_type": plan,
        "phone_number": phone,
        "multi_girl": multi,
        "profiles": view,
        "girls": girls,
        "missing": missing,
        "ready": bool(girls) and all(girl["ready"] for girl in girls),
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

    now = datetime.datetime.utcnow()
    if not client.paid_at and client.trial_ends_at and client.trial_ends_at <= now:
        raise HTTPException(status_code=402, detail="Your 24-hour trial has ended. Choose a plan to continue.")
    if (client.status or "").lower() == "pending" and not is_open_trial(client, now):
        raise HTTPException(status_code=402, detail="Finish payment to open your account.")

    ttl = 60 * 60 * 24 * 30
    if is_open_trial(client, now):
        ttl = max(60, int((client.trial_ends_at - now).total_seconds()))
    token = create_access_token(role="member", client_id=client.id, email=client.email, ttl_seconds=ttl)
    return {
        "status": "ok",
        "role": "member",
        "client_id": client.id,
        "model_name": client.model_name,
        "email": client.email,
        "access_token": token,
    }
