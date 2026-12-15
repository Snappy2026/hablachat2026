import asyncio
import datetime
import json
import logging
import os
import re
from typing import Optional
from fastapi import APIRouter, BackgroundTasks, Depends, Form, Request, HTTPException
from sqlalchemy.orm import Session as DBSession

from app.auth import require_auth
from app.database import SessionLocal, get_db
from app.models import Session, Message, ReviewItem, Booking, BotSetting, Client
from app.schemas import SimulatorRequest
from app.services.claude_engine import claude_engine
from app.services.httpsms_service import SmsSendError, dispatch_sms, is_failed_sms_id, outbound_status_for_sid
from app.services.whatsapp_service import whatsapp_service
from app.services.websocket_mgr import ws_manager
from app.phones import is_open_trial
from app.street import is_street_arrival
from app.work_hours import apply_hours
from app.routers.settings import resolve_inbound_profile

logger = logging.getLogger("webhooks_router")
router = APIRouter(prefix="/api/webhooks", tags=["Webhooks & Simulator"])

async def _check_caller(session_id: int, phone: str) -> str:
    """Look up this number on ClientEye, store the note, and return it."""
    from app.database import SessionLocal
    from app.vivastreet_check import lookup_number, session_saved

    if not session_saved():
        try:
            from app.vivastreet_check import _set_warning

            _set_warning("ClientEye not connected — inbound number checks are off")
        except Exception:
            pass
        return ""
    try:
        note = await asyncio.to_thread(lookup_number, phone)
    except Exception as exc:
        logger.warning("vivastreet check failed: %s", exc)
        try:
            from app.vivastreet_check import _set_warning

            _set_warning(f"ClientEye lookup failed: {exc}")
        except Exception:
            pass
        return ""
    note = (note or "").strip()
    if not note:
        return ""
    if note in ("Sign in again", "ClientEye lookup failed"):
        return ""
    clipped = note[:500]
    db = SessionLocal()
    try:
        row = db.query(Session).filter(Session.id == session_id).first()
        if row:
            row.safety_report = clipped
            db.commit()
        await ws_manager.broadcast("SAFETY_REPORT", {
            "session_id": session_id,
            "phone_number": phone,
            "safety_report": clipped,
        })
    finally:
        db.close()
    return clipped


def get_setting(db: DBSession, key: str, default: str) -> str:
    setting = db.query(BotSetting).filter(BotSetting.key == key).first()
    return setting.value if setting else default

