"""Saved working window, and how a named time sits against it."""
import re

_AMPM = re.compile(r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b", re.I)
_H24 = re.compile(r"\b([01]?\d|2[0-3]):([0-5]\d)\b")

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


def hours_directive(work_start: str, work_finish: str) -> str:
    start = parse_saved(work_start)
    finish = parse_saved(work_finish)
    if start is None or finish is None:
        return ""
    open_at = spoken(start)
    close_at = spoken(finish)
    return (
        f"WORKING HOURS (internal): She starts at {open_at} and finishes at {close_at}. "
        f"A new booking can start from {open_at} and must start before {close_at}. "
        f"If he names a time before {open_at} or at or after {close_at}, do not agree that time. "
        f"Offer the next day between {open_at} and {close_at}, and ask what time that day works. "
        "Do not invent other hours. "
        "Do NOT volunteer start/finish times in normal chat or morning available messages. "
        "Only state the window if he asks when you start, finish, open, close, or what hours you work. "
        "If he will not move off a time outside the window, say you will check and set requires_human_review true."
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


def hours_answer(work_start: str, work_finish: str) -> str:
    start = parse_saved(work_start)
    finish = parse_saved(work_finish)
    if start is None or finish is None:
        return "Babe, im flexible just confirm when you want to come so we can make a booking"
    return f"Babe I'm on from {spoken(start)} till {spoken(finish)}. What time works for you?"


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
