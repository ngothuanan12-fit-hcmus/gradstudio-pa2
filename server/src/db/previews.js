// Data access and file validation for preview photos (docs/api/08-jobs.md, S5). Files live in config.uploadDir under
// server-generated names (<id>.<ext>), never under client-supplied names.
import fs from 'node:fs';
import path from 'node:path';
import { isoVn } from '../moment.js';
import { hasNul } from '../validation.js';

export function detectImageType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 3) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: '.jpg' };
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mimeType: 'image/png', ext: '.png' };
  }
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return { mimeType: 'image/webp', ext: '.webp' };
  }
  return null;
}

export async function findBookingForPreview(db, bookingId) {
  // An id with a NUL byte is one that does not exist (S1); PostgreSQL would refuse it as text.
  if (hasNul(bookingId)) return null;
  const { rows } = await db.query('SELECT id, status FROM bookings WHERE id = $1', [bookingId]);
  return rows[0] ?? null;
}

export async function findPreview(db, previewId) {
  // An id with a NUL byte is one that does not exist (S1); PostgreSQL would refuse it as text.
  if (hasNul(previewId)) return null;
  const { rows } = await db.query(
    `SELECT p.id, p.booking_id, p.filename, p.mime_type, p.size, p.stored_name, p.uploaded_by, p.uploaded_at,
            b.customer_id
     FROM previews p
     JOIN bookings b ON b.id = p.booking_id
     WHERE p.id = $1`,
    [previewId],
  );
  return rows[0] ?? null;
}

export async function createPreview(
  pool,
  { bookingId, filename, mimeType, ext, buffer, uploadedBy, uploadedAt, uploadDir },
) {
  const { rows } = await pool.query(`SELECT nextval('preview_number') AS n`);
  const id = `prv-${rows[0].n}`;
  const storedName = `${id}${ext}`;
  const uploadRoot = path.resolve(uploadDir);
  const fullPath = path.resolve(uploadRoot, storedName);
  if (!fullPath.startsWith(uploadRoot + path.sep)) {
    throw new Error('Refusing to write outside uploadDir');
  }

  await fs.promises.mkdir(uploadRoot, { recursive: true });
  await fs.promises.writeFile(fullPath, buffer);
  try {
    await pool.query(
      `INSERT INTO previews (id, booking_id, filename, mime_type, size, stored_name, uploaded_by, uploaded_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [id, bookingId, filename, mimeType, buffer.length, storedName, uploadedBy.id, uploadedAt],
    );
  } catch (err) {
    await fs.promises.unlink(fullPath).catch(() => {});
    throw err;
  }

  return {
    id,
    bookingId,
    filename,
    mimeType,
    size: buffer.length,
    url: `/api/previews/${id}`,
    uploadedBy: { id: uploadedBy.id, name: uploadedBy.name },
    uploadedAt: isoVn(uploadedAt),
  };
}
