import base64
import hashlib
import hmac
import json
import os
import time
from typing import Optional

from fastapi import Depends, HTTPException, Request


def _get_secret() -> bytes:
    secret = (
        os.getenv("AUTH_SECRET")
        or os.getenv("JWT_SECRET")
        or os.getenv("STRIPE_SECRET_KEY")
        or "hablachat-fallback-secret-change-in-prod"
    )
    return secret.encode("utf-8")


def hash_password(raw: str) -> str:
    """Hash a password/PIN with PBKDF2-HMAC-SHA256."""
    salt = os.urandom(16).hex()
    dk = hashlib.pbkdf2_hmac("sha256", raw.encode("utf-8"), salt.encode("utf-8"), 100_000).hex()
    return f"pbkdf2${salt}${dk}"


def verify_password(raw: str, stored: str) -> bool:
    """Verify either PBKDF2-hashed or legacy plaintext password/PIN."""
    if not stored:
        return False
    if stored.startswith("pbkdf2$"):
        try:
            _, salt, dk = stored.split("$", 2)
            check = hashlib.pbkdf2_hmac("sha256", raw.encode("utf-8"), salt.encode("utf-8"), 100_000).hex()
            return hmac.compare_digest(check, dk)
        except Exception:
            return False
    return hmac.compare_digest(raw, stored)


def create_access_token(role: str, client_id: Optional[int] = None, email: Optional[str] = None, ttl_seconds: int = 60 * 60 * 24 * 30) -> str:
    payload = {
        "role": role,
        "client_id": client_id,
        "email": email,
        "exp": int(time.time()) + ttl_seconds,
    }
    raw_b64 = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).decode("ascii").rstrip("=")
    sig = hmac.new(_get_secret(), raw_b64.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{raw_b64}.{sig}"


def decode_access_token(token: str) -> Optional[dict]:
    try:
        raw_b64, sig = token.split(".", 1)
        expected = hmac.new(_get_secret(), raw_b64.encode("ascii"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        padded = raw_b64 + "=" * (-len(raw_b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if payload.get("exp", 0) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def require_auth(request: Request) -> dict:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required.")
    token = auth_header.split(" ", 1)[1].strip()
    payload = decode_access_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired session. Please sign in again.")
    return payload


def require_master_admin(user: dict = Depends(require_auth)) -> dict:
    if user.get("role") != "master_admin":
        raise HTTPException(status_code=403, detail="Master Admin privileges required.")
    return user
