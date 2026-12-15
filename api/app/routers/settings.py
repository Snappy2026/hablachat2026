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
from app.phones import assert_account_lines, assert_number_available, is_open_trial, normalize_phone, TRIAL_LINE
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


VALID_PLANS = {"independent_weekly", "independent_monthly", "agency_monthly"}
PLAN_LABELS = {
    "independent_weekly": "Independent weekly",
    "independent_monthly": "Independent monthly",
    "agency_monthly": "Agency",
}


def plan_for_client(db: DBSession, client: Client) -> str:
    """The plan saved on this account. A lone older account can keep the previous global plan."""
    stored = (getattr(client, "plan_type", None) or "").strip()
    if stored in VALID_PLANS:
        return stored
    if client is not None and db.query(Client).count() == 1:
        legacy = get_db_setting(db, "account_plan", "").strip()
        if legacy in VALID_PLANS:
            client.plan_type = legacy
            db.commit()
            return legacy
    return ""


def profile_missing(profile: dict, account_phone: str = "", require_own_line: bool = False) -> list:
    wizard = profile.get("wizard") or {}
    missing = []
    def _rate_text(value):
        if value is None:
            return ""
        return str(value).strip()

    has_rate = any(_rate_text(wizard.get(key)) for key in ("rate_15", "rate_30", "rate_60", "rate_overnight"))
    if not has_rate:
        missing.append("rates")
    if not wizard.get("photo_urls"):
        missing.append("photos")
    if not (wizard.get("road_postcode") or "").strip():
        missing.append("street")
    if not (wizard.get("alert_phone") or "").strip():
        missing.append("alert phone")
    if not (wizard.get("work_start") or "").strip() or not (wizard.get("work_finish") or "").strip():
        missing.append("hours")
    line = (profile.get("line_number") or "").strip()
    if not line and not require_own_line:
        line = (account_phone or "").strip()
    if not line:
        missing.append("line")
    return missing


def public_girl(profile: dict, account_phone: str, require_own_line: bool) -> dict:
    wizard = profile.get("wizard") or {}
    missing = profile_missing(profile, account_phone, require_own_line)
    return {
        "id": profile.get("id"),
        "model_name": profile.get("model_name") or wizard.get("model_name") or "",
        "line_number": profile.get("line_number") or "",
        "whatsapp_instance": profile.get("whatsapp_instance") or "",
        "photo_count": len(wizard.get("photo_urls") or []),
        "missing": missing,
        "ready": not missing,
    }


def roster_entry(db: DBSession, client: Client) -> dict:
    plan = plan_for_client(db, client)
    profiles = owned_profiles(db, client)
    multi = plan == "agency_monthly" or len(profiles) > 1
    phone = client.phone_number or ""
    if len(profiles) == 1 and phone and not (profiles[0].get("line_number") or "").strip():
        profiles[0]["line_number"] = normalize_phone(phone) or phone
        _store_owned_profiles(db, client, profiles)
    girls = [public_girl(p, phone, require_own_line=len(profiles) > 1) for p in profiles]
    missing = []
    for girl in girls:
        for item in girl["missing"]:
            if item not in missing:
                missing.append(item)
    return {
        "plan_type": plan,
        "plan_label": PLAN_LABELS.get(plan, "Plan not set"),
        "multi_girl": multi,
        "ready": bool(girls) and all(girl["ready"] for girl in girls),
        "missing": missing,
        "girls": girls,
    }


def _sync_global_prompt(db: DBSession, merged_wiz: dict, compiled_prompt: str):
    """One account can still drive the fallback prompt. Extra accounts must not replace it."""
    if db.query(Client).count() > 1:
        return
    set_db_setting(db, "reply_wizard_json", json.dumps(merged_wiz))
    set_db_setting(db, "system_prompt", compiled_prompt)
    if merged_wiz.get("signoff"):
        set_db_setting(db, "custom_signature", merged_wiz["signoff"])
    if "alert_phone" in merged_wiz:
        set_db_setting(db, "alert_phone", (merged_wiz.get("alert_phone") or "").strip())


def _profile_payload(payload: dict) -> dict:
    profile_id = (payload.get("id") or "").strip() or f"girl-{uuid.uuid4().hex[:6]}"
    wizard_in = payload.get("wizard") or {}
    merged_wiz = {**blank_wizard(), **wizard_in}
    model_name = (payload.get("model_name") or merged_wiz.get("model_name") or "").strip()
    merged_wiz["model_name"] = model_name
    compiled_prompt = build_prompt_from_wizard(merged_wiz)
    return {
        "id": profile_id,
        "model_name": model_name,
        "line_number": (payload.get("line_number") or "").strip(),
        "whatsapp_instance": (payload.get("whatsapp_instance") or "").strip(),
        "wizard": merged_wiz,
        "system_prompt": compiled_prompt,
    }, merged_wiz, compiled_prompt


