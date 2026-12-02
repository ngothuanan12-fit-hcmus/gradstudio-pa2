// docs/api/04-schedule.md: staff, rooms, day schedule, and the clash check (shared with bookings and payments).
import { currentUser, forbidden, invalid, ok, unauthenticated } from '../lib.mjs';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const SPECIALTIES = ['makeup', 'photographer'];

export function isDate(v) {
  if (typeof v !== 'string' || !DATE.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export const isTime = (v) => typeof v === 'string' && TIME.test(v);
export const vnDate = (d) => d.split('-').reverse().join('/');
export const userName = (db, id) => db.users.find((u) => u.id === id)?.name || null;
export const roomName = (db, id) => db.rooms.find((r) => r.id === id)?.name || null;
export const isStaff = (db, id) => db.users.some((u) => u.id === id && u.role === 'staff');

function caller(req, db, roles) {
  const user = currentUser(req, db);
  if (!user) return { error: unauthenticated() };
  if (!roles.includes(user.role)) return { error: forbidden() };
  return { user };
}

const DAY_NAMES = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

// The hours of a date (10-admin.md): a dated exception first, else the hours of its day of the week (`mon` … `sun`,
// `null` for a day the studio is closed every week). `reason` is the refusal in words, without the final full stop.
export const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export function hoursFor(db, date, settings = db.settings) {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  const dayName = DAY_NAMES[dow];
  const exception = (settings.exceptions || []).find((e) => e.date === date);
  if (exception) {
    return exception.closed
      ? { open: null, close: null, closed: true, reason: `Ngày ${vnDate(date)} studio nghỉ (${exception.name})` }
      : {
          open: exception.open,
          close: exception.close,
          closed: false,
          reason: `Ngày ${vnDate(date)} studio mở ${exception.open}–${exception.close} (${exception.name})`,
        };
  }
  const day = settings.openingHours[DAY_KEYS[dow]];
  if (!day) return { open: null, close: null, closed: true, reason: `${dayName} studio nghỉ` };
  return { open: day.open, close: day.close, closed: false, reason: `${dayName} studio mở ${day.open}–${day.close}` };
}

// Whether slots ({ from, to }) leave those hours: a closed day, a start before opening or an end after closing.
export const outsideHours = (hours, slots) =>
  hours.closed || slots.some((slot) => slot.from < hours.open || slot.to > hours.close);

function freeTimeFor(db, date, excludeBookingId = null) {
  const dayBusy = db.busy.filter((b) => b.date === date && b.bookingId !== excludeBookingId);
  if (!dayBusy.length) return null;
  const raw = db.freeTimes[date] ?? db.freeTimes.default;
  const candidates = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const hours = hoursFor(db, date);
  if (hours.closed) return null;
  const fitsHours = (slot) => !slot || !outsideHours(hours, [slot]);
  const overlapsBusy = (slot) => slot && dayBusy.some((b) => b.from < slot.to && slot.from < b.to);
  return (
    candidates.find(
      (c) => fitsHours(c.makeup) && fitsHours(c.shoot) && !overlapsBusy(c.makeup) && !overlapsBusy(c.shoot),
    ) || null
  );
}

export function validateScheduleInput(db, input) {
  const b = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const fields = {};
  if (!isDate(b.date)) fields.date = 'Ngày theo dạng YYYY-MM-DD.';

  let makeup = null;
  if (b.makeup != null) {
    const m = typeof b.makeup === 'object' && !Array.isArray(b.makeup) ? b.makeup : {};
    if (!isTime(m.from)) fields['makeup.from'] = 'Giờ theo dạng HH:MM.';
    if (!isTime(m.to)) fields['makeup.to'] = 'Giờ theo dạng HH:MM.';
    else if (isTime(m.from) && m.to <= m.from) fields['makeup.to'] = 'Giờ kết thúc phải sau giờ bắt đầu.';
    if (!isStaff(db, m.staffId)) fields['makeup.staffId'] = 'Không có nhân viên này.';
    makeup = { from: m.from, to: m.to, staffId: m.staffId };
  }

  const s = b.shoot && typeof b.shoot === 'object' && !Array.isArray(b.shoot) ? b.shoot : {};
  if (!isTime(s.from)) fields['shoot.from'] = 'Giờ theo dạng HH:MM.';
  if (!isTime(s.to)) fields['shoot.to'] = 'Giờ theo dạng HH:MM.';
  else if (isTime(s.from) && s.to <= s.from) fields['shoot.to'] = 'Giờ kết thúc phải sau giờ bắt đầu.';
  if (!isStaff(db, s.staffId)) fields['shoot.staffId'] = 'Không có nhân viên này.';
  if (!db.rooms.some((r) => r.id === s.roomId)) fields['shoot.roomId'] = 'Không có phòng này.';
  const shoot = { from: s.from, to: s.to, staffId: s.staffId, roomId: s.roomId };

  let excludeBookingId = null;
  if (b.excludeBookingId != null) {
    if (typeof b.excludeBookingId !== 'string' || b.excludeBookingId.trim() === '') {
      fields.excludeBookingId = 'Mã booking không hợp lệ.';
    } else {
      excludeBookingId = b.excludeBookingId;
    }
  }

  return { fields, parsed: { date: b.date, makeup, shoot, excludeBookingId } };
}

function slotClashes(db, date, part, slot, label, excludeBookingId) {
  const found = [];
  const overlaps = (blk) =>
    blk.date === date && blk.bookingId !== excludeBookingId && blk.from < slot.to && slot.from < blk.to;
  for (const blk of db.busy.filter(overlaps)) {
    if (blk.staffId === slot.staffId) {
      found.push({ who: userName(db, blk.staffId), kind: 'staff', date, from: blk.from, to: blk.to, part: label });
    }
    if (part === 'shoot' && blk.roomId && blk.roomId === slot.roomId) {
      found.push({ who: roomName(db, blk.roomId), kind: 'room', date, from: blk.from, to: blk.to, part: null });
    }
  }
  return found;
}

// `checkHours: false` leaves the opening hours out (the re-check when a deposit succeeds looks at people and rooms only).
export function checkSchedule(db, { date, makeup, shoot, excludeBookingId = null, checkHours = true }) {
  const conflicts = [
    ...(makeup ? slotClashes(db, date, 'makeup', makeup, 'makeup', excludeBookingId) : []),
    ...slotClashes(db, date, 'shoot', shoot, 'chụp', excludeBookingId),
  ];

  const hours = hoursFor(db, date);
  if (checkHours && outsideHours(hours, [makeup, shoot].filter(Boolean))) {
    conflicts.push({ who: 'Giờ mở cửa studio', kind: 'hours', date, from: hours.open, to: hours.close });
  }

  if (!conflicts.length) {
    const parts = [
      makeup ? `makeup ${makeup.from}–${makeup.to} với ${userName(db, makeup.staffId)}` : null,
      `chụp ${shoot.from}–${shoot.to} với ${userName(db, shoot.staffId)} tại ${roomName(db, shoot.roomId)}`,
    ].filter(Boolean);
    return {
      available: true,
      message: `Lịch trống: ${parts.join(', ')}.`,
      conflicts: [],
      freeTime: null,
    };
  }

  const onlyTimeConflicts = conflicts.every((c) => c.kind === 'staff' || c.kind === 'room');
  const freeTime = onlyTimeConflicts ? freeTimeFor(db, date, excludeBookingId) : null;
  const why = conflicts.map((c) => {
    if (c.kind === 'hours') return hours.reason;
    return `${c.who}${c.part ? ` (${c.part})` : ''} bận ${c.from}–${c.to} ngày ${vnDate(c.date)}`;
  });
  const offer = freeTime
    ? ` Giờ trống: makeup ${freeTime.makeup.from}–${freeTime.makeup.to}, chụp ${freeTime.shoot.from}–${freeTime.shoot.to}.`
    : '';
  return {
    available: false,
    message: `${why.join('; ')}.${offer}`,
    conflicts: conflicts.map(({ who, kind, date: d, from, to }) => ({ who, kind, date: d, from, to })),
    freeTime,
  };
}

// --- handlers

function listStaff({ req, db, query }) {
  const { error } = caller(req, db, ['admin']);
  if (error) return error;
  const specialty = query.get('specialty');
  if (specialty !== null && !SPECIALTIES.includes(specialty)) {
    return invalid({ specialty: 'Chuyên môn không hợp lệ.' });
  }
  const items = db.staff
    .filter((s) => specialty === null || s.specialty === specialty)
    .map((s) => ({ id: s.id, name: userName(db, s.id), specialty: s.specialty }));
  return ok(items);
}

function listRooms({ req, db }) {
  const { error } = caller(req, db, ['admin']);
  if (error) return error;
  return ok(db.rooms);
}

function readSchedule({ req, db, query }) {
  const { error } = caller(req, db, ['admin']);
  if (error) return error;
  const date = query.get('date');
  if (!isDate(date)) return invalid({ date: 'Ngày theo dạng YYYY-MM-DD.' });
  const blocks = db.busy
    .filter((b) => b.date === date)
    .map((b) => ({
      bookingId: b.bookingId,
      date: b.date,
      from: b.from,
      to: b.to,
      staffId: b.staffId,
      staffName: userName(db, b.staffId),
      roomId: b.roomId,
      roomName: b.roomId ? roomName(db, b.roomId) : null,
    }));
  return ok({
    date,
    openingHours: (({ open, close, closed }) => (closed ? null : { open, close }))(hoursFor(db, date)),
    blocks,
    freeTime: freeTimeFor(db, date),
  });
}

function runCheck({ req, db, body }) {
  const { error } = caller(req, db, ['admin']);
  if (error) return error;
  const { fields, parsed } = validateScheduleInput(db, body);
  if (Object.keys(fields).length) return invalid(fields);
  return ok(checkSchedule(db, parsed));
}

export default [
  { method: 'GET', path: '/api/staff', handler: listStaff },
  { method: 'GET', path: '/api/rooms', handler: listRooms },
  { method: 'GET', path: '/api/schedule', handler: readSchedule },
  { method: 'POST', path: '/api/schedule/check', handler: runCheck },
];
