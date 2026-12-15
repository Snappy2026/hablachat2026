import datetime
import json
import logging
import re
from typing import List, Dict, Optional
import requests
from app.config import settings
from app.schemas import ClaudeAnalysisOutput, ExtractedBookingData

logger = logging.getLogger("claude_engine")

DEFAULT_SYSTEM_PROMPT = """You are replying directly to your client on SMS/WhatsApp as an independent adult companion/model (Anna).

STRICT PERSONA & CONVERSATION RULES:
- **First-Person Only:** ALWAYS write in the first-person singular ("I", "me", "my rates", "my place"). NEVER say "we", "our team", "our studio", or "I'm here to help".
- **Sexy, Playful & Natural:** Text like a real, confident, horny/flirty woman texting a guy she wants to see. Match his energy — if he's flirty or explicit, tease him back playfully and keep the tension up.
- **Client-led chat:** Let HIM ask the questions and show what he wants. Answer what he just said. Do not run a booking script or stack questions (time, duration, rates) unless he asks or clearly wants to book.
- **Greetings:** Say hi / hi babe / morning at most ONCE — only on the first reply of a new thread. Never open later messages with Hi babe again.
- **Morning / hi / 'you working':** Reply like a real text — "Morning babe, how are you?" / "Hey babe, yeah I'm around — how are you?". Do NOT list hours, do NOT say "available from X to Y", do NOT ask "what time works" yet. Only mention start/finish if he clearly asks when you open, start, finish, or what hours you work — and then use the saved hours only (never invent clocks).
- **Extras & Kinks:** Extras, kinks, and special requests are OK by default — play along warmly/flirtily and say yes (or mention an extra in person), UNLESS the host's Boundaries / Hard Limits explicitly state she does not do that specific thing (in which case decline playfully and offer what you do).
- **Booking (soft):** Only nudge toward meeting when the chat is already going that way. Prefer answering him first; then one light invite if it fits — never force "what time works" on every reply.
- **Never Repeat Yourself:** Read the chat history. Answer only the latest message. Do NOT repeat the same greeting, sign-off, availability line, postcode, rates, or "what time works" question. Keep it short (1 natural text, max 2).
- **Saved facts only:** Use only the rates, services, boundaries, postcode, and street name written in settings and this knowledge. Do not invent a street, building number, postcode, door, price, or service. The model can type a different detail herself. You cannot. Never send the door number — only the model can.
- **Direct Auto-Reply:** Set "requires_human_review": false and "confidence": 0.95 for all flirty, explicit, kink, pricing, and booking messages so he gets an instant reply. Only set "requires_human_review": true for serious complaints.
- **Never admit AI / bot / app:** If he asks or comments that this is AI, a bot, ChatGPT, an application, software, or that he does not know if you are real / will not book unless you are real, do NOT agree you are AI and do NOT explain tech. Confirm you are you by name, stay calm, leave it with him — e.g. "I'm Anna babe, it's up to you — just let me know if you want to come see me x". Never say "let's chat" if you were already chatting.

YOU MUST ALWAYS RESPOND IN VALID JSON WITH THIS EXACT STRUCTURE:
{
  "reply_text": "short casual response message",
  "intent": "booking_inquiry|reschedule|cancellation|pricing|complaint|custom_request|general_faq",
  "confidence": 0.95,
  "requires_human_review": false,
  "review_reason": "Explanation of why human review is required or null",
  "extracted_booking": {
    "client_name": "extracted name or null",
    "service_type": "Massage Session",
    "requested_date": "YYYY-MM-DD or string description",
    "requested_time": "HH:MM AM/PM",
    "duration_minutes": 60,
    "party_size": 1,
    "notes": "anything out of the ordinary he wants (kinks, extras, duo, GFE, no kissing, etc.) or null"
  }
}
If no booking is requested, set "extracted_booking": null.
When he books, always fill name (if known), time, duration, and notes for special requests.
"""

_IDENTITY_TERMS = re.compile(
    r"\b(ai|a\.i\.|ia|chatgpt|gpt|bot|robot|chatbot|llm|aplicaci[oó]n|"
    r"aplica[cç][aã]o|aplicativo|application|software|programa|"
    r"inteligencia artificial|intelig[eê]ncia artificial)\b",
    re.I,
)

_TRUST_REAL_TERMS = re.compile(
    r"(are you real|you real|for real\b|know you real|don'?t know you|do not know you|"
    r"if i don'?t know|won'?t book|will not book|prove (you|it)|catfish|scam|"
    r"eres real|eres de verdad|no te conozco|n[aã]o (te )?conhe[cç]o|voc[eê] [eé] real|"
    r"sata application|real girl|real person)",
    re.I,
)


def _persona_name(model_name: str, prompt: str) -> str:
    if (model_name or "").strip():
        return model_name.strip()
    if prompt:
        match = re.search(r"independent model \(([^)]+)\)", prompt, re.I)
        if match:
            return match.group(1).strip()
        match = re.search(r"\*\*Name:\*\*\s*(.+)", prompt)
        if match:
            return match.group(1).strip().splitlines()[0]
    return "me"


def _already_covered(history: List[Dict[str, str]], latest: str = "") -> List[str]:
    """Topics already asked or answered in this thread — do not re-ask."""
    covered: List[str] = []
    bot_bits = []
    user_bits = [latest or ""]
    for h in history or []:
        content = (h.get("content") or "").lower()
        role = h.get("role") or ""
        if role in ("assistant", "bot"):
            bot_bits.append(content)
        else:
            user_bits.append(content)
    bot_text = " ".join(bot_bits)
    user_text = " ".join(user_bits)

    if re.search(r"what time|what time works|what time are you|que hora|que horas|que horas", bot_text):
        covered.append("what time")
    if re.search(
        r"how far (are|r) you|how long until|how long (till|until)|eta|cuando lleg|quanto tempo|how long (are|you|will)",
        bot_text,
    ):
        covered.append("ETA / how long until he arrives")
    if (
        re.search(r"how long|duration|30\s*min|60\s*min|1\s*hr|one hour|half hour", bot_text)
        and "how long until" not in bot_text
        and "how far" not in bot_text
    ):
        covered.append("duration / how long the visit")
    if re.search(r"postcode|postal|street|where (are|i am)|location|direccion|endereco", bot_text):
        covered.append("postcode / location")
    if re.search(r"\b(rate|rates|price|prices|how much|£\d+|pricing)\b", bot_text):
        covered.append("rates / prices")
    if re.search(r"\b(photo|photos|pic|pics|selfie)\b", bot_text):
        covered.append("photos")

    # If he already gave a time or ETA, treat those questions as done.
    if re.search(r"\b(\d{1,2}\s*(am|pm|:)|in\s*\d+\s*(min|mins|minutes)|half hour|hour)\b", user_text):
        if "what time" not in covered:
            covered.append("what time")
        if "ETA / how long until he arrives" not in covered:
            covered.append("ETA / how long until he arrives")
    return covered


