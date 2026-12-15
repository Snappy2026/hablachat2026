import os
import logging
import uuid
import requests
from app.config import settings
from app.services.zernio_service import zernio_service

logger = logging.getLogger("httpsms_service")


class SmsSendError(RuntimeError):
    """Outbound SMS could not be delivered to the provider."""


def is_failed_sms_id(message_id: str) -> bool:
    sid = (message_id or "").upper()
    return sid.startswith((
        "HTTPSMS_ERR_",
        "HTTPSMS_NO_SENDER_",
        "ZERNIO_ERR_",
        "ZERNIO_NO_SENDER_",
        "WA_ERR_",
        "WA_MEDIA_ERR_",
    ))


def outbound_status_for_sid(message_id: str, channel: str = "sms") -> str:
    """Honest delivery label right after handoff to the provider."""
    if is_failed_sms_id(message_id):
        return "failed"
    ch = (channel or "").lower()
    sid = (message_id or "")
    # httpSMS accepts then schedules on the Android phone — not delivered yet.
    if ch == "sms" and sid and not sid.upper().startswith(("WA_", "ZERNIO_")):
        return "queued"
    return "sent"


class HttpSmsService:
    def __init__(self):
        self.base_url = "https://api.httpsms.com/v1"

    def _get_api_key(self) -> str:
        return os.getenv("HTTPSMS_API_KEY", getattr(settings, "HTTPSMS_API_KEY", "")) or ""

    def _get_from_number(self) -> str:
        return (os.getenv("HTTPSMS_FROM_NUMBER", getattr(settings, "HTTPSMS_FROM_NUMBER", "")) or "").replace(" ", "")

    def is_configured(self) -> bool:
        key = self._get_api_key()
        return bool(key and not key.startswith("your_"))

    def send_message(
        self,
        to_number: str,
        body: str,
        from_number: str = None,
        api_key: str = None,
        attachments: list = None
    ) -> str:
        """Send SMS/MMS via httpSMS (POST /v1/messages/send). Raises SmsSendError on failure."""
        key = api_key or self._get_api_key()
        sender = (from_number or self._get_from_number()).replace(" ", "")
        recipient = to_number.replace(" ", "")

        if not key or key.startswith("your_"):
            mock_id = f"HTTPSMS_MOCK_{uuid.uuid4().hex[:10]}"
            logger.info(f"[MOCK HTTPSMS SEND] To: {recipient} | Body: {body} | Attachments: {attachments}")
            return mock_id

        if not sender:
            raise SmsSendError("httpSMS send skipped: no from-number (HTTPSMS_FROM_NUMBER / owner SIM)")

        try:
            payload = {"from": sender, "to": recipient, "content": body}
            if attachments:
                payload["attachments"] = attachments
            res = requests.post(
                f"{self.base_url}/messages/send",
                headers={"x-api-key": key, "Content-Type": "application/json"},
                json=payload,
                timeout=12,
            )
            if res.status_code in (200, 201):
                data = res.json().get("data", res.json())
                msg_id = data.get("id") or f"httpsms_{uuid.uuid4().hex[:8]}"
                logger.info(f"Sent httpSMS {msg_id} from {sender} to {recipient}")
                return msg_id
            raise SmsSendError(f"httpSMS send error ({res.status_code}): {res.text[:300]}")
        except SmsSendError:
            raise
        except Exception as e:
            raise SmsSendError(f"Exception sending httpSMS: {e}") from e


httpsms_service = HttpSmsService()


def fetch_httpsms_status(message_id: str) -> str:
    """Return provider status for one outbound SMS id, or '' if unknown."""
    sid = (message_id or "").strip()
    if not sid or is_failed_sms_id(sid) or sid.upper().startswith(("WA_", "ZERNIO_", "HTTPSMS_MOCK")):
        return ""
    if not httpsms_service.is_configured():
        return ""
    try:
        res = requests.get(
            f"{httpsms_service.base_url}/messages/{sid}",
            headers={"x-api-key": httpsms_service._get_api_key(), "Accept": "application/json"},
            timeout=6,
        )
        if res.status_code != 200:
            return ""
        data = res.json().get("data") or res.json()
        return str(data.get("status") or "").lower()
    except Exception as e:
        logger.warning("httpSMS status fetch failed for %s: %s", sid, e)
        return ""


def reconcile_queued_sms(db, messages) -> int:
    """
    If webhooks were missed, catch queued bot SMS up with httpSMS truth.
    Safe to call while loading a chat — updates at most a few recent rows.
    """
    updated = 0
    for msg in messages or []:
        if getattr(msg, "sender", None) != "bot":
            continue
        if (getattr(msg, "status", None) or "").lower() != "queued":
            continue
        sid = getattr(msg, "twilio_sid", None) or ""
        provider = fetch_httpsms_status(sid)
        if provider in ("sent", "delivered"):
            msg.status = "sent"
            updated += 1
        elif provider in ("failed", "expired", "undeliverable"):
            msg.status = "failed"
            updated += 1
    if updated:
        try:
            db.commit()
        except Exception:
            db.rollback()
            return 0
    return updated


def dispatch_sms(to_number: str, body: str, from_number: str = None, attachments: list = None) -> str:
    """Send SMS/MMS via httpSMS (central SIM hub) if configured, otherwise Zernio."""
    if httpsms_service.is_configured():
        return httpsms_service.send_message(
            to_number=to_number,
            body=body,
            from_number=from_number,
            attachments=attachments
        )
    sid = zernio_service.send_message(to_number=to_number, body=body, from_number=from_number)
    if is_failed_sms_id(sid):
        raise SmsSendError(f"Zernio send failed: {sid}")
    return sid
