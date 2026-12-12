"""Keep automatic replies to the postcode and street saved in settings."""
import re

_POSTCODE_RE = re.compile(r"\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b", re.I)
_NUMBERED_STREET_RE = re.compile(
    r"\b\d{1,4}[a-z]?\s+(?:[A-Za-z][\w''\-]+\s+){1,4}"
    r"(?:road|street|rd|st|lane|avenue|ave|way|close|drive|place|gardens|grove|crescent|terrace|mews|square|court)\b",
    re.I,
)
_NAMED_STREET_RE = re.compile(
    r"\b(?:[A-Z][\w''\-]+\s+){1,4}"
    r"(?:Road|Street|Rd|St|Lane|Avenue|Ave|Way|Close|Drive|Place|Gardens|Grove|Crescent|Terrace|Mews|Square|Court)\b"
)
_HOUSE_RE = re.compile(r"\b\d{1,4}[a-z]?\s+(?:[A-Z][\w''\-]+\s+){1,3}[A-Z][\w''\-]+\b")
_AT_PLACE_RE = re.compile(r"\b(?:at|on|near)\s+((?:[A-Z][\w''\-]+\s+){1,4}[A-Z][\w''\-]+)")
_DOOR_RE = re.compile(
    r"\b(?:door|flat|apartment|apt|unit|building)\s*(?:number|no\.?)?\s*#?\s*\d+[a-z]?\b",
    re.I,
)
_BUZZ_SENTENCE_RE = re.compile(r"[^.!?\n]*\bbuzz(?:es|ed|ing)?\b[^.!?\n]*[.!?]?", re.I)


def _norm(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", (text or "").lower())


def _keep_or_saved(span: str, allowed: str) -> str:
    """Keep a place phrase only when every part of it is already saved."""
    saved = (allowed or "").strip()
    if not saved:
        return ""
    span_norm = _norm(span)
    saved_norm = _norm(saved)
    if not span_norm:
        return span
    if span_norm in saved_norm:
        return span
    rest = re.sub(r"^\d{1,4}[a-z]?\s+", "", span, flags=re.I).strip(" ,")
    rest_norm = _norm(rest)
    if rest_norm and rest_norm in saved_norm:
        return rest
    if saved_norm and saved_norm in span_norm:
        return saved
    return ""


def sanitize_client_location(reply: str, allowed_location: str) -> str:
    """Drop invented streets, building numbers, and door numbers from an AI reply.

    Manual messages the model types herself are not passed through here.
    """
    text = reply or ""
    allowed = (allowed_location or "").strip()

    def replace_place(match):
        return _keep_or_saved(match.group(0), allowed)

    text = _BUZZ_SENTENCE_RE.sub("", text)
    text = _DOOR_RE.sub("", text)
    text = _NUMBERED_STREET_RE.sub(replace_place, text)
    text = _NAMED_STREET_RE.sub(replace_place, text)
    text = _HOUSE_RE.sub(replace_place, text)
    def replace_at(match):
        kept = _keep_or_saved(match.group(1), allowed)
        if not kept:
            return ""
        return f"{match.group(0).split()[0]} {kept}"

    text = _AT_PLACE_RE.sub(replace_at, text)
    text = _POSTCODE_RE.sub(replace_place, text)
    text = re.sub(r"\b(at|on|near|in)\s*,", r"\1", text)
    text = re.sub(r"\s+,", ",", text)
    text = re.sub(r"(?:,\s*){2,}", ", ", text)
    text = re.sub(r"\s{2,}", " ", text)
    text = re.sub(r"\s+([,.!?])", r"\1", text)
    text = re.sub(r"([.!?])\s*[.!?]+", r"\1", text)
    text = re.sub(r"\b(at|on|near)\s*[.!?]", "there.", text)
    text = re.sub(r"\b(I['’]?m|im)\s+(?:at\s+)?(babe|hun|love|darling)\b", r"\1 here \2", text, flags=re.I)
    text = re.sub(r"\b(come|head)\s+to\s+when\b", "See you when", text, flags=re.I)
    return text.strip(" ,;")
