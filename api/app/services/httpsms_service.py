import os
import logging
import uuid
import requests
from app.config import settings
from app.services.zernio_service import zernio_service

logger = logging.getLogger("httpsms_service")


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
        """Send SMS/MMS via httpSMS (POST /v1/messages/send)."""
        key = api_key or self._get_api_key()
        sender = (from_number or self._get_from_number()).replace(" ", "")
        recipient = to_number.replace(" ", "")

        if not key or key.startswith("your_"):
            mock_id = f"HTTPSMS_MOCK_{uuid.uuid4().hex[:10]}"
            logger.info(f"[MOCK HTTPSMS SEND] To: {recipient} | Body: {body} | Attachments: {attachments}")
            return mock_id

        if not sender:
            logger.error("httpSMS send_message skipped: HTTPSMS_FROM_NUMBER not set")
            return f"HTTPSMS_NO_SENDER_{uuid.uuid4().hex[:8]}"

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
            logger.error(f"httpSMS send error ({res.status_code}): {res.text[:300]}")
        except Exception as e:
            logger.error(f"Exception sending httpSMS: {e}")
        return f"HTTPSMS_ERR_{uuid.uuid4().hex[:10]}"


httpsms_service = HttpSmsService()


def dispatch_sms(to_number: str, body: str, from_number: str = None, attachments: list = None) -> str:
    """Send SMS/MMS via httpSMS (central SIM hub) if configured, otherwise Zernio."""
    if httpsms_service.is_configured():
        return httpsms_service.send_message(
            to_number=to_number,
            body=body,
            from_number=from_number,
            attachments=attachments
        )
    return zernio_service.send_message(to_number=to_number, body=body, from_number=from_number)
