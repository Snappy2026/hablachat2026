"""Always-on ClientEye worker for HablaChat (deploy on Railway next to Evolution)."""

from __future__ import annotations

import os
import secrets
from typing import Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from app import clienteye

load_dotenv()

app = FastAPI(title="HablaChat ClientEye Worker", version="1.0.0")


def _expected_key() -> str:
    return (os.getenv("CLIENTYE_WORKER_KEY") or "").strip()


def require_key(x_api_key: Optional[str] = Header(default=None, alias="X-Api-Key")) -> None:
    expected = _expected_key()
    if not expected:
        # Open only if explicitly allowed (local smoke tests).
        if (os.getenv("CLIENTYE_ALLOW_OPEN") or "").strip().lower() in ("1", "true", "yes"):
            return
        raise HTTPException(status_code=500, detail="CLIENTYE_WORKER_KEY is not set")
    if not x_api_key or not secrets.compare_digest(x_api_key, expected):
        raise HTTPException(status_code=401, detail="Unauthorized")


class LookupBody(BaseModel):
    phone: str = Field(..., min_length=8)


class UuidBody(BaseModel):
    uuid: str = Field(..., min_length=8)


@app.get("/health")
def health():
    return {"ok": True, "service": "clienteye-worker"}


@app.get("/status", dependencies=[Depends(require_key)])
def status():
    return clienteye.status()


@app.post("/lookup", dependencies=[Depends(require_key)])
def lookup(body: LookupBody):
    note = clienteye.lookup_number(body.phone)
    st = clienteye.status()
    return {
        "note": note,
        "connected": st.get("connected"),
        "detail": st.get("detail"),
    }


@app.post("/uuid", dependencies=[Depends(require_key)])
def set_uuid(body: UuidBody):
    clienteye.write_uuid(body.uuid.strip())
    return clienteye.status()


@app.post("/refresh-uuid", dependencies=[Depends(require_key)])
def refresh_uuid():
    uuid = clienteye.refresh_uuid_from_session()
    if not uuid:
        raise HTTPException(
            status_code=400,
            detail="Could not refresh UUID — upload session state or set CLIENTYE_UUID",
        )
    return {"uuid_set": True, **clienteye.status()}