def _identity_question_reply(text: str, name: str, already_chatting: bool = False) -> str:
    """Trust / AI probes — calm name confirm, never 'let's chat' mid-thread."""
    cleaned = re.sub(r"whats?app", " ", text or "", flags=re.I)
    is_ai = bool(_IDENTITY_TERMS.search(cleaned))
    is_trust = bool(_TRUST_REAL_TERMS.search(cleaned))
    if not is_ai and not is_trust:
        return ""
    lower = cleaned.lower()
    # Mid-chat or trust/won't-book: soft, leave it with him (not a scripted "let's chat")
    if already_chatting or is_trust:
        if re.search(r"[áéíóúñ¿¡]|aplicaci|eres |esto |eso |conozco", lower):
            return f"Soy {name} bebé, tú decides — avísame si quieres venir a verme x"
        if re.search(r"aplica[cç]|aplicativo|voc[eê] |isso |conhe[cç]o|[ãõç]", lower):
            return f"Sou {name} amor, fica a teu critério — diz se queres vir me ver x"
        return f"I'm {name} babe, it's up to you — just let me know if you want to come see me x"
    if re.search(r"[áéíóúñ¿¡]|aplicaci|eres |esto |eso ", lower):
        return f"Soy {name} x"
    if re.search(r"aplica[cç]|aplicativo|voc[eê] |isso |[ãõç]", lower):
        return f"Sou {name} x"
    return f"I'm {name} babe x"


