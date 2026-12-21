// Data access and schedule rules for docs/api/04-schedule.md (R1, S1): staff/room lists, day schedule, opening hours,
// held busy blocks, free-time suggestion (Q1), and clash check reusing findClashes from bookings.js.
import { vnDate } from '../moment.js';
import { hasNul } from '../validation.js';
import { findClashes } from './bookings.js';

export const FREE_TIME_CANDIDATES = [
  { makeup: { from: '09:00', to: '10:00' }, shoot: { from: '10:00', to: '12:00' } },
  { makeup: { from: '13:00', to: '14:00' }, shoot: { from: '14:00', to: '16:00' } },
  { makeup: { from: '15:00', to: '16:00' }, shoot: { from: '16:00', to: '18:00' } },
];

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_NAMES = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

const overlaps = (a, b) => a.from < b.to && b.from < a.to;

// Opening hours for a YYYY-MM-DD date: dated exception first, else day-of-week (UTC day avoids TZ drift).
export function hoursFor(settings, date) {
  const exception = (settings.exceptions ?? []).find((e) => e.date === date);
  if (exception) {
    if (exception.closed) {
      return { open: null, close: null, closed: true, reason: `Ngày ${vnDate(date)} studio nghỉ (${exception.name})` };
    }
    return {
      open: exception.open,
      close: exception.close,
      closed: false,
      reason: `Ngày ${vnDate(date)} studio mở ${exception.open}–${exception.close} (${exception.name})`,
    };
  }
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  const window = settings.opening_hours[DAY_KEYS[dow]];
  if (!window) {
    return { open: null, close: null, closed: true, reason: `${DAY_NAMES[dow]} studio nghỉ` };
  }
  return {
    open: window.open,
    close: window.close,
    closed: false,
    reason: `${DAY_NAMES[dow]} studio mở ${window.open}–${window.close}`,
  };
}

export function outsideHours(hours, slots) {
  return hours.closed || slots.some((s) => s.from < hours.open || s.to > hours.close);
}

export async function listStaff(db, specialty = null) {
  if (specialty !== null) {
    const { rows } = await db.query(
      `SELECT s.user_id AS id, u.name, s.specialty
       FROM staff s
       JOIN users u ON u.id = s.user_id
       WHERE s.specialty = $1
       ORDER BY s.position`,
      [specialty],
    );
    return rows;
  }
  const { rows } = await db.query(
    `SELECT s.user_id AS id, u.name, s.specialty
     FROM staff s
     JOIN users u ON u.id = s.user_id
     ORDER BY s.position`,
  );
  return rows;
}

export async function listRooms(db) {
  const { rows } = await db.query('SELECT id, name FROM rooms ORDER BY id');
  return rows;
}

async function readSettings(db) {
  const { rows } = await db.query('SELECT opening_hours, exceptions FROM settings WHERE id = 1');
  return rows[0];
}

// Held busy blocks (status = 'Đã đặt lịch') for a date, optionally excluding one booking id (for rescheduling).
// Merge make-up into shoot only when same booking, same staffId, and identical (from, to) window (Q5).
export async function heldBlocksForDate(db, date, excludeBookingId = null) {
  const baseSelect = `
    SELECT b.id, b.date, b.makeup_from, b.makeup_to, b.makeup_staff_id, mk.name AS makeup_name,
           b.shoot_from, b.shoot_to, b.shoot_staff_id, sh.name AS shoot_name,
           b.room_id, r.name AS room_name
    FROM bookings b
    LEFT JOIN users mk ON mk.id = b.makeup_staff_id
    JOIN users sh ON sh.id = b.shoot_staff_id
    JOIN rooms r ON r.id = b.room_id`;
  const { rows } =
    excludeBookingId !== null
      ? await db.query(
          `${baseSelect}
           WHERE b.date = $1 AND b.status = 'Đã đặt lịch' AND b.id <> $2
           ORDER BY b.shoot_from, b.id`,
          [date, excludeBookingId],
        )
      : await db.query(
          `${baseSelect}
           WHERE b.date = $1 AND b.status = 'Đã đặt lịch'
           ORDER BY b.shoot_from, b.id`,
          [date],
        );

  const blocks = [];
  for (const b of rows) {
    const exactMatch =
      b.makeup_from &&
      b.makeup_staff_id === b.shoot_staff_id &&
      b.makeup_from === b.shoot_from &&
      b.makeup_to === b.shoot_to;
    if (b.makeup_from && !exactMatch) {
      blocks.push({
        bookingId: b.id,
        date: b.date,
        from: b.makeup_from,
        to: b.makeup_to,
        staffId: b.makeup_staff_id,
        staffName: b.makeup_name,
        roomId: null,
        roomName: null,
      });
    }
    blocks.push({
      bookingId: b.id,
      date: b.date,
      from: b.shoot_from,
      to: b.shoot_to,
      staffId: b.shoot_staff_id,
      staffName: b.shoot_name,
      roomId: b.room_id,
      roomName: b.room_name,
    });
  }
  return blocks;
}

