"""Saved working window, and how a named time sits against it."""
import re

_AMPM = re.compile(r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b", re.I)
_H24 = re.compile(r"\b([01]?\d|2[0-3]):([0-5]\d)\b")
_SOFT_OPENER = re.compile(
    r"^\s*("
    r"hi+|hey+|hiya|hello|hola|oi|ol[aá]|"
    r"(good\s*)?morning|gm|buenos\s*d[ií]as|bom\s*dia|"
    r"(good\s*)?afternoon|(good\s*)?evening|"
    r"how\s*(are|'?re|r)\s*(you|u)|what'?s\s*up|whats\s*up|sup|"
    r"(you|u)\s*(working|workin|around)|working\??|"
    r"checking\s+if\s+this\s+works(\s+you\s+working)?|"
    r"morning\s+test|test\s+morning"
    r")[\s!.?]*$",
    re.I,
)
_ASKED_HOURS = re.compile(
    r"("
    r"what\s*time\s*(are\s*you\s*|do\s*you\s*)?(open|start|finish|close|work)|"
    r"what\s*time\s*.{0,20}\b(until|till|til)\b|"
    r"when\s*(do\s*you\s*|are\s*you\s*)?(open|start|finish|close|work)|"
    r"working\s*(hours|until|till|til)|"
    r"work(?:ing)?\s*(until|till|til)|"
    r"opening\s*hours|what\s*hours|hours\s*today|"
    r"until\s*what\s*time|till\s*what\s*time|how\s*late|"
    r"until\s*when|till\s*when|"
    r"a\s*qu[eé]\s*hora|que\s*horas|hor[aá]rio|"
    r"what\s*time\s*pls|what\s*time\s*please"
    r")",
    re.I,
)
_VOLUNTEERED_WINDOW = re.compile(
    r"("
    r"\b(from|desde|das?)\s+\d{1,2}([:.]?\d{2})?\s*(am|pm)?\s*(to|till|until|–|-|a|às|as)\s+\d{1,2}"
    r"|"
    r"\b(until|till|til)\s+\d{1,2}([:.]?\d{2})?\s*(am|pm)?"
    r"|"
    r"\b(start|starts|finish|finishes|working)\s+(at|until|till|til)\s+\d{1,2}"
    r"|"
    r"\b\d{1,2}([:.]\d{2})?\s*(am|pm)\b"
    r")",
    re.I,
)

_ACCEPTS = (
    "see you",
    "sounds good",
    "yes babe",
    "i can",
    "i'm free",
    "im free",
    "come at",
    "that works",
    "message me when you are in the street",
    "message when you are in the street",
)
_ANOTHER_DAY = ("tomorrow", "another day", "mañana", "manana", "amanhã", "amanha")


def parse_saved(value: str):
    raw = (value or "").strip().lower()
    if not raw:
        return None
    clock = re.fullmatch(r"(\d{1,2}):(\d{2})(?::\d{2})?", raw)
    if clock:
        hour, minute = int(clock.group(1)), int(clock.group(2))
        if 0 <= hour <= 23 and 0 <= minute <= 59:
            return hour * 60 + minute
    return None


def spoken(minute: int) -> str:
    hour, mins = divmod(int(minute), 60)
    suffix = "am" if hour < 12 else "pm"
    hour12 = hour % 12 or 12
    if mins:
        return f"{hour12}:{mins:02d}{suffix}"
    return f"{hour12}{suffix}"


def message_clocks(text: str):
    """Clock times he named. Durations like '1 hour' or '30 mins' are not times."""
    found = []
    body = text or ""
    consumed = []
    for match in _AMPM.finditer(body):
        hour = int(match.group(1))
        minute = int(match.group(2) or 0)
        if hour > 12 or minute > 59:
            continue
        if hour == 12:
            hour = 0
        if match.group(3).lower() == "pm":
            hour += 12
        found.append(hour * 60 + minute)
        consumed.append((match.start(), match.end()))
    for match in _H24.finditer(body):
        if any(start <= match.start() < end for start, end in consumed):
            continue
        tail = body[match.end(): match.end() + 10].lower()
        if "hour" in tail or "min" in tail:
            continue
        found.append(int(match.group(1)) * 60 + int(match.group(2)))
    return found


def within_window(minute: int, start: int, finish: int) -> bool:
    if start is None or finish is None or start == finish:
        return True
    if start < finish:
        return start <= minute < finish
    return minute >= start or minute < finish


def outside_clocks(text: str, work_start: str, work_finish: str):
    start = parse_saved(work_start)
    finish = parse_saved(work_finish)
    if start is None or finish is None:
        return []
    return [minute for minute in message_clocks(text) if not within_window(minute, start, finish)]


def is_soft_opener(text: str) -> bool:
    """True for morning/hi/'you working' check-ins — not booking or hours questions."""
    raw = (text or "").strip()
    if not raw or len(raw) > 90:
        return False
    if _ASKED_HOURS.search(raw):
        return False
    return bool(_SOFT_OPENER.match(raw))


def soft_opener_reply(text: str) -> str:
    """Natural check-in — never list booking hours."""
    low = (text or "").lower()
    if any(w in low for w in ("morning", "buenos", "bom dia", "gm")):
        return "Morning babe, how are you? x"
    if any(w in low for w in ("working", "workin", "around")):
        return "Hey babe, yeah I'm around — how are you? x"
    if any(w in low for w in ("hola", "buenos")):
        return "Hola amor, cómo estás? x"
    if any(w in low for w in ("oi", "olá", "ola", "bom dia")):
        return "Oi amor, tudo bem? x"
    return "Hey babe, how are you? x"


def volunteered_hours(reply: str) -> bool:
    """True when a reply dumps a from–to availability window."""
    return bool(_VOLUNTEERED_WINDOW.search(reply or ""))


def asked_for_hours(text: str) -> bool:
    return bool(_ASKED_HOURS.search(text or ""))


def hours_directive(work_start: str, work_finish: str) -> str:
    start = parse_saved(work_start)
    finish = parse_saved(work_finish)
    if start is None or finish is None:
        return ""
    open_at = spoken(start)
    close_at = spoken(finish)
    return (
        f"WORKING HOURS (internal only — never invent other clocks): She starts at {open_at} and finishes at {close_at}. "
        f"A new booking can start from {open_at} and must start before {close_at}. "
        f"If he names a time before {open_at} or at or after {close_at}, do not agree that time. "
        f"Offer the next day between {open_at} and {close_at}, and ask what time that day works. "
        "HARD: Never write times like 'from 7am to 9pm' or any start–finish window unless he clearly asked "
        "when you open, start, finish, close, or what hours you work. "
        "Morning / hi / 'you working' = friendly check-in only (how are you?) — no clocks, no 'what time works'."
    )


def steer_reply(work_start: str, work_finish: str, message: str) -> str:
    start = spoken(parse_saved(work_start))
    finish = spoken(parse_saved(work_finish))
    low = (message or "").lower()
    if any(word in low for word in ("qué", "que hora", "mañana", "estás", "estas", "hoy")):
        return f"Termino a las {finish} amor. Mañana desde las {start} va mejor. ¿A qué hora?"
    if any(word in low for word in ("você", "voce", "amanhã", "amanha", "hoje")):
        return f"Eu termino às {finish}. Amanhã a partir das {start} fica melhor. Que horas?"
    return f"I finish at {finish} babe. Tomorrow from {start} is better. What time works?"


def hours_answer(work_start: str, work_finish: str, message: str = "") -> str:
    start = parse_saved(work_start)
    finish = parse_saved(work_finish)
    if start is None or finish is None:
        return "Babe, im flexible just confirm when you want to come so we can make a booking"
    low = (message or "").lower()
    # "what time are you working until" → finish only, from saved setup
    if any(w in low for w in ("until", "till", "til", "finish", "close", "how late")) and "start" not in low and "from" not in low:
        return f"I'm working until {spoken(finish)} babe x"
    return f"Babe I'm on from {spoken(start)} till {spoken(finish)} — what time were you thinking?"


def sanitize_hours_reply(reply: str, message: str, work_start: str, work_finish: str) -> str:
    """
    If the model invents clocks (9:28pm etc), replace with saved setup hours.
    """
    text = reply or ""
    if not volunteered_hours(text):
        return text
    start = parse_saved(work_start)
    finish = parse_saved(work_finish)
    if start is None or finish is None:
        if asked_for_hours(message):
            return hours_answer(work_start, work_finish, message)
        return "Hey babe, I'm around today — what did you have in mind? x"
    allowed = {spoken(start).lower(), spoken(finish).lower()}
    # Also accept bare hour forms without minutes when saved is on the hour
    for value in (start, finish):
        hour, mins = divmod(int(value), 60)
        if mins == 0:
            allowed.add(spoken(value).lower())
    clocks = [m.group(0).lower().replace(" ", "") for m in re.finditer(
        r"\b\d{1,2}([:.]\d{2})?\s*(am|pm)\b", text, re.I
    )]
    if clocks and all(re.sub(r"\s+", "", c) in {a.replace(" ", "") for a in allowed} for c in clocks):
        return text
    return hours_answer(work_start, work_finish, message) if asked_for_hours(message) else (
        f"Hey babe, I'm around until {spoken(finish)} — what did you have in mind? x"
        if finish is not None else "Hey babe, I'm around today — what did you have in mind? x"
    )


def _offered_already(history) -> bool:
    if not history:
        return False
    blob = " ".join(
        (item.get("content") or "")
        for item in history
        if item.get("role") in ("assistant", "bot")
    ).lower()
    return any(phrase in blob for phrase in _ANOTHER_DAY) and any(
        phrase in blob for phrase in ("finish", "termino", "termin")
    )


def _accepts(reply: str) -> bool:
    low = (reply or "").lower()
    return any(phrase in low for phrase in _ACCEPTS)


def _offers_another_day(reply: str) -> bool:
    low = (reply or "").lower()
    return any(phrase in low for phrase in _ANOTHER_DAY)


def apply_hours(analysis, message: str, history, work_start: str, work_finish: str):
    """
    Keep a time inside her window.
    First time outside it, offer another day and do not lock the booking.
    If he still wants that time, hold the reply for her and return an alert.
    """
    outside = outside_clocks(message, work_start, work_finish)
    if not outside:
        return analysis, None

    booking = getattr(analysis, "extracted_booking", None)
    if booking is not None:
        booking.requested_time = None

    if _offered_already(history):
        analysis.reply_text = steer_reply(work_start, work_finish, message)
        analysis.requires_human_review = True
        analysis.review_reason = "He still wants a time outside her working hours."
        analysis.confidence = 0.9
        when = spoken(outside[0])
        start = spoken(parse_saved(work_start))
        finish = spoken(parse_saved(work_finish))
        alert = (
            f"HablaChat: he wants {when}, outside your hours ({start}–{finish}). "
            "Open the app if you want to take it."
        )
        return analysis, alert

    if _accepts(analysis.reply_text) or not _offers_another_day(analysis.reply_text):
        analysis.reply_text = steer_reply(work_start, work_finish, message)
    analysis.requires_human_review = False
    analysis.confidence = max(getattr(analysis, "confidence", 0) or 0, 0.95)
    return analysis, None
