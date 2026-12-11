import os
import logging
import uuid
import requests
from app.config import settings

logger = logging.getLogger("zernio_service")


class ZernioService:
    def __init__(self):
        self.base_url = (
            os.getenv("ZERNIO_BASE_URL", getattr(settings, "ZERNIO_BASE_URL", "https://zernio.com/api/v1"))
            or "https://zernio.com/api/v1"
        ).rstrip("/")

    def _get_api_key(self) -> str:
        return os.getenv("ZERNIO_API_KEY", getattr(settings, "ZERNIO_API_KEY", "")) or ""

    def _get_from_number(self) -> str:
        configured = os.getenv("ZERNIO_FROM_NUMBER", getattr(settings, "ZERNIO_FROM_NUMBER", "")) or ""
        if configured:
            return configured.replace(" ", "")
        numbers = self.list_numbers()
        for num in numbers:
            if num.get("status") == "active" and num.get("phoneNumber"):
                return num["phoneNumber"].replace(" ", "")
        return ""

    def is_configured(self) -> bool:
        key = self._get_api_key()
        return bool(key and not key.startswith("your_"))

    def _headers(self) -> dict:
        return {
            "Authorization": f"Bearer {self._get_api_key()}",
            "Content-Type": "application/json",
        }

    def list_numbers(self) -> list:
        """List active phone numbers owned on Zernio."""
        if not self.is_configured():
            return []
        try:
            res = requests.get(f"{self.base_url}/phone-numbers", headers=self._headers(), timeout=10)
            if res.status_code == 200:
                return res.json().get("numbers", [])
            logger.warning(f"Zernio list_numbers returned {res.status_code}: {res.text[:200]}")
        except Exception as e:
            logger.error(f"Error listing Zernio numbers: {e}")
        return []

    def search_numbers(self, country_code: str = "GB", limit: int = 10) -> list:
        """Search Zernio inventory for available SMS-capable numbers."""
        if not self.is_configured():
            return []
        try:
            res = requests.get(
                f"{self.base_url}/phone-numbers/available",
                headers=self._headers(),
                params={"country": country_code, "wantsSms": "true", "limit": limit},
                timeout=10,
            )
            if res.status_code == 200:
                items = res.json().get("numbers", res.json().get("data", []))
                results = []
                for item in items:
                    phone = item.get("phoneNumber") or item.get("phone_number") or ""
                    if not phone:
                        continue
                    results.append({
                        "phone_number": phone,
                        "friendly_name": f"{phone} ({country_code} Mobile)",
                        "locality": item.get("locality") or item.get("region") or country_code,
                        "country": country_code,
                    })
                return results
        except Exception as e:
            logger.error(f"Error searching Zernio numbers: {e}")
        return []

    def purchase_number(self, phone_number: str) -> dict:
        """Purchase a number on Zernio."""
        clean_number = phone_number.replace(" ", "").replace("-", "").replace("(", "").replace(")", "")
        if not self.is_configured():
            return {
                "phone_number": clean_number,
                "twilio_sid": f"ZERNIO_MOCK_{uuid.uuid4().hex[:10]}",
                "status": "active",
                "webhook_configured": True,
            }
        try:
            res = requests.post(
                f"{self.base_url}/phone-numbers/purchase",
                headers=self._headers(),
                json={"phoneNumber": clean_number},
                timeout=15,
            )
            if res.status_code in (200, 201):
                data = res.json()
                num_obj = data.get("number", data)
                return {
                    "phone_number": num_obj.get("phoneNumber", clean_number),
                    "twilio_sid": num_obj.get("_id", f"zernio_{uuid.uuid4().hex[:10]}"),
                    "status": "active",
                    "webhook_configured": True,
                }
            return {
                "phone_number": clean_number,
                "twilio_sid": "",
                "status": "failed",
                "error": f"Zernio purchase failed ({res.status_code}): {res.text[:200]}",
                "webhook_configured": False,
            }
        except Exception as e:
            return {
                "phone_number": clean_number,
                "twilio_sid": "",
                "status": "failed",
                "error": str(e),
                "webhook_configured": False,
            }

    def send_message(self, to_number: str, body: str, from_number: str = None) -> str:
        """Send SMS via Zernio API (POST /v1/sms/messages)."""
        if not self.is_configured():
            mock_id = f"ZERNIO_MOCK_{uuid.uuid4().hex[:10]}"
            logger.info(f"[MOCK ZERNIO SEND] To: {to_number} | Body: {body}")
            return mock_id

        sender = (from_number or self._get_from_number()).replace(" ", "")
        recipient = to_number.replace(" ", "")
        if not sender:
            logger.error("Zernio send_message skipped: no active Zernio phone number configured")
            return f"ZERNIO_NO_SENDER_{uuid.uuid4().hex[:8]}"

        try:
            res = requests.post(
                f"{self.base_url}/sms/messages",
                headers={**self._headers(), "Idempotency-Key": uuid.uuid4().hex},
                json={"from": sender, "to": recipient, "text": body},
                timeout=12,
            )
            if res.status_code in (200, 201):
                data = res.json()
                msg_id = data.get("id") or data.get("messageId") or f"zernio_{uuid.uuid4().hex[:8]}"
                logger.info(f"Sent Zernio SMS {msg_id} from {sender} to {recipient}")
                return msg_id
            logger.error(f"Zernio send error ({res.status_code}): {res.text[:300]}")
        except Exception as e:
            logger.error(f"Exception sending Zernio SMS: {e}")
        return f"ZERNIO_ERR_{uuid.uuid4().hex[:10]}"


zernio_service = ZernioService()
