import os
import logging
import uuid
import requests
from app.config import settings

logger = logging.getLogger("whatsapp_service")


class WhatsAppService:
    def _get_base_url(self) -> str:
        return (os.getenv("EVOLUTION_API_URL", getattr(settings, "EVOLUTION_API_URL", "")) or "").rstrip("/")

    def _get_api_key(self) -> str:
        return os.getenv("EVOLUTION_API_KEY", getattr(settings, "EVOLUTION_API_KEY", "")) or ""

    def _get_instance(self) -> str:
        return os.getenv("EVOLUTION_INSTANCE", getattr(settings, "EVOLUTION_INSTANCE", "hablachat")) or "hablachat"

    def is_configured(self) -> bool:
        return bool(self._get_base_url() and self._get_api_key())

    def _headers(self) -> dict:
        return {"apikey": self._get_api_key(), "Content-Type": "application/json"}

    def _normalize_number(self, phone: str) -> str:
        return "".join(ch for ch in (phone or "") if ch.isdigit())

    def send_text(self, to_number: str, body: str, instance: str = None) -> str:
        """Send WhatsApp text message via Evolution API v2."""
        if not self.is_configured():
            return f"WA_MOCK_{uuid.uuid4().hex[:10]}"

        inst = instance or self._get_instance()
        number = self._normalize_number(to_number)
        try:
            res = requests.post(
                f"{self._get_base_url()}/message/sendText/{inst}",
                headers=self._headers(),
                json={"number": number, "text": body},
                timeout=15,
            )
            if res.status_code in (200, 201):
                data = res.json()
                msg_id = data.get("key", {}).get("id") or data.get("id") or f"wa_{uuid.uuid4().hex[:8]}"
                logger.info(f"Sent WhatsApp text {msg_id} via {inst} to {number}")
                return msg_id
            logger.error(f"Evolution sendText error ({res.status_code}): {res.text[:300]}")
        except Exception as e:
            logger.error(f"Exception sending WhatsApp text: {e}")
        return f"WA_ERR_{uuid.uuid4().hex[:10]}"

    def send_media(self, to_number: str, media_url: str, caption: str = "", instance: str = None, mediatype: str = "image") -> str:
        """Send WhatsApp image/video via Evolution API v2."""
        if not self.is_configured():
            return f"WA_MEDIA_MOCK_{uuid.uuid4().hex[:10]}"

        inst = instance or self._get_instance()
        number = self._normalize_number(to_number)
        try:
            res = requests.post(
                f"{self._get_base_url()}/message/sendMedia/{inst}",
                headers=self._headers(),
                json={
                    "number": number,
                    "mediatype": mediatype,
                    "media": media_url,
                    "caption": caption,
                },
                timeout=20,
            )
            if res.status_code in (200, 201):
                data = res.json()
                msg_id = data.get("key", {}).get("id") or data.get("id") or f"wa_media_{uuid.uuid4().hex[:8]}"
                logger.info(f"Sent WhatsApp media {msg_id} via {inst} to {number}")
                return msg_id
            logger.error(f"Evolution sendMedia error ({res.status_code}): {res.text[:300]}")
        except Exception as e:
            logger.error(f"Exception sending WhatsApp media: {e}")
        return f"WA_MEDIA_ERR_{uuid.uuid4().hex[:10]}"


whatsapp_service = WhatsAppService()
