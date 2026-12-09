// S5 — Upload limits, magic-byte inspection, path traversal safety, and image Content-Type serving (08-jobs.md, S5).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { api, assertError, login, startServer } from './helpers.js';

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = path.resolve(SERVER_ROOT, '..');
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

// Minimal valid JPEG bytes (SOI + APP0 JFIF + EOI) passing magic-byte inspection.
const MINI_JPEG = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex');

let server;
before(async () => {
  server = await startServer();
});
after(async () => {
  await server.close();
});

function fileForm(bytes, type, filename) {
  const form = new FormData();
  form.set('file', new Blob([bytes], { type }), filename);
  return form;
}

test('S5 file 1 byte over 20 MB is refused 413 and not stored; valid JPEG succeeds 201', async () => {
  const tuan = await login(server, 'tuan');
  const beforeFiles = fs.readdirSync(server.config.uploadDir).sort();

  const overLimit = Buffer.alloc(MAX_UPLOAD_BYTES + 1);
  MINI_JPEG.copy(overLimit, 0);

  const tooBig = await api(server, 'POST', '/api/bookings/GS-1022/previews', {
    token: tuan,
    raw: fileForm(overLimit, 'image/jpeg', 'huge.jpg'),
  });
  assertError(tooBig, 413, 'PAYLOAD_TOO_LARGE');
  assert.deepEqual(fs.readdirSync(server.config.uploadDir).sort(), beforeFiles);

  const ok = await api(server, 'POST', '/api/bookings/GS-1022/previews', {
    token: tuan,
    raw: fileForm(MINI_JPEG, 'image/jpeg', 'valid-preview.jpg'),
  });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.mimeType, 'image/jpeg');
  assert.equal(ok.body.size, MINI_JPEG.length);
  assert.equal(fs.readdirSync(server.config.uploadDir).length, beforeFiles.length + 1);
});

test('S5 HTML disguised as photo.jpg is refused 400 by magic bytes; ../../index.js JPEG is stored safely inside UPLOAD_DIR and served as image/jpeg', async () => {
  const tuan = await login(server, 'tuan');
  const customer2 = await login(server, 'customer2');
  const beforeFiles = new Set(fs.readdirSync(server.config.uploadDir));

  const htmlPayload = Buffer.from('<!doctype html><html><body><script>alert(1)</script></body></html>', 'utf8');
  const fakeJpg = await api(server, 'POST', '/api/bookings/GS-1022/previews', {
    token: tuan,
    raw: fileForm(htmlPayload, 'image/jpeg', 'photo.jpg'),
  });
  assertError(fakeJpg, 400, 'VALIDATION_ERROR');
  assert.ok(fakeJpg.body.error.fields?.file);
  assert.deepEqual(new Set(fs.readdirSync(server.config.uploadDir)), beforeFiles);

  const emptyFile = await api(server, 'POST', '/api/bookings/GS-1022/previews', {
    token: tuan,
    raw: fileForm(Buffer.alloc(0), 'image/jpeg', 'empty.jpg'),
  });
  assertError(emptyFile, 400, 'VALIDATION_ERROR');
  assert.ok(emptyFile.body.error.fields?.file);

  const missingFile = await api(server, 'POST', '/api/bookings/GS-1022/previews', {
    token: tuan,
    raw: new FormData(),
  });
  assertError(missingFile, 400, 'VALIDATION_ERROR');
  assert.ok(missingFile.body.error.fields?.file);
  assert.deepEqual(new Set(fs.readdirSync(server.config.uploadDir)), beforeFiles);

  // Real JPEG named ../../index.js must be stored under a server-generated name inside UPLOAD_DIR.
  const traversal = await api(server, 'POST', '/api/bookings/GS-1022/previews', {
    token: tuan,
    raw: fileForm(MINI_JPEG, 'image/jpeg', '../../index.js'),
  });
  assert.equal(traversal.status, 201);
  assert.match(traversal.body.id, /^prv-/);
  assert.equal(traversal.body.url, `/api/previews/${traversal.body.id}`);
  assert.equal(traversal.body.mimeType, 'image/jpeg');

  assert.equal(fs.existsSync(path.join(SERVER_ROOT, 'index.js')), false);
  assert.equal(fs.existsSync(path.join(REPO_ROOT, 'index.js')), false);

  const afterFiles = fs.readdirSync(server.config.uploadDir);
  const createdFiles = afterFiles.filter((f) => !beforeFiles.has(f));
  assert.equal(createdFiles.length, 1);
  assert.ok(!createdFiles[0].includes('..') && !createdFiles[0].includes('index.js'));
  assert.deepEqual(fs.readFileSync(path.join(server.config.uploadDir, createdFiles[0])), MINI_JPEG);

  const served = await api(server, 'GET', traversal.body.url, { token: customer2 });
  assert.equal(served.status, 200);
  const contentType = served.headers.get('content-type') || '';
  assert.match(contentType, /^image\/jpeg\b/);
  assert.doesNotMatch(contentType, /text\/html/i);

  const unknownPreview = await api(server, 'GET', '/api/previews/prv-999', { token: customer2 });
  assertError(unknownPreview, 404, 'NOT_FOUND');

  const unknownBookingUpload = await api(server, 'POST', '/api/bookings/GS-9999/previews', {
    token: tuan,
    raw: fileForm(MINI_JPEG, 'image/jpeg', 'ok.jpg'),
  });
  assertError(unknownBookingUpload, 404, 'NOT_FOUND');
});

test('S5 08-jobs PATCH /api/jobs/:id validates input, enforces edit 70% lock, and allows valid job updates', async () => {
  const tuan = await login(server, 'tuan');
  const staff3 = await login(server, 'staff3');
  const thao = await login(server, 'thao');

  const badStatusQuery = await api(server, 'GET', '/api/jobs?status=Xong', { token: thao });
  assertError(badStatusQuery, 400, 'VALIDATION_ERROR');
  assert.ok(badStatusQuery.body.error.fields?.status);

  const badStatus = await api(server, 'PATCH', '/api/jobs/job-gs-1020-shoot', {
    token: tuan,
    body: { status: 'Xong' },
  });
  assertError(badStatus, 400, 'VALIDATION_ERROR');
  assert.ok(badStatus.body.error.fields?.status);

  const missingJob = await api(server, 'PATCH', '/api/jobs/job-khong-co', {
    token: thao,
    body: { status: 'Đang làm' },
  });
  assertError(missingJob, 404, 'NOT_FOUND');

  // Edit job is locked before 70% remainder is paid (GS-1022).
  const editLocked = await api(server, 'PATCH', '/api/jobs/job-gs-1022-edit', {
    token: staff3,
    body: { status: 'Đang làm' },
  });
  assertError(editLocked, 409, 'CONFLICT');

  // Shoot job can transition freely (even backwards from Hoàn thành to Đang làm and back) while 70% is unpaid.
  const backward = await api(server, 'PATCH', '/api/jobs/job-gs-1020-shoot', {
    token: tuan,
    body: { status: 'Đang làm' },
  });
  assert.equal(backward.status, 200);
  assert.equal(backward.body.status, 'Đang làm');

  const forward = await api(server, 'PATCH', '/api/jobs/job-gs-1020-shoot', {
    token: tuan,
    body: { status: 'Hoàn thành' },
  });
  assert.equal(forward.status, 200);
  assert.equal(forward.body.status, 'Hoàn thành');
});