def _assert_line_unused(db: DBSession, phone: str, owner_client_id: int, profile_id: str = None):
    key = normalize_phone(phone)
    if not key:
        return
    assert_number_available(db, phone, owner_client_id)
    for prof in _shared_profiles(db):
        if prof.get("owner_client_id") == owner_client_id and profile_id and prof.get("id") == profile_id:
            continue
        if prof.get("owner_client_id") == owner_client_id:
            continue
        if normalize_phone(prof.get("line_number")) == key:
            raise HTTPException(status_code=409, detail="This number is already on another profile.")


def save_profile_for_client(db: DBSession, client: Client, payload: dict, sync_global: bool = False):
    built, merged_wiz, compiled_prompt = _profile_payload(payload)
    profile_id = built["id"]
    plan = plan_for_client(db, client)
    multi = plan == "agency_monthly"
    built["owner_client_id"] = client.id
    owned = owned_profiles(db, client)
    idx = next((i for i, p in enumerate(owned) if p.get("id") == profile_id), None)
    if not built.get("line_number"):
        if idx is not None and owned[idx].get("line_number"):
            built["line_number"] = owned[idx]["line_number"]
        elif client.phone_number and not multi:
            built["line_number"] = client.phone_number
    if built.get("line_number"):
        _assert_line_unused(db, built["line_number"], client.id, profile_id)
    if not multi:
        owned = [built]
    elif idx is not None:
        owned[idx] = built
    else:
        if len(owned) >= 5:
            raise HTTPException(status_code=400, detail="Maximum 5 girl profiles allowed on Agency (2-5 Girls) plan.")
        owned.append(built)
    assert_account_lines(db, [p.get("line_number") for p in owned], client.id)
    _store_owned_profiles(db, client, owned)
    if sync_global:
        _sync_global_prompt(db, merged_wiz, compiled_prompt)
    elif len(owned) == 1 and built.get("line_number") and not client.phone_number:
        client.phone_number = built["line_number"]
        db.commit()
    return built, owned[:5], multi


def delete_profile_for_client(db: DBSession, client: Client, profile_id: str):
    owned = owned_profiles(db, client)
    if len(owned) <= 1:
        raise HTTPException(status_code=400, detail="At least 1 girl profile is required.")
    kept = [p for p in owned if p.get("id") != profile_id]
    if len(kept) == len(owned):
        raise HTTPException(status_code=404, detail="Profile not found.")
    _store_owned_profiles(db, client, kept)
    return kept


def set_profile_line(db: DBSession, client: Client, profile_id: str, line_number: str):
    owned = owned_profiles(db, client)
    target = next((p for p in owned if p.get("id") == profile_id), None)
    if target is None and len(owned) == 1:
        target = owned[0]
    if target is None:
        raise HTTPException(status_code=404, detail="Profile not found.")
    new_line = (line_number or "").strip()
    if new_line:
        _assert_line_unused(db, new_line, client.id, target.get("id"))
        target["line_number"] = normalize_phone(new_line)
    else:
        target["line_number"] = ""
    if len(owned) == 1:
        client.phone_number = target["line_number"] or None
        db.commit()
    assert_account_lines(db, [p.get("line_number") for p in owned], client.id)
    _store_owned_profiles(db, client, owned)
    return target, owned


def sync_account_phone(db: DBSession, client: Client, new_phone: str, old_phone: str):
    """The number on the account is the number the bot matches, including her saved profile line."""
    owned = owned_profiles(db, client)
    old_key = normalize_phone(old_phone)
    new_key = normalize_phone(new_phone) if new_phone else ""
    for profile in owned:
        line_key = normalize_phone(profile.get("line_number"))
        if len(owned) == 1 or not line_key or (old_key and line_key == old_key):
            profile["line_number"] = new_key
    _store_owned_profiles(db, client, owned)


def _owner_id_for_line(db: DBSession, raw: str):
    key = normalize_phone(raw)
    if not key:
        return None
    for client in db.query(Client).all():
        if normalize_phone(client.phone_number) == key:
            return client.id
    return None


