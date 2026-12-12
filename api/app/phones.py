"""One mobile number belongs to one email. An agency email may hold up to five numbers.

Trial accounts are the exception: every open trial may share the house line.
"""

import datetime

from fastapi import HTTPException

MAX_NUMBERS_PER_ACCOUNT = 5
TRIAL_LINE_DISPLAY = "07562859247"
TRIAL_LINE = "+447562859247"


def normalize_phone(raw: str) -> str:
    digits = "".join(ch for ch in str(raw or "") if ch.isdigit())
    if not digits:
        return ""
    if digits.startswith("00"):
        digits = digits[2:]
    if digits.startswith("0"):
        digits = "44" + digits[1:]
    return "+" + digits


def is_open_trial(client, now=None) -> bool:
    """A trial is open until its 24 hours are up, and only if she has not paid."""
    if client is None or getattr(client, "paid_at", None) or not getattr(client, "trial_ends_at", None):
        return False
    if (getattr(client, "status", "") or "").lower() == "suspended":
        return False
    now = now or datetime.datetime.utcnow()
    return client.trial_ends_at > now


def assert_number_available(db, phone: str, client_id: int = None) -> str:
    """Return the normalized number, or reject it when another email already owns it."""
    key = normalize_phone(phone)
    if not key:
        raise HTTPException(status_code=400, detail="Enter a mobile number.")

    from app.models import Client

    claimant = db.query(Client).filter(Client.id == client_id).first() if client_id is not None else None
    for other in db.query(Client).all():
        if client_id is not None and other.id == client_id:
            continue
        if normalize_phone(other.phone_number) != key:
            continue
        if key == TRIAL_LINE and (is_open_trial(claimant) or is_open_trial(other)):
            continue
        raise HTTPException(
            status_code=409,
            detail=f"This number is already registered to {other.email}. One number can only belong to one email.",
        )
    return key


def assign_trial_line(db, client) -> str:
    """Every open trial uses the same house line."""
    client.phone_number = TRIAL_LINE
    db.commit()
    return TRIAL_LINE


def assert_account_lines(db, line_numbers, owner_client_id: int = None) -> None:
    """Each girl has her own number. One email can hold at most five, and none can belong to another email."""
    seen = []
    for raw in line_numbers:
        key = normalize_phone(raw)
        if not key:
            continue
        if key in seen:
            raise HTTPException(status_code=400, detail="Each girl needs her own mobile number.")
        assert_number_available(db, raw, owner_client_id)
        seen.append(key)

    owned = list(seen)
    if owner_client_id is not None:
        from app.models import Client
        owner = db.query(Client).filter(Client.id == owner_client_id).first()
        owner_key = normalize_phone(owner.phone_number) if owner else ""
        if owner_key and owner_key not in owned:
            owned.append(owner_key)

    if len(owned) > MAX_NUMBERS_PER_ACCOUNT:
        raise HTTPException(
            status_code=400,
            detail="An agency account can have at most 5 mobile numbers, one for each girl.",
        )
