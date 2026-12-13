"""Street-arrival alerts and the two replies the model sends from the chat."""
import json
import re
from typing import Optional

from app.models import Booking, BotSetting, Message

_STREET_PHRASES = (
    "in the street",
    "on the street",
    "in the road",
    "on the road",
    "i'm outside",
    "im outside",
    "i am outside",
    "outside now",
    "i'm here",
    "im here",
    "i am here",
    "here now",
    "at the door",
    "arrived",
    "i've arrived",
    "ive arrived",
    "round the corner",
    "down the road",
    "going up",
    "i'm going up",
    "im going up",
    "coming up",
    "on the stairs",
    "up the stairs",
    "in the building",
    "in the block",
    "inside now",
    "open for me",
    "open the door",
    "let me in",
    "buzz me",
    "buzz you",
    "ábreme",
    "abreme",
    "abre la puerta",
    "abre para",
    "abre pra",
    "voy subiendo",
    "estoy subiendo",
    "subiendo",
    "en el edificio",
    "en la puerta",
    "na porta",
    "no predio",
    "no prédio",
    "subindo",
)
_NOT_THERE = ("not outside", "not here", "not in the street", "not arrived", "not on the street")
_MINUTES_RE = re.compile(r"\b(\d{1,3})\s*(?:min|mins|minutes|minute)\b", re.I)
_IN_RE = re.compile(r"\bin\s+(\d{1,3})\b", re.I)
_HOURS_RE = re.compile(r"\b(?:hour|hours|hr|hrs)\b", re.I)
WAIT_MESSAGE = "Please wait 5 mins"


def is_street_arrival(text: str) -> bool:
    lower = (text or "").lower()
    if any(phrase in lower for phrase in _NOT_THERE):
        return False
    return any(phrase in lower for phrase in _STREET_PHRASES)


def arrival_client_reply(text: str, door: str = "") -> str:
    """Short on-site reply. Never send postcode, street, or a new time."""
    lower = (text or "").lower()
    place = (door or "").strip() or "the door"
    if any(phrase in lower for phrase in (
        "going up", "coming up", "stairs", "subiendo", "subindo",
        "in the building", "en el edificio", "no predio", "no prédio",
    )):
        return f"Ok babe it's {place} x"
    if any(phrase in lower for phrase in (
        "open for me", "open the door", "let me in", "buzz",
        "ábreme", "abreme", "abre la", "abre para", "abre pra",
    )):
        return "One moment babe x"
    return "One moment babe x"


def minutes_until(text: str) -> Optional[int]:
    match = _MINUTES_RE.search(text or "")
    if match:
        return int(match.group(1))
    if _HOURS_RE.search(text or ""):
        return None
    match = _IN_RE.search(text or "")
    if match and int(match.group(1)) <= 180:
        return int(match.group(1))
    return None


def street_alert_text(phone: str, minutes: Optional[int]) -> str:
    when = f"Be there in {minutes} minutes." if minutes else "Be there now."
    return f"HablaChat: he is in the street.\n{when}\nClient: {phone}"


def door_label_from_settings(db, profile_door: str = "") -> str:
    door = (profile_door or "").strip()
    if door:
        return door
    raw = ""
    setting = db.query(BotSetting).filter(BotSetting.key == "reply_wizard_json").first()
    if setting:
        raw = setting.value or ""
    if raw:
        try:
            door = (json.loads(raw).get("door_number") or "").strip()
        except Exception:
            door = ""
    return door or "Door 5"


def come_to_door_message(door: str) -> str:
    return f"Come now to {(door or 'Door 5').strip()}"


def remember_street_door(db, session_id: int, door: str) -> None:
    booking = (
        db.query(Booking)
        .filter(Booking.session_id == session_id, Booking.status != "cancelled")
        .order_by(Booking.id.desc())
        .first()
    )
    if not booking:
        return
    notes = re.sub(r"\bstreet_door=[^|]*", "", booking.notes or "")
    notes = re.sub(r"\s+\|\s+", " | ", notes).strip(" |")
    booking.notes = f"{notes} | street_door={door}".strip(" |")


def stored_street_door(db, session_id: int) -> str:
    booking = (
        db.query(Booking)
        .filter(Booking.session_id == session_id)
        .order_by(Booking.id.desc())
        .first()
    )
    if not booking or not booking.notes:
        return ""
    match = re.search(r"street_door=([^|]+)", booking.notes)
    return match.group(1).strip() if match else ""


def street_actions_for_session(db, session_id: int) -> dict:
    messages = (
        db.query(Message)
        .filter(Message.session_id == session_id)
        .order_by(Message.id.asc())
        .all()
    )
    last_client_index = -1
    for index, message in enumerate(messages):
        if message.sender == "client":
            last_client_index = index
    show = False
    if last_client_index >= 0:
        last_client = messages[last_client_index]
        arrived = last_client.intent == "street_arrival" or is_street_arrival(last_client.content)
        manager_replied = any(message.sender == "manager" for message in messages[last_client_index + 1:])
        show = arrived and not manager_replied
    door = stored_street_door(db, session_id) or door_label_from_settings(db)
    return {
        "show": show,
        "door_number": door,
        "wait_message": WAIT_MESSAGE,
        "door_message": come_to_door_message(door),
    }


def should_alert_street(db, session_id: int, current_message_id: int, minutes: Optional[int]) -> bool:
    previous = (
        db.query(Message)
        .filter(
            Message.session_id == session_id,
            Message.sender == "client",
            Message.id != current_message_id,
        )
        .order_by(Message.id.desc())
        .first()
    )
    if not previous or not (previous.intent == "street_arrival" or is_street_arrival(previous.content)):
        return True
    return minutes_until(previous.content) != minutes
