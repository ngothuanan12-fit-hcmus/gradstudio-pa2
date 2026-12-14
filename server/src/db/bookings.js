// Data access for bookings as the payment routes need them: the Booking object of 05-bookings.md, the clash check of
// people and rooms (04-schedule.md, without opening hours), and what a paid deposit makes (R4). Every request value
// goes in as a parameter (S1). The routes of 05 and 04 are built in their own parts and can reuse these.
import { vnDate } from '../moment.js';

const SELECT_BASE = `
  SELECT b.*, c.name AS customer_name, a.name AS admin_name, s.name AS service_name, p.name AS package_name,
         p.price, p.price_unit, p.duration_minutes, p.edited_photos, mk.name AS makeup_name, sh.name AS shoot_name,
         ed.name AS edit_name, r.name AS room_name
  FROM bookings b
  JOIN users c ON c.id = b.customer_id
  LEFT JOIN users a ON a.id = b.admin_id
  JOIN services s ON s.id = b.service_id
  JOIN packages p ON p.id = b.package_id
  LEFT JOIN users mk ON mk.id = b.makeup_staff_id
  JOIN users sh ON sh.id = b.shoot_staff_id
  LEFT JOIN users ed ON ed.id = coalesce(b.edit_staff_id, b.shoot_staff_id)
  JOIN rooms r ON r.id = b.room_id`;

const SELECT = `${SELECT_BASE}
  WHERE b.id = $1`;

// The booking's row with the names it shows, locked until the transaction ends when `lock` is true.
export async function findBooking(db, id, { lock = false } = {}) {
  const { rows } = await db.query(lock ? `${SELECT} FOR UPDATE OF b` : SELECT, [id]);
  return rows[0] ?? null;
}

// Bookings newest first (`created_at DESC, id DESC`), optionally scoped to one customer and/or status (05-bookings.md).
export async function listBookings(db, { customerId = null, status = null } = {}) {
  const clauses = [];
  const params = [];
  if (customerId !== null) {
    params.push(customerId);
    clauses.push(`b.customer_id = $${params.length}`);
  }
  if (status !== null) {
    params.push(status);
    clauses.push(`b.status = $${params.length}`);
  }
  const where = clauses.length ? `\n  WHERE ${clauses.join(' AND ')}` : '';
  const { rows } = await db.query(`${SELECT_BASE}${where}\n  ORDER BY b.created_at DESC, b.id DESC`, params);
  return rows;
}

export const totalOf = (row) => (row.price_unit === 'người' ? row.price * row.people : row.price);

// The price comes from the package (R3): 30% deposit and the rest; a paid deposit keeps the amount it was paid with.
export async function pricingOf(db, row) {
  const total = totalOf(row);
  const label = row.price_unit === 'người' ? `${row.package_name} (${row.people} người)` : row.package_name;
  let deposit = Math.round(total * 0.3);
  if (row.deposit_status === 'paid') {
    const { rows } = await db.query(
      `SELECT amount FROM payments WHERE booking_id = $1 AND kind = 'deposit' AND status = 'succeeded'
       ORDER BY completed_at LIMIT 1`,
      [row.id],
    );
    if (rows[0]) deposit = rows[0].amount;
  }
  return { items: [{ label, amount: total }], total, deposit, remainder: total - deposit };
}

async function extrasOf(db, extras) {
  const { rows } = await db.query('SELECT id, name, models FROM extras');
  return extras.map((x) => {
    const def = rows.find((e) => e.id === x.extraId);
    const model = def?.models.find((m) => m.id === x.modelId);
    return {
      extraId: x.extraId,
      name: def ? def.name : x.extraId,
      modelId: x.modelId ?? null,
      modelName: model ? model.name : null,
      size: x.size ?? null,
      quantity: x.quantity || 1,
    };
  });
}

// The Booking object of 05-bookings.md.
export async function bookingOut(db, row, isoVn) {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    customer: { id: row.customer_id, name: row.customer_name },
    admin: row.admin_id ? { id: row.admin_id, name: row.admin_name } : null,
    serviceId: row.service_id,
    serviceName: row.service_name,
    packageId: row.package_id,
    packageName: row.package_name,
    durationMinutes: row.duration_minutes,
    editedPhotos: row.edited_photos,
    sessionType: row.session_type,
    people: row.people,
    extras: await extrasOf(db, row.extras),
    date: row.date,
    makeup: row.makeup_from
      ? { from: row.makeup_from, to: row.makeup_to, staffId: row.makeup_staff_id, staffName: row.makeup_name }
      : null,
    shoot: {
      from: row.shoot_from,
      to: row.shoot_to,
      staffId: row.shoot_staff_id,
      staffName: row.shoot_name,
      roomId: row.room_id,
      roomName: row.room_name,
    },
    edit: { staffId: row.edit_staff_id ?? row.shoot_staff_id, staffName: row.edit_name },
    status: row.status,
    pricing: await pricingOf(db, row),
    payment: {
      depositStatus: row.deposit_status,
      depositPaidAt: isoVn(row.deposit_paid_at),
      remainderStatus: row.remainder_status,
      remainderPaidAt: isoVn(row.remainder_paid_at),
    },
    fileLink: row.file_link,
  };
}

