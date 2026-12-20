// Data access for bookings as the payment routes need them: the Booking object of 05-bookings.md, the clash check of
// people and rooms (04-schedule.md, without opening hours), and what a paid deposit makes (R4). Every request value
// goes in as a parameter (S1). The routes of 05 and 04 are built in their own parts and can reuse these.
import { conflict, notFound } from '../errors.js';
import { isoVn, vnDate } from '../moment.js';
import { hasNul } from '../validation.js';
import { withTransaction } from './pool.js';
import { checkSchedule, listRooms, listStaff } from './schedule.js';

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
  // An id with a NUL byte is one that does not exist (S1); PostgreSQL would refuse it as text.
  if (hasNul(id)) return null;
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

// Reference data needed to validate booking creation and edits (services, packages, extras, staff, rooms).
export async function readBookingCatalog(db) {
  const [services, packages, extras, staff, rooms] = await Promise.all([
    db.query('SELECT id, name FROM services'),
    db.query('SELECT id, service_id, name, price, price_unit FROM packages'),
    db.query('SELECT id, name, kind, models FROM extras'),
    listStaff(db),
    listRooms(db),
  ]);
  return {
    services: services.rows,
    packages: packages.rows,
    extras: extras.rows,
    staff,
    rooms,
  };
}

// Creates a booking from an agreed conversation in Chờ cọc 30% (05-bookings.md, R2, CONC-05-01).
// Locks the conversation row (`FOR UPDATE`) and guards against duplicate creation via both lock and unique index.
// POST /api/conversations locks the same row first, so a booking request and this are taken one after the other.
export async function createBooking(
  pool,
  {
    conversationId,
    adminId,
    serviceId,
    packageId,
    sessionType,
    people,
    extras,
    makeupStaffId,
    shootStaffId,
    editStaffId,
    staffById,
    roomsById,
  },
) {
  // A conversation id with a NUL byte is one that does not exist (S1).
  if (hasNul(conversationId)) throw notFound();
  return withTransaction(pool, async (client) => {
    const { rows: convRows } = await client.query(
      'SELECT id, customer_id, status, booking_id FROM conversations WHERE id = $1 FOR UPDATE',
      [conversationId],
    );
    const conv = convRows[0];
    if (!conv) throw notFound();
    if (conv.booking_id) throw conflict(`Hội thoại này đã có booking ${conv.booking_id}.`);
    if (conv.status !== 'Đã chốt lịch') {
      // The reason the Admin's button shows: the customer's request voided the latest proposal (03-conversations.md).
      const { rows: latest } = await client.query(
        'SELECT status FROM proposals WHERE conversation_id = $1 ORDER BY position DESC LIMIT 1',
        [conversationId],
      );
      throw conflict(
        latest[0]?.status === 'voided' ? 'Khách đã gửi yêu cầu đổi giờ.' : 'Khách chưa đồng ý lịch đề xuất.',
      );
    }

    const { rows: propRows } = await client.query(
      `SELECT date, makeup, shoot
       FROM proposals
       WHERE conversation_id = $1 AND status = 'agreed'
       ORDER BY position DESC
       LIMIT 1`,
      [conversationId],
    );
    const proposal = propRows[0];
    if (!proposal) throw conflict('Khách chưa đồng ý lịch đề xuất.');

    const makeup = proposal.makeup
      ? { from: proposal.makeup.from, to: proposal.makeup.to, staffId: makeupStaffId ?? proposal.makeup.staffId }
      : null;
    const shoot = {
      from: proposal.shoot.from,
      to: proposal.shoot.to,
      staffId: shootStaffId ?? proposal.shoot.staffId,
      roomId: proposal.shoot.roomId,
    };

    const check = await checkSchedule(client, {
      date: proposal.date,
      makeup,
      shoot,
      excludeBookingId: null,
      names: {
        makeup: makeup ? (staffById.get(makeup.staffId)?.name ?? null) : null,
        shoot: staffById.get(shoot.staffId)?.name ?? '',
        room: roomsById.get(shoot.roomId)?.name ?? '',
      },
    });
    if (!check.available) {
      throw conflict(check.message, { conflicts: check.conflicts, freeTime: check.freeTime });
    }

    const { rows: idRows } = await client.query(`SELECT 'GS-' || nextval('booking_number') AS id`);
    const id = idRows[0].id;

    try {
      await client.query(
        `INSERT INTO bookings (
           id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people,
           extras, date, makeup_from, makeup_to, makeup_staff_id, shoot_from, shoot_to, shoot_staff_id, room_id,
           edit_staff_id, status, deposit_status, remainder_status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13, $14, $15, $16, $17, $18,
                 'Chờ cọc 30%', 'unpaid', 'unpaid')`,
        [
          id,
          conversationId,
          conv.customer_id,
          adminId,
          serviceId,
          packageId,
          sessionType,
          people,
          JSON.stringify(extras),
          proposal.date,
          makeup?.from ?? null,
          makeup?.to ?? null,
          makeup?.staffId ?? null,
          shoot.from,
          shoot.to,
          shoot.staffId,
          shoot.roomId,
          editStaffId,
        ],
      );
    } catch (err) {
      if (err?.code === '23505') throw conflict('Hội thoại này đã có booking.');
      throw err;
    }

    await client.query('UPDATE conversations SET booking_id = $2 WHERE id = $1', [conversationId, id]);
    const row = await findBooking(client, id);
    return bookingOut(client, row, isoVn);
  });
}

