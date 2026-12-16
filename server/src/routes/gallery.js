// docs/api/09-gallery.md: a booking's preview photos, the customer's choice (R5) and Nhận ảnh (R6), S1 and S4.
import { Router } from 'express';
import { stamp } from '../clock.js';
import { findBooking } from '../db/bookings.js';
import { readGallery, receivePhotos, saveSelection } from '../db/gallery.js';
import { isStaffAssignedToBooking } from '../db/jobs.js';
import { forbidden, notFound } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { bodyOf } from '../validation.js';

// A NUL byte is refused by PostgreSQL; no booking has one.
const bookingIdOf = (req) => {
  if (req.params.id.includes('\u0000')) throw notFound();
  return req.params.id;
};

export default function galleryRoutes({ config, pool }) {
  const router = Router();
  const customer = requireRole('customer');

  router.get('/bookings/:id/previews', requireRole('customer', 'staff', 'admin'), async (req, res) => {
    const booking = await findBooking(pool, bookingIdOf(req));
    if (!booking || (req.user.role === 'customer' && booking.customer_id !== req.user.id)) throw notFound();
    if (req.user.role === 'staff' && !(await isStaffAssignedToBooking(pool, booking.id, req.user.id))) {
      throw forbidden();
    }
    res.json(await readGallery(pool, booking));
  });

  router.put('/bookings/:id/selection', customer, async (req, res) => {
    const choice = {
      bookingId: bookingIdOf(req),
      customerId: req.user.id,
      previewIds: bodyOf(req).previewIds,
      savedAt: stamp(config),
    };
    res.json(await saveSelection(pool, choice));
  });

  router.post('/bookings/:id/receive', customer, async (req, res) => {
    res.json(await receivePhotos(pool, { bookingId: bookingIdOf(req), customerId: req.user.id }));
  });

  return router;
}
