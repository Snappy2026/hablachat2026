import datetime
import logging
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session as DBSession, joinedload

from app.auth import require_auth
from app.database import get_db
from app.models import ReviewItem, Message, Session, Booking
from app.schemas import ReviewItemOut, ApproveReviewRequest
from app.services.httpsms_service import (
    dispatch_sms,
    is_failed_sms_id,
    outbound_status_for_sid,
)
from app.services.whatsapp_service import whatsapp_service
from app.services.websocket_mgr import ws_manager
from app.routers.sessions import _whatsapp_instance_for_session

logger = logging.getLogger("reviews_router")
router = APIRouter(prefix="/api/reviews", tags=["Review Queue"], dependencies=[Depends(require_auth)])

@router.get("/pending", response_model=List[ReviewItemOut])
def get_pending_reviews(db: DBSession = Depends(get_db)):
    """
    Get all pending manager review queue items.
    """
    reviews = (
        db.query(ReviewItem)
        .options(joinedload(ReviewItem.session), joinedload(ReviewItem.message))
        .filter(ReviewItem.status == "pending")
        .order_by(ReviewItem.created_at.desc())
        .all()
    )
    return reviews

@router.post("/{review_id}/approve")
async def approve_review(
    review_id: int,
    payload: Optional[ApproveReviewRequest] = None,
    db: DBSession = Depends(get_db)
):
    """
    Approve proposed AI draft (or edited version) and send via Twilio.
    """
    review = db.query(ReviewItem).filter(ReviewItem.id == review_id).first()
    if not review:
        raise HTTPException(status_code=404, detail="Review item not found")

    if review.status != "pending":
        raise HTTPException(status_code=400, detail="Review item is already processed")

    session_obj = db.query(Session).filter(Session.id == review.session_id).first()
    if not session_obj:
        raise HTTPException(status_code=404, detail="Session not found")

    send_text = (payload.custom_reply if payload and payload.custom_reply else review.proposed_reply).strip()

    # Update review item status
    review.status = "edited" if (payload and payload.custom_reply) else "approved"
    review.reviewed_at = datetime.datetime.utcnow()

    # Create Bot/Manager Reply Message
    outbound_msg = Message(
        session_id=session_obj.id,
        sender="bot" if not (payload and payload.custom_reply) else "manager",
        content=send_text,
        intent=review.intent,
        confidence=review.confidence,
        status="queued"
    )
    db.add(outbound_msg)
    db.commit()
    db.refresh(outbound_msg)

    channel = (session_obj.channel or "sms").lower()
    from_sim = (getattr(session_obj, "owner_line", None) or "").strip() or None
    try:
        if channel == "whatsapp" and whatsapp_service.is_configured():
            twilio_sid = whatsapp_service.send_text(
                to_number=session_obj.phone_number,
                body=send_text,
                instance=_whatsapp_instance_for_session(db, session_obj),
            )
        else:
            twilio_sid = dispatch_sms(
                to_number=session_obj.phone_number,
                body=send_text,
                from_number=from_sim,
            )
        if is_failed_sms_id(twilio_sid):
            raise RuntimeError(twilio_sid)
        outbound_msg.twilio_sid = twilio_sid
        outbound_msg.status = outbound_status_for_sid(twilio_sid, channel)
        db.commit()
    except Exception as send_err:
        logger.error("Review send failed: %s", send_err)
        outbound_msg.status = "failed"
        db.commit()
        raise HTTPException(status_code=502, detail=f"Approved but not delivered: {send_err}") from send_err

    # Broadcast real-time update
    await ws_manager.broadcast("REVIEW_RESOLVED", {
        "review_id": review.id,
        "action": review.status,
        "sent_text": send_text,
        "session_id": session_obj.id
    })

    return {
        "status": outbound_msg.status,
        "action": review.status,
        "sent_text": send_text,
        "twilio_sid": twilio_sid
    }

@router.post("/{review_id}/reject")
async def reject_review(review_id: int, db: DBSession = Depends(get_db)):
    """
    Reject AI draft. Message remains in history, allowing manager to manual takeover.
    """
    review = db.query(ReviewItem).filter(ReviewItem.id == review_id).first()
    if not review:
        raise HTTPException(status_code=404, detail="Review item not found")

    review.status = "rejected"
    review.reviewed_at = datetime.datetime.utcnow()
    db.commit()

    await ws_manager.broadcast("REVIEW_RESOLVED", {
        "review_id": review.id,
        "action": "rejected",
        "session_id": review.session_id
    })

    return {"status": "success", "action": "rejected"}