// Same 15-minute expiry rule (06-payments.md rule 6) as `expirePayments` in `db/payments.js`; keep both in sync.
const EXPIRED_PAYMENT = 'Giao dịch đã hết hạn thanh toán (15 phút).';

function reminderDueAt(row, hours) {
  const earliest = row.makeup_from ?? row.shoot_from;
  return new Date(Date.parse(`${row.date}T${earliest}:00+07:00`) - hours * 3600_000);
}

function reminderText(row) {
  const parts = [
    row.makeup_from ? `makeup ${row.makeup_from}–${row.makeup_to} với ${row.makeup_name}` : null,
    `chụp ${row.shoot_from}–${row.shoot_to} với ${row.shoot_name} tại ${row.room_name}`,
  ].filter(Boolean);
  return `Nhắc lịch ${row.id} ngày ${vnDate(row.date)}: ${parts.join(', ')}.`;
}

// Keeps jobs and reminders aligned when a held booking is rescheduled or promoted to Đã đặt lịch (05/07/08).
async function syncHeldBooking(db, row) {
  const slug = row.id.toLowerCase();
  const upsertJob = (role, staffId, from, to, roomName) =>
    db.query(
      `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Chưa bắt đầu')
       ON CONFLICT (id) DO UPDATE
       SET staff_id = EXCLUDED.staff_id, date = EXCLUDED.date, time_from = EXCLUDED.time_from,
           time_to = EXCLUDED.time_to, room_name = EXCLUDED.room_name`,
      [`job-${slug}-${role}`, row.id, staffId, role, row.date, from, to, roomName],
    );

  if (row.makeup_from) {
    await upsertJob('makeup', row.makeup_staff_id, row.makeup_from, row.makeup_to, null);
  } else {
    // Team reading of 05-bookings.md rule 1 ("reminders and jobs update"): clearing makeup removes its makeup job.
    await db.query(`DELETE FROM jobs WHERE booking_id = $1 AND role = 'makeup'`, [row.id]);
  }
  await upsertJob('shoot', row.shoot_staff_id, row.shoot_from, row.shoot_to, row.room_name);
  await upsertJob('edit', row.edit_staff_id ?? row.shoot_staff_id, row.shoot_to, plusMinutes(row.shoot_to, 120), null);

  // 07-reminders.md rule 3: update an existing pending reminder in place (keeping its original hours_before);
  // if previous reminders were sent/failed (or none exist), keep them untouched and insert a new pending reminder.
  const { rows: pendingRems } = await db.query(
    `SELECT id, hours_before FROM reminders WHERE booking_id = $1 AND email_status = 'pending' ORDER BY id LIMIT 1`,
    [row.id],
  );
  const message = reminderText(row);
  if (pendingRems[0]) {
    await db.query('UPDATE reminders SET due_at = $2, message = $3 WHERE id = $1', [
      pendingRems[0].id,
      reminderDueAt(row, pendingRems[0].hours_before),
      message,
    ]);
    return;
  }

  const { rows: settingsRows } = await db.query('SELECT reminder_hours_before FROM settings WHERE id = 1');
  const hours = settingsRows[0].reminder_hours_before;
  const { rows: countRows } = await db.query('SELECT count(*)::int AS n FROM reminders WHERE booking_id = $1', [
    row.id,
  ]);
  const n = countRows[0].n + 1;
  const remId = n === 1 ? `rem-${slug}` : `rem-${slug}-${n}`;
  await db.query(
    `INSERT INTO reminders (id, booking_id, customer_id, due_at, hours_before, channels, email_status, message)
     VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7)`,
    [remId, row.id, row.customer_id, reminderDueAt(row, hours), hours, ['inApp', 'email'], message],
  );
}

