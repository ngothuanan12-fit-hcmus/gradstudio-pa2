// Data access for staff jobs (docs/api/08-jobs.md): list jobs, update job status with lock checks, and shared
// assigned-staff helper reused by previews (08-jobs.md) and gallery (09-gallery.md). Every request value goes in as
// a SQL parameter (S1).
import { conflict, notFound } from '../errors.js';
import { isoVn } from '../moment.js';
import { withTransaction } from './pool.js';

export const JOB_STATUSES = ['Chưa bắt đầu', 'Đang làm', 'Hoàn thành'];
const ROLE_LABEL = { makeup: 'Makeup', shoot: 'Chụp', edit: 'Chỉnh ảnh' };
const EXPIRED_PAYMENT = 'Giao dịch đã hết hạn thanh toán (15 phút).';

const SELECT_BASE = `
  SELECT j.id, j.booking_id, j.staff_id, j.role, j.date, j.time_from, j.time_to, j.room_name, j.status,
         st.name AS staff_name, c.name AS customer_name, s.name AS service_name, p.name AS package_name,
         b.people, b.extras, b.status AS booking_status, b.remainder_status, b.file_link,
         (SELECT pm.expires_at FROM payments pm
          WHERE pm.booking_id = b.id AND pm.kind = 'remainder' AND pm.status = 'pending' AND pm.expires_at > now()
          ORDER BY pm.expires_at DESC LIMIT 1) AS pending_remainder_expires_at
  FROM jobs j
  JOIN users st ON st.id = j.staff_id
  JOIN bookings b ON b.id = j.booking_id
  JOIN users c ON c.id = b.customer_id
  JOIN services s ON s.id = b.service_id
  JOIN packages p ON p.id = b.package_id`;

// Shared assignment check ("assigned to this booking" = has at least one job on the booking), reused by preview
// upload/read (08-jobs.md) and 09-gallery.md.
export async function isStaffAssignedToBooking(db, bookingId, staffId) {
  const { rowCount } = await db.query('SELECT 1 FROM jobs WHERE booking_id = $1 AND staff_id = $2 LIMIT 1', [
    bookingId,
    staffId,
  ]);
  return rowCount > 0;
}

export function computeJobLock(row) {
  if (row.booking_status === 'Đã hủy') {
    return { canUpdate: false, lockReason: 'Booking đã hủy, không thể cập nhật trạng thái công việc.' };
  }
  if ((row.role === 'makeup' || row.role === 'shoot') && row.remainder_status === 'paid') {
    return { canUpdate: false, lockReason: 'Khách đã thanh toán 70%, công việc này đã khóa.' };
  }
  if ((row.role === 'makeup' || row.role === 'shoot') && row.pending_remainder_expires_at) {
    const hhmm = isoVn(row.pending_remainder_expires_at).slice(11, 16);
    return { canUpdate: false, lockReason: `Khách đang thanh toán 70%, không thể cập nhật đến ${hhmm}.` };
  }
  if (row.role === 'edit') {
    if (row.remainder_status !== 'paid') {
      return { canUpdate: false, lockReason: 'Chỉ bắt đầu chỉnh ảnh sau khi khách thanh toán 70%.' };
    }
    if (row.file_link) {
      return { canUpdate: false, lockReason: 'Booking đã có link ảnh cuối, công việc chỉnh ảnh đã khóa.' };
    }
  }
  return { canUpdate: true, lockReason: null };
}

function hydrateExtras(extras, defs) {
  return (extras ?? []).map((x) => {
    const def = defs.find((e) => e.id === x.extraId);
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

export function jobOut(row, extrasDefs) {
  const lock = computeJobLock(row);
  return {
    id: row.id,
    bookingId: row.booking_id,
    staffId: row.staff_id,
    staffName: row.staff_name,
    role: row.role,
    title: `${ROLE_LABEL[row.role] || row.role} · ${row.package_name}`,
    customerName: row.customer_name,
    serviceName: row.service_name,
    packageName: row.package_name,
    date: row.date,
    from: row.time_from,
    to: row.time_to,
    roomName: row.room_name,
    people: row.people,
    extras: hydrateExtras(row.extras, extrasDefs),
    status: row.status,
    bookingStatus: row.booking_status,
    canUpdate: lock.canUpdate,
    lockReason: lock.lockReason,
  };
}

export async function listJobs(db, { staffId = null, status = null, bookingId = null } = {}) {
  const clauses = [];
  const params = [];
  if (staffId !== null) {
    params.push(staffId);
    clauses.push(`j.staff_id = $${params.length}`);
  }
  if (status !== null) {
    params.push(status);
    clauses.push(`j.status = $${params.length}`);
  }
  if (bookingId !== null) {
    params.push(bookingId);
    clauses.push(`j.booking_id = $${params.length}`);
  }
  const where = clauses.length ? `\n  WHERE ${clauses.join(' AND ')}` : '';
  const [{ rows }, { rows: extrasDefs }] = await Promise.all([
    db.query(`${SELECT_BASE}${where}\n  ORDER BY j.date DESC, j.time_from ASC, j.id ASC`, params),
    db.query('SELECT id, name, models FROM extras'),
  ]);
  return rows.map((row) => jobOut(row, extrasDefs));
}

export async function findJob(db, id) {
  const { rows } = await db.query(`${SELECT_BASE}\n  WHERE j.id = $1`, [id]);
  return rows[0] ?? null;
}

export async function updateJobStatus(pool, id, status) {
  return withTransaction(pool, async (client) => {
    // Lock the booking first, then the job (same order as reschedule syncHeldBooking, cancelBooking, file-link, and
    // applyResult), so PATCH /api/jobs/:id never deadlocks with a concurrent reschedule.
    const { rows: seen } = await client.query('SELECT booking_id FROM jobs WHERE id = $1', [id]);
    if (!seen[0]) throw notFound();
    await client.query('SELECT id FROM bookings WHERE id = $1 FOR UPDATE', [seen[0].booking_id]);
    const { rows } = await client.query(`${SELECT_BASE}\n  WHERE j.id = $1 FOR UPDATE OF j`, [id]);
    const row = rows[0];
    if (!row) throw notFound();
    await client.query(
      `UPDATE payments SET status = 'failed', message = $1, completed_at = expires_at
       WHERE booking_id = $2 AND kind = 'remainder' AND status = 'pending' AND expires_at <= now()`,
      [EXPIRED_PAYMENT, row.booking_id],
    );
    const { rows: pendingRows } = await client.query(
      `SELECT expires_at FROM payments
       WHERE booking_id = $1 AND kind = 'remainder' AND status = 'pending'
       ORDER BY expires_at DESC LIMIT 1`,
      [row.booking_id],
    );
    row.pending_remainder_expires_at = pendingRows[0]?.expires_at ?? null;
    const lock = computeJobLock(row);
    if (!lock.canUpdate) throw conflict(lock.lockReason);
    await client.query('UPDATE jobs SET status = $1 WHERE id = $2', [status, id]);
    const { rows: extrasDefs } = await client.query('SELECT id, name, models FROM extras');
    return jobOut({ ...row, status }, extrasDefs);
  });
}
