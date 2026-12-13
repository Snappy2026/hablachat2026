import React, { useEffect, useRef, useState } from 'react';
import { Check, MessageCircle, MoreHorizontal, Trash2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

function displayTime(raw) {
  const text = String(raw || '').trim();
  if (!text || /^(unspecified|tbd|n\/a)$/i.test(text)) return '—';
  return text;
}

function displayNotes(raw) {
  if (!raw) return '';
  return String(raw)
    .split('|')
    .map((part) => part.trim())
    .filter((part) => part && part.toLowerCase() !== 'model_alerted' && !/^street_door=/i.test(part))
    .join(' · ');
}

function statusMeta(status, t) {
  if (status === 'confirmed') {
    return { label: t('bookings.confirmed'), className: 'text-emerald-400', icon: true };
  }
  if (status === 'cancelled') {
    return { label: t('bookings.cancelled'), className: 'text-[#bfb0b9]', icon: false };
  }
  return { label: t('bookings.pending'), className: 'text-amber-300', icon: false };
}

export default function BookingCard({
  booking,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onOpenChat,
  onConfirm,
  onDelete,
}) {
  const { t } = useLanguage();
  const rootRef = useRef(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const status = statusMeta(booking.status, t);

  useEffect(() => {
    if (menuOpen) return undefined;
    setConfirmingDelete(false);
    setError('');
    return undefined;
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) onCloseMenu();
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onCloseMenu();
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen, onCloseMenu]);

  const handleDelete = async () => {
    setDeleting(true);
    setError('');
    try {
      await onDelete(booking.id);
    } catch (err) {
      console.error('Error deleting booking:', err);
      setError(t('bookings.deleteFailed'));
      setDeleting(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className="relative flex items-center gap-4 rounded-2xl bg-[#1b1419] border border-[#34262e] px-4 py-3.5"
    >
      <div className="w-[5.25rem] shrink-0">
        <div className="text-lg font-semibold leading-tight text-[#fff5f7]">{displayTime(booking.booking_time)}</div>
        <div className="text-xs text-[#bfb0b9] mt-0.5">
          {t('bookings.minutes', { count: booking.duration_minutes || 60 })}
        </div>
      </div>

      <div className="w-px self-stretch bg-[#3d2c36]" />

      <div className="min-w-0 flex-1">
        <div className="font-medium text-[#fff5f7] truncate">{booking.client_name}</div>
        <div className={`mt-0.5 text-xs flex items-center gap-1 ${status.className}`}>
          {status.icon ? <Check className="w-3.5 h-3.5" /> : null}
          <span>{status.label}</span>
        </div>
        {displayNotes(booking.notes) ? (
          <p className="mt-1 text-[11px] leading-snug text-[#d4b8c4] line-clamp-2">
            {displayNotes(booking.notes)}
          </p>
        ) : null}
      </div>

      <button
        type="button"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={onToggleMenu}
        className="shrink-0 w-10 h-10 rounded-full text-[#bfb0b9] hover:text-[#fff5f7] hover:bg-[#2a2028] flex items-center justify-center"
        aria-label={t('bookings.actions')}
        aria-expanded={menuOpen}
      >
        <MoreHorizontal className="w-5 h-5" />
      </button>

      {menuOpen && (
        <div
          role="menu"
          className="absolute right-3 top-14 z-30 w-56 rounded-xl bg-[#24161e] border border-[#49303d] shadow-2xl p-1.5"
        >
          {confirmingDelete ? (
            <div className="px-2.5 py-2">
              <p className="text-sm text-[#fff5f7]">{t('bookings.deleteConfirm')}</p>
              {error ? <p className="text-xs text-rose-300 mt-1.5">{error}</p> : null}
              <div className="flex gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmingDelete(false);
                    setError('');
                  }}
                  disabled={deleting}
                  className="flex-1 rounded-lg border border-[#49303d] px-2 py-2 text-xs text-[#bfb0b9] hover:text-[#fff5f7]"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="flex-1 rounded-lg bg-rose-500/15 border border-rose-400/30 px-2 py-2 text-xs font-semibold text-rose-200 disabled:opacity-60"
                >
                  {t('bookings.delete')}
                </button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                disabled={!booking.session_id}
                onClick={() => {
                  if (!booking.session_id) return;
                  onOpenChat(booking.session_id);
                  onCloseMenu();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-[#fff5f7] hover:bg-[#351e2b] disabled:opacity-40"
              >
                <MessageCircle className="w-4 h-4 text-[#ed87a5]" />
                <span>{t('bookings.openChat')}</span>
              </button>
              {booking.status === 'pending' && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onConfirm(booking.id);
                    onCloseMenu();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-[#fff5f7] hover:bg-[#351e2b]"
                >
                  <Check className="w-4 h-4 text-emerald-300" />
                  <span>{t('bookings.confirmTime')}</span>
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => setConfirmingDelete(true)}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm text-rose-200 hover:bg-rose-500/10"
              >
                <Trash2 className="w-4 h-4" />
                <span>{t('bookings.delete')}</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