const overlaps = (a, b) => a.from < b.to && b.from < a.to;

// Who of this booking is already busy: the people and the room against bookings that hold a slot (Đã đặt lịch).
// Deposit checks look at people and rooms only, not opening hours (product owners, part II answer 4).
export async function findClashes(db, row) {
  const { rows } = await db.query(
    `SELECT b.makeup_from, b.makeup_to, b.makeup_staff_id, b.shoot_from, b.shoot_to, b.shoot_staff_id, b.room_id
     FROM bookings b WHERE b.date = $1 AND b.status = 'Đã đặt lịch' AND b.id <> $2`,
    [row.date, row.id],
  );
  const busy = [];
  for (const b of rows) {
    if (b.makeup_from) busy.push({ staff: b.makeup_staff_id, room: null, from: b.makeup_from, to: b.makeup_to });
    busy.push({ staff: b.shoot_staff_id, room: b.room_id, from: b.shoot_from, to: b.shoot_to });
  }
  const slots = [];
  if (row.makeup_from) {
    slots.push({
      staff: row.makeup_staff_id,
      name: row.makeup_name,
      part: 'makeup',
      from: row.makeup_from,
      to: row.makeup_to,
    });
  }
  slots.push({ staff: row.shoot_staff_id, name: row.shoot_name, part: 'chụp', from: row.shoot_from, to: row.shoot_to });
  const conflicts = [];
  const add = (who, kind, part, at) => {
    if (conflicts.some((c) => c.who === who && c.from === at.from && c.to === at.to)) return;
    conflicts.push({ who, kind, part, date: row.date, from: at.from, to: at.to });
  };
  for (const slot of slots) {
    for (const b of busy) {
      if (b.staff === slot.staff && overlaps(slot, b)) add(slot.name, 'staff', slot.part, b);
    }
  }
  for (const b of busy) {
    if (b.room === row.room_id && overlaps({ from: row.shoot_from, to: row.shoot_to }, b)) {
      add(row.room_name, 'room', null, b);
    }
  }
  return conflicts;
}

export const clashMessage = (conflicts) =>
  `${conflicts.map((c) => `${c.who}${c.part ? ` (${c.part})` : ''} bận ${c.from}–${c.to} ngày ${vnDate(c.date)}`).join('; ')}.`;

export const clashDetails = (conflicts) => ({
  conflicts: conflicts.map(({ who, kind, date, from, to }) => ({ who, kind, date, from, to })),
  freeTime: null,
});

const plusMinutes = (time, minutes) => {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

// What a successful deposit makes (R4): the make-up, shoot and edit jobs, and the reminder before the earliest
// milestone, as many hours ahead as the Superadmin's setting says.
export async function holdSlot(db, row) {
  const slug = row.id.toLowerCase();
  const jobs = [];
  if (row.makeup_from) jobs.push(['makeup', row.makeup_staff_id, row.makeup_from, row.makeup_to, null]);
  jobs.push(['shoot', row.shoot_staff_id, row.shoot_from, row.shoot_to, row.room_name]);
  jobs.push(['edit', row.edit_staff_id ?? row.shoot_staff_id, row.shoot_to, plusMinutes(row.shoot_to, 120), null]);
  for (const [role, staff, from, to, room] of jobs) {
    await db.query(
      `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Chưa bắt đầu') ON CONFLICT (id) DO NOTHING`,
      [`job-${slug}-${role}`, row.id, staff, role, row.date, from, to, room],
    );
  }
  const { rows } = await db.query('SELECT reminder_hours_before FROM settings WHERE id = 1');
  const hours = rows[0].reminder_hours_before;
  const earliest = row.makeup_from ?? row.shoot_from;
  const due = new Date(Date.parse(`${row.date}T${earliest}:00+07:00`) - hours * 3600_000);
  const parts = [
    row.makeup_from ? `makeup ${row.makeup_from}–${row.makeup_to} với ${row.makeup_name}` : null,
    `chụp ${row.shoot_from}–${row.shoot_to} với ${row.shoot_name} tại ${row.room_name}`,
  ].filter(Boolean);
  await db.query(
    `INSERT INTO reminders (id, booking_id, customer_id, due_at, hours_before, channels, email_status, message)
     VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7) ON CONFLICT (id) DO NOTHING`,
    [
      `rem-${slug}`,
      row.id,
      row.customer_id,
      due,
      hours,
      ['inApp', 'email'],
      `Nhắc lịch ${row.id} ngày ${vnDate(row.date)}: ${parts.join(', ')}.`,
    ],
  );
}
