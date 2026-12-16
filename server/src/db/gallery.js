// docs/api/09-gallery.md: the previews of a booking, the customer's choice (R5) and Nhận ảnh (R6). A change locks the
// booking's row first, as a payment result does, so the two are never applied to the same booking at once.
import { conflict, invalid, notFound } from '../errors.js';
import { isoVn } from '../moment.js';
import { bookingOut, findBooking } from './bookings.js';
import { withTransaction } from './pool.js';

export async function readGallery(db, booking) {
  const previews = await db.query(
    `SELECT p.id, p.filename, p.mime_type, p.size, p.uploaded_at, u.id AS user_id, u.name AS user_name
     FROM previews p JOIN users u ON u.id = p.uploaded_by
     WHERE p.booking_id = $1 ORDER BY p.uploaded_at, p.id`,
    [booking.id],
  );
  const chosen = await db.query('SELECT preview_id, saved_at FROM selections WHERE booking_id = $1 ORDER BY position', [
    booking.id,
  ]);
  const shoot = await db.query(
    `SELECT 1 FROM jobs WHERE booking_id = $1 AND role = 'shoot' AND status = 'Hoàn thành'`,
    [booking.id],
  );
  return {
    bookingId: booking.id,
    limit: booking.edited_photos,
    locked: booking.remainder_status === 'paid',
    shootDone: shoot.rowCount > 0,
    selected: chosen.rows.map((r) => r.preview_id),
    savedAt: isoVn(chosen.rows[0]?.saved_at),
    previews: previews.rows.map((p) => ({
      id: p.id,
      bookingId: booking.id,
      filename: p.filename,
      mimeType: p.mime_type,
      size: p.size,
      url: `/api/previews/${p.id}`,
      uploadedBy: { id: p.user_id, name: p.user_name },
      uploadedAt: isoVn(p.uploaded_at),
    })),
  };
}

async function lockOwnBooking(db, id, customerId) {
  const booking = await findBooking(db, id, { lock: true });
  if (!booking || booking.customer_id !== customerId) throw notFound();
  return booking;
}

// What is wrong with the value sent, or null. A package with no number of photos has no count to check.
function wrongChoice(previewIds, limit, own) {
  const count = `Chọn từ 1 đến ${limit} ảnh.`;
  if (!Array.isArray(previewIds) || !previewIds.every((id) => typeof id === 'string')) {
    return limit === null ? 'Danh sách ảnh không hợp lệ.' : count;
  }
  if (limit !== null && (previewIds.length < 1 || previewIds.length > limit)) return count;
  if (new Set(previewIds).size !== previewIds.length) return 'Mỗi ảnh chỉ chọn một lần.';
  if (!previewIds.every((id) => own.has(id))) return 'Có ảnh không thuộc booking này.';
  return null;
}

export function saveSelection(pool, { bookingId, customerId, previewIds, savedAt }) {
  return withTransaction(pool, async (db) => {
    const booking = await lockOwnBooking(db, bookingId, customerId);
    const found = await db.query('SELECT id FROM previews WHERE booking_id = $1', [bookingId]);
    // The request before the state: a 409 is only for a request that is valid (docs/api/README.md).
    const message = wrongChoice(previewIds, booking.edited_photos, new Set(found.rows.map((r) => r.id)));
    if (message) throw invalid({ previewIds: message });
    if (booking.status !== 'Đã đặt lịch') throw conflict('Chỉ chọn ảnh khi booking đã đặt lịch.');
    if (booking.remainder_status === 'paid') throw conflict('Đã thanh toán 70%, ảnh đã chọn không đổi được nữa.');
    if (booking.edited_photos === null) throw conflict('Gói này chưa có số ảnh chỉnh, studio sẽ báo lại.');
    await db.query('DELETE FROM selections WHERE booking_id = $1', [bookingId]);
    for (const previewId of previewIds) {
      await db.query('INSERT INTO selections (booking_id, preview_id, saved_at) VALUES ($1, $2, $3)', [
        bookingId,
        previewId,
        savedAt,
      ]);
    }
    return readGallery(db, booking);
  });
}

export function receivePhotos(pool, { bookingId, customerId }) {
  return withTransaction(pool, async (db) => {
    const booking = await lockOwnBooking(db, bookingId, customerId);
    if (booking.status !== 'Đã đặt lịch') throw conflict('Booking này không nhận ảnh được nữa.');
    if (booking.remainder_status !== 'paid') throw conflict('Cần thanh toán 70% còn lại trước khi nhận ảnh.');
    if (!booking.file_link) throw conflict('Studio chưa gửi link ảnh.');
    await db.query(`UPDATE bookings SET status = 'Hoàn thành' WHERE id = $1`, [bookingId]);
    await db.query(`UPDATE conversations SET status = 'Hoàn thành' WHERE id = $1`, [booking.conversation_id]);
    return bookingOut(db, await findBooking(db, bookingId), isoVn);
  });
}