// Updates a booking's people, sessionType, extras, and/or schedule (05-bookings.md Waves 3–4: R3, R7, Q4, CONC-05-02/03/05).
// Locks the booking row (`FOR UPDATE OF b`) first, then advisory-locks affected dates in ascending order (matching applySuccess).
export async function updateBooking(
  pool,
  id,
  { date, makeup, shoot, people, sessionType, extras, staffById, roomsById },
) {
  return withTransaction(pool, async (client) => {
    const booking = await findBooking(client, id, { lock: true });
    if (!booking) throw notFound();
    if (booking.status === 'Hoàn thành' || booking.status === 'Đã hủy') {
      throw conflict('Booking đã hoàn thành hoặc đã hủy, không thể thay đổi.');
    }

    const touchesSlot = date !== undefined || makeup !== undefined || shoot !== undefined;

    if (people !== undefined && (booking.status !== 'Chờ cọc 30%' || booking.deposit_status !== 'unpaid')) {
      throw conflict('Chỉ sửa được số người khi booking còn Chờ cọc 30%.');
    }

    if (people !== undefined || touchesSlot) {
      await client.query(
        `UPDATE payments SET status = 'failed', message = $1, completed_at = expires_at
         WHERE booking_id = $2 AND status = 'pending' AND expires_at <= now()`,
        [EXPIRED_PAYMENT, id],
      );
      const { rows: pendingRows } = await client.query(
        `SELECT expires_at FROM payments WHERE booking_id = $1 AND status = 'pending' ORDER BY expires_at DESC LIMIT 1`,
        [id],
      );
      if (pendingRows[0]) {
        throw conflict(`Đang có giao dịch chờ thanh toán đến ${isoVn(pendingRows[0].expires_at).slice(11, 16)}.`);
      }
    }

    let nextDate = booking.date;
    let nextMakeup = booking.makeup_from
      ? { from: booking.makeup_from, to: booking.makeup_to, staffId: booking.makeup_staff_id }
      : null;
    let nextShoot = {
      from: booking.shoot_from,
      to: booking.shoot_to,
      staffId: booking.shoot_staff_id,
      roomId: booking.room_id,
    };

    if (touchesSlot) {
      const { rows: shootJobs } = await client.query(
        `SELECT status FROM jobs WHERE booking_id = $1 AND role = 'shoot' LIMIT 1`,
        [id],
      );
      if (shootJobs[0] && (shootJobs[0].status === 'Đang làm' || shootJobs[0].status === 'Hoàn thành')) {
        throw conflict('Buổi chụp đã bắt đầu hoặc hoàn thành, không thể đổi giờ.');
      }

      if (date !== undefined) nextDate = date;
      if (makeup !== undefined) nextMakeup = makeup;
      if (shoot !== undefined) nextShoot = shoot;

      // Advisory-lock affected date(s) in ascending order (same hashtext(date) key as applySuccess in db/payments.js).
      const lockDates = [...new Set([booking.date, nextDate])].sort();
      for (const d of lockDates) {
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [d]);
      }

      const makeupName = nextMakeup ? (staffById?.get(nextMakeup.staffId)?.name ?? booking.makeup_name ?? null) : null;
      const shootName = staffById?.get(nextShoot.staffId)?.name ?? booking.shoot_name ?? '';
      const roomName = roomsById?.get(nextShoot.roomId)?.name ?? booking.room_name ?? '';

      const check = await checkSchedule(client, {
        date: nextDate,
        makeup: nextMakeup,
        shoot: nextShoot,
        excludeBookingId: id,
        names: { makeup: makeupName, shoot: shootName, room: roomName },
      });
      if (!check.available) {
        throw conflict(check.message, { conflicts: check.conflicts, freeTime: check.freeTime });
      }
    }

    const sets = [];
    const params = [];
    if (people !== undefined) {
      params.push(people);
      sets.push(`people = $${params.length}`);
    }
    if (sessionType !== undefined) {
      params.push(sessionType);
      sets.push(`session_type = $${params.length}`);
    }
    if (extras !== undefined) {
      params.push(JSON.stringify(extras));
      sets.push(`extras = $${params.length}::jsonb`);
    }
    if (touchesSlot) {
      params.push(
        nextDate,
        nextMakeup?.from ?? null,
        nextMakeup?.to ?? null,
        nextMakeup?.staffId ?? null,
        nextShoot.from,
        nextShoot.to,
        nextShoot.staffId,
        nextShoot.roomId,
      );
      const base = params.length - 7;
      sets.push(
        `date = $${base}`,
        `makeup_from = $${base + 1}`,
        `makeup_to = $${base + 2}`,
        `makeup_staff_id = $${base + 3}`,
        `shoot_from = $${base + 4}`,
        `shoot_to = $${base + 5}`,
        `shoot_staff_id = $${base + 6}`,
        `room_id = $${base + 7}`,
      );
      if (booking.status === 'Chờ cọc 30%' && booking.deposit_status === 'paid') {
        sets.push(`status = 'Đã đặt lịch'`);
      }
    }
    params.push(id);
    await client.query(`UPDATE bookings SET ${sets.join(', ')} WHERE id = $${params.length}`, params);

    const row = await findBooking(client, id);
    if (touchesSlot && row.status === 'Đã đặt lịch') {
      await syncHeldBooking(client, row);
    }
    return bookingOut(client, row, isoVn);
  });
}