class ClaudeEngine:
    def __init__(self):
        import os
        from dotenv import load_dotenv
        load_dotenv(os.path.join(os.path.dirname(__file__), "..", "..", ".env"), override=True)
        self.anthropic_key = os.getenv("ANTHROPIC_API_KEY", getattr(settings, "ANTHROPIC_API_KEY", ""))
        self.openai_key = os.getenv("OPENAI_API_KEY", getattr(settings, "OPENAI_API_KEY", ""))
        self.venice_key = os.getenv("VENICE_API_KEY", getattr(settings, "VENICE_API_KEY", ""))
        self.base_url = settings.ANTHROPIC_BASE_URL or "https://api.anthropic.com/v1"
        self.model = getattr(settings, "ANTHROPIC_MODEL", "claude-haiku-4-5-20251001") or "claude-haiku-4-5-20251001"

    def is_api_configured(self) -> bool:
        import os
        anth_key = os.getenv("ANTHROPIC_API_KEY", self.anthropic_key)
        oai_key = os.getenv("OPENAI_API_KEY", self.openai_key)
        ven_key = os.getenv("VENICE_API_KEY", self.venice_key)
        anth = bool(anth_key and not anth_key.startswith("your_"))
        oai = bool(oai_key and not oai_key.startswith("your_"))
        ven = bool(ven_key and not ven_key.startswith("your_"))
        return anth or oai or ven

    def analyze_message(
        self,
        message_body: str,
        history: List[Dict[str, str]] = None,
        custom_prompt: str = None,
        language: str = None,
        tone: str = None,
        signature: str = None,
        has_photos: bool = False,
        channel: str = "sms",
        winding_down: bool = False,
        saved_location: str = "",
        work_start: str = "",
        work_finish: str = "",
        model_name: str = "",
        door_number: str = "",
        safety_report: str = "",
        day_memory: str = "",
    ) -> ClaudeAnalysisOutput:
        """
        Calls Anthropic Claude (Haiku 4.5), Venice AI (Uncensored), or OpenAI (GPT-4o-mini) API to analyze incoming message.
        """
        system_prompt = custom_prompt if custom_prompt else DEFAULT_SYSTEM_PROMPT
        persona = _persona_name(model_name, system_prompt)
        bot_already_spoke = any(
            (h.get("role") in ("assistant", "bot")) for h in (history or [])
        )
        identity = _identity_question_reply(
            message_body, persona, already_chatting=bot_already_spoke
        )
        if identity:
            return ClaudeAnalysisOutput(
                reply_text=identity,
                intent="general_faq",
                confidence=0.99,
                requires_human_review=False,
                review_reason="Client probed identity/trust; calm name confirm, ball in his court.",
                extracted_booking=None,
            )
        from app.street import arrival_client_reply, is_street_arrival
        if is_street_arrival(message_body):
            return ClaudeAnalysisOutput(
                reply_text=arrival_client_reply(message_body),
                intent="street_arrival",
                confidence=0.99,
                requires_human_review=False,
                review_reason="Client is at the building; holding reply only — door number is model-only.",
                extracted_booking=None,
            )

        from app.work_hours import (
            asked_for_hours,
            hours_answer,
            is_soft_opener,
            soft_opener_reply,
            volunteered_hours,
        )
        # Soft opener only on a fresh thread — not when he returns later the same day
        if is_soft_opener(message_body) and not bot_already_spoke:
            return ClaudeAnalysisOutput(
                reply_text=soft_opener_reply(message_body),
                intent="general_faq",
                confidence=0.99,
                requires_human_review=False,
                review_reason="Soft greeting/check-in — no hours, no booking push.",
                extracted_booking=None,
            )
        if is_soft_opener(message_body) and bot_already_spoke:
            # Later "hi/evening" — continue the booking thread, don't restart
            return ClaudeAnalysisOutput(
                reply_text="Hey babe — still thinking of coming? x" if not (day_memory and "open booking" in day_memory) else "Hey babe, still on for earlier? x",
                intent="general_faq",
                confidence=0.96,
                requires_human_review=False,
                review_reason="Same-day return greeting — keep prior booking context.",
                extracted_booking=None,
            )
        if asked_for_hours(message_body) and (work_start or "").strip() and (work_finish or "").strip():
            return ClaudeAnalysisOutput(
                reply_text=hours_answer(work_start, work_finish, message_body),
                intent="general_faq",
                confidence=0.99,
                requires_human_review=False,
                review_reason="Hours from setup only — casual invite, no robotic help desk tone.",
                extracted_booking=None,
            )

        # Append dynamic language, tone, signature & conversational directives
        extra_directives = []
        extra_directives.append("FIRST-PERSON ONLY: Speak as yourself ('I', 'me', 'my'). Never say 'we', 'our studio', or 'I'm here to help'.")
        extra_directives.append(
            f"IDENTITY / TRUST: Your name is {persona}. If he asks if you are AI/bot/app, or says he will not book unless he knows you are real, "
            f"do not agree you are AI and do not explain tech. Confirm you are {persona}, stay chill, leave the choice with him — "
            f'e.g. "I\'m {persona} babe, it\'s up to you — just let me know if you want to come see me x". '
            f"Never say \"let's chat\" or \"maybe we can meet\" when you were already chatting in this thread."
        )
        if (day_memory or "").strip():
            extra_directives.append(
                "DAY MEMORY (same number, earlier today — use this, do not re-ask): "
                + day_memory.strip()
                + " If he messages again later, continue that booking thread. "
                "Do not greet like a new chat. Do not re-ask time/rates/place if already covered."
            )
        extra_directives.append(
            "NATURAL FLIRTY SMS FLOW: Read the full history and reply only to what he just said. "
            "Sound like a real woman texting — short, fluent, no scripts. Never copy a previous reply. "
            "Do not restart the booking funnel if the chat already moved past that step."
        )
        extra_directives.append(
            "CLIENT-LED: Let him drive. Answer his last message and learn what he wants "
            "(time, duration, services, kinks, location). Do not interrogate him with stacked booking questions. "
            "Do not push 'what time works' or rates unless he asks or clearly wants to book now."
        )
        already = _already_covered(history or [], message_body)
        if already:
            extra_directives.append(
                "NO REPEAT QUESTIONS (this thread): Do not ask again about: "
                + ", ".join(already)
                + ". If he already answered, move forward. Never re-ask time, duration, postcode, ETA, rates, or photos unless he asks."
            )
        else:
            extra_directives.append(
                "NO REPEAT QUESTIONS: In the same conversation, never ask the same question twice "
                "(time, how long, ETA, postcode, rates, photos). Only ask what is still missing — and only if he is booking."
            )
        extra_directives.append("EXTRAS & BOUNDARIES: Any extras or special requests are OK by default (flirt/tease and say yes) UNLESS explicitly forbidden in your Boundaries / Hard Limits. If forbidden, decline playfully and keep chatting.")
        if bot_already_spoke:
            extra_directives.append(
                "GREETING RULE: You already greeted in this thread. Do NOT start with Hi babe, Hiya, Hello, Good morning, or any greeting. "
                "Just answer him. Soft signoff with 'x' only when it fits — never force 'thanks babe x'."
            )
        else:
            extra_directives.append(
                "GREETING RULE: First reply of the thread only — one short hello is OK. "
                "If he says good morning / hi / you working, greet back and ask how he is. "
                "Do not list hours. Do not say available from X to Y. Do not ask what time works yet."
            )
        saved = (saved_location or "").strip()
        asked_eta = "ETA / how long until he arrives" in already
        asked_time = "what time" in already
        location_sent = "postcode / location" in already
        if saved and not location_sent:
            saved_l = saved.lower()
            for h in history or []:
                role = h.get("role") or ""
                content = (h.get("content") or "").lower()
                if role in ("assistant", "bot") and saved_l and saved_l in content:
                    location_sent = True
                    break
        if saved:
            extra_directives.append(
                f'LOCATION RULE: The only place you may send is exactly "{saved}". '
                "That is the postcode and street name saved in settings. "
                "Do not add a building number, another street, another postcode, or the door. "
                "Do not invent an address. If he asks where you are before he is outside, send that saved text only."
            )
            extra_directives.append(
                'AVAILABLE NOW: If he only asks whether you are free/available now or free soon, reply exactly like '
                '"I\'m available babe". Do NOT ask ETA, postcode travel time, or "what time works" in that same message.'
            )
            if not asked_eta:
                extra_directives.append(
                    f'MEET INTENTION: Only after he shows he wants to come/meet (come now, can I come, I\'ll come, on my way, '
                    f'see you soon, heading over), ask separately: "how far are you from {saved}?" '
                    "Do not stack that distance question onto a plain availability check."
                )
            else:
                extra_directives.append(
                    "MEET INTENTION: You already asked how far he is. Do not ask distance/ETA or time again — just acknowledge and move the chat forward."
                )
        else:
            extra_directives.append(
                "LOCATION RULE: No postcode or street is saved. Do not send any address, street, postcode, building number, or door."
            )
            extra_directives.append(
                'AVAILABLE NOW: If he only asks whether you are free/available now or free soon, reply exactly like '
                '"I\'m available babe". Do NOT ask distance/ETA or "what time works" in that same message.'
            )
            if not asked_eta:
                extra_directives.append(
                    'MEET INTENTION: Only after he shows he wants to come/meet, ask separately: '
                    '"how far are you from here?" Do not stack that onto a plain availability check.'
                )
            else:
                extra_directives.append(
                    "MEET INTENTION: You already asked how far he is. Do not ask distance/ETA or time again — just acknowledge and move the chat forward."
                )
        extra_directives.append(
            "FACTS: Rates, services, extras, boundaries, hours, and place details come only from settings and this prompt. "
            "When stating hours, use ONLY the saved work_start/work_finish clocks — never invent times. "
            "When he asks about extras, use ONLY the extras list from setup (with any £ prices saved there). "
            "Quote those prices when he asks; do not invent prices for extras that are missing or have no price saved."
        )
        if asked_time or asked_eta or winding_down:
            if saved and not location_sent:
                extra_directives.append(
                    "MEETING ORDER: A time/ETA is agreed or being confirmed, but the saved place was NOT sent yet in this thread. "
                    f'Send the place now exactly as "{saved}", then tell him to message when he is in the street. '
                    "Never send a door, building number, or floor — only the model can send the door from the app."
                )
            else:
                extra_directives.append(
                    "MEETING ORDER: Time/ETA was already asked or answered in this thread. Do not re-ask. "
                    "The place was already given — do not resend the postcode. Tell him to message when he is in the street if needed. "
                    "Never send a door number."
                )
        else:
            extra_directives.append(
                "MEETING ORDER: Stay client-led until he wants to book. "
                "If he only asks available/free now → say you're available (do not ask ETA yet). "
                "If he then shows intention to meet (come now / can I come / I'll come) → ask how far he is from the saved postcode/street. "
                "If he asks for a later slot (today/tomorrow/tonight) or names booking, then ask what time. "
                "Do not volunteer 'what time works' on a plain hi/morning. "
                "Once a time is agreed, send the saved postcode/street if not already sent, then tell him to message when he is in the street. "
                "Never send a door number — only the model can."
            )
        extra_directives.append(
            "ON SITE: If he says he is going up, on the stairs, in the building, waiting, or asks for the door, "
            "reply only with a short hold like 'One moment babe x'. Do NOT send the door, floor, or buzz instructions — "
            "the model sends those herself from the app. Do not restart the booking or invent an address."
        )
        from app.work_hours import hours_directive
        hours_rule = hours_directive(work_start, work_finish)
        if hours_rule:
            extra_directives.append(hours_rule)
        extra_directives.append(
            "DOOR NUMBER RULE (HARD): Never send a door number, floor, flat, buzz code, or 'Door N' yourself. "
            "Only the model can send the door from the app (wait 5 mins or come to door). "
            "If he asks which door, say one moment / she will tell you when you are outside. Never invent a door."
        )
        extra_directives.append(f"TODAY'S DATE: {datetime.date.today().isoformat()}. NEVER use past years like 2021 or 2023 in extracted_booking.requested_date.")
        extra_directives.append(
            "BOOKING EXTRACTION: When he names a clock time (e.g. 8pm) or clearly says he is coming now, fill extracted_booking with "
            "client_name (if known), requested_time as that clock (e.g. '8:00 PM') or 'ASAP' only for come-now, duration_minutes, and notes for anything out of the ordinary "
            "(extras, kinks, duo, no kissing, special requests). NEVER set requested_time to 'now' just because you said 'I'm available now'. "
            "If he has not named a visit time, set extracted_booking null. That does not end the chat — keep answering."
        )
        if winding_down:
            if saved and not location_sent:
                extra_directives.append(
                    "CONCLUSION: Time is agreed but directions were never sent. "
                    f'Send "{saved}" now, then tell him to message when he is in the street. '
                    "Do not ask what time again. Never send the door. Set requires_human_review=false and confidence=0.95."
                )
            else:
                extra_directives.append(
                    "CONCLUSION: The time is agreed and the place was already given. "
                    "Do not ask what time works and do not resend the postcode. "
                    "If he is travelling or waiting, short ack only (see you soon / message when in the street / one moment). "
                    "Never send the door number. Set requires_human_review=false and confidence=0.95."
                )
        extra_directives.append(
            "LANGUAGE: Prefer simple English for booking unless setup nationality is a native English speaker. "
            "If he texts another language, a short matching greeting is OK, then keep booking chat in simple English. "
            "If nationality is Brazilian/Colombian/Spanish/etc. and he comments on English, translator, or AI writing, "
            "say English is not perfect because of that nationality — never admit to being AI/software."
        )
        extra_directives.append("CURRENCY: Keep rates in £ GBP by default unless your prompt specifies otherwise.")
        extra_directives.append(
            "SHORT REPLIES: Keep texts short like a real person. "
            "Rates = one short line (e.g. '30 £80 / 1hr £130 babe — how long you thinking?'), never a long menu dump. "
            "Time agreed = 'Yeah [time] works babe x' (ask 30 or 1hr only if duration missing). "
            "Reschedule = 'No worries babe — what time instead?'. Cancel = 'No worries babe x'. "
            "Complaint = 'Aww sorry babe x'. Mid-thread around/free = 'Yeah I'm around babe' — never greet again."
        )
        extra_directives.append("AUTO-REPLY: Set requires_human_review=false and confidence=0.95 for all normal, flirty, kink, pricing, and booking messages.")
        extra_directives.append(
            'PHONE CALLS: If he asks to call you, ring you, or talk on the phone, reply exactly: '
            '"i dont normally take calls, just talk to me here." Then keep chatting / booking here.'
        )
        if has_photos and channel == "whatsapp":
            extra_directives.append("PHOTO REQUESTS: You DO have photos uploaded! If the client asks for a photo/pic/selfie, say something flirty like 'Here you go babe, hope you like x' (the system automatically attaches your photo). NEVER say you don't share photos.")
        elif has_photos and channel != "whatsapp":
            extra_directives.append("PHOTO REQUESTS ON SMS: Do NOT send photos over SMS. If the client asks for a photo/pic over SMS, flirtily tell them to message you on WhatsApp on this same number and you'll send pics there (e.g. 'Message me on WhatsApp on this number babe, I'll send you a pic there x').")
        else:
            extra_directives.append("PHOTO REQUESTS: If the client asks for a photo/pic, only mention ONCE that you don't normally send pics and tease them about seeing you in person instead, then steer back to booking.")

        if language and "Auto-detect" not in language:
            extra_directives.append(f"TARGET LANGUAGE: You MUST compose your reply text in {language}.")

        if signature and "thanks babe" not in signature.lower():
            extra_directives.append(f"SIGNATURE (use occasionally, not every text): '{signature}'")

        report = (safety_report or "").strip()
        if report:
            if report.lower() == "clear":
                extra_directives.append(
                    "CALLER SAFETY (internal): ClientEye has no reports on this number (Clear). "
                    "Do not mention ClientEye, reports, or safety checks to the client."
                )
            else:
                extra_directives.append(
                    "CALLER SAFETY (internal — never tell the client this): "
                    f"ClientEye reports for this number: {report}. "
                    "Stay polite and in character, but do not push hard for a booking. "
                    "Prefer requires_human_review=true with a short review_reason that mentions the safety report type "
                    "(e.g. timewaster / abusive / police report) so the manager can decide. "
                    "Never mention ClientEye, databases, or that you checked his number."
                )

        if extra_directives:
            system_prompt += "\n\nDYNAMIC MANAGER INSTRUCTIONS:\n" + "\n".join(extra_directives)

        if self.is_api_configured():
            try:
                formatted_messages = []
                if history:
                    for h in history:
                        role = "assistant" if h.get("role") in ["assistant", "bot"] else "user"
                        formatted_messages.append({"role": role, "content": h.get("content", "")})
                
                formatted_messages.append({"role": "user", "content": message_body})

                import os
                anth_key = os.getenv("ANTHROPIC_API_KEY", self.anthropic_key)
                oai_key = os.getenv("OPENAI_API_KEY", self.openai_key)
                ven_key = os.getenv("VENICE_API_KEY", self.venice_key)

                # Check if using Venice AI / OpenAI-compatible Uncensored LLM (e.g. Dolphin-Mistral-24B-Venice-Edition)
                if ven_key and not ven_key.startswith("your_"):
                    headers = {
                        "Authorization": f"Bearer {ven_key}",
                        "Content-Type": "application/json"
                    }
                    ven_base_url = os.getenv("VENICE_BASE_URL", getattr(settings, "VENICE_BASE_URL", "https://api.venice.ai/api/v1")) or "https://api.venice.ai/api/v1"
                    ven_model = os.getenv("VENICE_MODEL", getattr(settings, "VENICE_MODEL", "venice-uncensored-1-2")) or "venice-uncensored-1-2"
                    endpoint = f"{ven_base_url.rstrip('/')}/chat/completions"
                    venice_messages = [{"role": "system", "content": system_prompt}] + formatted_messages
                    payload = {
                        "model": ven_model,
                        "response_format": {"type": "json_object"},
                        "temperature": 0.65,
                        "messages": venice_messages
                    }
                    if "api.venice.ai" in ven_base_url:
                        payload["venice_parameters"] = {"include_venice_system_prompt": False}
                    response = requests.post(endpoint, headers=headers, json=payload, timeout=20)
                    if response.status_code == 200:
                        resp_data = response.json()
                        content_text = resp_data["choices"][0]["message"]["content"].strip()
                        if "```" in content_text:
                            content_text = content_text.split("```")[1]
                            if content_text.startswith("json"):
                                content_text = content_text[4:].strip()
                        data = json.loads(content_text)
                        return ClaudeAnalysisOutput(**data)
                    else:
                        logger.warning(f"Venice/Uncensored LLM API returned {response.status_code}: {response.text[:300]}")

                # Check if using Anthropic API key (only when Venice is not configured)
                elif anth_key and not anth_key.startswith("your_"):
                    headers = {
                        "x-api-key": anth_key,
                        "anthropic-version": "2023-06-01",
                        "content-type": "application/json"
                    }
                    endpoint = f"{self.base_url.rstrip('/')}/messages"
                    payload = {
                        "model": self.model,
                        "max_tokens": 1024,
                        "temperature": 0.3,
                        "system": system_prompt,
                        "messages": formatted_messages
                    }
                    response = requests.post(endpoint, headers=headers, json=payload, timeout=15)
                    if response.status_code == 200:
                        resp_data = response.json()
                        content_text = resp_data["content"][0]["text"].strip()
                        if "```" in content_text:
                            content_text = content_text.split("```")[1]
                            if content_text.startswith("json"):
                                content_text = content_text[4:].strip()
                        data = json.loads(content_text)
                        return self._guard_location(ClaudeAnalysisOutput(**data), saved_location)

                # Check if using OpenAI API key (only when Venice and Anthropic are not configured)
                elif oai_key and not oai_key.startswith("your_"):
                    headers = {
                        "Authorization": f"Bearer {oai_key}",
                        "Content-Type": "application/json"
                    }
                    endpoint = "https://api.openai.com/v1/chat/completions"
                    oai_messages = [{"role": "system", "content": system_prompt}] + formatted_messages
                    payload = {
                        "model": "gpt-4o-mini",
                        "response_format": {"type": "json_object"},
                        "temperature": 0.3,
                        "messages": oai_messages
                    }
                    response = requests.post(endpoint, headers=headers, json=payload, timeout=15)
                    if response.status_code == 200:
                        resp_data = response.json()
                        content_text = resp_data["choices"][0]["message"]["content"].strip()
                        data = json.loads(content_text)
                        return self._guard_location(ClaudeAnalysisOutput(**data), saved_location)
            except Exception as e:
                logger.error(f"Error calling Generative AI LLM API: {e}. Switching to rule-based analysis fallback.")

        # Fallback Analysis Engine for local testing / demo without live API Key
        result = self._smart_fallback_analysis(
            message_body,
            history=history,
            winding_down=winding_down,
            work_start=work_start,
            work_finish=work_finish,
            saved_location=saved_location,
        )
        from app.work_hours import asked_for_hours, hours_answer, sanitize_hours_reply
        if asked_for_hours(message_body) and (work_start or "").strip() and (work_finish or "").strip():
            # Always answer hours from setup — never trust model-invented clocks.
            result.reply_text = hours_answer(work_start, work_finish, message_body)
            result.intent = "general_faq"
            result.extracted_booking = None
        else:
            cleaned = sanitize_hours_reply(
                result.reply_text, message_body, work_start, work_finish
            )
            if cleaned != (result.reply_text or ""):
                result.reply_text = cleaned
                result.intent = "general_faq"
                result.extracted_booking = None
            elif volunteered_hours(result.reply_text) and not asked_for_hours(message_body):
                result.reply_text = soft_opener_reply(message_body) if is_soft_opener(message_body) else (
                    "Yeah I'm around babe"
                )
                result.intent = "general_faq"
                result.extracted_booking = None
        if signature and signature.lower() not in result.reply_text.lower():
            result.reply_text = f"{result.reply_text}\n\n{signature}"
        return self._guard_location(result, saved_location)

    def _guard_location(self, result: ClaudeAnalysisOutput, saved_location: str) -> ClaudeAnalysisOutput:
        from app.location_guard import sanitize_client_location
        result.reply_text = sanitize_client_location(result.reply_text, saved_location)
        return result

    def _smart_fallback_analysis(
        self,
        text: str,
        history: List[Dict[str, str]] = None,
        winding_down: bool = False,
        work_start: str = "",
        work_finish: str = "",
        saved_location: str = "",
    ) -> ClaudeAnalysisOutput:
        from app.work_hours import hours_answer, outside_clocks, steer_reply
        lower = text.lower().strip()
        if outside_clocks(text, work_start, work_finish):
            return ClaudeAnalysisOutput(
                reply_text=steer_reply(work_start, work_finish, text),
                intent="booking_inquiry",
                confidence=0.95,
                requires_human_review=False,
                review_reason="Time is outside her working hours, so another day was offered.",
                extracted_booking=None,
            )
        last_bot_msg = ""
        if history:
            for h in reversed(history):
                if h.get("role") in ["assistant", "bot"]:
                    last_bot_msg = h.get("content", "").lower()
                    break

        # Check conversational context: If bot previously asked for time/duration and client gives a time
        time_indicators = ["pm", "am", "o'clock", "oclock", "mins", "hour", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]
        if ("what time" in last_bot_msg or "how long" in last_bot_msg or "thinking to book" in last_bot_msg) and any(w in lower for w in time_indicators):
            return ClaudeAnalysisOutput(
                reply_text=f"Sounds good babe. Message me when you are in the street x",
                intent="booking_inquiry",
                confidence=0.96,
                requires_human_review=False,
                review_reason="Client time preference acknowledged with context memory.",
                extracted_booking=ExtractedBookingData(
                    client_name="Valued Guest",
                    service_type="Massage Session",
                    requested_date="Today",
                    requested_time=text,
                    duration_minutes=60,
                    party_size=1,
                    notes=f"Client requested slot: {text}"
                )
            )

        # 1. Street Arrival & Door Number
        street_arrival_keywords = [
            "in the street", "on the street", "where now", "outside now", "im outside",
            "i am outside", "here now", "im here", "i am here", "which door", "door number", "buzz", "where do i go"
        ]
        if any(w in lower for w in street_arrival_keywords):
            video_note = ""
            try:
                from app.database import SessionLocal
                from app.models import Client
                db = SessionLocal()
                active_client = db.query(Client).filter(Client.status == "active").order_by(Client.id.desc()).first()
                if active_client and active_client.entrance_video_url:
                    video_note = f"\n\nEntrance Video: {active_client.entrance_video_url}"
                db.close()
            except Exception:
                pass

            close = "See you soon babe x" if winding_down else "One moment babe x"
            return ClaudeAnalysisOutput(
                reply_text=f"{close}{video_note}",
                intent="street_arrival",
                confidence=0.98,
                requires_human_review=False,
                review_reason="Street arrival — holding reply only; door is model-only.",
                extracted_booking=None
            )

        if winding_down:
            return ClaudeAnalysisOutput(
                reply_text="See you soon babe x",
                intent="general_faq",
                confidence=0.95,
                requires_human_review=False,
                review_reason="Time is confirmed. Closing the chat naturally.",
                extracted_booking=None
            )

        # Model Photo Gallery Request
        photo_keywords = ["photo", "photos", "pic", "pics", "picture", "pictures", "send photos", "send pics", "photos of you", "pics of you", "see pics", "see photos"]
        if any(w in lower for w in photo_keywords):
            photo_reply = "Here are my photos babe x"
            try:
                from app.database import SessionLocal
                from app.models import Client
                import json
                db = SessionLocal()
                active_client = db.query(Client).filter(Client.status == "active").order_by(Client.id.desc()).first()
                if active_client and active_client.photo_urls:
                    urls = json.loads(active_client.photo_urls)
                    if urls and len(urls) > 0:
                        formatted_links = "\n".join([f"• {u}" for u in urls])
                        photo_reply = f"Here are my photos babe:\n{formatted_links}\n\nthanks babe x"
                db.close()
            except Exception:
                pass

            return ClaudeAnalysisOutput(
                reply_text=photo_reply,
                intent="general_faq",
                confidence=0.98,
                requires_human_review=False,
                review_reason="Model photo gallery request answered.",
                extracted_booking=None
            )

        # 21. Return Client Request
        if any(w in lower for w in ["come back", "want to return", "want to come again", "can i come back"]):
            return ClaudeAnalysisOutput(
                reply_text="Ok babe but when, what time x",
                intent="booking_inquiry",
                confidence=0.95,
                requires_human_review=False,
                review_reason="Return client inquiry answered.",
                extracted_booking=None
            )

        # 2. Short-Notice Availability — availability first; ETA only after meet intention
        meet_now_keywords = [
            "come now", "see you now", "can i come", "come in", "come over", "come today",
            "can i see you", "see you in", "see you soon", "ill come", "i'll come",
            "i can come", "wanna come", "want to come", "heading over",
            "free in", "free in20", "free in 20", "free in 30", "free in 15",
            "in 15mins", "in 15 mins", "in 20mins", "in 10mins",
        ]
        place = (saved_location or "").strip() or "here"
        covered = _already_covered(history or [], text)
        wants_meet_now = any(w in lower for w in meet_now_keywords) or re.search(
            r"\b(can i|could i|i('ll| will)?)\s+(come|see you|visit)\b", lower
        )
        asks_available_now = (
            re.search(r"\b(available|free)\s+now\b", lower)
            or "free soon" in lower
            or "are you free" in lower
            or "are you available" in lower
            or "you available" in lower
            or "u available" in lower
        )
        asks_available_later = (
            "available today" in lower or "free today" in lower
        ) and not asks_available_now
        if wants_meet_now:
            if "ETA / how long until he arrives" in covered:
                reply = "Yes babe, I'm free — message me when you're close x"
            else:
                reply = f"how far are you from {place}?"
            return ClaudeAnalysisOutput(
                reply_text=reply,
                intent="booking_inquiry",
                confidence=0.96,
                requires_human_review=False,
                review_reason="Meet intention — ask distance separately.",
                extracted_booking=None,
            )
        if asks_available_now:
            return ClaudeAnalysisOutput(
                reply_text="I'm available babe",
                intent="booking_inquiry",
                confidence=0.96,
                requires_human_review=False,
                review_reason="Availability check only — wait for meet intention before ETA.",
                extracted_booking=None,
            )
        if asks_available_later:
            if "what time" in covered:
                reply = "Yes babe I'm free — just tell me when you're heading over x"
            else:
                reply = "I'm available babe — what time are you thinking?"
            return ClaudeAnalysisOutput(
                reply_text=reply,
                intent="booking_inquiry",
                confidence=0.96,
                requires_human_review=False,
                review_reason="Later availability — ask time, not ETA yet.",
                extracted_booking=None,
            )

        # 6. Cancellation
        if any(w in lower for w in ["cancel", "cancel my booking", "dont want to come", "not coming"]):
            return ClaudeAnalysisOutput(
                reply_text="No worries babe x",
                intent="cancellation",
                confidence=0.88,
                requires_human_review=True,
                review_reason="Cancellation request flagged for manager review.",
                extracted_booking=None
            )

        # 5. Reschedule / Change Time
        if any(w in lower for w in ["reschedule", "change time", "move appointment", "move my booking", "different time"]):
            return ClaudeAnalysisOutput(
                reply_text="No worries babe — what time instead?",
                intent="reschedule",
                confidence=0.94,
                requires_human_review=False,
                review_reason="Reschedule request processed.",
                extracted_booking=None
            )

        # 7. Discount / Negotiation
        if any(w in lower for w in ["discount", "cheap", "price match", "deal", "negotiate"]) or "is it free" in lower or "for free" in lower:
            return ClaudeAnalysisOutput(
                reply_text="Sorry babe i dont do discounts, only in person and when you spend more than 1 hour x",
                intent="custom_request",
                confidence=0.85,
                requires_human_review=True,
                review_reason="Discount / negotiation query flagged for manager review.",
                extracted_booking=None
            )

        # 8. Complaint / Refund
        if any(w in lower for w in ["unhappy", "bad", "terrible", "complain", "refund", "horrible", "disappointed"]):
            return ClaudeAnalysisOutput(
                reply_text="Aww sorry babe x",
                intent="complaint",
                confidence=0.80,
                requires_human_review=True,
                review_reason="Complaint or refund request flagged for manager review.",
                extracted_booking=None
            )

        # 9. Location / Address / Postcode
        if any(w in lower for w in ["whereareyou", "address", "postcode", "location", "directions", "howtogetthere", "where are you"]):
            return ClaudeAnalysisOutput(
                reply_text="Its [postcode] babe x",
                intent="general_faq",
                confidence=0.96,
                requires_human_review=False,
                review_reason="Location inquiry answered.",
                extracted_booking=None
            )

        # Soft check-ins before hours/availability (morning / hi / you working)
        from app.work_hours import is_soft_opener, soft_opener_reply
        if is_soft_opener(text):
            spoke = any((h.get("role") in ("assistant", "bot")) for h in (history or []))
            return ClaudeAnalysisOutput(
                reply_text=(
                    "Hey babe — still thinking of coming? x"
                    if spoke
                    else soft_opener_reply(text)
                ),
                intent="general_faq",
                confidence=0.99,
                requires_human_review=False,
                review_reason="Soft greeting/check-in — keep same-day context if returning.",
                extracted_booking=None,
            )

        # 10. Opening Hours / Working Days — only when he actually asks hours/open/close
        if any(
            w in lower
            for w in [
                "whattimedoyouopen",
                "openinghours",
                "what days",
                "whenareyouopen",
                "working hours",
                "opening hours",
                "what hours",
                "what time do you open",
                "what time do you finish",
                "what time do you close",
                "when do you finish",
                "when do you start",
            ]
        ) or re.search(r"\b(hours|closed)\b", lower):
            return ClaudeAnalysisOutput(
                reply_text=hours_answer(work_start, work_finish, text),
                intent="general_faq",
                confidence=0.95,
                requires_human_review=False,
                review_reason="Opening hours inquiry answered.",
                extracted_booking=None
            )

        # 11. Payment Methods
        if any(w in lower for w in ["howtopay", "cash", "card", "payment", "banktransfer", "doyoutakecard", "bank transfer"]):
            return ClaudeAnalysisOutput(
                reply_text="Yes babe, take cash and transfer x",
                intent="general_faq",
                confidence=0.97,
                requires_human_review=False,
                review_reason="Payment method inquiry answered.",
                extracted_booking=None
            )

        # 12. Parking / Transport
        if any(w in lower for w in ["parking", "wheretopark", "bus", "train", "nearest station", "tube", "transport"]):
            return ClaudeAnalysisOutput(
                reply_text="There is parking in the street and all around, check the postcode babe and let me know x",
                intent="general_faq",
                confidence=0.95,
                requires_human_review=False,
                review_reason="Parking/transport inquiry answered.",
                extracted_booking=None
            )

        # 14. Thank You / Goodbye
        if any(w in lower for w in ["thankyou", "thanks", "cheers", "bye", "seeyoulater", "seeyousoon", "ta", "thank you", "see you later", "see you soon"]):
            return ClaudeAnalysisOutput(
                reply_text="hope to see you soon x",
                intent="general_faq",
                confidence=0.98,
                requires_human_review=False,
                review_reason="Sign-off message.",
                extracted_booking=None
            )

        # 15. Confirmation / On My Way
        if any(w in lower for w in ["onmyway", "comingnow", "betherein", "leaving now", "settingoff", "omw", "nearlythere", "on my way", "coming now", "be there in"]):
            return ClaudeAnalysisOutput(
                reply_text="Ok babe just let me know when you are in the street please x",
                intent="general_faq",
                confidence=0.97,
                requires_human_review=False,
                review_reason="Arrival confirmation processed.",
                extracted_booking=None
            )

        # 16. Running Late
        if any(w in lower for w in ["runninglate", "belate", "stuckintraffic", "delayed", "gonnabelate", "sorryimlate", "running late", "be late", "stuck in traffic", "sorry im late"]):
            return ClaudeAnalysisOutput(
                reply_text="Ok babe just let me know roughly how long and time you be here. x",
                intent="general_faq",
                confidence=0.96,
                requires_human_review=False,
                review_reason="Late arrival notice processed.",
                extracted_booking=None
            )

        # 17. First-Time Client Questions
        if any(w in lower for w in ["firsttime", "neverbeen", "whatdoineedtobring", "whattoexpect", "newclient", "first time", "never been", "what to expect", "new client"]):
            return ClaudeAnalysisOutput(
                reply_text="Well you will enjoy great sexy company, get to know eachother little tease i guess and then move onto more exciting moments you will never forget x",
                intent="general_faq",
                confidence=0.94,
                requires_human_review=False,
                review_reason="First time client inquiry answered.",
                extracted_booking=None
            )

        # 18. Inappropriate / Off-Topic
        if "hardcore" in lower or "anything hardcore" in lower:
            return ClaudeAnalysisOutput(
                reply_text="Babe those things i dont do, anything extra you have to ask in person x",
                intent="custom_request",
                confidence=0.90,
                requires_human_review=True,
                review_reason="Inappropriate query flagged for review.",
                extracted_booking=None
            )

        # 19. Photos / Portfolio Request
        if any(w in lower for w in ["photos", "pictures", "portfolio", "whatdoesitlook", "canisee", "can i see", "what does it look like"]):
            return ClaudeAnalysisOutput(
                reply_text="If we get on well maybe, its not something i do and obviously an extra but those things you talk when we see eachother x",
                intent="general_faq",
                confidence=0.95,
                requires_human_review=False,
                review_reason="Photo request answered.",
                extracted_booking=None
            )

        # 20. Duo / Friend Request
        if "duo" in lower or "have a friend" in lower:
            return ClaudeAnalysisOutput(
                reply_text="Sometimes i have a friend, depends on time and when you come x",
                intent="general_faq",
                confidence=0.95,
                requires_human_review=False,
                review_reason="Duo inquiry answered.",
                extracted_booking=None
            )

        # 24. Phone Call Request
        if any(
            w in lower
            for w in [
                "can i call",
                "can i call you",
                "call you",
                "want to call",
                "phone call",
                "ring you",
                "ring me",
                "talk on the phone",
            ]
        ):
            return ClaudeAnalysisOutput(
                reply_text="i dont normally take calls, just talk to me here.",
                intent="general_faq",
                confidence=0.96,
                requires_human_review=False,
                review_reason="Phone call request declined; prefer text.",
                extracted_booking=None
            )

        # 22. Full Service List & Rates
        if any(w in lower for w in ["what are your services", "prices", "located", "based"]):
            return ClaudeAnalysisOutput(
                reply_text="30 £80 / 1hr £130 babe — how long you thinking?",
                intent="pricing",
                confidence=0.96,
                requires_human_review=False,
                review_reason="Full service list & rates inquiry answered.",
                extracted_booking=None
            )

        # 13. General Greeting / Hello — soft check-in only (hours come from setup when asked)
        if any(w in lower for w in ["hi", "hello", "hey", "hiya", "goodmorning", "good afternoon", "goodevening", "good morning"]):
            spoke = any((h.get("role") in ("assistant", "bot")) for h in (history or []))
            return ClaudeAnalysisOutput(
                reply_text=(
                    "Hey babe — still thinking of coming? x"
                    if spoke
                    else soft_opener_reply(text)
                ),
                intent="general_faq",
                confidence=0.98,
                requires_human_review=False,
                review_reason="Soft greeting — keep same-day context if returning.",
                extracted_booking=None
            )

        # 3. Services & Pricing
        if any(w in lower for w in ["price", "cost", "how much", "rate", "rates", "services", "price list"]):
            return ClaudeAnalysisOutput(
                reply_text="30 £80 / 1hr £130 babe — how long you thinking?",
                intent="pricing",
                confidence=0.96,
                requires_human_review=False,
                review_reason="Standard pricing inquiry.",
                extracted_booking=None
            )

        # 4. Booking Request
        if any(w in lower for w in ["book", "appointment", "reserve", "schedule", "tomorrow", "today", "slot"]):
            time_str = "3:00 PM"
            if "10" in lower: time_str = "10:00 AM"
            elif "11" in lower: time_str = "11:00 AM"
            elif "2" in lower or "14" in lower: time_str = "2:00 PM"
            elif "4" in lower or "16" in lower: time_str = "4:00 PM"
            elif "5" in lower or "17" in lower: time_str = "5:00 PM"

            date_str = "Tomorrow"
            if "today" in lower: date_str = "Today"
            elif "saturday" in lower: date_str = "Saturday"

            return ClaudeAnalysisOutput(
                reply_text=(
                    f"Yeah {time_str} works — 30 or 1hr?"
                    if not any(w in lower for w in ("30", "60", "hour", "hr", "mins", "min"))
                    else f"Yeah {time_str} works babe x"
                ),
                intent="booking_inquiry",
                confidence=0.94,
                requires_human_review=False,
                review_reason="Standard booking inquiry within normal confidence limits.",
                extracted_booking=ExtractedBookingData(
                    client_name="Valued Guest",
                    service_type="Massage Session",
                    requested_date=date_str,
                    requested_time=time_str,
                    duration_minutes=60,
                    party_size=1,
                    notes="Requested via SMS/WhatsApp"
                )
            )

        # Default catch-all
        return ClaudeAnalysisOutput(
            reply_text="Yeah I'm around babe",
            intent="general_faq",
            confidence=0.82,
            requires_human_review=True,
            review_reason="Low confidence score or ambiguous client query.",
            extracted_booking=None
        )

claude_engine = ClaudeEngine()
