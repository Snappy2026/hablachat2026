import datetime
import json
import os
import re
import uuid
import requests
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session as DBSession

from app.auth import require_auth
from app.database import get_db
from app.models import BotSetting, Client
from app.phones import assert_account_lines
from app.schemas import SettingsOut, SettingsUpdate
from app.config import settings as env_settings
from app.services.claude_engine import DEFAULT_SYSTEM_PROMPT

router = APIRouter(prefix="/api/settings", tags=["Bot Settings"], dependencies=[Depends(require_auth)])

def get_db_setting(db: DBSession, key: str, default: str) -> str:
    s = db.query(BotSetting).filter(BotSetting.key == key).first()
    return s.value if s else default

def set_db_setting(db: DBSession, key: str, value: str):
    s = db.query(BotSetting).filter(BotSetting.key == key).first()
    if s:
        s.value = value
        s.updated_at = datetime.datetime.utcnow()
    else:
        s = BotSetting(key=key, value=value)
        db.add(s)
    db.commit()


def _client_from_user(db: DBSession, user: dict):
    """The model who is signed in. Master admin is not one girl account."""
    if not user or user.get("role") == "master_admin":
        return None
    client_id = user.get("client_id")
    if client_id:
        client = db.query(Client).filter(Client.id == int(client_id)).first()
        if client:
            return client
    email = (user.get("email") or "").strip().lower()
    if not email:
        return None
    return db.query(Client).filter(func.lower(Client.email) == email).first()


def _profile_key(client_id: int) -> str:
    return f"client_profile_{client_id}"


def _shared_profiles(db: DBSession):
    raw = get_db_setting(db, "agency_profiles_json", "")
    if not raw:
        return []
    try:
        data = json.loads(raw)
        return data if isinstance(data, list) else []
    except Exception:
        return []


def _blank_profile(client: Client) -> dict:
    wizard = blank_wizard(client.model_name or "")
    if client.photo_urls:
        try:
            saved_photos = json.loads(client.photo_urls)
            if isinstance(saved_photos, list):
                wizard["photo_urls"] = saved_photos
        except Exception:
            pass
    if client.entrance_video_url:
        wizard["entrance_video_url"] = client.entrance_video_url
    return {
        "id": f"girl-{client.id}",
        "owner_client_id": client.id,
        "model_name": client.model_name or "",
        "line_number": "",
        "whatsapp_instance": "",
        "wizard": wizard,
        "system_prompt": "",
    }


def _profile_belongs_to(profile: dict, client: Client) -> bool:
    if profile.get("owner_client_id") == client.id:
        return True
    name = (client.model_name or "").strip().lower()
    profile_name = (profile.get("model_name") or (profile.get("wizard") or {}).get("model_name") or "").strip().lower()
    return bool(name) and profile_name == name and not profile.get("owner_client_id")


def owned_profiles(db: DBSession, client: Client):
    """Profiles saved on this model's account. Never another model's setup."""
    raw = get_db_setting(db, _profile_key(client.id), "")
    if raw:
        try:
            data = json.loads(raw)
            if isinstance(data, dict):
                data = [data]
            if isinstance(data, list) and data:
                return data
        except Exception:
            pass
    claimed = []
    for profile in _shared_profiles(db):
        if _profile_belongs_to(profile, client):
            claimed.append({**profile, "owner_client_id": client.id})
    if not claimed:
        claimed = [_blank_profile(client)]
    set_db_setting(db, _profile_key(client.id), json.dumps(claimed))
    return claimed


def _store_owned_profiles(db: DBSession, client: Client, profiles: list):
    for profile in profiles:
        profile["owner_client_id"] = client.id
    set_db_setting(db, _profile_key(client.id), json.dumps(profiles))
    wizard = (profiles[0].get("wizard") if profiles else None) or {}
    client.photo_urls = json.dumps((wizard.get("photo_urls") or [])[:5])
    if wizard.get("entrance_video_url"):
        client.entrance_video_url = wizard.get("entrance_video_url")
    if wizard.get("model_name"):
        client.model_name = wizard.get("model_name")
    db.commit()
    shared = [p for p in _shared_profiles(db) if not _profile_belongs_to(p, client)]
    set_db_setting(db, "agency_profiles_json", json.dumps(shared + profiles))


