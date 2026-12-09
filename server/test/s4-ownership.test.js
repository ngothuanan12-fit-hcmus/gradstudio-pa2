// S4 — Ownership and role checks on 04-schedule, 05-bookings, 06-payments, 07-reminders, and 08-jobs.
// No token -> 401; wrong role or unassigned staff -> 403; another customer's item -> 404; lists scoped to caller.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

// Minimal valid 1x1 PNG bytes so upload checks (S5) accept legitimate previews in S4 tests.
const MINI_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

let server;
before(async () => {
  server = await startServer();
});
after(async () => {
  await server.close();
});

function pngForm(filename = 'preview.png') {
  const form = new FormData();
  form.set('file', new Blob([MINI_PNG], { type: 'image/png' }), filename);
  return form;
}

test('S4 unauthenticated 401 and role-based 403 across 04-08 endpoints, paired with valid role calls', async () => {
  const thao = await login(server, 'thao');
  const linh = await login(server, 'linh');
  const mai = await login(server, 'mai');
  const tuan = await login(server, 'tuan');
  const superadmin = await login(server, 'superadmin');

  // 401 without token across 04-08
  for (const [method, path, body] of [
    ['GET', '/api/staff'],
    ['GET', '/api/rooms'],
    ['GET', '/api/schedule?date=2026-10-24'],
    [
      'POST',
      '/api/schedule/check',
      { date: '2026-10-24', shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' } },
    ],
    ['GET', '/api/bookings'],
    ['GET', '/api/bookings/GS-1022'],
    [
      'POST',
      '/api/bookings',
      { conversationId: 'c-uyen', serviceId: 'ky-yeu', packageId: 'ky-yeu-lop', people: 25, editStaffId: 'u-tuan' },
    ],
    ['PATCH', '/api/bookings/GS-1022', { sessionType: 'Test' }],
    ['POST', '/api/bookings/GS-1022/cancel', {}],
    ['PUT', '/api/bookings/GS-1022/file-link', { fileLink: 'https://drive.gradstudio.test/x' }],
    ['GET', '/api/payments'],
    ['POST', '/api/payments', { bookingId: 'GS-1022', kind: 'remainder' }],
    ['GET', '/api/payments/pay-gs-1022-deposit'],
    ['POST', '/api/payments/pay-gs-1022-deposit/result', { result: 'success' }],
    ['GET', '/api/reminders'],
    ['GET', '/api/jobs'],
    ['PATCH', '/api/jobs/job-gs-1022-edit', { status: 'Đang làm' }],
    ['GET', '/api/previews/prv-gs-1022-1'],
  ]) {
    const res = await api(server, method, path, body ? { body } : {});
    assertError(res, 401, 'UNAUTHENTICATED');
  }
  const unauthUpload = await api(server, 'POST', '/api/bookings/GS-1022/previews', { raw: pngForm() });
  assertError(unauthUpload, 401, 'UNAUTHENTICATED');

  // Customer (linh) cannot call Admin or Staff endpoints (403); Admin (thao) / Staff (tuan) succeed.
  assertError(await api(server, 'GET', '/api/staff', { token: linh }), 403, 'FORBIDDEN');
  assert.equal((await api(server, 'GET', '/api/staff', { token: thao })).status, 200);

  assertError(await api(server, 'GET', '/api/rooms', { token: mai }), 403, 'FORBIDDEN');
  assert.equal((await api(server, 'GET', '/api/rooms', { token: thao })).status, 200);

  assertError(await api(server, 'GET', '/api/schedule?date=2026-10-24', { token: linh }), 403, 'FORBIDDEN');
  assert.equal((await api(server, 'GET', '/api/schedule?date=2026-10-24', { token: thao })).status, 200);

  assertError(
    await api(server, 'POST', '/api/schedule/check', {
      token: linh,
      body: {
        date: '2026-10-24',
        makeup: null,
        shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
      },
    }),
    403,
    'FORBIDDEN',
  );
  assert.equal(
    (
      await api(server, 'POST', '/api/schedule/check', {
        token: thao,
        body: {
          date: '2026-10-24',
          makeup: null,
          shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
        },
      })
    ).status,
    200,
  );

  assertError(
    await api(server, 'POST', '/api/bookings', {
      token: linh,
      body: {
        conversationId: 'c-uyen',
        serviceId: 'ky-yeu',
        packageId: 'ky-yeu-lop',
        people: 25,
        editStaffId: 'u-tuan',
      },
    }),
    403,
    'FORBIDDEN',
  );
  assertError(
    await api(server, 'PATCH', '/api/bookings/GS-1020', { token: linh, body: { sessionType: 'Hack' } }),
    403,
    'FORBIDDEN',
  );
  assert.equal(
    (await api(server, 'PATCH', '/api/bookings/GS-1020', { token: thao, body: { sessionType: 'Tốt nghiệp' } })).status,
    200,
  );
  assertError(await api(server, 'POST', '/api/bookings/GS-1020/cancel', { token: linh, body: {} }), 403, 'FORBIDDEN');
  assertError(
    await api(server, 'PUT', '/api/bookings/GS-1022/file-link', {
      token: linh,
      body: { fileLink: 'https://drive.gradstudio.test/hack' },
    }),
    403,
    'FORBIDDEN',
  );

  // Staff / Superadmin cannot list bookings, payments, or reminders; Admin cannot initiate customer payment.
  assertError(await api(server, 'GET', '/api/bookings', { token: mai }), 403, 'FORBIDDEN');
  assertError(await api(server, 'GET', '/api/bookings', { token: superadmin }), 403, 'FORBIDDEN');
  assertError(await api(server, 'GET', '/api/payments', { token: mai }), 403, 'FORBIDDEN');
  assertError(
    await api(server, 'POST', '/api/payments', { token: thao, body: { bookingId: 'GS-1022', kind: 'remainder' } }),
    403,
    'FORBIDDEN',
  );
  assertError(await api(server, 'GET', '/api/reminders', { token: mai }), 403, 'FORBIDDEN');
  assertError(await api(server, 'GET', '/api/reminders', { token: superadmin }), 403, 'FORBIDDEN');

  // Customer / Superadmin cannot call staff job or upload endpoints.
  assertError(await api(server, 'GET', '/api/jobs', { token: linh }), 403, 'FORBIDDEN');
  assertError(await api(server, 'GET', '/api/jobs', { token: superadmin }), 403, 'FORBIDDEN');
  assert.equal((await api(server, 'GET', '/api/jobs', { token: tuan })).status, 200);
  assertError(
    await api(server, 'PATCH', '/api/jobs/job-gs-1020-shoot', { token: linh, body: { status: 'Đang làm' } }),
    403,
    'FORBIDDEN',
  );
  assertError(
    await api(server, 'POST', '/api/bookings/GS-1020/previews', { token: linh, raw: pngForm() }),
    403,
    'FORBIDDEN',
  );
  assertError(await api(server, 'GET', '/api/previews/prv-gs-1022-1', { token: superadmin }), 403, 'FORBIDDEN');
});

test('S4 customer2 cannot read, pay, view reminders or previews of Linh booking; staff3 cannot touch GS-1024', async () => {
  const thao = await login(server, 'thao');
  const linh = await login(server, 'linh');
  const customer2 = await login(server, 'customer2');
  const tuan = await login(server, 'tuan');
  const staff3 = await login(server, 'staff3');

  // Create GS-1024 for Linh with Mai (makeup), Tuấn (shoot & edit) — staff3 is NOT assigned.
  const conv = await api(server, 'POST', '/api/conversations', {
    token: linh,
    body: {
      text: 'Đặt lịch 24/10 chiều',
      request: {
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        date: '2026-10-24',
        time: '13:00',
        people: 1,
        extras: [{ extraId: 'makeup' }],
      },
    },
  });
  assert.equal(conv.status, 201);
  const prop = await api(server, 'POST', `/api/conversations/${conv.body.id}/proposals`, {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(prop.status, 201);
  const proposalId = prop.body.messages.at(-1).proposal.id;
  await api(server, 'POST', `/api/conversations/${conv.body.id}/proposals/${proposalId}/answer`, {
    token: linh,
    body: { answer: 'agree' },
  });

  const gs1024 = await api(server, 'POST', '/api/bookings', {
    token: thao,
    body: {
      conversationId: conv.body.id,
      serviceId: 'tot-nghiep',
      packageId: 'tot-nghiep-premium',
      people: 1,
      makeupStaffId: 'u-mai',
      shootStaffId: 'u-tuan',
      editStaffId: 'u-tuan',
      extras: [{ extraId: 'makeup' }],
    },
  });
  assert.equal(gs1024.status, 201);
  const bookingId = gs1024.body.id;

  // Start deposit payment as Linh; customer2 cannot read or finish it.
  const payStart = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId, kind: 'deposit' },
  });
  assert.equal(payStart.status, 201);
  const payId = payStart.body.id;

  assertError(await api(server, 'GET', `/api/bookings/${bookingId}`, { token: customer2 }), 404, 'NOT_FOUND');
  assert.equal((await api(server, 'GET', `/api/bookings/${bookingId}`, { token: linh })).status, 200);

  assertError(
    await api(server, 'POST', '/api/payments', { token: customer2, body: { bookingId, kind: 'deposit' } }),
    404,
    'NOT_FOUND',
  );
  assertError(await api(server, 'GET', `/api/payments/${payId}`, { token: customer2 }), 404, 'NOT_FOUND');
  assertError(
    await api(server, 'POST', `/api/payments/${payId}/result`, { token: customer2, body: { result: 'success' } }),
    404,
    'NOT_FOUND',
  );
  assertError(await api(server, 'GET', `/api/payments?bookingId=${bookingId}`, { token: customer2 }), 404, 'NOT_FOUND');

  // Linh finishes her deposit -> Đã đặt lịch, reminder & jobs created, Tuấn uploads preview.
  const payOk = await api(server, 'POST', `/api/payments/${payId}/result`, {
    token: linh,
    body: { result: 'success' },
  });
  assert.equal(payOk.status, 200);
  assert.equal(payOk.body.booking.status, 'Đã đặt lịch');

  const uploaded = await api(server, 'POST', `/api/bookings/${bookingId}/previews`, {
    token: tuan,
    raw: pngForm('gs-1024-s4.png'),
  });
  assert.equal(uploaded.status, 201);
  const prvId = uploaded.body.id;

  // Customer list scoping & cross-customer 404 checks.
  const cust2Bookings = await api(server, 'GET', '/api/bookings', { token: customer2 });
  assert.equal(cust2Bookings.status, 200);
  assert.ok(!cust2Bookings.body.some((b) => b.id === bookingId));

  const cust2Payments = await api(server, 'GET', '/api/payments', { token: customer2 });
  assert.equal(cust2Payments.status, 200);
  assert.ok(!cust2Payments.body.some((p) => p.bookingId === bookingId));

  const cust2Rems = await api(server, 'GET', '/api/reminders', { token: customer2 });
  assert.equal(cust2Rems.status, 200);
  assert.ok(!cust2Rems.body.some((r) => r.bookingId === bookingId));

  assertError(
    await api(server, 'GET', `/api/reminders?bookingId=${bookingId}`, { token: customer2 }),
    404,
    'NOT_FOUND',
  );
  assert.equal((await api(server, 'GET', `/api/reminders?bookingId=${bookingId}`, { token: linh })).status, 200);

  assertError(await api(server, 'GET', `/api/previews/${prvId}`, { token: customer2 }), 404, 'NOT_FOUND');
  assert.equal((await api(server, 'GET', `/api/previews/${prvId}`, { token: linh })).status, 200);

  // staff3 job list & GS-1024 restrictions (403), paired with Tuấn's valid actions.
  const staff3Jobs = await api(server, 'GET', '/api/jobs', { token: staff3 });
  assert.equal(staff3Jobs.status, 200);
  assert.ok(staff3Jobs.body.length >= 1);
  assert.ok(staff3Jobs.body.every((j) => j.staffId === 'u-staff3'));
  assert.ok(!staff3Jobs.body.some((j) => j.bookingId === bookingId));

  const tuanJobs = await api(server, 'GET', '/api/jobs', { token: tuan });
  assert.equal(tuanJobs.status, 200);
  const shootJob = tuanJobs.body.find((j) => j.bookingId === bookingId && j.role === 'shoot');
  assert.ok(shootJob);

  assertError(
    await api(server, 'PATCH', `/api/jobs/${shootJob.id}`, { token: staff3, body: { status: 'Đang làm' } }),
    403,
    'FORBIDDEN',
  );
  assert.equal(
    (await api(server, 'PATCH', `/api/jobs/${shootJob.id}`, { token: tuan, body: { status: 'Đang làm' } })).status,
    200,
  );

  assertError(
    await api(server, 'POST', `/api/bookings/${bookingId}/previews`, { token: staff3, raw: pngForm() }),
    403,
    'FORBIDDEN',
  );
  assertError(await api(server, 'GET', `/api/previews/${prvId}`, { token: staff3 }), 403, 'FORBIDDEN');
  assert.equal((await api(server, 'GET', `/api/previews/${prvId}`, { token: tuan })).status, 200);
  assert.equal((await api(server, 'GET', `/api/previews/${prvId}`, { token: thao })).status, 200);
});
