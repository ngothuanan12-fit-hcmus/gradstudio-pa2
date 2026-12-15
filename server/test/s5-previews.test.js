// S5 & CONC-08-01 (PA#4): preview photo uploads and binary serving (docs/api/08-jobs.md, brief S5).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { assertError, login, startServer } from './helpers.js';

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20971520 bytes (docs/api/08-jobs.md)

// Minimal buffers with real image magic bytes (JPEG FF D8 FF, PNG 89 50 4E 47 0D 0A 1A 0A, WebP RIFF....WEBP).
const JPEG_BYTES = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00,
  0x00, 0xff, 0xd9,
]);
const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00,
  0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00, 0x00, 0x49,
  0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);
const WEBP_BYTES = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20, 0x0e, 0x00, 0x00,
  0x00, 0x30, 0x01, 0x00, 0x9d, 0x01, 0x2a, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00,
]);

let server;
let thao;
let mai;

before(async () => {
  server = await startServer();
  thao = await login(server, 'thao');
  mai = await login(server, 'mai');
});

after(async () => {
  await server.close();
});

function listUploads() {
  if (!fs.existsSync(server.config.uploadDir)) return [];
  return fs.readdirSync(server.config.uploadDir).sort();
}

async function uploadPreview(bookingId, { token, bytes, filename, contentType, omitFile = false }) {
  const form = new FormData();
  if (!omitFile) {
    form.append('file', new Blob([bytes], { type: contentType }), filename);
  }
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  const res = await fetch(`${server.baseUrl}/api/bookings/${bookingId}/previews`, {
    method: 'POST',
    headers,
    body: form,
  });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  return { status: res.status, body, text, headers: res.headers };
}

async function fetchPreviewBinary(previewId, token) {
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  const res = await fetch(`${server.baseUrl}/api/previews/${previewId}`, { headers });
  const bytes = Buffer.from(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, bytes };
}

async function cleanupPreviews(ids) {
  if (!ids.length) return;
  const { rows } = await server.pool.query('SELECT stored_name FROM previews WHERE id = ANY($1::text[])', [ids]);
  await server.pool.query('DELETE FROM previews WHERE id = ANY($1::text[])', [ids]);
  for (const row of rows) {
    const full = path.join(server.config.uploadDir, row.stored_name);
    if (fs.existsSync(full)) fs.unlinkSync(full);
  }
}

