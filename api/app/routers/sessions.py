import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session as DBSession

from app.auth import require_auth
from app.database import get_db
from app.models import Client, Session, Message
from app.routers.settings import _client_from_user, owned_profiles
from app.schemas import SessionOut, MessageOut, MessageCreate
from app.services.httpsms_service import (
    SmsSendError,
    dispatch_sms,
    is_failed_sms_id,
    outbound_status_for_sid,
    reconcile_queued_sms,
)
from app.services.whatsapp_service import whatsapp_service
from app.services.websocket_mgr import ws_manager
from app.street import street_actions_for_session

router = APIRouter(prefix="/api/sessions", tags=["Customer Conversations"], dependencies=[Depends(require_auth)])


def _claim_unassigned(db: DBSession):
    """When only one account exists, her older chats stay on that account."""
    active_ids = (
        db.query(Client.id)
        .filter(Client.status != "suspended")
        .limit(2)
        .all()
    )
    if len(active_ids) != 1:
        return
    owner_id = active_ids[0][0]
    updated = (
        db.query(Session)
        .filter(Session.owner_client_id.is_(None))
        .update({Session.owner_client_id: owner_id}, synchronize_session=False)
    )
    if updated:
        db.commit()


def _visible(db: DBSession, user: dict, session_obj: Session) -> bool:
    if not user or user.get("role") == "master_admin":
        return True
    client = _client_from_user(db, user)
    if not client or not session_obj:
        return False
    if session_obj.owner_client_id is None:
        return db.query(Client.id).filter(Client.status != "suspended").limit(2).count() == 1
    return session_obj.owner_client_id == client.id


@router.get("", response_model=List[SessionOut])
def get_sessions(
    client_id: int = None,
    db: DBSession = Depends(get_db),
    user: dict = Depends(require_auth),
):
    """
    List conversation sessions. Master Admin can open one account's chats.
    A signed-in model only sees chats that arrived on her line.
    """
    _claim_unassigned(db)
    query = db.query(Session)
    if user.get("role") != "master_admin":
        client = _client_from_user(db, user)
        if not client:
            return []
        query = query.filter(Session.owner_client_id == client.id)
    elif client_id:
        query = query.filter(Session.owner_client_id == client_id)
    return query.order_by(Session.last_message_at.desc()).limit(200).all()

@router.get("/{session_id}/messages", response_model=List[MessageOut])
def get_session_messages(
    session_id: int,
    limit: int = 80,
    mark_read: bool = True,
    db: DBSession = Depends(get_db),
    user: dict = Depends(require_auth),
):
    """
    Get recent chat history for a session. Default last 80 messages.
    Pass mark_read=false on background polls so we don't write on every refresh.
    """
    session_obj = db.query(Session).filter(Session.id == session_id).first()
    if not session_obj or not _visible(db, user, session_obj):
        raise HTTPException(status_code=404, detail="Session not found")

    if mark_read and session_obj.unread_count:
        session_obj.unread_count = 0
        db.commit()

    cap = max(1, min(int(limit or 80), 300))
    rows = (
        db.query(Message)
        .filter(Message.session_id == session_id)
        .order_by(Message.timestamp.desc(), Message.id.desc())
        .limit(cap)
        .all()
    )
    rows.reverse()
    # Catch missed httpSMS sent/failed webhooks so "Waiting on SIM" doesn't stick
    queued = [m for m in rows if (m.sender or "") == "bot" and (m.status or "") == "queued" and m.twilio_sid]
    if queued:
        reconcile_queued_sms(db, queued[-8:])
    return rows

@router.get("/{session_id}/street-actions")
def get_street_actions(
    session_id: int,
    db: DBSession = Depends(get_db),
    user: dict = Depends(require_auth),
):
    """
    Wait / come-to-the-door buttons. Shown only after he says he is in the street.
    """
    session_obj = db.query(Session).filter(Session.id == session_id).first()
    if not session_obj or not _visible(db, user, session_obj):
        raise HTTPException(status_code=404, detail="Session not found")
    return street_actions_for_session(db, session_id)

def _whatsapp_instance_for_session(db: DBSession, session_obj: Session) -> Optional[str]:
    """Prefer the girl's saved Evolution instance for this chat's owner account."""
    owner_id = getattr(session_obj, "owner_client_id", None)
    if not owner_id:
        return None
    client = db.query(Client).filter(Client.id == owner_id).first()
    if not client:
        return None
    profiles = owned_profiles(db, client)
    owner_line = (getattr(session_obj, "owner_line", None) or client.phone_number or "").replace(" ", "")
    for p in profiles:
        line = (p.get("line_number") or "").replace(" ", "")
        inst = (p.get("whatsapp_instance") or "").strip()
        if inst and (not owner_line or not line or line == owner_line):
            return inst
    for p in profiles:
        inst = (p.get("whatsapp_instance") or "").strip()
        if inst:
            return inst
    return None


@router.post("/{session_id}/reply")
async def send_manual_reply(
    session_id: int,
    payload: MessageCreate,
    db: DBSession = Depends(get_db),
    user: dict = Depends(require_auth),
):
    """
    Manager manual override response to client.
    """
    session_obj = db.query(Session).filter(Session.id == session_id).first()
    if not session_obj or not _visible(db, user, session_obj):
        raise HTTPException(status_code=404, detail="Session not found")

    session_obj.last_message_at = datetime.datetime.utcnow()

    # Create Manager Message — start queued until provider accepts
    msg = Message(
        session_id=session_obj.id,
        sender="manager",
        content=payload.content,
        intent="manual_override",
        confidence=1.0,
        status="queued"
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)

    channel = (session_obj.channel or "sms").lower()
    from_sim = (getattr(session_obj, "owner_line", None) or "").strip() or None
    try:
        if channel == "whatsapp" and whatsapp_service.is_configured():
            twilio_sid = whatsapp_service.send_text(
                to_number=session_obj.phone_number,
                body=payload.content,
                instance=_whatsapp_instance_for_session(db, session_obj),
            )
        else:
            twilio_sid = dispatch_sms(
                to_number=session_obj.phone_number,
                body=payload.content,
                from_number=from_sim,
            )
        if is_failed_sms_id(twilio_sid):
            raise SmsSendError(twilio_sid)
        msg.twilio_sid = twilio_sid
        msg.status = outbound_status_for_sid(twilio_sid, channel)
        db.commit()
    except Exception as send_err:
        msg.status = "failed"
        msg.twilio_sid = msg.twilio_sid or f"SEND_ERR_{datetime.datetime.utcnow().timestamp():.0f}"
        db.commit()
        raise HTTPException(status_code=502, detail=f"Message saved but not delivered: {send_err}") from send_err

    await ws_manager.broadcast("MESSAGE_SENT", {
        "session_id": session_obj.id,
        "content": payload.content,
        "sender": "manager",
        "twilio_sid": twilio_sid,
        "status": msg.status,
    })

    return {
        "status": msg.status,
        "message_id": msg.id,
        "twilio_sid": twilio_sid
    }
