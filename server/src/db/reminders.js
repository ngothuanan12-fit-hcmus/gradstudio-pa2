// Data access and delivery loop for docs/api/07-reminders.md (R9, S1, S4).
// Each due reminder is claimed and updated in its own transaction using `FOR UPDATE OF r SKIP LOCKED LIMIT 1` (Q4).
import { isoVn } from '../moment.js';
import { hasNul } from '../validation.js';
import { withTransaction } from './pool.js';

export function reminderOut(row) {
  return {
    id: row.id,
    bookingId: row.booking_id,
    customerId: row.customer_id,
    dueAt: isoVn(row.due_at),
    hoursBefore: row.hours_before,
    channels: row.channels,
    emailStatus: row.email_status,
    emailSentAt: isoVn(row.email_sent_at),
    message: row.message,
  };
}

export async function bookingAccessible(db, bookingId, customerId = null) {
  // An id with a NUL byte is one that does not exist (S1); PostgreSQL would refuse it as text.
  if (hasNul(bookingId)) return false;
  if (customerId !== null) {
    const { rows } = await db.query('SELECT 1 FROM bookings WHERE id = $1 AND customer_id = $2', [
      bookingId,
      customerId,
    ]);
    return rows.length > 0;
  }
  const { rows } = await db.query('SELECT 1 FROM bookings WHERE id = $1', [bookingId]);
  return rows.length > 0;
}

export async function listReminders(db, { customerId = null, bookingId = null } = {}) {
  const clauses = [];
  const params = [];
  if (customerId !== null) {
    params.push(customerId);
    clauses.push(`customer_id = $${params.length}`);
  }
  if (bookingId !== null) {
    params.push(bookingId);
    clauses.push(`booking_id = $${params.length}`);
  }
  const where = clauses.length ? ` WHERE ${clauses.join(' AND ')}` : '';
  const { rows } = await db.query(`SELECT * FROM reminders${where} ORDER BY due_at DESC, id DESC`, params);
  return rows;
}

// Claims one due pending reminder for an active `Đã đặt lịch` booking, sends via `sendMail`, and records `sent` or
// `failed` before committing. Returns `{ id, status }` or `null` when no eligible reminder remains.
export async function processNextDueReminder(pool, { now, sendMail }) {
  return withTransaction(pool, async (client) => {
    const { rows } = await client.query(
      `SELECT r.id, r.booking_id, r.customer_id, r.due_at, r.message, u.email AS customer_email
       FROM reminders r
       JOIN bookings b ON b.id = r.booking_id
       JOIN users u ON u.id = r.customer_id
       WHERE r.email_status = 'pending'
         AND r.due_at <= $1
         AND b.status = 'Đã đặt lịch'
       ORDER BY r.due_at ASC, r.id ASC
       FOR UPDATE OF r SKIP LOCKED
       LIMIT 1`,
      [now],
    );
    const row = rows[0];
    if (!row) return null;

    try {
      await sendMail({
        to: row.customer_email,
        subject: `Nhắc lịch chụp ${row.booking_id} — GradStudio`,
        text: row.message,
      });
      await client.query(`UPDATE reminders SET email_status = 'sent', email_sent_at = $2 WHERE id = $1`, [row.id, now]);
      return { id: row.id, status: 'sent' };
    } catch (err) {
      const code = Number(err?.responseCode);
      if (Number.isInteger(code) && code >= 500 && code < 600) {
        await client.query(`UPDATE reminders SET email_status = 'failed', email_sent_at = NULL WHERE id = $1`, [
          row.id,
        ]);
        return { id: row.id, status: 'failed' };
      }
      throw err;
    }
  });
}