test('S5-01 POST /api/bookings/:id/previews stores JPEG/PNG/WebP under server-generated names in UPLOAD_DIR outside src/ and GET /api/previews/:id serves exact bytes with nosniff', async () => {
  const createdIds = [];
  const serverSrcDir = path.resolve(server.config.uploadDir, '..', 'src');
  assert.equal(server.config.uploadDir.startsWith(serverSrcDir + path.sep), false);

  try {
    for (const [token, uploader, bytes, filename, mimeType] of [
      [mai, { id: 'u-mai', name: 'Mai' }, JPEG_BYTES, 'gs-1023-1.jpg', 'image/jpeg'],
      [mai, { id: 'u-mai', name: 'Mai' }, PNG_BYTES, 'gs-1023-2.png', 'image/png'],
      [thao, { id: 'u-thao', name: 'Thảo' }, WEBP_BYTES, 'gs-1023-3.webp', 'image/webp'],
    ]) {
      const res = await uploadPreview('GS-1023', { token, bytes, filename, contentType: mimeType });
      assert.equal(res.status, 201, res.text);
      createdIds.push(res.body.id);

      assert.match(res.body.id, /^prv-\d+$/);
      assert.equal(res.body.bookingId, 'GS-1023');
      assert.equal(res.body.filename, filename);
      assert.equal(res.body.mimeType, mimeType);
      assert.equal(res.body.size, bytes.length);
      assert.equal(res.body.url, `/api/previews/${res.body.id}`);
      assert.deepEqual(res.body.uploadedBy, uploader);
      assert.match(res.body.uploadedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/);

      const dbRow = (await server.pool.query('SELECT * FROM previews WHERE id = $1', [res.body.id])).rows[0];
      assert.ok(dbRow, 'preview row must exist in DB');
      assert.equal(dbRow.stored_name.includes('/'), false);
      assert.equal(dbRow.stored_name.includes('..'), false);
      const onDisk = path.resolve(server.config.uploadDir, dbRow.stored_name);
      assert.ok(onDisk.startsWith(server.config.uploadDir + path.sep));
      assert.equal(fs.existsSync(onDisk), true);

      const fetched = await fetchPreviewBinary(res.body.id, token);
      assert.equal(fetched.status, 200);
      assert.ok(fetched.headers.get('content-type')?.startsWith(mimeType), fetched.headers.get('content-type'));
      assert.equal(fetched.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(Buffer.compare(fetched.bytes, bytes), 0);
    }
  } finally {
    await cleanupPreviews(createdIds);
  }
});

test('S5-02 POST /api/bookings/:id/previews rejects unsupported MIME, spoofed Content-Type (HTML as photo.jpg, SVG as image/png), missing file, and 0-byte file (400) with zero orphan files', async () => {
  const beforeFiles = listUploads();
  const beforeCount = Number((await server.pool.query('SELECT count(*) FROM previews')).rows[0].count);

  const cases = [
    { bytes: Buffer.from('plain text notes'), filename: 'notes.txt', contentType: 'text/plain' },
    // Brief S5 exact case: HTML file named photo.jpg sent as image/jpeg.
    {
      bytes: Buffer.from('<!doctype html><html><body><script>alert(1)</script></body></html>'),
      filename: 'photo.jpg',
      contentType: 'image/jpeg',
    },
    {
      bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'),
      filename: 'fake.png',
      contentType: 'image/png',
    },
    { omitFile: true },
    { bytes: Buffer.alloc(0), filename: 'empty.png', contentType: 'image/png' },
  ];

  for (const c of cases) {
    const res = await uploadPreview('GS-1023', { token: mai, ...c });
    assertError(res, 400, 'VALIDATION_ERROR');
    assert.equal(typeof res.body.error.fields?.file, 'string');
    assert.ok(res.body.error.fields.file.length > 0);
  }

  assert.equal(Number((await server.pool.query('SELECT count(*) FROM previews')).rows[0].count), beforeCount);
  assert.deepEqual(listUploads(), beforeFiles);
});

test('S5-03 POST /api/bookings/:id/previews accepts exact 20 MB boundary (20971520 bytes -> 201) and rejects 20 MB + 1 byte (20971521 bytes -> 413) with zero orphan files', async () => {
  const createdIds = [];
  try {
    const exactBuf = Buffer.alloc(MAX_UPLOAD_BYTES);
    PNG_BYTES.copy(exactBuf, 0);
    const okRes = await uploadPreview('GS-1023', {
      token: mai,
      bytes: exactBuf,
      filename: 'exact-20mb.png',
      contentType: 'image/png',
    });
    assert.equal(okRes.status, 201, okRes.text);
    createdIds.push(okRes.body.id);
    assert.equal(okRes.body.size, MAX_UPLOAD_BYTES);

    const beforeFiles = listUploads();
    const beforeCount = Number((await server.pool.query('SELECT count(*) FROM previews')).rows[0].count);

    const overBuf = Buffer.alloc(MAX_UPLOAD_BYTES + 1);
    PNG_BYTES.copy(overBuf, 0);
    const overRes = await uploadPreview('GS-1023', {
      token: mai,
      bytes: overBuf,
      filename: 'over-20mb.png',
      contentType: 'image/png',
    });
    assertError(overRes, 413, 'PAYLOAD_TOO_LARGE');

    assert.equal(Number((await server.pool.query('SELECT count(*) FROM previews')).rows[0].count), beforeCount);
    assert.deepEqual(listUploads(), beforeFiles);
  } finally {
    await cleanupPreviews(createdIds);
  }
});

test('S5-04 POST /api/bookings/:id/previews neutralizes path traversal filenames (../../index.js, ..\\evil.png) without writing outside UPLOAD_DIR', async () => {
  const createdIds = [];
  const readOrNull = (filePath) => (fs.existsSync(filePath) ? fs.readFileSync(filePath) : null);
  const escapedOne = path.resolve(server.config.uploadDir, '..', 'index.js');
  const escapedTwo = path.resolve(server.config.uploadDir, '..', '..', 'index.js');
  const beforeOne = readOrNull(escapedOne);
  const beforeTwo = readOrNull(escapedTwo);

  try {
    for (const [bytes, filename, contentType] of [
      [JPEG_BYTES, '../../index.js', 'image/jpeg'],
      [PNG_BYTES, '..\\evil.png', 'image/png'],
    ]) {
      const res = await uploadPreview('GS-1023', { token: mai, bytes, filename, contentType });
      assert.equal(res.status, 201, res.text);
      createdIds.push(res.body.id);

      const dbRow = (await server.pool.query('SELECT stored_name FROM previews WHERE id = $1', [res.body.id])).rows[0];
      assert.equal(dbRow.stored_name.includes('/'), false);
      assert.equal(dbRow.stored_name.includes('\\'), false);
      assert.equal(dbRow.stored_name.includes('..'), false);

      const onDisk = path.resolve(server.config.uploadDir, dbRow.stored_name);
      assert.ok(onDisk.startsWith(server.config.uploadDir + path.sep));
      assert.equal(fs.existsSync(onDisk), true);
    }

    assert.deepEqual(readOrNull(escapedOne), beforeOne);
    assert.deepEqual(readOrNull(escapedTwo), beforeTwo);
  } finally {
    await cleanupPreviews(createdIds);
  }
});

test('S5-05 POST /api/bookings/:id/previews refuses Chờ cọc 30%, Hoàn thành, and Đã hủy bookings (409) plus unknown booking (404) with zero orphan files', async () => {
  const waitingId = 'GS-9830';
  const cancelledId = 'GS-9831';
  try {
    for (const [id, status, depositStatus] of [
      [waitingId, 'Chờ cọc 30%', 'unpaid'],
      [cancelledId, 'Đã hủy', 'paid'],
    ]) {
      await server.pool.query(
        `INSERT INTO bookings (
           id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
           shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id, status, deposit_status
         )
         VALUES ($1, NULL, 'u-linh', 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1, '[]'::jsonb,
                 '2026-11-30', '14:00', '16:00', 'u-tuan', 'r-b', 'u-staff3', $2, $3)`,
        [id, status, depositStatus],
      );
    }

    const beforeFiles = listUploads();
    const beforeCount = Number((await server.pool.query('SELECT count(*) FROM previews')).rows[0].count);

    for (const [bookingId, token] of [
      [waitingId, thao],
      ['GS-1021', mai], // seeded Hoàn thành booking where mai is assigned
      [cancelledId, thao],
    ]) {
      const res = await uploadPreview(bookingId, {
        token,
        bytes: PNG_BYTES,
        filename: 'blocked.png',
        contentType: 'image/png',
      });
      assertError(res, 409, 'CONFLICT');
    }

    const missing = await uploadPreview('GS-9999', {
      token: thao,
      bytes: PNG_BYTES,
      filename: 'missing.png',
      contentType: 'image/png',
    });
    assertError(missing, 404, 'NOT_FOUND');

    assert.equal(Number((await server.pool.query('SELECT count(*) FROM previews')).rows[0].count), beforeCount);
    assert.deepEqual(listUploads(), beforeFiles);
  } finally {
    await server.pool.query('DELETE FROM bookings WHERE id = ANY($1::text[])', [[waitingId, cancelledId]]);
  }
});

test('CONC-08-01 two concurrent preview uploads to the same booking both succeed (201) with distinct ids and readable files', async () => {
  const createdIds = [];
  try {
    const [r1, r2] = await Promise.all([
      uploadPreview('GS-1023', { token: mai, bytes: JPEG_BYTES, filename: 'conc-1.jpg', contentType: 'image/jpeg' }),
      uploadPreview('GS-1023', { token: mai, bytes: PNG_BYTES, filename: 'conc-2.png', contentType: 'image/png' }),
    ]);

    assert.equal(r1.status, 201, r1.text);
    assert.equal(r2.status, 201, r2.text);
    createdIds.push(r1.body.id, r2.body.id);

    assert.notEqual(r1.body.id, r2.body.id);
    const { rows } = await server.pool.query('SELECT id, stored_name FROM previews WHERE id = ANY($1::text[])', [
      createdIds,
    ]);
    assert.equal(rows.length, 2);
    assert.notEqual(rows[0].stored_name, rows[1].stored_name);

    const f1 = await fetchPreviewBinary(r1.body.id, mai);
    const f2 = await fetchPreviewBinary(r2.body.id, mai);
    assert.equal(f1.status, 200);
    assert.equal(f2.status, 200);
    assert.equal(Buffer.compare(f1.bytes, JPEG_BYTES), 0);
    assert.equal(Buffer.compare(f2.bytes, PNG_BYTES), 0);
  } finally {
    await cleanupPreviews(createdIds);
  }
});