@router.get("", response_model=SettingsOut)
def get_settings(db: DBSession = Depends(get_db), user: dict = Depends(require_auth)):
    auto_reply = get_db_setting(db, "auto_reply_enabled", "true").lower() == "true"
    threshold = float(get_db_setting(db, "confidence_threshold", "0.85"))
    prompt = get_db_setting(db, "system_prompt", DEFAULT_SYSTEM_PROMPT)
    lang = get_db_setting(db, "language", "Auto-detect (Match Client)")
    tone_val = get_db_setting(db, "tone", "Warm & Luxurious Spa")
    sig = get_db_setting(db, "custom_signature", "")
    client = _client_from_user(db, user)
    if client:
        own = owned_profiles(db, client)
        if own:
            sig = ((own[0].get("wizard") or {}).get("signoff") or "")

    anthropic_ok = bool(env_settings.ANTHROPIC_API_KEY and not env_settings.ANTHROPIC_API_KEY.startswith("your_"))
    venice_ok = bool(env_settings.VENICE_API_KEY and not env_settings.VENICE_API_KEY.startswith("your_"))
    moonshot_ok = bool(env_settings.MOONSHOT_API_KEY and not env_settings.MOONSHOT_API_KEY.startswith("your_"))
    telnyx_ok = bool(env_settings.TELNYX_API_KEY and not env_settings.TELNYX_API_KEY.startswith("your_"))

    return SettingsOut(
        auto_reply_enabled=auto_reply,
        confidence_threshold=threshold,
        system_prompt=prompt,
        language=lang,
        tone=tone_val,
        custom_signature=sig,
        anthropic_api_key_configured=anthropic_ok,
        venice_api_key_configured=venice_ok,
        moonshot_api_key_configured=moonshot_ok,
        telnyx_configured=telnyx_ok
    )

@router.put("", response_model=SettingsOut)
def update_settings(payload: SettingsUpdate, db: DBSession = Depends(get_db), user: dict = Depends(require_auth)):
    if payload.auto_reply_enabled is not None:
        set_db_setting(db, "auto_reply_enabled", str(payload.auto_reply_enabled).lower())

    if payload.confidence_threshold is not None:
        set_db_setting(db, "confidence_threshold", str(payload.confidence_threshold))

    if payload.system_prompt is not None:
        set_db_setting(db, "system_prompt", payload.system_prompt)

    if payload.language is not None:
        set_db_setting(db, "language", payload.language)

    if payload.tone is not None:
        set_db_setting(db, "tone", payload.tone)

    if payload.custom_signature is not None:
        set_db_setting(db, "custom_signature", payload.custom_signature)
        client = _client_from_user(db, user)
        if client:
            own = owned_profiles(db, client)
            if own:
                own[0].setdefault("wizard", {})["signoff"] = payload.custom_signature
                _store_owned_profiles(db, client, own)

    return get_settings(db, user)


DEFAULT_WIZARD_DATA = {
    "model_name": "Anna",
    "nationality": "",
    "general_details": "",
    "rate_15": "",
    "rate_30": "£80",
    "rate_60": "£130",
    "rate_overnight": "",
    "discounts": "No discounts (only in person for 1h+)",
    "road_postcode": "",
    "door_number": "Door 5",
    "arrival_note": "Message me when you are in the street and buzz when you get to the door.",
    "services": ["Incall", "GFE", "Massage"],
    "boundaries": "Protected only, respectful clients only.",
    "style": "flirty",
    "signoff": "thanks babe x",
    "about_me": "",
    "alert_phone": "",
    "extra_notes": "",
    "entrance_video_url": "",
    "escort_video_url": "",
    "photo_urls": []
}


def blank_wizard(model_name: str = "") -> dict:
    """Empty setup. Sample rates, Anna, and Door 5 are not filled in for the model."""
    blank = {}
    for key, value in DEFAULT_WIZARD_DATA.items():
        blank[key] = [] if isinstance(value, list) else ""
    blank["model_name"] = (model_name or "").strip()
    return blank


