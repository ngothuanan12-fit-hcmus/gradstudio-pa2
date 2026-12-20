// docs/api/08-jobs.md: GET /api/jobs, PATCH /api/jobs/:id, POST /api/bookings/:id/previews, GET /api/previews/:id (S1, S4, S5).
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { stamp } from '../clock.js';
import { JOB_STATUSES, findJob, isStaffAssignedToBooking, listJobs, updateJobStatus } from '../db/jobs.js';
import { createPreview, detectImageType, findBookingForPreview, findPreview } from '../db/previews.js';
import { conflict, forbidden, invalid, notFound, tooLarge } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { bodyOf, hasNul } from '../validation.js';

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

function readSingleFile(req, res) {
  return new Promise((resolve, reject) => {
    upload.single('file')(req, res, (err) => {
      if (!err) return resolve(req.file ?? null);
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return reject(tooLarge('Ảnh xem trước tối đa 20 MB.'));
      }
      return reject(invalid({ file: 'Chọn ảnh xem trước.' }));
    });
  });
}

export default function jobRoutes({ config, pool }) {
  const router = Router();
  const staffOrAdmin = requireRole('staff', 'admin');
  const previewReaders = requireRole('customer', 'staff', 'admin');

  router.get('/jobs', staffOrAdmin, async (req, res) => {
    const { status, bookingId } = req.query;
    if (status !== undefined && (typeof status !== 'string' || !JOB_STATUSES.includes(status))) {
      throw invalid({ status: 'Trạng thái công việc không hợp lệ.' });
    }
    // A booking id that is not text, or has a NUL byte (S1), is a booking with no jobs.
    if (bookingId !== undefined && (typeof bookingId !== 'string' || hasNul(bookingId))) {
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
    // A job id with a NUL byte is one that does not exist (S1); checked here, before findJob.
    const existing = hasNul(req.params.id) ? null : await findJob(pool, req.params.id);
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

  router.post('/bookings/:id/previews', staffOrAdmin, async (req, res) => {
    const booking = await findBookingForPreview(pool, req.params.id);
    if (!booking) throw notFound();
    if (req.user.role === 'staff' && !(await isStaffAssignedToBooking(pool, booking.id, req.user.id))) {
      throw forbidden();
    }
    if (booking.status !== 'Đã đặt lịch') {
      throw conflict('Chỉ tải ảnh xem trước cho booking ở trạng thái Đã đặt lịch.');
    }

    const file = await readSingleFile(req, res);
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw invalid({ file: 'Chọn ảnh xem trước.' });
    }
    const detected = detectImageType(file.buffer);
    if (!ALLOWED_MIME.has(file.mimetype) || !detected) {
      throw invalid({ file: 'Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP.' });
    }

    const filename = file.originalname || `preview${detected.ext}`;
    const preview = await createPreview(pool, {
      bookingId: booking.id,
      filename,
      mimeType: detected.mimeType,
      ext: detected.ext,
      buffer: file.buffer,
      uploadedBy: req.user,
      uploadedAt: stamp(config),
      uploadDir: config.uploadDir,
    });
    res.status(201).json(preview);
  });

  router.get('/previews/:id', previewReaders, async (req, res) => {
    const preview = await findPreview(pool, req.params.id);
    if (!preview) throw notFound();
    if (req.user.role === 'customer' && preview.customer_id !== req.user.id) {
      throw notFound();
    }
    if (req.user.role === 'staff' && !(await isStaffAssignedToBooking(pool, preview.booking_id, req.user.id))) {
      throw forbidden();
    }

    const uploadRoot = path.resolve(config.uploadDir);
    const fullPath = path.resolve(uploadRoot, path.basename(preview.stored_name));
    if (!fullPath.startsWith(uploadRoot + path.sep)) throw notFound();

    let bytes;
    try {
      bytes = await fs.promises.readFile(fullPath);
    } catch (err) {
      if (err?.code === 'ENOENT') throw notFound();
      throw err;
    }

    res.set('Content-Type', preview.mime_type);
    res.set('X-Content-Type-Options', 'nosniff');
    res.send(bytes);
  });

  return router;
}