def match_profile(db: DBSession, from_sim: str, wa_instance: str):
    """Pick the girl whose saved line or WhatsApp instance received this message."""
    sim_key = normalize_phone(from_sim)
    inst = (wa_instance or "").strip().lower()
    profiles = _shared_profiles(db)
    for prof in profiles:
        p_key = normalize_phone(prof.get("line_number"))
        p_inst = (prof.get("whatsapp_instance") or "").strip().lower()
        if (sim_key and p_key and sim_key == p_key) or (inst and p_inst and inst == p_inst):
            return prof
    if sim_key:
        for client in db.query(Client).all():
            if normalize_phone(client.phone_number) != sim_key:
                continue
            owned = [p for p in profiles if p.get("owner_client_id") == client.id]
            if not owned:
                owned = owned_profiles(db, client)
            lined = [p for p in owned if normalize_phone(p.get("line_number")) == sim_key]
            if lined:
                return lined[0]
            if len(owned) == 1:
                return owned[0]
            return None
    # WhatsApp with no profile.whatsapp_instance filled in: use the only model account.
    if inst:
        claimed = {
            (p.get("whatsapp_instance") or "").strip().lower()
            for p in profiles
            if (p.get("whatsapp_instance") or "").strip()
        }
        if inst not in claimed:
            candidates = []
            for client in db.query(Client).filter(Client.status != "suspended").all():
                name = (client.model_name or "").strip().lower()
                if name in ("master admin", "master", "admin") and not client.phone_number:
                    continue
                owned = [p for p in profiles if p.get("owner_client_id") == client.id]
                if not owned:
                    owned = owned_profiles(db, client)
                if not owned:
                    continue
                pick = owned[0]
                if len(owned) > 1:
                    unbound = [p for p in owned if not (p.get("whatsapp_instance") or "").strip()]
                    pick = unbound[0] if len(unbound) == 1 else owned[0]
                built = dict(pick)
                built["owner_client_id"] = built.get("owner_client_id") or client.id
                if not (built.get("whatsapp_instance") or "").strip():
                    built["whatsapp_instance"] = inst
                candidates.append(built)
            if len(candidates) == 1:
                return candidates[0]
    return None