// First fixed candidate window inside openingHours that avoids all held blocks, or null when closed / empty / none.
export function freeTimeFor(hours, blocks) {
  if (hours.closed || blocks.length === 0) return null;
  for (const candidate of FREE_TIME_CANDIDATES) {
    if (outsideHours(hours, [candidate.makeup, candidate.shoot])) continue;
    const clashes = blocks.some((b) => overlaps(b, candidate.makeup) || overlaps(b, candidate.shoot));
    if (!clashes) {
      return { makeup: { ...candidate.makeup }, shoot: { ...candidate.shoot } };
    }
  }
  return null;
}

export async function readDaySchedule(db, date) {
  const [settings, blocks] = await Promise.all([readSettings(db), heldBlocksForDate(db, date)]);
  const hours = hoursFor(settings, date);
  return {
    date,
    openingHours: hours.closed ? null : { open: hours.open, close: hours.close },
    blocks,
    freeTime: freeTimeFor(hours, blocks),
  };
}

export async function checkSchedule(db, { date, makeup, shoot, excludeBookingId: excluded = null, names }) {
  // A booking id with a NUL byte is one that does not exist, so it leaves out no booking (S1).
  const excludeBookingId = hasNul(excluded) ? null : excluded;
  // Pass '' instead of null so findClashes' `b.id <> $2` does not evaluate to UNKNOWN in SQL.
  const [clashes, settings] = await Promise.all([
    findClashes(db, {
      id: excludeBookingId ?? '',
      date,
      makeup_from: makeup?.from ?? null,
      makeup_to: makeup?.to ?? null,
      makeup_staff_id: makeup?.staffId ?? null,
      makeup_name: names.makeup ?? null,
      shoot_from: shoot.from,
      shoot_to: shoot.to,
      shoot_staff_id: shoot.staffId,
      shoot_name: names.shoot,
      room_id: shoot.roomId,
      room_name: names.room,
    }),
    readSettings(db),
  ]);

  const hours = hoursFor(settings, date);
  const conflicts = [...clashes];
  if (outsideHours(hours, makeup ? [makeup, shoot] : [shoot])) {
    conflicts.push({
      who: 'Giờ mở cửa studio',
      kind: 'hours',
      part: null,
      date,
      from: hours.open,
      to: hours.close,
    });
  }

  if (conflicts.length === 0) {
    const message = makeup
      ? `Lịch trống: makeup ${makeup.from}–${makeup.to} với ${names.makeup}, chụp ${shoot.from}–${shoot.to} với ${names.shoot} tại ${names.room}.`
      : `Lịch trống: chụp ${shoot.from}–${shoot.to} với ${names.shoot} tại ${names.room}.`;
    return { available: true, message, conflicts: [], freeTime: null };
  }

  const onlyTimeConflicts = conflicts.every((c) => c.kind === 'staff' || c.kind === 'room');
  const freeTime = onlyTimeConflicts ? freeTimeFor(hours, await heldBlocksForDate(db, date, excludeBookingId)) : null;
  const why = conflicts.map((c) =>
    c.kind === 'hours'
      ? hours.reason
      : `${c.who}${c.part ? ` (${c.part})` : ''} bận ${c.from}–${c.to} ngày ${vnDate(c.date)}`,
  );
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
