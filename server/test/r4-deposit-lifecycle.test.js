// R4 — Deposit re-checks people and rooms, transitions to Đã đặt lịch, creates jobs & reminder,
// handles concurrent second deposit, failed retries, and 15-minute payment expiry (06-payments.md, 07-reminders.md, 08-jobs.md).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

let server;
before(async () => {
  server = await startServer();
});
after(async () => {
  await server.close();
});

async function makeAgreedBooking(srv, customerToken, thaoToken, { date, makeup, shoot, editStaffId = 'u-tuan' }) {
  const conv = await api(srv, 'POST', '/api/conversations', {
    token: customerToken,
    body: {
      text: `Đặt lịch ${date}`,
      request: {
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        date,
        time: shoot.from,
        people: 1,
        extras: makeup ? [{ extraId: 'makeup' }] : [],
      },
    },
  });
  assert.equal(conv.status, 201);
  const prop = await api(srv, 'POST', `/api/conversations/${conv.body.id}/proposals`, {
    token: thaoToken,
    body: { date, makeup, shoot },
  });
  assert.equal(prop.status, 201);
  const proposalId = prop.body.messages.at(-1).proposal.id;
  const ans = await api(srv, 'POST', `/api/conversations/${conv.body.id}/proposals/${proposalId}/answer`, {
    token: customerToken,
    body: { answer: 'agree' },
  });
  assert.equal(ans.status, 200);

  const created = await api(srv, 'POST', '/api/bookings', {
    token: thaoToken,
    body: {
      conversationId: conv.body.id,
      serviceId: 'tot-nghiep',
      packageId: 'tot-nghiep-premium',
      people: 1,
      makeupStaffId: makeup ? makeup.staffId : null,
      shootStaffId: shoot.staffId,
      editStaffId,
      extras: makeup ? [{ extraId: 'makeup' }] : [],
    },
  });
  assert.equal(created.status, 201);
  return created.body;
}

test('R4 failed deposit keeps Chờ cọc 30%, creates no slot/jobs/reminder, and allows retry', async () => {
  const thao = await login(server, 'thao');
  const linh = await login(server, 'linh');

  const booking = await makeAgreedBooking(server, linh, thao, {
    date: '2026-10-24',
    makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
    shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
  });

  const badKind = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: booking.id, kind: 'full' },
  });
  assertError(badKind, 400, 'VALIDATION_ERROR');
  assert.ok(badKind.body.error.fields?.kind);

  const remBeforeDeposit = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: booking.id, kind: 'remainder' },
  });
  assertError(remBeforeDeposit, 409, 'CONFLICT');

  const pay1 = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: booking.id, kind: 'deposit' },
  });
  assert.equal(pay1.status, 201);
  assert.equal(pay1.body.amount, 540000);
  assert.equal(pay1.body.status, 'pending');

  const badResult = await api(server, 'POST', `/api/payments/${pay1.body.id}/result`, {
    token: linh,
    body: { result: 'done' },
  });
  assertError(badResult, 400, 'VALIDATION_ERROR');
  assert.ok(badResult.body.error.fields?.result);

  const failed = await api(server, 'POST', `/api/payments/${pay1.body.id}/result`, {
    token: linh,
    body: { result: 'fail' },
  });
  assert.equal(failed.status, 200);
  assert.equal(failed.body.payment.status, 'failed');
  assert.equal(failed.body.payment.message, 'Thanh toán không thành công, booking vẫn chờ cọc.');
  assert.equal(failed.body.booking.status, 'Chờ cọc 30%');
  assert.equal(failed.body.booking.payment.depositStatus, 'unpaid');

  // Re-applying a result to a finished payment returns 409.
  const replay = await api(server, 'POST', `/api/payments/${pay1.body.id}/result`, {
    token: linh,
    body: { result: 'success' },
  });
  assertError(replay, 409, 'CONFLICT');

  // Slot is still free, and no jobs or reminders were created.
  const sched = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(sched.status, 200);
  assert.equal(sched.body.available, true);

  const jobs = await api(server, 'GET', `/api/jobs?bookingId=${booking.id}`, { token: thao });
  assert.equal(jobs.status, 200);
  assert.deepEqual(jobs.body, []);

  const rems = await api(server, 'GET', `/api/reminders?bookingId=${booking.id}`, { token: linh });
  assert.equal(rems.status, 200);
  assert.deepEqual(rems.body, []);

  // Retry succeeds and transitions the booking to Đã đặt lịch.
  const pay2 = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: booking.id, kind: 'deposit' },
  });
  assert.equal(pay2.status, 201);
  const ok = await api(server, 'POST', `/api/payments/${pay2.body.id}/result`, {
    token: linh,
    body: { result: 'success' },
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.payment.status, 'succeeded');
  assert.equal(ok.body.booking.status, 'Đã đặt lịch');
  assert.equal(ok.body.booking.payment.depositStatus, 'paid');

  // Duplicate deposit after paid returns 409.
  const afterPaid = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: booking.id, kind: 'deposit' },
  });
  assertError(afterPaid, 409, 'CONFLICT');

  // Jobs (makeup, shoot, edit) and 24h reminder are created.
  const jobsAfter = await api(server, 'GET', `/api/jobs?bookingId=${booking.id}`, { token: thao });
  assert.equal(jobsAfter.status, 200);
  assert.deepEqual(jobsAfter.body.map((j) => j.role).sort(), ['edit', 'makeup', 'shoot']);
  const editJob = jobsAfter.body.find((j) => j.role === 'edit');
  assert.equal(editJob.from, '16:00');
  assert.equal(editJob.to, '18:00');
  assert.equal(editJob.status, 'Chưa bắt đầu');

  const remsAfter = await api(server, 'GET', `/api/reminders?bookingId=${booking.id}`, { token: linh });
  assert.equal(remsAfter.status, 200);
  assert.equal(remsAfter.body.length, 1);
  assert.equal(remsAfter.body[0].hoursBefore, 24);
  assert.equal(remsAfter.body[0].dueAt, '2026-10-23T13:00:00+07:00');

  const missingFilter = await api(server, 'GET', '/api/payments?bookingId=GS-9999', { token: thao });
  assertError(missingFilter, 404, 'NOT_FOUND');
});

