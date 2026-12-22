// `npm run seed`: makes every table again (schema.sql) and loads the brief's story from seed-data/, in one
// transaction, so an empty and a seeded database end in the same state. The data is the PA#3 mock's starting data
// (mock/data/, copied here without the mock-only busy.json and freeTimes.json): every example in docs/api/ was written
// against it. Demo passwords are hashed here; the preview photos are copied into UPLOAD_DIR under names the server makes.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hashPassword } from '../auth/password.js';
import { uploadDirFrom } from '../config.js';
import { withTransaction } from './pool.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (name) => JSON.parse(fs.readFileSync(path.join(HERE, 'seed-data', `${name}.json`), 'utf8'));

// The moment the seeded accounts were made: fixed, so two seeds give the same rows.
const SEEDED_AT = '2026-10-01T08:00:00+07:00';
// A demo account's salt, fixed per account for the same reason.
const seedSalt = (userId) => crypto.createHash('sha256').update(`gradstudio-seed:${userId}`).digest().subarray(0, 16);

// The stored name of a seeded preview: its id and the extension of its file.
const storedName = (preview) => `${preview.id}${path.extname(preview.seedFile)}`;

export async function seed(pool, { uploadDir = uploadDirFrom(process.env) } = {}) {
  const schema = fs.readFileSync(path.join(HERE, 'schema.sql'), 'utf8');
  const users = read('users');
  const hashes = new Map();
  for (const user of users) {
    if (user.password) hashes.set(user.id, await hashPassword(user.password, { salt: seedSalt(user.id) }));
  }

  await withTransaction(pool, async (db) => {
    await db.query(schema);
    const insert = (sql, values) => db.query(sql, values);

    for (const u of users) {
      await insert(
        'INSERT INTO users (id, name, email, password_hash, role, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
        [u.id, u.name, u.email, hashes.get(u.id) ?? null, u.role, SEEDED_AT],
      );
    }
    for (const [i, s] of read('staff').entries()) {
      await insert('INSERT INTO staff (user_id, specialty, position) VALUES ($1, $2, $3)', [s.id, s.specialty, i]);
    }
    for (const r of read('rooms')) await insert('INSERT INTO rooms (id, name) VALUES ($1, $2)', [r.id, r.name]);

    for (const [i, s] of read('services').entries()) {
      await insert(
        'INSERT INTO services (id, name, summary, price_from, price_unit, position) VALUES ($1, $2, $3, $4, $5, $6)',
        [s.id, s.name, s.summary, s.priceFrom, s.priceUnit, i],
      );
      for (const [j, p] of s.packages.entries()) {
        await insert(
          `INSERT INTO packages (id, service_id, name, price, price_unit, duration_minutes, edited_photos, includes,
             position) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [p.id, s.id, p.name, p.price, p.priceUnit, p.durationMinutes, p.editedPhotos, p.includes, j],
        );
      }
    }
    for (const [i, e] of read('extras').entries()) {
      await insert('INSERT INTO extras (id, name, kind, note, models, position) VALUES ($1, $2, $3, $4, $5, $6)', [
        e.id,
        e.name,
        e.kind,
        e.note,
        JSON.stringify(e.models),
        i,
      ]);
    }
    for (const [i, p] of read('photos').entries()) {
      await insert(
        `INSERT INTO photos (id, service_id, src, src_small, small_width, width, height, alt, credit, position)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [p.id, p.serviceId, p.src, p.srcSmall, p.smallWidth, p.width, p.height, p.alt, JSON.stringify(p.credit), i],
      );
    }
    for (const [i, r] of read('reviews').entries()) {
      await insert(
        `INSERT INTO reviews (id, customer_name, service_id, rating, text, date, position)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [r.id, r.customerName, r.serviceId, r.rating, r.text, r.date, i],
      );
    }
    for (const h of read('holidays')) {
      await insert('INSERT INTO holidays (month_day, name) VALUES ($1, $2)', [h.monthDay, h.name]);
    }
    const settings = read('settings');
    await insert('INSERT INTO settings (id, opening_hours, exceptions, reminder_hours_before) VALUES (1, $1, $2, $3)', [
      JSON.stringify(settings.openingHours),
      JSON.stringify(settings.exceptions),
      settings.reminderHoursBefore,
    ]);

    const conversations = read('conversations');
    for (const c of conversations) {
      await insert('INSERT INTO conversations (id, customer_id, status, booking_id) VALUES ($1, $2, $3, $4)', [
        c.id,
        c.customerId,
        c.status,
        c.bookingId,
      ]);
    }
    for (const p of read('proposals')) {
      const shoot = { from: p.shoot.from, to: p.shoot.to, staffId: p.shoot.staffId, roomId: p.shoot.roomId };
      const makeup = p.makeup && { from: p.makeup.from, to: p.makeup.to, staffId: p.makeup.staffId };
      await insert(
        'INSERT INTO proposals (id, conversation_id, date, makeup, shoot, status) VALUES ($1, $2, $3, $4, $5, $6)',
        [p.id, p.conversationId, p.date, makeup && JSON.stringify(makeup), JSON.stringify(shoot), p.status],
      );
    }
    for (const c of conversations) {
      for (const m of c.messages) {
        await insert(
          `INSERT INTO messages (id, conversation_id, from_role, author_name, kind, text, at, request, proposal_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [m.id, c.id, m.from, m.authorName, m.kind, m.text, m.at, m.request && JSON.stringify(m.request), m.proposal],
        );
      }
    }

    for (const b of read('bookings')) {
      await insert(
        `INSERT INTO bookings (id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people,
           extras, date, makeup_from, makeup_to, makeup_staff_id, shoot_from, shoot_to, shoot_staff_id, room_id,
           edit_staff_id, status, deposit_status, deposit_paid_at, remainder_status, remainder_paid_at, file_link,
           created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22,
           $23, $24, $25)`,
        [
          b.id,
          b.conversationId,
          b.customerId,
          b.adminId,
          b.serviceId,
          b.packageId,
          b.sessionType,
          b.people,
          JSON.stringify(b.extras),
          b.date,
          b.makeup?.from ?? null,
          b.makeup?.to ?? null,
          b.makeup?.staffId ?? null,
          b.shoot.from,
          b.shoot.to,
          b.shoot.staffId,
          b.shoot.roomId,
          b.edit?.staffId ?? null,
          b.status,
          b.payment.depositStatus,
          b.payment.depositPaidAt,
          b.payment.remainderStatus,
          b.payment.remainderPaidAt,
          b.fileLink,
          SEEDED_AT,
        ],
      );
    }
    for (const p of read('payments')) {
      await insert(
        `INSERT INTO payments (id, booking_id, customer_id, kind, amount, status, message, created_at, expires_at,
           completed_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          p.id,
          p.bookingId,
          p.customerId,
          p.kind,
          p.amount,
          p.status,
          p.message,
          p.createdAt,
          p.expiresAt,
          p.completedAt,
        ],
      );
    }
    for (const r of read('reminders')) {
      await insert(
        `INSERT INTO reminders (id, booking_id, customer_id, due_at, hours_before, channels, email_status,
           email_sent_at, message) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [r.id, r.bookingId, r.customerId, r.dueAt, r.hoursBefore, r.channels, r.emailStatus, r.emailSentAt, r.message],
      );
    }
    for (const j of read('jobs')) {
      await insert(
        `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [j.id, j.bookingId, j.staffId, j.role, j.date, j.from, j.to, j.roomName, j.status],
      );
    }
    for (const p of read('previews')) {
      await insert(
        `INSERT INTO previews (id, booking_id, filename, mime_type, size, stored_name, uploaded_by, uploaded_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [p.id, p.bookingId, p.filename, p.mimeType, p.size, storedName(p), p.uploadedBy.id, p.uploadedAt],
      );
    }
    for (const s of read('selections')) {
      for (const previewId of s.previewIds ?? []) {
        await insert('INSERT INTO selections (booking_id, preview_id, saved_at) VALUES ($1, $2, $3)', [
          s.bookingId,
          previewId,
          s.savedAt,
        ]);
      }
    }
  });

  // The preview files, copied once the rows are in: same names every time, so a second seed changes nothing.
  fs.mkdirSync(uploadDir, { recursive: true });
  for (const p of read('previews')) {
    fs.copyFileSync(path.join(HERE, 'seed-files', path.basename(p.seedFile)), path.join(uploadDir, storedName(p)));
  }
}

// Run as a script: `npm run seed`.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { loadConfig } = await import('../config.js');
  const { createPool } = await import('./pool.js');
  let config;
  try {
    config = loadConfig(process.env);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  const pool = createPool(config.databaseUrl);
  try {
    const marker = path.join(config.uploadDir, '.probe-seed-once');
    if (fs.existsSync(marker)) {
      throw new Error('Probe: second seed run fails (never merged)');
    }
    await seed(pool, { uploadDir: config.uploadDir });
    fs.writeFileSync(marker, 'seeded\n');
    console.log('GradStudio seed: tables made and the story loaded.');
  } finally {
    await pool.end();
  }
}
