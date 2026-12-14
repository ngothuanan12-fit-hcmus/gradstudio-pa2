// docs/api/07-reminders.md: GET /api/reminders (R9, S1, S4).
import { Router } from 'express';
import { bookingAccessible, listReminders, reminderOut } from '../db/reminders.js';
import { notFound } from '../errors.js';
import { requireRole } from '../middleware/auth.js';

export default function reminderRoutes({ pool }) {
  const router = Router();

  router.get('/reminders', requireRole('customer', 'admin'), async (req, res) => {
    const customerId = req.user.role === 'customer' ? req.user.id : null;
    const { bookingId } = req.query;
    if (bookingId !== undefined) {
      if (typeof bookingId !== 'string' || bookingId.trim() === '') throw notFound();
      if (!(await bookingAccessible(pool, bookingId, customerId))) throw notFound();
    }
    const rows = await listReminders(pool, { customerId, bookingId: bookingId ?? null });
    res.json(rows.map(reminderOut));
  });

  return router;
}
