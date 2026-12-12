from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session as DBSession

from app.auth import require_auth
from app.database import get_db
from app.models import Booking, Message
from app.schemas import BookingOut
from app.services.httpsms_service import dispatch_sms

CLOSING_TEXT = "See you soon babe x"

router = APIRouter(prefix="/api/bookings", tags=["Massage Bookings"], dependencies=[Depends(require_auth)])

@router.get("", response_model=List[BookingOut])
def get_bookings(db: DBSession = Depends(get_db)):
    """
    List all extracted massage appointment bookings.
    """
    return db.query(Booking).order_by(Booking.created_at.desc()).all()

@router.post("/{booking_id}/status")
def update_booking_status(
    booking_id: int,
    status: str,
    db: DBSession = Depends(get_db)
):
    """
    Update booking status (pending, confirmed, cancelled).
    """
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    becoming_confirmed = status == "confirmed" and booking.status != "confirmed"
    booking.status = status
    if becoming_confirmed and booking.session_id:
        db.add(Message(
            session_id=booking.session_id,
            sender="bot",
            content=CLOSING_TEXT,
            status="sent",
        ))
    db.commit()

    if becoming_confirmed and booking.phone_number:
        try:
            dispatch_sms(to_number=booking.phone_number, body=CLOSING_TEXT)
        except Exception:
            pass

    return {"status": "success", "booking_id": booking.id, "new_status": booking.status}

@router.delete("/{booking_id}")
def delete_booking(booking_id: int, db: DBSession = Depends(get_db)):
    """
    Remove a booking. The linked chat session is left intact.
    """
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    db.delete(booking)
    db.commit()
    return {"status": "success", "booking_id": booking_id}