def build_prompt_from_wizard(data: dict) -> str:
    name = (data.get("model_name") or "").strip() or "me"
    nationality = (data.get("nationality") or "").strip()
    general_details = (data.get("general_details") or "").strip()
    rate_15 = (data.get("rate_15") or "").strip()
    rate_30 = (data.get("rate_30") or "").strip() or "Not set"
    rate_60 = (data.get("rate_60") or "").strip() or "Not set"
    rate_overnight = data.get("rate_overnight") or ""
    discounts = (data.get("discounts") or "").strip() or "No discounts"
    road_postcode = (data.get("road_postcode") or "").strip()
    door = (data.get("door_number") or "").strip() or "Not saved. Never invent a door number."
    arrival = data.get("arrival_note") or "Just buzz when you get to the door."
    services = ", ".join(data.get("services") or []) or "Standard companionship & massage"
    boundaries = data.get("boundaries") or "Respectful clients only."
    style = data.get("style") or "flirty"
    signoff = data.get("signoff") or "thanks babe x"
    about_me = (data.get("about_me") or "").strip()
    extra = data.get("extra_notes") or ""

    style_desc = {
        "flirty": "Warm, casual, flirty, direct text message style. Use 'Hi babe', 'hiya babe'.",
        "direct": "Short, confident, direct text message style. Friendly but straight to the point.",
        "polite": "Warm, polite, discreet, and feminine text message style."
    }.get(style, "Warm, casual, flirty, direct text message style.")

    rate_parts = []
    if rate_15:
        rate_parts.append(f"15 mins ({rate_15})")
    rate_parts.append(f"30 mins ({rate_30})")
    rate_parts.append(f"60 mins ({rate_60})")
    if rate_overnight:
        rate_parts.append(f"Overnight ({rate_overnight})")
    rates_line = ", ".join(rate_parts)

    location_line = road_postcode or "No postcode or street saved"

    return f"""You are replying directly to your client on WhatsApp/SMS as an independent model ({name}).

STRICT PERSONA RULES:
- **First-Person Only:** ALWAYS write in the first-person singular ("I", "me", "my rates", "my place", "my door").
- **NO CORPORATE JARGON:** NEVER mention "we", "our team", "our studio", "General Manager", "receptionist", or "billing record". You are 1 person speaking 1-on-1 with your client.
- **Observe All My Details:** Always observe and accurately reflect my nationality, general details, rates, location, services, and boundaries in every reply.
- **Tone:** {style_desc}
- **Short & Snappy:** Keep replies brief (1 to 2 sentences max).
- **Sign-off:** End naturally with "{signoff}" when appropriate.

MY DETAILS & RULES:
- **Name:** {name}
{f'- **Nationality:** {nationality}' if nationality else ''}
{f'- **General Details (Age, Look, Languages, Hours):** {general_details}' if general_details else ''}
- **Rates:** {rates_line}
- **Discounts:** {discounts}
- **Location you may send (exact postcode and street name only):** {location_line}. Do not add a building number, another street, or the door.
- **Door number (the model sends this herself, never you):** {door}. {arrival}
- **Meeting order:** First give only the saved postcode and street name. Then agree a time. Once he names a time, tell him to message when he is in the street. Do not send the door number yourself. She sends a 5 minute wait or the door from the chat once he is outside. After you confirm the time in the app, close naturally with something like "see you soon babe". Keep answering if he texts again, and land on that goodbye. Do not stop mid-chat.
- **Facts:** Use only the rates, services, boundaries, and place details written here. Do not invent them. The model can type a different detail herself.
- **Services Offered:** {services}
- **Boundaries / Hard Limits (ONLY decline these; all other extras/kinks are OK by default):** {boundaries}
{f'- **Personal Knowledge Base (About Me & My Vibe):** {about_me}' if about_me else ''}
{f'- **Extra Notes:** {extra}' if extra else ''}

YOU MUST ALWAYS RESPOND IN VALID JSON WITH THIS EXACT STRUCTURE:
{{
  "reply_text": "short casual response message",
  "intent": "booking_inquiry|reschedule|cancellation|pricing|complaint|custom_request|general_faq",
  "confidence": 0.95,
  "requires_human_review": false,
  "review_reason": "Explanation of why human review is required or null",
  "extracted_booking": {{
    "client_name": "extracted name or null",
    "service_type": "Massage Session",
    "requested_date": "YYYY-MM-DD or string description",
    "requested_time": "HH:MM AM/PM",
    "duration_minutes": 60,
    "party_size": 1,
    "notes": "any extra notes or null"
  }}
}}
If no booking is requested, set "extracted_booking": null.
"""


@router.get("/reply-wizard")
def get_reply_wizard(db: DBSession = Depends(get_db)):
    raw = get_db_setting(db, "reply_wizard_json", "")
    if raw:
        try:
            saved = json.loads(raw)
            return {**blank_wizard(), **saved}
        except Exception:
            pass
    return blank_wizard()


