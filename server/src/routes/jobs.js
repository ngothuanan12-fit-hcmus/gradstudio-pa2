// docs/api/08-jobs.md (Wave 1): GET /api/jobs and PATCH /api/jobs/:id (S1, S4).
import { Router } from 'express';
import { JOB_STATUSES, findJob, listJobs, updateJobStatus } from '../db/jobs.js';
import { forbidden, invalid, notFound } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { bodyOf } from '../validation.js';

export default function jobRoutes({ pool }) {
  const router = Router();
  const staffOrAdmin = requireRole('staff', 'admin');

  router.get('/jobs', staffOrAdmin, async (req, res) => {
    const { status, bookingId } = req.query;
    if (status !== undefined && (typeof status !== 'string' || !JOB_STATUSES.includes(status))) {
      throw invalid({ status: 'Trạng thái công việc không hợp lệ.' });
    }
    if (bookingId !== undefined && typeof bookingId !== 'string') {
      return res.json([]);
    }
    const staffId = req.user.role === 'staff' ? req.user.id : null;
    const jobs = await listJobs(pool, {
      staffId,
      status: status ?? null,
      bookingId: bookingId ?? null,
    });
    res.json(jobs);
  });

  router.patch('/jobs/:id', staffOrAdmin, async (req, res) => {
    const existing = await findJob(pool, req.params.id);
    if (!existing) throw notFound();
    if (req.user.role === 'staff' && existing.staff_id !== req.user.id) {
      throw forbidden();
    }
    const body = bodyOf(req);
    if (typeof body.status !== 'string' || !JOB_STATUSES.includes(body.status)) {
      throw invalid({ status: 'Trạng thái công việc không hợp lệ.' });
    }
    const updated = await updateJobStatus(pool, req.params.id, body.status);
    res.json(updated);
  });

  return router;
}