test('R4 deposit without makeup omits makeup job, uses Superadmin reminderHoursBefore, and skips checkHours', async () => {
  const thao = await login(server, 'thao');
  const linh = await login(server, 'linh');
  const superadmin = await login(server, 'superadmin');

  const booking = await makeAgreedBooking(server, linh, thao, {
    date: '2026-10-26',
    makeup: null,
    shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    editStaffId: 'u-staff3',
  });

  // Update reminderHoursBefore to 48 and narrow Monday hours so 14:00-16:00 falls outside; deposit must still work.
  const setRes = await api(server, 'PUT', '/api/settings', {
    token: superadmin,
    body: {
      openingHours: {
        mon: { open: '08:00', close: '12:00' },
        tue: { open: '08:00', close: '18:00' },
        wed: { open: '08:00', close: '18:00' },
        thu: { open: '08:00', close: '18:00' },
        fri: { open: '08:00', close: '18:00' },
        sat: { open: '08:00', close: '18:00' },
        sun: { open: '08:00', close: '18:00' },
      },
      exceptions: [],
      reminderHoursBefore: 48,
    },
  });
  assert.equal(setRes.status, 200);

  const pay = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: booking.id, kind: 'deposit' },
  });
  assert.equal(pay.status, 201);
  const done = await api(server, 'POST', `/api/payments/${pay.body.id}/result`, {
    token: linh,
    body: { result: 'success' },
  });
  assert.equal(done.status, 200);
  assert.equal(done.body.booking.status, 'Đã đặt lịch');

  const jobs = await api(server, 'GET', `/api/jobs?bookingId=${booking.id}`, { token: thao });
  assert.equal(jobs.status, 200);
  assert.deepEqual(jobs.body.map((j) => j.role).sort(), ['edit', 'shoot']);

  const rems = await api(server, 'GET', `/api/reminders?bookingId=${booking.id}`, { token: linh });
  assert.equal(rems.status, 200);
  assert.equal(rems.body.length, 1);
  assert.equal(rems.body[0].hoursBefore, 48);
  assert.equal(rems.body[0].dueAt, '2026-10-24T14:00:00+07:00');
});