_TIME_RE = re.compile(
    r"\b\d{1,2}(:\d{2})?\s*(am|pm)\b|\b\d{1,2}\s*(am|pm)\b|\bin\s+\d{1,3}\s*mins?\b",
    re.I,
)
_STRONG_CONFIRM = (
    "i'll be there", "ill be there", "i will be there",
    "i'll come", "ill come", "i will come",
    "i'm coming", "im coming", "on my way",
    "that time works", "that works", "works for me",
    "see you then", "be there at", "coming at",
)
_SOFT_CONFIRM = {
    "yes", "yeah", "yep", "ok", "okay", "perfect", "confirmed",
    "sounds good", "yes babe", "ok babe", "yeah babe",
}
_UNREAL_TIMES = {
    "", "unspecified", "tbd", "short notice / in 15-20 mins",
    "now", "available now", "soon", "later", "tonight",
    "flexible", "whenever", "any time", "anytime",
}
_CLOCK_AMPM = re.compile(r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b", re.I)
_CLOCK_24 = re.compile(r"\b([01]?\d|2[0-3]):([0-5]\d)\b")
_CARRIER_NOISE = (
    "giffgaff", "vodafone", "three uk", "ee ltd", "o2 ", "virgin media",
    "active plan", "premium rate", "picture messages", "verification code",
    "had trouble making a call", "don't share it with anyone",
    "we will never contact you", "we'll never contact you",
)


def _time_is_real(value: str) -> bool:
    raw = (value or "").strip()
    if not raw:
        return False
    low = raw.lower()
    if low in _UNREAL_TIMES:
        return False
    if _CLOCK_AMPM.search(raw) or _CLOCK_24.search(raw):
        return True
    if low == "asap":
        return True
    return bool(_TIME_RE.search(low))


def _normalize_booking_time(value: str, message: str = "") -> str:
    """
    Prefer a real clock the client named (e.g. 8pm → 8:00 PM).
    Never keep bare 'now' from 'I'm available now' — that is not a booking time.
    """
    for source in (message or "", value or ""):
        match = _CLOCK_AMPM.search(source)
        if match:
            hour = int(match.group(1))
            mins = int(match.group(2) or 0)
            suffix = match.group(3).upper()
            if 1 <= hour <= 12 and 0 <= mins <= 59:
                return f"{hour}:{mins:02d} {suffix}"
        match24 = _CLOCK_24.search(source)
        if match24:
            hour = int(match24.group(1))
            mins = int(match24.group(2))
            if 0 <= hour <= 23 and 0 <= mins <= 59:
                suffix = "AM" if hour < 12 else "PM"
                hour12 = hour % 12 or 12
                return f"{hour12}:{mins:02d} {suffix}"

    msg = (message or "").lower()
    if re.search(r"\b(come now|right now|on my way|heading over|be there (in|now)|asap)\b", msg):
        return "ASAP"

    low = (value or "").strip().lower()
    if not low or low in _UNREAL_TIMES or "available now" in low:
        return "TBD"
    if _time_is_real(value):
        return (value or "").strip()
    return "TBD"


def _time_rank(value: str) -> int:
    """Higher = more specific booking time (clock beats ASAP beats TBD)."""
    raw = (value or "").strip()
    if not raw:
        return 0
    if _CLOCK_AMPM.search(raw) or _CLOCK_24.search(raw):
        return 3
    if raw.lower() == "asap" or _TIME_RE.search(raw):
        return 2
    if _time_is_real(raw):
        return 1
    return 0


def _booking_day(value: str, fallback: datetime.date = None):
    """Best-effort calendar day for a booking_date string."""
    today = fallback or datetime.date.today()
    raw = (value or "").strip()
    if not raw:
        return today
    low = raw.lower()
    if low in ("today", "tonight", "this evening", "this morning", "this afternoon"):
        return today
    if low == "tomorrow":
        return today + datetime.timedelta(days=1)
    iso = re.match(r"^(\d{4})-(\d{2})-(\d{2})", raw)
    if iso:
        try:
            return datetime.date(int(iso.group(1)), int(iso.group(2)), int(iso.group(3)))
        except ValueError:
            return today
    try:
        parsed = datetime.datetime.strptime(raw[:10], "%Y-%m-%d").date()
        return parsed
    except Exception:
        return today


def _build_day_memory(history, pending_booking, session_obj) -> str:
    """
    Compact same-day memory so evening replies still know the morning thread
    (time discussed, rates, place sent, open booking) without dumping the whole chat.
    """
    bits = []
    name = (getattr(session_obj, "client_name", None) or "").strip()
    if name:
        bits.append(f"client={name}")
    phone = (getattr(session_obj, "phone_number", None) or "").strip()
    if phone and not phone.isalpha():
        bits.append(f"phone={phone}")

    covered = []
    blob = " ".join((h.get("content") or "") for h in (history or [])).lower()
    if re.search(r"\b\d{1,2}(:\d{2})?\s*(am|pm)\b", blob) or "asap" in blob:
        covered.append("a visit time was already discussed")
    if any(w in blob for w in ("£", "rate", "price", "how much", "mins for")):
        covered.append("rates/prices already given")
    if any(w in blob for w in ("postcode", "ox", "street", "message when", "in the street")):
        covered.append("place / street instructions already given")
    if any(w in blob for w in ("photo", "pic", "pics")):
        covered.append("photos already discussed")
    if covered:
        bits.append("already covered: " + "; ".join(covered))

    if pending_booking:
        when = f"{pending_booking.booking_date or 'Today'} @ {pending_booking.booking_time or 'TBD'}"
        dur = pending_booking.duration_minutes or 60
        note = _clean_booking_notes(pending_booking.notes or "")
        bits.append(f"open booking: {when}, {dur} mins" + (f", notes={note}" if note else ""))

    user_lines = [h.get("content") for h in (history or []) if h.get("role") == "user"]
    if user_lines:
        first = (user_lines[0] or "").strip().replace("\n", " ")
        last = (user_lines[-1] or "").strip().replace("\n", " ")
        if first and first != last:
            bits.append(f"earlier today he said: {first[:120]}")
        if last:
            bits.append(f"latest before this: {last[:120]}")

    return " | ".join(bits)[:700]


def _same_visit_booking(existing, new_date: str) -> bool:
    """
    Reuse a pending booking only for the same visit day.
    Old pending rows from a previous day / already-arrived visit must not absorb a new chat.
    """
    if existing is None:
        return False
    notes = (existing.notes or "").lower()
    # He already got the door / arrived once on this booking — next chat is a new visit
    if "street_door=" in notes:
        return False
    today = datetime.date.today()
    existing_day = _booking_day(existing.booking_date, today)
    new_day = _booking_day(new_date, today)
    if existing_day != new_day:
        return False
    created = getattr(existing, "created_at", None)
    if created is not None:
        try:
            created_day = created.date() if hasattr(created, "date") else created
            # Stale pending from an earlier calendar day → new visit
            if created_day < today:
                return False
        except Exception:
            pass
    return True


def _clean_booking_notes(notes: str) -> str:
    """Drop internal flags; keep human-readable special requests for the model."""
    if not notes:
        return ""
    parts = []
    for chunk in re.split(r"\s*\|\s*", str(notes)):
        bit = chunk.strip()
        if not bit:
            continue
        low = bit.lower()
        if low == "model_alerted" or low.startswith("street_door="):
            continue
        parts.append(bit)
    return "; ".join(parts)


def _booking_summary_lines(booking, *, phone: str = "", channel: str = "", girl_name: str = "") -> list:
    """Compact booking summary for SMS / in-app: time, name, duration, extras."""
    lines = []
    girl_tag = f" for {girl_name}" if girl_name else ""
    lines.append(f"HablaChat booking:{girl_tag}".rstrip(":"))
    name = (booking.client_name or "").strip() or "Client"
    who = name
    if phone:
        who = f"{name} · {phone}"
    if channel:
        who = f"{who} ({channel.upper()})"
    lines.append(f"Name: {who}")
    when = f"{booking.booking_date or 'Today'} @ {booking.booking_time or 'TBD'}"
    lines.append(f"Time: {when}")
    mins = booking.duration_minutes or 60
    lines.append(f"Duration: {mins} mins")
    extras = _clean_booking_notes(booking.notes or "")
    if extras:
        lines.append(f"Notes: {extras}")
    elif (booking.service_name or "").strip() and (booking.service_name or "").strip().lower() not in (
        "massage session",
        "session",
    ):
        lines.append(f"Service: {booking.service_name.strip()}")
    return lines


def _client_confirmed_time(message: str, prior_time_saved: bool) -> bool:
    """True only when he agrees the time he will actually be there, not when he first shows interest."""
    lower = (message or "").lower().strip()
    has_time = bool(_TIME_RE.search(lower))
    if any(phrase in lower for phrase in _STRONG_CONFIRM) and (has_time or prior_time_saved):
        return True
    soft = re.sub(r"[^a-z\s']", "", lower).strip()
    return soft in _SOFT_CONFIRM and prior_time_saved

async def process_inbound_message(
    db: DBSession,
    phone_number: str,
    message_body: str,
    channel: str = "sms",
    client_name: Optional[str] = None,
    external_msg_id: Optional[str] = None,
    from_sim_number: Optional[str] = None,
    wa_instance: Optional[str] = None
):
    # Normalize phone number
    clean_phone = phone_number.replace("whatsapp:", "").strip()

    # Deduplicate webhook retries (claim inbound id early to limit double-replies)
    if external_msg_id:
        existing_msg = db.query(Message).filter(Message.twilio_sid == external_msg_id).first()
        if existing_msg:
            return {"status": "duplicate_ignored", "message_id": existing_msg.id}
    
    # 1. Lookup or Create Session
    session_obj = db.query(Session).filter(Session.phone_number == clean_phone).first()
    if not session_obj:
        session_obj = Session(
            phone_number=clean_phone,
            channel=channel,
            client_name=client_name or f"Client ({clean_phone[-4:]})",
            unread_count=0
        )
        db.add(session_obj)
        db.commit()
        db.refresh(session_obj)

    session_obj.unread_count += 1
    session_obj.last_message_at = datetime.datetime.utcnow()
    session_obj.channel = channel
    if client_name and not session_obj.client_name:
        session_obj.client_name = client_name

    matched_profile, owner_client_id = resolve_inbound_profile(db, from_sim_number, wa_instance)
    if owner_client_id:
        session_obj.owner_client_id = owner_client_id
    if from_sim_number:
        session_obj.owner_line = from_sim_number

    # 2. Record Customer Inbound Message
    client_msg = Message(
        session_id=session_obj.id,
        sender="client",
        content=message_body,
        status="received",
        twilio_sid=external_msg_id
    )
    db.add(client_msg)
    try:
        db.commit()
        db.refresh(client_msg)
    except Exception as commit_err:
        db.rollback()
        if external_msg_id:
            existing_msg = db.query(Message).filter(Message.twilio_sid == external_msg_id).first()
            if existing_msg:
                return {"status": "duplicate_ignored", "message_id": existing_msg.id}
        raise commit_err

    # Our own alerts to the model must not be treated as a client message.
    if message_body.startswith("HablaChat"):
        return {"status": "ignored", "reason": "own_alert"}

    # 2b. Detect SMS Verification / OTP Codes — never auto-reply with AI
    otp_keywords = (
        "verification code", "verify your", "otp", "one-time", "passcode",
        "login code", "security code", "confirmation code", "auth code",
        "do not share", "código de verificación", "código de verificação",
        "your code is", "tu código es", "seu código é"
    )
    lower_body = message_body.lower()
    code_match = re.search(r"\b(\d{4,8})\b", message_body)
    is_non_phone_sender = not re.sub(r"[\s+\-()]", "", clean_phone).isdigit() or len(re.sub(r"\D", "", clean_phone)) <= 6
    if any(k in lower_body for k in otp_keywords) or (is_non_phone_sender and code_match):
        client_msg.intent = "verification_otp"
        client_msg.status = "received"
        db.commit()
        code_hint = f" (Code: {code_match.group(1)})" if code_match else ""
        await ws_manager.broadcast("NEW_REVIEW_ITEM", {
            "session_id": session_obj.id,
            "client_name": f"🔑 Verification SMS{code_hint}",
            "phone_number": session_obj.phone_number,
            "client_message": message_body,
        })
        await ws_manager.broadcast("MESSAGE_RECEIVED", {
            "session_id": session_obj.id,
            "client_message": message_body,
            "status": "verification_otp"
        })
        return {
            "status": "verification_otp_captured",
            "code": code_match.group(1) if code_match else None,
            "message_id": client_msg.id
        }

    # Carrier / network noise (giffgaff plan tips, etc.) — never reply or invent a booking
    if is_non_phone_sender or any(k in lower_body for k in _CARRIER_NOISE):
        client_msg.intent = "carrier_noise"
        db.commit()
        await ws_manager.broadcast("MESSAGE_RECEIVED", {
            "session_id": session_obj.id,
            "client_message": message_body,
            "status": "carrier_noise_ignored",
        })
        return {"status": "carrier_noise_ignored", "message_id": client_msg.id}

    safety_report = (session_obj.safety_report or "").strip()
    if not safety_report:
        # Don't block the customer reply on ClientEye (can take many seconds).
        # Result lands on the session via WS for the next turn / UI.
        asyncio.create_task(_check_caller(session_obj.id, clean_phone))

    # 3. Fetch Settings
    auto_reply_setting = get_setting(db, "auto_reply_enabled", "true").lower() == "true"
    threshold_setting = float(get_setting(db, "confidence_threshold", "0.85"))
    system_prompt = get_setting(db, "system_prompt", "")
    language_setting = get_setting(db, "language", "Auto-detect (Match Client)")
    tone_setting = get_setting(db, "tone", "Warm & Luxurious Spa")
    signature_setting = get_setting(db, "custom_signature", "thanks babe x")

    # Same-day memory: keep enough history that morning → evening still connects
    history_msgs = (
        db.query(Message)
        .filter(Message.session_id == session_obj.id)
        .order_by(Message.id.desc())
        .limit(48)
        .all()
    )
    # Drop the just-inserted client message (newest)
    prior = list(reversed(history_msgs[1:])) if history_msgs else []
    today = datetime.datetime.utcnow().date()
    same_day = []
    older = []
    for m in prior:
        ts = getattr(m, "timestamp", None) or getattr(m, "inserted_at", None)
        try:
            day = ts.date() if ts is not None and hasattr(ts, "date") else today
        except Exception:
            day = today
        if day == today:
            same_day.append(m)
        else:
            older.append(m)
    # Prefer all of today's thread; pad with a little yesterday context if morning was thin
    chosen = same_day if same_day else prior[-24:]
    if same_day and len(same_day) < 8 and older:
        chosen = older[-6:] + same_day
    if len(chosen) > 36:
        chosen = chosen[-36:]
    formatted_history = []
    for m in chosen:
        role = "assistant" if m.sender in ["bot", "manager"] else "user"
        formatted_history.append({"role": role, "content": m.content})

    pending_booking = (
        db.query(Booking)
        .filter(Booking.session_id == session_obj.id, Booking.status == "pending")
        .order_by(Booking.id.desc())
        .first()
    )
    day_memory = _build_day_memory(formatted_history, pending_booking, session_obj)

    # Check uploaded photos & videos (from matched Agency profile, reply_wizard_json, or active Client)
    photo_urls = []
    entrance_video_url = ""
    escort_video_url = ""
    matched_girl_name = ""
    profile_alert_phone = ""
    profile_door = ""
    profile_location = ""
    profile_work_start = ""
    profile_work_finish = ""

    active_accounts = db.query(Client).filter(Client.status != "suspended").count()
    profile_unmatched = matched_profile is None and active_accounts > 1

    if matched_profile:
        wiz = matched_profile.get("wizard") or {}
        if matched_profile.get("system_prompt"):
            system_prompt = matched_profile["system_prompt"]
        if wiz.get("signoff"):
            signature_setting = wiz["signoff"]
        photo_urls = wiz.get("photo_urls") or []
        entrance_video_url = wiz.get("entrance_video_url") or ""
        escort_video_url = wiz.get("escort_video_url") or ""
        matched_girl_name = matched_profile.get("model_name") or wiz.get("model_name") or ""
        profile_alert_phone = (wiz.get("alert_phone") or "").strip()
        profile_door = (wiz.get("door_number") or "").strip()
        profile_location = (wiz.get("road_postcode") or "").strip()
        profile_work_start = (wiz.get("work_start") or "").strip()
        profile_work_finish = (wiz.get("work_finish") or "").strip()
    elif profile_unmatched:
        system_prompt = (
            "This message is not tied to a saved profile. "
            "Do not mention rates, an address, a door, photos, or any girl's details."
        )
        signature_setting = ""

    if active_accounts > 1:
        pass
    elif not photo_urls and not entrance_video_url and not escort_video_url:
        try:
            wizard_raw = get_setting(db, "reply_wizard_json", "")
            if wizard_raw:
                wizard_obj = json.loads(wizard_raw)
                if not profile_location:
                    profile_location = (wizard_obj.get("road_postcode") or "").strip()
                photo_urls = wizard_obj.get("photo_urls") or []
                entrance_video_url = wizard_obj.get("entrance_video_url") or ""
                escort_video_url = wizard_obj.get("escort_video_url") or ""
        except Exception:
            pass
    if active_accounts <= 1 and (not photo_urls or not entrance_video_url):
        try:
            active_client = db.query(Client).filter(Client.status == "active").order_by(Client.id.desc()).first()
            if active_client:
                if not photo_urls and active_client.photo_urls:
                    photo_urls = json.loads(active_client.photo_urls)
                if not entrance_video_url and active_client.entrance_video_url:
                    entrance_video_url = active_client.entrance_video_url
        except Exception:
            pass

    if not profile_location and active_accounts <= 1:
        try:
            wizard_raw = get_setting(db, "reply_wizard_json", "")
            if wizard_raw:
                profile_location = (json.loads(wizard_raw).get("road_postcode") or "").strip()
        except Exception:
            pass

    # He is outside. Text her real number, then wait for her to send wait-5 or the door from the chat.
    if is_street_arrival(message_body):
        from app.street import (
            arrival_client_reply,
            door_label_from_settings,
            minutes_until,
            remember_street_door,
            should_alert_street,
            street_alert_text,
        )

        minutes = minutes_until(message_body)
        door = door_label_from_settings(db, profile_door)
        remember_street_door(db, session_obj.id, door)
        client_msg.intent = "street_arrival"
        client_msg.status = "processed"
        on_site_reply = arrival_client_reply(message_body, door)
        bot_msg = Message(
            session_id=session_obj.id,
            sender="bot",
            content=on_site_reply,
            intent="street_arrival",
            confidence=0.99,
            status="pending",
        )
        db.add(bot_msg)
        db.commit()
        db.refresh(bot_msg)
        try:
            sid = dispatch_sms(
                to_number=session_obj.phone_number,
                body=on_site_reply,
                from_number=from_sim_number,
            )
            if is_failed_sms_id(sid):
                raise SmsSendError(sid)
            bot_msg.twilio_sid = sid
            bot_msg.status = outbound_status_for_sid(sid, "sms")
            db.commit()
        except Exception as send_err:
            logger.warning("Street arrival reply failed: %s", send_err)
            bot_msg.status = "failed"
            db.commit()

        alert_phone = (profile_alert_phone or "").strip()
        if not profile_unmatched:
            alert_phone = (alert_phone or get_setting(db, "alert_phone", "") or os.getenv("ALERT_PHONE_NUMBER", "")).strip()
        if (
            alert_phone
            and alert_phone.replace(" ", "") != session_obj.phone_number.replace(" ", "")
            and should_alert_street(db, session_obj.id, client_msg.id, minutes)
        ):
            try:
                dispatch_sms(
                    to_number=alert_phone,
                    body=street_alert_text(session_obj.phone_number, minutes),
                    from_number=from_sim_number,
                )
            except Exception as alert_err:
                logger.warning(f"Street alert SMS failed: {alert_err}")

        await ws_manager.broadcast("STREET_ARRIVAL", {
            "session_id": session_obj.id,
            "client_message": message_body,
            "minutes": minutes,
        })
        await ws_manager.broadcast("MESSAGE_SENT", {
            "session_id": session_obj.id,
            "content": on_site_reply,
            "sender": "bot",
        })
        return {"status": "street_arrival", "message_id": client_msg.id}

    # She confirmed this time in the app. Keep replying, just shorter, because the time is already agreed.
    model_confirmed = (
        db.query(Booking)
        .filter(Booking.session_id == session_obj.id, Booking.status == "confirmed")
        .first()
        is not None
    )

    if profile_unmatched:
        client_msg.status = "pending_review"
        client_msg.intent = "unmatched_profile"
        client_msg.confidence = 0.0
        db.commit()
        review_item = ReviewItem(
            message_id=client_msg.id,
            session_id=session_obj.id,
            proposed_reply="",
            review_reason="This message did not match a girl's line, so it was held instead of using another profile.",
            confidence=0.0,
            intent="unmatched_profile",
            status="pending",
        )
        db.add(review_item)
        db.commit()
        await ws_manager.broadcast("NEW_REVIEW_ITEM", {
            "review_id": review_item.id,
            "session_id": session_obj.id,
            "client_name": session_obj.client_name,
            "phone_number": session_obj.phone_number,
            "client_message": message_body,
            "proposed_reply": "",
            "review_reason": review_item.review_reason,
            "intent": "unmatched_profile",
            "confidence": 0.0,
        })
        return {
            "status": "queued_for_review",
            "review_id": review_item.id,
            "proposed_reply": "",
            "intent": "unmatched_profile",
        }

    if owner_client_id:
        billing = db.query(Client).filter(Client.id == owner_client_id).first()
        trial_over = bool(
            billing
            and not billing.paid_at
            and (
                (billing.trial_ends_at and not is_open_trial(billing))
                or (billing.status or "").lower() == "pending"
            )
        )
        if trial_over:
            client_msg.intent = "trial_ended"
            client_msg.status = "received"
            db.commit()
            await ws_manager.broadcast("TRIAL_ENDED", {
                "session_id": session_obj.id,
                "client_id": owner_client_id,
                "phone_number": session_obj.phone_number,
                "client_message": message_body,
            })
            return {"status": "trial_ended", "message_id": client_msg.id}

    # 4. Venice AI Analysis
    analysis = claude_engine.analyze_message(
        message_body=message_body,
        history=formatted_history,
        custom_prompt=system_prompt if system_prompt else None,
        language=language_setting,
        tone=tone_setting,
        signature=signature_setting,
        has_photos=bool(photo_urls),
        channel=channel,
        winding_down=model_confirmed,
        saved_location=profile_location,
        work_start=profile_work_start,
        work_finish=profile_work_finish,
        model_name=matched_girl_name,
        door_number=profile_door,
        safety_report=safety_report,
        day_memory=day_memory,
    )

    analysis, hours_alert = apply_hours(
        analysis,
        message_body,
        formatted_history,
        profile_work_start,
        profile_work_finish,
    )
    if hours_alert:
        already_hours = (
            db.query(ReviewItem)
            .filter(
                ReviewItem.session_id == session_obj.id,
                ReviewItem.review_reason == "He still wants a time outside her working hours.",
            )
            .first()
        )
        if already_hours:
            hours_alert = None

    client_msg.intent = analysis.intent
    client_msg.confidence = analysis.confidence

    # Determine if review is needed
    needs_review = (
        analysis.requires_human_review
        or not auto_reply_setting
        or (analysis.confidence < threshold_setting)
    )

    if needs_review:
        # Create Review Item
        client_msg.status = "pending_review"
        db.commit()

        review_item = ReviewItem(
            message_id=client_msg.id,
            session_id=session_obj.id,
            proposed_reply=analysis.reply_text,
            review_reason=analysis.review_reason or ("Low confidence score" if analysis.confidence < threshold_setting else "Manual review policy active"),
            confidence=analysis.confidence,
            intent=analysis.intent,
            status="pending"
        )
        db.add(review_item)
        db.commit()
        db.refresh(review_item)

        if hours_alert:
            alert_phone = (profile_alert_phone or "").strip()
            if active_accounts <= 1:
                alert_phone = (alert_phone or get_setting(db, "alert_phone", "") or os.getenv("ALERT_PHONE_NUMBER", "")).strip()
            client_number = (session_obj.phone_number or "").replace(" ", "")
            if alert_phone and alert_phone.replace(" ", "") != client_number:
                dispatch_sms(to_number=alert_phone, body=hours_alert, from_number=from_sim_number)

        # Broadcast via WebSocket to PWA
        await ws_manager.broadcast("NEW_REVIEW_ITEM", {
            "review_id": review_item.id,
            "session_id": session_obj.id,
            "client_name": session_obj.client_name,
            "phone_number": session_obj.phone_number,
            "client_message": message_body,
            "proposed_reply": analysis.reply_text,
            "review_reason": review_item.review_reason,
            "intent": analysis.intent,
            "confidence": analysis.confidence
        })

        return {
            "status": "queued_for_review",
            "review_id": review_item.id,
            "proposed_reply": analysis.reply_text,
            "intent": analysis.intent
        }

    else:
        # Auto Send AI Reply
        client_msg.status = "processed"
        
        bot_msg = Message(
            session_id=session_obj.id,
            sender="bot",
            content=analysis.reply_text,
            intent=analysis.intent,
            confidence=analysis.confidence,
            status="pending"
        )
        db.add(bot_msg)
        db.commit()
        db.refresh(bot_msg)

        # Attach photo or video on WhatsApp when client asks for pics, video, or arrival directions
        photo_keywords = ("photo", "pic", "picture", "selfie", "foto", "imagem", "image")
        video_keywords = ("video", "vid", "vídeo")
        arrival_keywords = (
            "outside", "arrived", "at the door", "entrance", "how to arrive",
            "directions", "find you", "which door", "afuera", "llegue", "llegué",
            "puerta", "como llegar", "cheguei", "rua", "entrada", "como chegar"
        )
        base_host = os.getenv("PUBLIC_BASE_URL", "https://hablachat2026.vercel.app").rstrip("/")
        def _abs_url(u: str) -> str:
            return f"{base_host}{u}" if u.startswith("/") else u

        attachments = None
        media_type = "image"
        msg_lower = message_body.lower()
        if channel == "whatsapp":
            if photo_urls and any(k in msg_lower for k in photo_keywords):
                attachments = [_abs_url(photo_urls[0])]
                media_type = "image"
            elif escort_video_url and any(k in msg_lower for k in video_keywords):
                attachments = [_abs_url(escort_video_url)]
                media_type = "video"
            elif entrance_video_url and any(k in msg_lower for k in arrival_keywords):
                attachments = [_abs_url(entrance_video_url)]
                media_type = "video"

        # Send via WhatsApp (Evolution API) or SMS (httpSMS / Zernio)
        try:
            send_instance = (wa_instance or "").strip()
            if not send_instance and matched_profile:
                send_instance = (matched_profile.get("whatsapp_instance") or "").strip() or None
            if channel == "whatsapp" and whatsapp_service.is_configured():
                if attachments:
                    twilio_sid = whatsapp_service.send_media(
                        to_number=session_obj.phone_number,
                        media_url=attachments[0],
                        caption=analysis.reply_text,
                        instance=send_instance,
                        mediatype=media_type
                    )
                else:
                    twilio_sid = whatsapp_service.send_text(
                        to_number=session_obj.phone_number,
                        body=analysis.reply_text,
                        instance=send_instance
                    )
            else:
                twilio_sid = dispatch_sms(
                    to_number=session_obj.phone_number,
                    body=analysis.reply_text,
                    from_number=from_sim_number,
                    attachments=attachments
                )
            if is_failed_sms_id(twilio_sid) or (twilio_sid or "").upper().startswith("WA_ERR"):
                raise SmsSendError(twilio_sid)
            bot_msg.twilio_sid = twilio_sid
            bot_msg.status = outbound_status_for_sid(twilio_sid, channel)
            db.commit()
        except Exception as send_err:
            logger.error("Auto-reply send failed for session %s: %s", session_obj.id, send_err)
            bot_msg.status = "failed"
            db.commit()
            return {
                "status": "send_failed",
                "reply_text": analysis.reply_text,
                "message_id": bot_msg.id,
                "error": str(send_err)[:200],
            }

        # Handle Extracted Booking if present (update existing pending booking for this session instead of duplicating)
        if analysis.extracted_booking:
            eb = analysis.extracted_booking
            new_date = eb.requested_date or "Today"
            new_time = _normalize_booking_time(eb.requested_time or "", message_body)
            new_dur = eb.duration_minutes or 60
            # Ignore phantom bookings with no real clock/ASAP (e.g. LLM copied "available now")
            has_substance = _time_rank(new_time) >= 2 or bool(_clean_booking_notes(eb.notes or ""))
            if has_substance:
                # Prefer today's ISO date when the model says "Today"
                if str(new_date).strip().lower() in ("today", "tonight"):
                    new_date = datetime.date.today().isoformat()
                existing_booking = (
                    db.query(Booking)
                    .filter(Booking.session_id == session_obj.id, Booking.status == "pending")
                    .order_by(Booking.id.desc())
                    .first()
                )
                should_alert = False
                prior_time_saved = False
                reuse = _same_visit_booking(existing_booking, new_date)
                if existing_booking and not reuse:
                    # Previous-day pending left open — close it so tonight gets a clean card
                    existing_booking.status = "cancelled"
                    note = _clean_booking_notes(existing_booking.notes or "")
                    tag = "auto_closed_stale_pending"
                    existing_booking.notes = f"{note} | {tag}".strip(" |") if note else tag
                    db.commit()
                    existing_booking = None
                if existing_booking and reuse:
                    prior_time_saved = _time_is_real(existing_booking.booking_time)
                    if eb.client_name and not str(eb.client_name).lower().startswith("valued"):
                        existing_booking.client_name = eb.client_name
                    existing_booking.booking_date = new_date
                    # Never replace a real clock (8:00 PM) with "now" / TBD
                    if _time_rank(new_time) > _time_rank(existing_booking.booking_time):
                        existing_booking.booking_time = new_time
                    elif _time_rank(new_time) == _time_rank(existing_booking.booking_time) and _time_rank(new_time) >= 2:
                        existing_booking.booking_time = new_time
                    if eb.duration_minutes:
                        existing_booking.duration_minutes = new_dur
                    if eb.notes:
                        clean_new = _clean_booking_notes(eb.notes)
                        if clean_new:
                            prev_clean = _clean_booking_notes(existing_booking.notes or "")
                            flagged = "model_alerted" in (existing_booking.notes or "")
                            # Same-day refine: keep notes; do not endlessly concatenate duplicates
                            merged = clean_new if not prev_clean else (
                                prev_clean if clean_new.lower() in prev_clean.lower() else f"{prev_clean}; {clean_new}"
                            )
                            existing_booking.notes = f"{merged} | model_alerted" if flagged else merged
                    db.commit()
                    booking = existing_booking
                else:
                    booking = Booking(
                        session_id=session_obj.id,
                        client_name=eb.client_name or session_obj.client_name or "Valued Guest",
                        phone_number=session_obj.phone_number,
                        service_name=eb.service_type or "Massage Session",
                        booking_date=new_date,
                        booking_time=new_time,
                        duration_minutes=new_dur,
                        party_size=eb.party_size or 1,
                        status="pending",
                        notes=_clean_booking_notes(eb.notes or "") or eb.notes,
                    )
                    db.add(booking)
                    db.commit()
                    db.refresh(booking)

                already_alerted = "model_alerted" in (booking.notes or "")
                should_alert = (
                    _time_is_real(booking.booking_time)
                    and _client_confirmed_time(message_body, prior_time_saved)
                    and not already_alerted
                )
                if should_alert:
                    booking.notes = f"{(booking.notes or '').strip()} | model_alerted".strip(" |")
                    db.commit()

                summary_lines = _booking_summary_lines(
                    booking,
                    phone=session_obj.phone_number,
                    channel=session_obj.channel or channel,
                    girl_name=matched_girl_name or "",
                )
                await ws_manager.broadcast("BOOKING_CREATED", {
                    "booking_id": booking.id,
                    "session_id": session_obj.id,
                    "client_name": booking.client_name,
                    "phone_number": session_obj.phone_number,
                    "service_name": booking.service_name,
                    "booking_date": booking.booking_date,
                    "booking_time": booking.booking_time,
                    "duration_minutes": booking.duration_minutes,
                    "notes": _clean_booking_notes(booking.notes or ""),
                    "summary": "\n".join(summary_lines),
                })

                # Text the model's own phone only after he confirms the time.
                # This never stops replies to the client; the chat stays open.
                alert_phone = (profile_alert_phone or "").strip()
                if active_accounts <= 1:
                    alert_phone = (alert_phone or get_setting(db, "alert_phone", "") or os.getenv("ALERT_PHONE_NUMBER", "")).strip()
                if should_alert and alert_phone and alert_phone.replace(" ", "") != session_obj.phone_number.replace(" ", ""):
                    alert_text = "\n".join(summary_lines)
                    try:
                        dispatch_sms(
                            to_number=alert_phone,
                            body=alert_text,
                            from_number=from_sim_number
                        )
                    except Exception as alert_err:
                        logger.warning(f"Booking alert SMS failed: {alert_err}")

        # Broadcast message to PWA
        await ws_manager.broadcast("MESSAGE_RECEIVED", {
            "session_id": session_obj.id,
            "client_message": message_body,
            "bot_reply": analysis.reply_text,
            "status": "auto_sent"
        })

        return {
            "status": "auto_replied",
            "reply_text": analysis.reply_text,
            "twilio_sid": twilio_sid
        }


@router.post("/telnyx")
async def telnyx_webhook(
    request: Request,
    db: DBSession = Depends(get_db)
):
    """
    Telnyx Webhook Receiver for Instant SMS.
    """
    try:
        data = await request.json()
        payload = data.get("data", {}).get("payload", {})
        from_num = payload.get("from", {}).get("phone_number", "")
        text_body = payload.get("text", "")
        if from_num and text_body:
            res = await process_inbound_message(
                db=db,
                phone_number=from_num,
                message_body=text_body,
                channel="sms"
            )
            return {"status": "ok", "result": res}
    except Exception as e:
        logger.error(f"Telnyx webhook parse error: {e}")
    return {"status": "ok"}


@router.post("/zernio")
async def zernio_webhook(
    request: Request,
    db: DBSession = Depends(get_db)
):
    """
    Zernio Webhook Receiver for Inbound SMS & Unified Messaging (message.received).
    """
    try:
        data = await request.json()
        event_type = data.get("event", "")
        if event_type and event_type != "message.received":
            return {"status": "ignored", "event": event_type}

        msg = data.get("message", {})
        if msg.get("direction") == "outgoing":
            return {"status": "ignored", "reason": "outgoing"}

        sender = msg.get("sender", {})
        from_num = sender.get("phoneNumber") or sender.get("id") or data.get("from", "")
        text_body = msg.get("text") or data.get("text", "")
        platform = msg.get("platform") or "sms"
        sender_name = sender.get("name") or None
        ext_id = msg.get("id") or msg.get("platformMessageId") or None

        if from_num and text_body:
            res = await process_inbound_message(
                db=db,
                phone_number=from_num,
                message_body=text_body,
                channel=platform,
                client_name=sender_name,
                external_msg_id=ext_id
            )
            return {"status": "ok", "result": res}
    except Exception as e:
        logger.error(f"Zernio webhook parse error: {e}")
    return {"status": "ok"}


async def _process_httpsms_inbound(
    phone_number: str,
    message_body: str,
    external_msg_id: Optional[str],
    from_sim_number: Optional[str],
) -> None:
    """Run inbound SMS handling after the webhook ACK (own DB session)."""
    db = SessionLocal()
    try:
        await process_inbound_message(
            db=db,
            phone_number=phone_number,
            message_body=message_body,
            channel="sms",
            external_msg_id=external_msg_id,
            from_sim_number=from_sim_number,
        )
    except Exception as e:
        logger.exception("httpSMS background process failed: %s", e)
    finally:
        db.close()


def _apply_httpsms_outbound_status(ext_id: Optional[str], event_type: str, payload: dict) -> dict:
    """Flip HablaChat outbound rows from queued → sent/failed when the SIM phone reports back."""
    if not ext_id:
        return {"status": "ignored", "reason": "no_id"}
    event = (event_type or "").lower()
    raw_status = str(payload.get("status") or "").lower()
    if "fail" in event or "expired" in event or raw_status in ("failed", "expired", "undeliverable"):
        new_status = "failed"
    elif "sent" in event or "deliver" in event or raw_status in ("sent", "delivered"):
        new_status = "sent"
    else:
        return {"status": "ignored", "event": event_type}

    db = SessionLocal()
    try:
        msg = db.query(Message).filter(Message.twilio_sid == ext_id).first()
        if not msg:
            return {"status": "not_found", "id": ext_id}
        if msg.status == new_status:
            return {"status": "unchanged", "message_id": msg.id}
        # Don't downgrade a failed/sent row back to queued
        if msg.status == "failed" and new_status == "sent":
            pass
        elif msg.status in ("sent", "failed") and new_status == "sent" and msg.status == "sent":
            return {"status": "unchanged", "message_id": msg.id}
        msg.status = new_status
        db.commit()
        return {"status": "updated", "message_id": msg.id, "new_status": new_status}
    except Exception as e:
        logger.exception("httpSMS outbound status update failed: %s", e)
        db.rollback()
        return {"status": "error"}
    finally:
        db.close()


@router.post("/httpsms")
async def httpsms_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
):
    """
    httpSMS Central SIM Hub Webhook Receiver.

    Inbound: message.phone.received
    Outbound delivery truth: message.phone.sent / delivered / failed / expired
    ACK immediately — httpSMS times out at 10s; LLM reply often takes longer.
    """
    try:
        data = await request.json()
        event_type = (data.get("type") or "").strip()
        payload = data.get("data") if isinstance(data.get("data"), dict) else {}
        # Prefer the SMS message id inside data — data.id at the top is only the CloudEvent id
        message_id = (
            payload.get("id")
            or payload.get("message_id")
            or None
        )

        # Outbound lifecycle — update queued → sent/failed so UI stops saying Waiting on SIM
        outbound_events = (
            "message.phone.sent",
            "message.phone.delivered",
            "message.send.failed",
            "message.send.expired",
        )
        if event_type in outbound_events or (
            event_type.startswith("message.")
            and any(x in event_type for x in ("sent", "deliver", "fail", "expir"))
            and "received" not in event_type
        ):
            result = _apply_httpsms_outbound_status(message_id, event_type, payload or {})
            return result

        if event_type and event_type != "message.phone.received":
            return {"status": "ignored", "event": event_type}

        from_num = payload.get("contact") or payload.get("from", "")
        owner_sim = payload.get("owner") or payload.get("to") or None
        text_body = payload.get("content") or payload.get("message", "")

        if from_num and text_body:
            background_tasks.add_task(
                _process_httpsms_inbound,
                from_num,
                text_body,
                message_id,
                owner_sim,
            )
            return {"status": "accepted"}
    except Exception as e:
        logger.error(f"httpSMS webhook parse error: {e}")
    return {"status": "ok"}