@router.post("/reply-wizard")
def save_reply_wizard(payload: dict, db: DBSession = Depends(get_db)):
    merged = {**blank_wizard(), **payload}
    set_db_setting(db, "reply_wizard_json", json.dumps(merged))
    compiled_prompt = build_prompt_from_wizard(merged)
    set_db_setting(db, "system_prompt", compiled_prompt)
    if merged.get("signoff"):
        set_db_setting(db, "custom_signature", merged["signoff"])
    if "alert_phone" in merged:
        set_db_setting(db, "alert_phone", (merged.get("alert_phone") or "").strip())
    tone_map = {
        "flirty": "Flirty & Warm (Hi babe x)",
        "direct": "Short & Direct",
        "polite": "Polite & Discreet"
    }
    set_db_setting(db, "tone", tone_map.get(merged.get("style", "flirty"), "Flirty & Warm (Hi babe x)"))
    if isinstance(payload.get("photo_urls"), list) or "entrance_video_url" in payload:
        try:
            active_client = db.query(Client).filter(Client.status == "active").order_by(Client.id.desc()).first()
            if active_client:
                if isinstance(payload.get("photo_urls"), list):
                    active_client.photo_urls = json.dumps(payload["photo_urls"][:5])
                if "entrance_video_url" in payload:
                    active_client.entrance_video_url = payload.get("entrance_video_url") or ""
                db.commit()
        except Exception:
            db.rollback()
    return {"status": "ok", "wizard": merged, "system_prompt": compiled_prompt}


@router.get("/agency-profiles")
def get_agency_profiles(db: DBSession = Depends(get_db), user: dict = Depends(require_auth)):
    """Return the signed-in model's saved setup, not another account's."""
    client = _client_from_user(db, user)
    plan = get_db_setting(db, "account_plan", "independent_weekly")
    multi = plan == "agency_monthly"
    if client:
        profiles = owned_profiles(db, client)
        if not multi:
            profiles = profiles[:1]
        return {"profiles": profiles[:5], "multi_girl": multi}
    profiles = _shared_profiles(db)
    if not profiles:
        profiles = [_blank_profile(Client(model_name="", email="unused@local", address="", postcode=""))]
    return {"profiles": profiles[:5], "multi_girl": multi}


@router.post("/agency-profiles")
def save_agency_profile(payload: dict, db: DBSession = Depends(get_db), user: dict = Depends(require_auth)):
    """Create or update a girl profile (max 5) for Agency mode."""
    raw = get_db_setting(db, "agency_profiles_json", "")
    profiles = []
    if raw:
        try:
            profiles = json.loads(raw)
        except Exception:
            profiles = []

    profile_id = (payload.get("id") or "").strip() or f"girl-{uuid.uuid4().hex[:6]}"
    wizard_in = payload.get("wizard") or {}
    merged_wiz = {**blank_wizard(), **wizard_in}
    model_name = (payload.get("model_name") or merged_wiz.get("model_name") or "").strip()
    merged_wiz["model_name"] = model_name
    compiled_prompt = build_prompt_from_wizard(merged_wiz)

    new_profile = {
        "id": profile_id,
        "model_name": model_name,
        "line_number": (payload.get("line_number") or "").strip(),
        "whatsapp_instance": (payload.get("whatsapp_instance") or "").strip(),
        "wizard": merged_wiz,
        "system_prompt": compiled_prompt,
    }

    client = _client_from_user(db, user)
    plan = get_db_setting(db, "account_plan", "independent_weekly")
    multi = plan == "agency_monthly"
    if client:
        new_profile["owner_client_id"] = client.id
        owned = owned_profiles(db, client)
        idx = next((i for i, p in enumerate(owned) if p.get("id") == profile_id), None)
        if not multi:
            owned = [new_profile]
        elif idx is not None:
            owned[idx] = new_profile
        else:
            if len(owned) >= 5:
                raise HTTPException(status_code=400, detail="Maximum 5 girl profiles allowed on Agency (2-5 Girls) plan.")
            owned.append(new_profile)
        assert_account_lines(db, [p.get("line_number") for p in owned], client.id)
        _store_owned_profiles(db, client, owned)
        set_db_setting(db, "reply_wizard_json", json.dumps(merged_wiz))
        set_db_setting(db, "system_prompt", compiled_prompt)
        if merged_wiz.get("signoff"):
            set_db_setting(db, "custom_signature", merged_wiz["signoff"])
        if "alert_phone" in merged_wiz:
            set_db_setting(db, "alert_phone", (merged_wiz.get("alert_phone") or "").strip())
        return {"status": "ok", "profile": new_profile, "profiles": owned[:5], "multi_girl": multi}

    idx = next((i for i, p in enumerate(profiles) if p.get("id") == profile_id), None)
    if not multi:
        profiles = [new_profile]
    elif idx is not None:
        profiles[idx] = new_profile
    else:
        if len(profiles) >= 5:
            raise HTTPException(status_code=400, detail="Maximum 5 girl profiles allowed on Agency (2-5 Girls) plan.")
        profiles.append(new_profile)

    assert_account_lines(db, [p.get("line_number") for p in profiles], None)
    set_db_setting(db, "agency_profiles_json", json.dumps(profiles))
    if profiles and profiles[0].get("id") == profile_id:
        set_db_setting(db, "reply_wizard_json", json.dumps(merged_wiz))
        set_db_setting(db, "system_prompt", compiled_prompt)
        if merged_wiz.get("signoff"):
            set_db_setting(db, "custom_signature", merged_wiz["signoff"])
        if "alert_phone" in merged_wiz:
            set_db_setting(db, "alert_phone", (merged_wiz.get("alert_phone") or "").strip())

    return {"status": "ok", "profile": new_profile, "profiles": profiles, "multi_girl": multi}


