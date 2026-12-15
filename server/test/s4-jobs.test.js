// S4 (PA#4): authentication, role, and job-assignment authorization on GET /api/jobs and PATCH /api/jobs/:id (docs/api/08-jobs.md).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

let server;
let linh;
let thao;
let mai;
let tuan;
let staff3;
let superadmin;

before(async () => {
  server = await startServer();
  linh = await login(server, 'linh');
  thao = await login(server, 'thao');
  mai = await login(server, 'mai');
  tuan = await login(server, 'tuan');
  staff3 = await login(server, 'staff3');
  superadmin = await login(server, 'superadmin');
});

after(async () => {
  await server.close();
});

test('S4-01 GET /api/jobs requires staff or admin (401/403) with positive controls (200)', async () => {
  const noToken = await api(server, 'GET', '/api/jobs');
  assertError(noToken, 401, 'UNAUTHENTICATED');

  const forged = await api(server, 'GET', '/api/jobs', { token: 'not-a-valid-jwt' });
  assertError(forged, 401, 'UNAUTHENTICATED');

  for (const token of [linh, superadmin]) {
    const res = await api(server, 'GET', '/api/jobs', { token });
    assertError(res, 403, 'FORBIDDEN');
  }

  for (const token of [mai, thao]) {
    const ok = await api(server, 'GET', '/api/jobs', { token });
    assert.equal(ok.status, 200, ok.text);
    assert.ok(Array.isArray(ok.body));
  }
});

test('S4-02 PATCH /api/jobs/:id allows only assigned staff or admin (401/403 before validation) with positive controls (200)', async () => {
  try {
    const noToken = await api(server, 'PATCH', '/api/jobs/job-gs-1023-makeup', { body: { status: 'Đang làm' } });
    assertError(noToken, 401, 'UNAUTHENTICATED');

    const forged = await api(server, 'PATCH', '/api/jobs/job-gs-1023-makeup', {
      token: 'not-a-valid-jwt',
      body: { status: 'Đang làm' },
    });
    assertError(forged, 401, 'UNAUTHENTICATED');

    // Wrong roles (customer, superadmin) -> 403.
    for (const token of [linh, superadmin]) {
      const res = await api(server, 'PATCH', '/api/jobs/job-gs-1023-makeup', {
        token,
        body: { status: 'Đang làm' },
      });
      assertError(res, 403, 'FORBIDDEN');
    }

    // Unassigned staff with valid status -> 403.
    const unassigned = await api(server, 'PATCH', '/api/jobs/job-gs-1023-makeup', {
      token: staff3,
      body: { status: 'Hoàn thành' },
    });
    assertError(unassigned, 403, 'FORBIDDEN');

    // Unassigned staff with invalid status -> still 403, not 400 (docs/api/08-jobs.md lines 210-222).
    const unassignedBadBody = await api(server, 'PATCH', '/api/jobs/job-gs-1023-makeup', {
      token: tuan,
      body: { status: 'Xong' },
    });
    assertError(unassignedBadBody, 403, 'FORBIDDEN');

    // Another staff member who IS assigned to the same booking (tuan has GS-1022 shoot) still cannot PATCH mai's unlocked makeup job -> 403.
    const sameBookingOtherStaff = await api(server, 'PATCH', '/api/jobs/job-gs-1022-makeup', {
      token: tuan,
      body: { status: 'Đang làm' },
    });
    assertError(sameBookingOtherStaff, 403, 'FORBIDDEN');
    assert.equal(
      (await server.pool.query('SELECT status FROM jobs WHERE id = $1', ['job-gs-1022-makeup'])).rows[0].status,
      'Hoàn thành',
    );

    // DB unchanged after all rejections.
    assert.equal(
      (await server.pool.query('SELECT status FROM jobs WHERE id = $1', ['job-gs-1023-makeup'])).rows[0].status,
      'Chưa bắt đầu',
    );

    // Positive controls: assigned staff (mai) and admin (thao) succeed.
    const byAssigned = await api(server, 'PATCH', '/api/jobs/job-gs-1023-makeup', {
      token: mai,
      body: { status: 'Đang làm' },
    });
    assert.equal(byAssigned.status, 200, byAssigned.text);

    const byAdmin = await api(server, 'PATCH', '/api/jobs/job-gs-1023-makeup', {
      token: thao,
      body: { status: 'Chưa bắt đầu' },
    });
    assert.equal(byAdmin.status, 200, byAdmin.text);
  } finally {
    await server.pool.query(`UPDATE jobs SET status = 'Chưa bắt đầu' WHERE id = 'job-gs-1023-makeup'`);
  }
});