def resolve_inbound_profile(db: DBSession, from_sim: str, wa_instance: str):
    """Return the matching profile and the account that should see the chat."""
    sim_key = normalize_phone(from_sim)
    if sim_key == TRIAL_LINE:
        now = datetime.datetime.utcnow()
        trials = [
            client for client in db.query(Client).all()
            if normalize_phone(client.phone_number) == TRIAL_LINE and is_open_trial(client, now)
        ]
        if trials:
            trial = max(trials, key=lambda client: client.trial_ends_at)
            owned = owned_profiles(db, trial)
            profile = owned[0] if owned else None
            if profile is not None and not profile.get("owner_client_id"):
                profile["owner_client_id"] = trial.id
            return profile, trial.id
    profile = match_profile(db, from_sim, wa_instance)
    owner_id = profile.get("owner_client_id") if profile else None
    if profile and not owner_id:
        owner_id = _owner_id_for_line(db, profile.get("line_number") or from_sim)
    active = db.query(Client).filter(Client.status != "suspended").all()
    if owner_id is None and len(active) == 1:
        owner_id = active[0].id
        if profile is None:
            owned = owned_profiles(db, active[0])
            profile = owned[0] if len(owned) == 1 else None
            if profile and not profile.get("owner_client_id"):
                profile["owner_client_id"] = owner_id
    return profile, owner_id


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
    "extras": [],
    "boundaries": "Protected only, respectful clients only.",
    "style": "flirty",
    "signoff": "thanks babe x",
    "about_me": "",
    "alert_phone": "",
    "work_start": "",
    "work_finish": "",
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

    def _english_native(nat: str) -> bool:
        n = (nat or "").lower()
        return any(
            token in n
            for token in (
                "british", "english", "scottish", "welsh", "irish",
                "american", "australian", "new zealand", "canadian",
                "uk", "usa", "u.s.",
            )
        )

    nationality_voice = ""
    if nationality and not _english_native(nationality):
        nationality_voice = (
            f"- **Nationality voice (HARD):** I am {nationality}. Keep English simple and a little imperfect "
            f"(short sentences, natural non-native vibe). If he says my English is too good, mentions a translator, "
            f"AI, app, or that I write like a native, reply lightly that English is not my first language — "
            f'e.g. "sorry babe my english not perfect, I\'m {nationality} x" — then keep flirting. '
            f"Do not write long fluent essays. Prefer English for booking chat unless he clearly wants another language."
        )
    elif nationality:
        nationality_voice = (
            f"- **Nationality:** {nationality}. Speak naturally as this — do not pretend English is weak."
        )
    from app.work_hours import hours_directive
    hours_rule = hours_directive(data.get("work_start") or "", data.get("work_finish") or "")
    rate_15 = str(data.get("rate_15") or "").strip()
    rate_30 = str(data.get("rate_30") or "").strip() or "Not set"
    rate_60 = str(data.get("rate_60") or "").strip() or "Not set"
    rate_overnight = str(data.get("rate_overnight") or "").strip()
    discounts = (data.get("discounts") or "").strip() or "No discounts"
    road_postcode = (data.get("road_postcode") or "").strip()
    door = (data.get("door_number") or "").strip() or "Not saved. Never invent a door number."
    arrival = data.get("arrival_note") or "Just buzz when you get to the door."
    services = ", ".join(data.get("services") or []) or "Standard companionship & massage"

    def _format_extra(item):
        if isinstance(item, dict):
            name = str(item.get("name") or item.get("label") or item.get("extra") or "").strip()
            price = str(item.get("price") or item.get("cost") or "").strip()
        else:
            name = str(item or "").strip()
            price = ""
        if not name:
            return ""
        return f"{name} £{price}" if price else name

    extras_bits = [_format_extra(x) for x in (data.get("extras") or [])]
    extras_list = [x for x in extras_bits if x]
    extras_line = ", ".join(extras_list) if extras_list else ""
    boundaries = data.get("boundaries") or "Respectful clients only."
    style = data.get("style") or "flirty"
    signoff = data.get("signoff") or "thanks babe x"
    about_me = (data.get("about_me") or "").strip()
    extra = data.get("extra_notes") or ""
    work_start = (data.get("work_start") or "").strip()
    work_finish = (data.get("work_finish") or "").strip()

    style_desc = {
        "flirty": "Warm, casual, flirty, direct text message style. Greet with Hi/Hey babe only on the first message of a thread.",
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
- **Never admit AI / bot / app / "are you real":** If he asks about AI/bot/app, or says he will not book unless he knows you are real, do NOT agree you are AI and do NOT explain tech. Confirm you are you, stay calm, leave it with him — e.g. "I'm {name} babe, it's up to you — just let me know if you want to come see me x" (or Spanish/Portuguese equivalent). Never say "let's chat" or "maybe we can meet" if this thread already has chat history.
- **Observe All My Details:** Always observe and accurately reflect my nationality, general details, rates, location, services, and boundaries in every reply.
- **Tone:** {style_desc}
- **Short & Snappy:** Keep replies brief (1 to 2 sentences max).
- **Sign-off:** End naturally with "{signoff}" when appropriate.

MY DETAILS & RULES:
- **Name:** {name}
{f'- **Nationality:** {nationality}' if nationality else '- **Nationality:** Not set — ask the manager to save nationality in setup so voice stays real.'}
{nationality_voice}
{f'- **General Details (Age, Look, Languages, Hours):** {general_details}' if general_details else ''}
- **Rates:** {rates_line}. When he asks price/rates, answer in one short line (e.g. "30 £80 / 1hr £130 babe — how long you thinking?") — never dump a long menu.
- **Discounts:** {discounts}
- **Location you may send (exact postcode and street name only):** {location_line}. Do not add a building number, another street, or the door.
- **Door number (MODEL ONLY — never you):** {door}. {arrival}
- **Client-led chat:** Let him ask the questions and show what he wants. Answer his last message. Do not stack booking questions. Never repeat "Hi babe" after the first reply of a thread.
- **Morning / hi / you working:** Greet back and ask how he is. Never list start–finish clocks. Never ask "what time works" on a plain morning/hi.
- **Hours (HARD):** When he asks open/start/finish/close/hours, use ONLY the saved window{f' ({work_start}–{work_finish})' if work_start and work_finish else ''}. Keep it short and flirty (e.g. "Until 1am babe — wanna come see me?"). Never invent other clocks. Never say "how can I help you" or sound like a help desk.
- **Meeting order:** If he asks "available now", reply only "I'm available babe" — do not ask distance yet. After he shows intention to meet (come now / can I come / I'll come), ask separately "how far are you from [postcode]?". For a later booking (when he asks to book / names a day), ask what time. Once a time is agreed, send the saved place if not already sent, then tell him to message when he is in the street. Never resend the postcode after he has it. Never send the door — if he is outside/going up, say "One moment babe x" and wait for the model. Keep replies short; never repeat the same question or line.
- **Facts:** Use only the rates, services, extras, boundaries, hours, and place details written here. Do not invent them. The model can type a different detail herself.
{f'- {hours_rule}' if hours_rule else ''}
- **Services Offered:** {services}
{f'- **Extras I offer (with prices when saved — quote these when he asks extras/kinks/add-ons):** {extras_line}. If a price is listed, give it in one short line (e.g. "Kissing £50 babe"). Do not invent prices for extras not listed.' if extras_line else '- **Extras:** None listed in setup — do not invent a priced extras menu; keep it light and say extras are talked in person if needed.'}
{'- **Extras pricing:** Prefer the £ amounts saved next to each extra. If an extra has no price saved, say it is confirmed in person — never invent a number.' if extras_line else ''}
- **Boundaries / Hard Limits (ONLY decline these; extras above are OK unless listed here):** {boundaries}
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
        "flirty": "Flirty & Warm (casual text x)",
        "direct": "Short & Direct",
        "polite": "Polite & Discreet"
    }
    set_db_setting(db, "tone", tone_map.get(merged.get("style", "flirty"), "Flirty & Warm (casual text x)"))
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
    if client:
        plan = plan_for_client(db, client)
        multi = plan == "agency_monthly"
        profiles = owned_profiles(db, client)
        if not multi:
            profiles = profiles[:1]
        return {
            "profiles": profiles[:5],
            "multi_girl": multi,
            "plan_type": plan,
            "phone_number": client.phone_number or "",
            "model_name": client.model_name or "",
        }
    profiles = _shared_profiles(db)
    if not profiles:
        profiles = [_blank_profile(Client(model_name="", email="unused@local", address="", postcode=""))]
    return {"profiles": profiles[:5], "multi_girl": False, "plan_type": "", "phone_number": ""}


@router.post("/agency-profiles")
def save_agency_profile(payload: dict, db: DBSession = Depends(get_db), user: dict = Depends(require_auth)):
    """Create or update a girl profile (max 5) for Agency mode."""
    client = _client_from_user(db, user)
    if client:
        profile, owned, multi = save_profile_for_client(db, client, payload, sync_global=True)
        return {"status": "ok", "profile": profile, "profiles": owned, "multi_girl": multi}

    built, merged_wiz, compiled_prompt = _profile_payload(payload)
    profiles = _shared_profiles(db)
    profile_id = built["id"]
    idx = next((i for i, p in enumerate(profiles) if p.get("id") == profile_id), None)
    if idx is not None:
        profiles[idx] = built
    else:
        if len(profiles) >= 5:
            raise HTTPException(status_code=400, detail="Maximum 5 girl profiles allowed on Agency (2-5 Girls) plan.")
        profiles.append(built)

    assert_account_lines(db, [p.get("line_number") for p in profiles], None)
    set_db_setting(db, "agency_profiles_json", json.dumps(profiles))
    _sync_global_prompt(db, merged_wiz, compiled_prompt)
    return {"status": "ok", "profile": built, "profiles": profiles, "multi_girl": False}


@router.delete("/agency-profiles/{profile_id}")
def delete_agency_profile(profile_id: str, db: DBSession = Depends(get_db), user: dict = Depends(require_auth)):
    """Remove one of this account's girls. At least one profile stays."""
    client = _client_from_user(db, user)
    if not client:
        raise HTTPException(status_code=400, detail="Open the account in the roster to remove a girl.")
    kept = delete_profile_for_client(db, client, profile_id)
    return {"status": "ok", "profiles": kept}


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


@router.get("/vivastreet")
def vivastreet_status(user: dict = Depends(require_auth)):
    """Whether a Vivastreet login is saved for number checks."""
    if user.get("role") != "master_admin":
        raise HTTPException(status_code=403, detail="Master admin only")
    from app.vivastreet_check import session_saved, status

    data = status()
    if session_saved() and data.get("detail") in ("Not signed in", "Signed in"):
        data["connected"] = True
        if not (data.get("detail") or "").startswith("Signed in"):
            data["detail"] = "Signed in"
    data["warning"] = (data.get("warning") or "").strip()
    return data


@router.post("/vivastreet/connect")
def vivastreet_connect(user: dict = Depends(require_auth)):
    """Open Vivastreet once so the saved login can check numbers on its own."""
    if user.get("role") != "master_admin":
        raise HTTPException(status_code=403, detail="Master admin only")
    from app.vivastreet_check import start_connect

    return start_connect()
