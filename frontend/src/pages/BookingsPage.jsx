import React, { useEffect, useState } from 'react';
import { Calendar } from 'lucide-react';
import { deleteBooking, getBookings, getSessions, updateBookingStatus } from '../services/api';
import BookingCard from '../components/BookingCard';
import { useLanguage } from '../context/LanguageContext';
import { wsService } from '../services/websocket';

function startOfDay(date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function localeTag(language) {
  if (language === 'pt') return 'pt-BR';
  if (language === 'es') return 'es-419';
  return language || 'en';
}

function parseBookingDate(raw) {
  if (!raw) return null;
  const text = String(raw).trim();
  const lower = text.toLowerCase();
  const today = startOfDay(new Date());

  if (['today', 'tonight', 'this evening', 'this morning', 'this afternoon'].includes(lower)) {
    return today;
  }
  if (lower === 'tomorrow') {
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow;
  }

  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    return startOfDay(new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
  }

  const parsed = Date.parse(text);
  if (!Number.isNaN(parsed)) return startOfDay(new Date(parsed));
  return null;
}

function timeValue(raw) {
  const match = String(raw || '').match(/(\d{1,2}):(\d{2})/);
  if (!match) return 24 * 60 + 1;
  return Number(match[1]) * 60 + Number(match[2]);
}

function isSameDay(a, b) {
  return a && b && a.getTime() === b.getTime();
}

function groupBookings(bookings, t, language) {
  const today = startOfDay(new Date());
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const buckets = new Map();

  bookings.forEach((booking) => {
    const date = parseBookingDate(booking.booking_date);
    const key = date
      ? `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
      : `raw:${booking.booking_date || booking.id}`;
    if (!buckets.has(key)) {
      buckets.set(key, { date, raw: booking.booking_date, items: [] });
    }
    buckets.get(key).items.push(booking);
  });

  return [...buckets.values()]
    .map((group) => {
      group.items.sort((a, b) => timeValue(a.booking_time) - timeValue(b.booking_time));
      const formatted = group.date
        ? `${group.date.getDate()} ${group.date.toLocaleDateString(localeTag(language), { month: 'long' })}`
        : '';

      if (isSameDay(group.date, today)) {
        return { ...group, title: t('bookings.today'), aside: formatted };
      }
      if (isSameDay(group.date, tomorrow)) {
        return { ...group, title: t('bookings.tomorrow'), aside: formatted };
      }
      if (group.date) {
        const year = group.date.getFullYear() !== today.getFullYear()
          ? String(group.date.getFullYear())
          : '';
        return { ...group, title: formatted, aside: year };
      }
      return { ...group, title: group.raw || t('bookings.title'), aside: '' };
    })
    .sort((a, b) => {
      // Newest day first (Today on top), oldest at the bottom
      if (!a.date && !b.date) return 0;
      if (!a.date) return 1;
      if (!b.date) return -1;
      return b.date - a.date;
    });
}

export default function BookingsPage({ onOpenChat }) {
  const { t, language } = useLanguage();
  const [bookings, setBookings] = useState([]);
  const [reportsCount, setReportsCount] = useState(0);
  const [filter, setFilter] = useState('upcoming');
  const [loading, setLoading] = useState(true);
  const [openMenuId, setOpenMenuId] = useState(null);

  useEffect(() => {
    fetchBookings({ quiet: false });
    fetchReportsCount();
  }, []);

  useEffect(() => {
    const unsubscribe = wsService.subscribe((msg) => {
      if (msg.event === 'SAFETY_REPORT') fetchReportsCount();
      if (msg.event === 'BOOKING_CREATED' || msg.event === 'BOOKING_UPDATED') {
        fetchBookings({ quiet: true });
      }
    });
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  const fetchBookings = async ({ quiet = false } = {}) => {
    try {
      const data = await getBookings();
      setBookings(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error fetching bookings:', err);
      if (!quiet) setBookings([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchReportsCount = async () => {
    try {
      const data = await getSessions();
      const sessions = Array.isArray(data) ? data : [];
      setReportsCount(
        sessions.filter((session) => String(session.safety_report || '').startsWith('Report')).length
      );
    } catch (err) {
      console.error('Error fetching safety reports:', err);
    }
  };

  const handleConfirm = async (bookingId) => {
    await updateBookingStatus(bookingId, 'confirmed');
    setBookings((prev) => prev.map((booking) => (
      booking.id === bookingId ? { ...booking, status: 'confirmed' } : booking
    )));
    setOpenMenuId(null);
  };

  const handleDelete = async (bookingId) => {
    await deleteBooking(bookingId);
    setBookings((prev) => prev.filter((booking) => booking.id !== bookingId));
    setOpenMenuId(null);
  };

  const safeBookings = Array.isArray(bookings) ? bookings : [];
  const today = startOfDay(new Date());
  const todayCount = safeBookings.filter((booking) => (
    booking.status !== 'cancelled' && isSameDay(parseBookingDate(booking.booking_date), today)
  )).length;
  const confirmedCount = safeBookings.filter((booking) => booking.status === 'confirmed').length;
  const pendingCount = safeBookings.filter((booking) => booking.status === 'pending').length;

  const filteredBookings = safeBookings.filter((booking) => {
    if (filter === 'pending') return booking.status === 'pending';
    if (filter === 'confirmed') return booking.status === 'confirmed';
    if (booking.status === 'cancelled') return false;
    if (booking.status === 'pending') return true;
    const date = parseBookingDate(booking.booking_date);
    return !date || date >= today;
  });

  const groups = groupBookings(filteredBookings, t, language);
  const filters = [
    { id: 'upcoming', label: t('bookings.upcoming') },
    { id: 'pending', label: t('bookings.pending') },
    { id: 'confirmed', label: t('bookings.confirmed') },
  ];
  const stats = [
    { label: t('bookings.today'), value: todayCount },
    { label: t('bookings.confirmed'), value: confirmedCount },
    { label: t('bookings.pending'), value: pendingCount },
    { label: t('bookings.reports'), value: reportsCount, alert: reportsCount > 0 },
  ];

  return (
    <div className="pb-24">
      <div className="flex items-start justify-between gap-4 pt-1">
        <div>
          <h2 className="text-[2rem] leading-none font-semibold tracking-tight text-[#fff5f7]">
            {t('bookings.title')}
          </h2>
          <p className="text-sm text-[#bfb0b9] mt-2">{t('bookings.subtitle')}</p>
        </div>
        <Calendar className="w-6 h-6 text-[#ed87a5] mt-1 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
        {stats.map((stat) => (
          <div key={stat.label} className="rounded-2xl bg-[#1b1419] border border-[#3a2a33] px-4 py-4">
            <div className={`text-[1.7rem] leading-none font-semibold ${stat.alert ? 'text-rose-300' : 'text-[#f0a8c0]'}`}>
              {stat.value}
            </div>
            <div className="text-sm text-[#bfb0b9] mt-2">{stat.label}</div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-1.5 mt-5">
        {filters.map((item) => {
          const active = filter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setFilter(item.id);
                setOpenMenuId(null);
              }}
              className={`px-3.5 py-1.5 rounded-full text-sm transition ${
                active
                  ? 'bg-[#2a2228] text-[#fff5f7] font-medium'
                  : 'text-[#bfb0b9] hover:text-[#fff5f7]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="mt-6 space-y-6">
        {loading ? (
          <div className="text-center py-10 text-sm text-[#bfb0b9]">{t('common.loading')}</div>
        ) : groups.length === 0 ? (
          <div className="text-center py-10 text-sm text-[#bfb0b9]">{t('bookings.noBookings')}</div>
        ) : (
          groups.map((group) => (
            <section key={group.date ? group.date.toISOString() : group.title}>
              <div className="flex items-baseline justify-between mb-2.5 px-0.5">
                <h3 className="text-[15px] font-medium text-[#fff5f7]">{group.title}</h3>
                {group.aside ? <span className="text-sm text-[#bfb0b9]">{group.aside}</span> : null}
              </div>
              <div className="space-y-2.5">
                {group.items.map((booking) => (
                  <BookingCard
                    key={booking.id}
                    booking={booking}
                    menuOpen={openMenuId === booking.id}
                    onToggleMenu={() => setOpenMenuId((current) => (current === booking.id ? null : booking.id))}
                    onCloseMenu={() => setOpenMenuId(null)}
                    onOpenChat={onOpenChat}
                    onConfirm={handleConfirm}
                    onDelete={handleDelete}
                  />
                ))}
              </div>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