test('R4 concurrent second deposit on already-taken slot keeps Chờ cọc 30% with reason and records payment succeeded', async () => {
  const thao = await login(server, 'thao');
  const linh = await login(server, 'linh');
  const customer2 = await login(server, 'customer2');

  const slot = { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' };
  const bookingA = await makeAgreedBooking(server, linh, thao, {
    date: '2026-10-28',
    makeup: null,
    shoot: slot,
  });
  const bookingB = await makeAgreedBooking(server, customer2, thao, {
    date: '2026-10-28',
    makeup: null,
    shoot: slot,
  });

  const payA = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: bookingA.id, kind: 'deposit' },
  });
  assert.equal(payA.status, 201);
  const payB = await api(server, 'POST', '/api/payments', {
    token: customer2,
    body: { bookingId: bookingB.id, kind: 'deposit' },
  });
  assert.equal(payB.status, 201);

  const resA = await api(server, 'POST', `/api/payments/${payA.body.id}/result`, {
    token: linh,
    body: { result: 'success' },
  });
  assert.equal(resA.status, 200);
  assert.equal(resA.body.booking.status, 'Đã đặt lịch');

  const resB = await api(server, 'POST', `/api/payments/${payB.body.id}/result`, {
    token: customer2,
    body: { result: 'success' },
  });
  assert.equal(resB.status, 200);
  assert.equal(resB.body.payment.status, 'succeeded');
  assert.equal(typeof resB.body.payment.message, 'string');
  assert.ok(resB.body.payment.message.length > 0);
  assert.equal(resB.body.booking.status, 'Chờ cọc 30%');
  assert.equal(resB.body.booking.payment.depositStatus, 'paid');

  const jobsB = await api(server, 'GET', `/api/jobs?bookingId=${bookingB.id}`, { token: thao });
  assert.equal(jobsB.status, 200);
  assert.deepEqual(jobsB.body, []);

  const remsB = await api(server, 'GET', `/api/reminders?bookingId=${bookingB.id}`, { token: customer2 });
  assert.equal(remsB.status, 200);
  assert.deepEqual(remsB.body, []);
});

test('R4 15-minute payment expiry locks cancel/reschedule while active and auto-fails after APP_NOW passes expiresAt', async () => {
  const prevNow = process.env.APP_NOW;
  let srv1;
  let srv2;
  try {
    process.env.APP_NOW = '2026-10-23T14:00:00+07:00';
    srv1 = await startServer();

    const thao = await login(srv1, 'thao');
    const linh = await login(srv1, 'linh');
    const booking = await makeAgreedBooking(srv1, linh, thao, {
      date: '2026-10-29',
      makeup: null,
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    });

    const pay = await api(srv1, 'POST', '/api/payments', {
      token: linh,
      body: { bookingId: booking.id, kind: 'deposit' },
    });
    assert.equal(pay.status, 201);
    assert.equal(Date.parse(pay.body.expiresAt) - Date.parse(pay.body.createdAt), 15 * 60 * 1000);
    const hhmm = pay.body.expiresAt.slice(11, 16);

    const dup = await api(srv1, 'POST', '/api/payments', {
      token: linh,
      body: { bookingId: booking.id, kind: 'deposit' },
    });
    assertError(dup, 409, 'CONFLICT');
    assert.ok(dup.body.error.message.includes(hhmm));

    const cancelBlocked = await api(srv1, 'POST', `/api/bookings/${booking.id}/cancel`, {
      token: thao,
      body: {},
    });
    assertError(cancelBlocked, 409, 'CONFLICT');
    assert.ok(cancelBlocked.body.error.message.includes(hhmm));

    const patchBlocked = await api(srv1, 'PATCH', `/api/bookings/${booking.id}`, {
      token: thao,
      body: { date: '2026-10-30' },
    });
    assertError(patchBlocked, 409, 'CONFLICT');
    assert.ok(patchBlocked.body.error.message.includes(hhmm));

    await srv1.close();
    srv1 = null;

    // Advance APP_NOW past 15-minute expiry and restart without re-seeding.
    process.env.APP_NOW = '2026-10-23T14:16:00+07:00';
    srv2 = await startServer({ fresh: false });
    const thao2 = await login(srv2, 'thao');
    const linh2 = await login(srv2, 'linh');

    const lateResult = await api(srv2, 'POST', `/api/payments/${pay.body.id}/result`, {
      token: linh2,
      body: { result: 'success' },
    });
    assertError(lateResult, 409, 'CONFLICT');

    const fetched = await api(srv2, 'GET', `/api/payments/${pay.body.id}`, { token: linh2 });
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.status, 'failed');

    const cancelAfter = await api(srv2, 'POST', `/api/bookings/${booking.id}/cancel`, {
      token: thao2,
      body: {},
    });
    assert.equal(cancelAfter.status, 200);
    assert.equal(cancelAfter.body.status, 'Đã hủy');
  } finally {
    if (srv1) await srv1.close();
    if (srv2) await srv2.close();
    if (prevNow === undefined) delete process.env.APP_NOW;
    else process.env.APP_NOW = prevNow;
  }
});
