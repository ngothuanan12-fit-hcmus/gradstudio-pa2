// docs/api/05-bookings.md (Wave 1 — Read): GET /api/bookings and GET /api/bookings/:id.
import { Router } from 'express';
import { bookingOut, findBooking, listBookings } from '../db/bookings.js';
import { invalid, notFound } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { isoVn } from '../moment.js';

const BOOKING_STATUSES = ['Chờ cọc 30%', 'Đã đặt lịch', 'Hoàn thành', 'Đã hủy'];

export default function bookingRoutes({ pool }) {
  const router = Router();
  const canRead = requireRole('customer', 'admin');

  router.get('/bookings', canRead, async (req, res) => {
    const { status } = req.query;
    if (status !== undefined && (typeof status !== 'string' || !BOOKING_STATUSES.includes(status))) {
      throw invalid({ status: 'Trạng thái không hợp lệ.' });
    }
    const customerId = req.user.role === 'customer' ? req.user.id : null;
    const rows = await listBookings(pool, { customerId, status: status ?? null });
    const out = await Promise.all(rows.map((row) => bookingOut(pool, row, isoVn)));
    res.json(out);
  });

  router.get('/bookings/:id', canRead, async (req, res) => {
    const row = await findBooking(pool, req.params.id);
    if (!row) throw notFound();
    if (req.user.role === 'customer' && row.customer_id !== req.user.id) throw notFound();
    res.json(await bookingOut(pool, row, isoVn));
  });

  return router;
}
