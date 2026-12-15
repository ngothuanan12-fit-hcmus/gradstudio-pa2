// S1 (PA#4): input validation and SQLi safety on GET /api/jobs and PATCH /api/jobs/:id (docs/api/08-jobs.md).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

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

test('S1-01a GET /api/jobs validates status query (400), handles repeated/SQLi bookingId safely (200 []) without DB damage', async () => {
  const beforeCount = Number((await server.pool.query('SELECT count(*) FROM jobs')).rows[0].count);

  for (const query of [
    'status=Xong',
    'status=',
    `status=${encodeURIComponent('Đang làm')}&status=${encodeURIComponent('Hoàn thành')}`,
    `status=${encodeURIComponent("' OR '1'='1")}`,
  ]) {
    const res = await api(server, 'GET', `/api/jobs?${query}`, { token: mai });
    assertError(res, 400, 'VALIDATION_ERROR');
    assert.equal(typeof res.body.error.fields?.status, 'string');
    assert.ok(res.body.error.fields.status.length > 0);
  }

  // Q5: repeated bookingId (Express 5 array) returns 200 [], never 500, and never leaks other staff's jobs.
  const repeated = await api(server, 'GET', '/api/jobs?bookingId=GS-1022&bookingId=GS-1023', { token: mai });
  assert.equal(repeated.status, 200, repeated.text);
  assert.deepEqual(repeated.body, []);

  // SQLi in bookingId is parameterized: returns 200 [] and leaves the jobs table intact.
  for (const payload of ["' OR '1'='1", "GS-1022'; DROP TABLE jobs; --"]) {
    const res = await api(server, 'GET', `/api/jobs?bookingId=${encodeURIComponent(payload)}`, { token: mai });
    assert.equal(res.status, 200, res.text);
    assert.deepEqual(res.body, []);
  }

  const afterCount = Number((await server.pool.query('SELECT count(*) FROM jobs')).rows[0].count);
  assert.equal(afterCount, beforeCount);
});

test('S1-01b PATCH /api/jobs/:id rejects invalid status, malformed/non-object JSON (400), and SQLi id (404)', async () => {
  for (const body of [{ status: 'Xong' }, {}, { status: 123 }, { status: null }, { status: ['Đang làm'] }]) {
    const res = await api(server, 'PATCH', '/api/jobs/job-gs-1023-makeup', { token: mai, body });
    assertError(res, 400, 'VALIDATION_ERROR');
    assert.equal(typeof res.body.error.fields?.status, 'string');
    assert.ok(res.body.error.fields.status.length > 0);
  }

  const badJson = await api(server, 'PATCH', '/api/jobs/job-gs-1023-makeup', {
    token: mai,
    raw: '{bad',
    headers: { 'content-type': 'application/json' },
  });
  assertError(badJson, 400, 'VALIDATION_ERROR');

  for (const raw of ['null', '[]']) {
    const res = await api(server, 'PATCH', '/api/jobs/job-gs-1023-makeup', {
      token: mai,
      raw,
      headers: { 'content-type': 'application/json' },
    });
    assertError(res, 400, 'VALIDATION_ERROR');
  }

  const sqli = await api(server, 'PATCH', `/api/jobs/${encodeURIComponent("job-gs-1023-makeup' OR '1'='1")}`, {
    token: thao,
    body: { status: 'Đang làm' },
  });
  assertError(sqli, 404, 'NOT_FOUND');

  // Seeded job status must remain untouched.
  const dbRow = (await server.pool.query('SELECT status FROM jobs WHERE id = $1', ['job-gs-1023-makeup'])).rows[0];
  assert.equal(dbRow.status, 'Chưa bắt đầu');
});