async def _process_whatsapp_inbound(
    phone_number: str,
    message_body: str,
    client_name: Optional[str],
    external_msg_id: Optional[str],
    wa_instance: Optional[str],
) -> None:
    db = SessionLocal()
    try:
        await process_inbound_message(
            db=db,
            phone_number=phone_number,
            message_body=message_body,
            channel="whatsapp",
            client_name=client_name,
            external_msg_id=external_msg_id,
            wa_instance=wa_instance,
        )
    except Exception as e:
        logger.exception("WhatsApp background process failed: %s", e)
    finally:
        db.close()


@router.post("/whatsapp")
async def whatsapp_webhook(
    request: Request,
    background_tasks: BackgroundTasks,
):
    """
    Evolution API v2 WhatsApp Webhook Receiver (messages.upsert / MESSAGES_UPSERT).
    ACK fast — same cold-start/LLM risk as httpSMS.
    """
    try:
        data = await request.json()
        event_name = (data.get("event") or "").lower()
        if event_name and event_name not in ("messages.upsert", "messages_upsert"):
            return {"status": "ignored", "event": event_name}

        instance_name = data.get("instance") or None
        payload = data.get("data", {})
        key = payload.get("key", {})
        if key.get("fromMe"):
            return {"status": "ignored", "reason": "fromMe"}

        remote_jid = key.get("remoteJid") or ""
        if "@g.us" in remote_jid or not remote_jid:
            return {"status": "ignored", "reason": "group_or_empty"}

        raw_digits = remote_jid.split("@")[0]
        from_num = f"+{raw_digits}" if not raw_digits.startswith("+") else raw_digits

        msg_obj = payload.get("message", {})
        text_body = (
            msg_obj.get("conversation")
            or msg_obj.get("extendedTextMessage", {}).get("text")
            or msg_obj.get("imageMessage", {}).get("caption")
            or ""
        ).strip()
        push_name = payload.get("pushName") or None
        ext_id = key.get("id") or None

        if from_num and text_body:
            background_tasks.add_task(
                _process_whatsapp_inbound,
                from_num,
                text_body,
                push_name,
                ext_id,
                instance_name,
            )
            return {"status": "accepted"}
    except Exception as e:
        logger.error(f"WhatsApp webhook parse error: {e}")
    return {"status": "ok"}

@router.post("/simulator", dependencies=[Depends(require_auth)])
async def simulator_webhook(
    payload: SimulatorRequest,
    db: DBSession = Depends(get_db)
):
    """
    Simulator endpoint to test customer messages from the PWA Admin UI.
    """
    res = await process_inbound_message(
        db=db,
        phone_number=payload.phone_number,
        message_body=payload.message_body,
        channel=payload.channel,
        client_name=payload.client_name
    )
    return {"status": "success", "result": res}
