import { addDays, isValidIsoDate, vnShortDate, vnDateLong, vnWeekday } from '../../utils/date.js';
import { formatVND } from '../../utils/money.js';

// What a row of the conversation list says, worked out from GET /api/conversations and GET /api/bookings
// (docs/api/03-conversations.md, 05-bookings.md), for the customer and for the studio. What the API does not give
// (a name for the conversation, how many messages are unread) is left out, never made up.

// The booking a conversation has led to, or null: none yet, or the bookings have not loaded.
export function bookingOf(conversation, bookings) {
  if (!conversation.bookingId) return null;
  return bookings?.find((b) => b.id === conversation.bookingId) ?? null;
}

// Whether the session is behind us: done, cancelled, or its day has passed.
export function isOver(booking, today) {
  return booking.status === 'Hoàn thành' || booking.status === 'Đã hủy' || booking.date < today;
}

// The customer's row is named after the session, the studio's after the customer.
export function nameOf(conversation, booking, viewer) {
  if (viewer === 'studio') {
    return booking ? `${conversation.customer.name} · ${booking.sessionType}` : conversation.customer.name;
  }
  if (booking) return booking.sessionType;
  return conversation.bookingId ? `Booking ${conversation.bookingId}` : 'Hỏi đặt lịch';
}

// The third line: what the person reading has to do next, never what the other side has to. Each comes from a status.
export function todoOf(conversation, booking, viewer) {
  const waiting = booking?.status === 'Chờ cọc 30%';
  if (viewer === 'customer') {
    const owed = waiting && booking.payment.depositStatus === 'unpaid';
    return owed ? `Cần cọc ${formatVND(booking.pricing.deposit)} để giữ lịch` : null;
  }
  if (conversation.status === 'Chưa trả lời') return 'Trả lời khách';
  if (conversation.status === 'Đã chốt lịch' && !conversation.bookingId) return 'Tạo booking';
  // The deposit came after another customer had taken the time (06-payments.md, rule 3): the studio moves the session.
  if (waiting && booking.payment.depositStatus === 'paid') return `Chọn giờ khác cho ${booking.id}`;
  return null;
}

// The two letters in the studio's round tile: "Trần Minh Anh" gives "MA", as people are called by the last words.
export function initialsOf(name) {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((word) => word.charAt(0).toUpperCase())
    .join('');
}

// When the last message came, as short as it can be: the hour today, then "Hôm qua", the weekday within the week, the
// day and month, and the year only when it is another one. `today` is the studio's (useStudioClock).
export function timeOf(iso, today) {
  const day = iso?.slice(0, 10);
  if (!isValidIsoDate(day)) return '';
  if (day === today) return iso.slice(11, 16);
  if (day === addDays(today, -1)) return 'Hôm qua';
  if (day < today && day > addDays(today, -7)) return vnWeekday(day);
  return day.slice(0, 4) === today.slice(0, 4) ? vnShortDate(day) : vnDateLong(day);
}

// Lower case and without marks, so "khanh" finds "Khánh" and "dang" finds "Đang".
function plain(text) {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
}

export function matches(words, ...texts) {
  const wanted = plain(words.trim());
  return !wanted || texts.some((text) => plain(text || '').includes(wanted));
}
