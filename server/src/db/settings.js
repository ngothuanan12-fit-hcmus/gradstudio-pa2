// Data access for the settings of 10-admin.md: one row (id 1) with the opening hours per day of the week, the dated
// exceptions and the reminder hours, and the read-only holiday suggestions. Every value goes in as a parameter (S1).
import { hoursFor, outsideHours } from './schedule.js';

// Bookings that still count: a change of hours leaves them as they are and only says which now fall outside.
const STANDING = ['Chờ cọc 30%', 'Đã đặt lịch'];

export async function readSettings(db) {
  const { rows } = await db.query('SELECT opening_hours, exceptions, reminder_hours_before FROM settings WHERE id = 1');
  const row = rows[0];
  return {
    openingHours: row.opening_hours,
    exceptions: row.exceptions,
    reminderHoursBefore: row.reminder_hours_before,
  };
}

export async function holidaySuggestions(db) {
  const { rows } = await db.query('SELECT month_day, name FROM holidays ORDER BY month_day');
  return rows.map((h) => ({ monthDay: h.month_day, name: h.name }));
}

// Replaces the settings in one statement, so two at once leave one or the other, never a mix.
export async function replaceSettings(db, { openingHours, exceptions, reminderHoursBefore }) {
  await db.query('UPDATE settings SET opening_hours = $1, exceptions = $2, reminder_hours_before = $3 WHERE id = 1', [
    JSON.stringify(openingHours),
    JSON.stringify(exceptions),
    reminderHoursBefore,
  ]);
}

// The standing bookings outside these hours, by date then id: from the earliest slot start to the latest slot end,
// with the words of the clash check's refusal for that date (04-schedule.md).
export async function bookingsOutside(db, { openingHours, exceptions }) {
  const { rows } = await db.query(
    `SELECT id, date, makeup_from, makeup_to, shoot_from, shoot_to FROM bookings
     WHERE status = ANY($1) ORDER BY date, id`,
    [STANDING],
  );
  const settings = { opening_hours: openingHours, exceptions };
  const outside = [];
  for (const b of rows) {
    const slots = b.makeup_from
      ? [
          { from: b.makeup_from, to: b.makeup_to },
          { from: b.shoot_from, to: b.shoot_to },
        ]
      : [{ from: b.shoot_from, to: b.shoot_to }];
    const hours = hoursFor(settings, b.date);
    if (!outsideHours(hours, slots)) continue;
    outside.push({
      bookingId: b.id,
      date: b.date,
      from: slots.map((s) => s.from).sort()[0],
      to: slots
        .map((s) => s.to)
        .sort()
        .at(-1),
      reason: `${hours.reason}.`,
    });
  }
  return outside;
}
