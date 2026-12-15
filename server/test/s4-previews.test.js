// S4 (PA#4): authentication, role, assignment, and customer ownership on POST /api/bookings/:id/previews and GET /api/previews/:id.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00,
  0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde, 0x00, 0x00, 0x00, 0x00, 0x49,
  0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

let server;
let linh;
let customer2;
let thao;
let mai;
let tuan;
let staff3;
let superadmin;

before(async () => {
  server = await startServer();
  linh = await login(server, 'linh');
  customer2 = await login(server, 'customer2');
  thao = await login(server, 'thao');
  mai = await login(server, 'mai');
  tuan = await login(server, 'tuan');
  staff3 = await login(server, 'staff3');
  superadmin = await login(server, 'superadmin');
});

after(async () => {
  await server.close();
});

function listUploads() {
  if (!fs.existsSync(server.config.uploadDir)) return [];
  return fs.readdirSync(server.config.uploadDir).sort();
}

async function uploadPng(bookingId, token) {
  const form = new FormData();
  form.append('file', new Blob([PNG_BYTES], { type: 'image/png' }), 'auth-check.png');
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
  return { status: res.status, body, text };
}

test('S4-03 POST /api/bookings/:id/previews allows only assigned staff or admin (401/403) with zero orphan files and positive controls (201)', async () => {
  const beforeFiles = listUploads();
  const beforeCount = Number((await server.pool.query('SELECT count(*) FROM previews')).rows[0].count);
  const createdIds = [];

  try {
    assertError(await uploadPng('GS-1023', null), 401, 'UNAUTHENTICATED');
    assertError(await uploadPng('GS-1023', 'not-a-valid-jwt'), 401, 'UNAUTHENTICATED');

    // customer, superadmin, and unassigned staff (tuan has no job on GS-1023) -> 403.
    for (const token of [linh, superadmin, tuan]) {
      assertError(await uploadPng('GS-1023', token), 403, 'FORBIDDEN');
    }

    assert.equal(Number((await server.pool.query('SELECT count(*) FROM previews')).rows[0].count), beforeCount);
    assert.deepEqual(listUploads(), beforeFiles);

    // Positive controls: assigned staff (mai) and admin (thao) succeed.
    for (const token of [mai, thao]) {
      const ok = await uploadPng('GS-1023', token);
      assert.equal(ok.status, 201, ok.text);
      createdIds.push(ok.body.id);
    }
  } finally {
    if (createdIds.length) {
      const { rows } = await server.pool.query('SELECT stored_name FROM previews WHERE id = ANY($1::text[])', [
        createdIds,
      ]);
      await server.pool.query('DELETE FROM previews WHERE id = ANY($1::text[])', [createdIds]);
      for (const row of rows) {
        const full = path.join(server.config.uploadDir, row.stored_name);
        if (fs.existsSync(full)) fs.unlinkSync(full);
      }
    }
  }
});

test('S4-04 GET /api/previews/:id enforces auth, role, assignment (403), and customer ownership (404) with positive controls (200)', async () => {
  // Seeded prv-gs-1020-1 belongs to GS-1020: customer=u-customer2, assigned staff=u-mai & u-tuan (NOT u-staff3).
  const previewId = 'prv-gs-1020-1';

  assertError(await api(server, 'GET', `/api/previews/${previewId}`), 401, 'UNAUTHENTICATED');
  assertError(
    await api(server, 'GET', `/api/previews/${previewId}`, { token: 'not-a-valid-jwt' }),
    401,
    'UNAUTHENTICATED',
  );

  assertError(await api(server, 'GET', `/api/previews/${previewId}`, { token: superadmin }), 403, 'FORBIDDEN');
  assertError(await api(server, 'GET', `/api/previews/${previewId}`, { token: staff3 }), 403, 'FORBIDDEN');

  // Another customer (linh) and unknown id -> 404.
  assertError(await api(server, 'GET', `/api/previews/${previewId}`, { token: linh }), 404, 'NOT_FOUND');
  assertError(await api(server, 'GET', '/api/previews/prv-999', { token: thao }), 404, 'NOT_FOUND');

  // Positive controls: booking owner (customer2), assigned staff (mai), and admin (thao) receive exact bytes.
  const { stored_name: storedName } = (
    await server.pool.query('SELECT stored_name FROM previews WHERE id = $1', [previewId])
  ).rows[0];
  const expectedBytes = fs.readFileSync(path.join(server.config.uploadDir, storedName));
  for (const token of [customer2, mai, thao]) {
    const res = await fetch(`${server.baseUrl}/api/previews/${previewId}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('content-type')?.startsWith('image/webp'), res.headers.get('content-type'));
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    const actualBytes = Buffer.from(await res.arrayBuffer());
    assert.equal(Buffer.compare(actualBytes, expectedBytes), 0);
  }
});