// Cancels a booking in Chờ cọc 30% or Đã đặt lịch (05-bookings.md, R7-06, R7-07, CONC-05-04).
// Locks the booking row (`FOR UPDATE OF b`) before checking active pending payments, removes reminders (07 rule 4),
// and preserves jobs (08), payments, and the linked conversation's Đã chốt lịch status.
export async function cancelBooking(pool, id) {
  return withTransaction(pool, async (client) => {
    const booking = await findBooking(client, id, { lock: true });
    if (!booking) throw notFound();
    if (booking.status === 'Hoàn thành' || booking.status === 'Đã hủy') {
      throw conflict('Không thể hủy booking ở trạng thái này.');
    }

    await client.query(
      `UPDATE payments SET status = 'failed', message = $1, completed_at = expires_at
       WHERE booking_id = $2 AND status = 'pending' AND expires_at <= now()`,
      [EXPIRED_PAYMENT, id],
    );
    const { rows: pendingRows } = await client.query(
      `SELECT expires_at FROM payments WHERE booking_id = $1 AND status = 'pending' ORDER BY expires_at DESC LIMIT 1`,
      [id],
    );
    if (pendingRows[0]) {
      throw conflict(
        `Đang có giao dịch chờ thanh toán đến ${isoVn(pendingRows[0].expires_at).slice(11, 16)}, chưa thể hủy booking.`,
      );
    }

    await client.query(`UPDATE bookings SET status = 'Đã hủy' WHERE id = $1`, [id]);
    await client.query('DELETE FROM reminders WHERE booking_id = $1', [id]);
    const row = await findBooking(client, id);
    return bookingOut(client, row, isoVn);
  });
}

// Sets the delivery file link on a booking once Đã đặt lịch, 30%+70% paid, and edit job Hoàn thành (05-bookings.md, R7-08).
export async function setBookingFileLink(pool, id, fileLink) {
  return withTransaction(pool, async (client) => {
    const booking = await findBooking(client, id, { lock: true });
    if (!booking) throw notFound();
    if (booking.status !== 'Đã đặt lịch') {
      throw conflict('Chỉ gắn link file ảnh cho booking đã đặt lịch.');
    }
    if (booking.deposit_status !== 'paid' || booking.remainder_status !== 'paid') {
      throw conflict('Chỉ gắn link file ảnh sau khi khách đã thanh toán 70% còn lại.');
    }
    const { rows: editJobs } = await client.query(
      `SELECT status FROM jobs WHERE booking_id = $1 AND role = 'edit' LIMIT 1`,
      [id],
    );
    if (!editJobs[0] || editJobs[0].status !== 'Hoàn thành') {
      throw conflict('Chỉ gắn link file ảnh sau khi việc chỉnh ảnh đã hoàn thành.');
    }

    await client.query('UPDATE bookings SET file_link = $2 WHERE id = $1', [id, fileLink]);
    const row = await findBooking(client, id);
    return bookingOut(client, row, isoVn);
  });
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