@router.delete("/agency-profiles/{profile_id}")
def delete_agency_profile(profile_id: str, db: DBSession = Depends(get_db)):
    """Remove a girl profile from Agency mode (at least 1 must remain)."""
    raw = get_db_setting(db, "agency_profiles_json", "")
    profiles = []
    if raw:
        try:
            profiles = json.loads(raw)
        except Exception:
            profiles = []
    if len(profiles) <= 1:
        raise HTTPException(status_code=400, detail="At least 1 girl profile is required.")
    profiles = [p for p in profiles if p.get("id") != profile_id]
    set_db_setting(db, "agency_profiles_json", json.dumps(profiles))
    return {"status": "ok", "profiles": profiles}


@router.post("/voice-wizard")
def parse_voice_wizard(payload: dict):
    """Parse spoken setup transcript (EN/ES/PT) into structured wizard fields using Venice AI."""
    transcript = (payload.get("transcript") or "").strip()
    if not transcript:
        raise HTTPException(status_code=400, detail="Transcript is required")

    ven_key = os.getenv("VENICE_API_KEY", getattr(env_settings, "VENICE_API_KEY", ""))
    ven_base = os.getenv("VENICE_BASE_URL", getattr(env_settings, "VENICE_BASE_URL", "https://api.venice.ai/api/v1"))
    ven_model = os.getenv("VENICE_MODEL", getattr(env_settings, "VENICE_MODEL", "venice-uncensored-1-2"))

    if ven_key and not ven_key.startswith("your_"):
        try:
            extraction_prompt = """Extract the escort/model's setup preferences from her spoken transcript (which may be in English, Spanish, or Portuguese).
Return ONLY valid JSON with these keys (omit or null any field not mentioned):
{
  "rate_30": "e.g. £80 or null",
  "rate_60": "e.g. £130 or null",
  "rate_overnight": "e.g. £600 or null",
  "discounts": "e.g. No discounts or null",
  "door_number": "e.g. Door 5 or Flat 2 or null",
  "arrival_note": "short instruction in English or null",
  "services": ["Incall", "Outcall", "GFE", "OWO", "Couples", "Massage"],
  "boundaries": "short summary of limits or null",
  "style": "flirty|direct|polite",
  "signoff": "e.g. thanks babe x or null",
  "extra_notes": "any other rule mentioned or null"
}"""
            resp = requests.post(
                f"{ven_base.rstrip('/')}/chat/completions",
                headers={"Authorization": f"Bearer {ven_key}", "Content-Type": "application/json"},
                json={
                    "model": ven_model,
                    "response_format": {"type": "json_object"},
                    "temperature": 0.1,
                    "venice_parameters": {"include_venice_system_prompt": False} if "api.venice.ai" in ven_base else None,
                    "messages": [
                        {"role": "system", "content": extraction_prompt},
                        {"role": "user", "content": transcript}
                    ]
                },
                timeout=20
            )
            if resp.status_code == 200:
                content = resp.json()["choices"][0]["message"]["content"].strip()
                if "```" in content:
                    content = content.split("```")[1]
                    if content.startswith("json"):
                        content = content[4:].strip()
                parsed = json.loads(content)
                return {"status": "ok", "extracted": {k: v for k, v in parsed.items() if v is not None}}
        except Exception:
            pass

    # Lightweight regex fallback if API is offline
    nums = re.findall(r"(?:£|€|\$)?\s?(\d{2,4})", transcript)
    extracted = {"extra_notes": transcript}
    if len(nums) >= 1:
        extracted["rate_30"] = f"£{nums[0]}"
    if len(nums) >= 2:
        extracted["rate_60"] = f"£{nums[1]}"
    return {"status": "ok", "extracted": extracted}
