// R4 — Deposit checkout guards, pre-checkout clash check, and 15-minute payment expiry via APP_NOW (06-payments.md).
// Post-gateway signed confirmation assertions await the VNPay R8 contract update in docs/api/06-payments.md.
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
  assert.ok(conv.status === 200 || conv.status === 201, `expected 200 or 201, got ${conv.status}`);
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

test('R4 deposit initiation validates kind, refuses remainder before deposit, refuses paid deposit, and leaves slot/jobs/reminder uncreated while pending', async () => {
  const thao = await login(server, 'thao');
  const linh = await login(server, 'linh');
  const customer2 = await login(server, 'customer2');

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

  const alreadyDeposited = await api(server, 'POST', '/api/payments', {
    token: customer2,
    body: { bookingId: 'GS-1022', kind: 'deposit' },
  });
  assertError(alreadyDeposited, 409, 'CONFLICT');

  const pay1 = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: booking.id, kind: 'deposit' },
  });
  assert.equal(pay1.status, 201);
  assert.equal(pay1.body.amount, 540000);
  assert.equal(pay1.body.status, 'pending');

  // Pending deposit does not hold the slot, create jobs, or create reminders yet.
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

  const missingFilter = await api(server, 'GET', '/api/payments?bookingId=GS-9999', { token: thao });
  assertError(missingFilter, 404, 'NOT_FOUND');
});

test('R4 pre-checkout deposit check skips opening hours (checkHours: false) and refuses when slot was taken in the meantime', async () => {
  const thao = await login(server, 'thao');
  const linh = await login(server, 'linh');
  const superadmin = await login(server, 'superadmin');

  // Booking on Monday 2026-10-26 (14:00-16:00) sits inside 08:00-18:00 at creation.
  const bookingFree = await makeAgreedBooking(server, linh, thao, {
    date: '2026-10-26',
    makeup: null,
    shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
  });

  // Narrow Monday opening hours so 14:00-16:00 falls outside; deposit checkout must still be allowed (checkHours: false).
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
      reminderHoursBefore: 24,
    },
  });
  assert.equal(setRes.status, 200);

  const payFree = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: bookingFree.id, kind: 'deposit' },
  });
  assert.equal(payFree.status, 201);

  // A booking whose slot is taken before checkout (e.g. GS-1023 moved onto its slot) is refused 409 at POST /api/payments.
  const bookingClashed = await makeAgreedBooking(server, linh, thao, {
    date: '2026-10-27',
    makeup: null,
    shoot: { from: '10:00', to: '12:00', staffId: 'u-mai', roomId: 'r-a' },
  });
  const move1023 = await api(server, 'PATCH', '/api/bookings/GS-1023', {
    token: thao,
    body: {
      date: '2026-10-27',
      makeup: null,
      shoot: { from: '10:00', to: '12:00', staffId: 'u-mai', roomId: 'r-a' },
    },
  });
  assert.equal(move1023.status, 200);

  const blockedCheckout = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: bookingClashed.id, kind: 'deposit' },
  });
  assertError(blockedCheckout, 409, 'CONFLICT');
  assert.ok(blockedCheckout.body.error.details?.conflicts?.some((c) => c.who === 'Mai'));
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

    const fetched = await api(srv2, 'GET', `/api/payments/${pay.body.id}`, { token: linh2 });
    assert.equal(fetched.status, 200);
    assert.equal(fetched.body.status, 'failed');

    // Once expired, customer can start a fresh deposit attempt or Admin can cancel.
    const retry = await api(srv2, 'POST', '/api/payments', {
      token: linh2,
      body: { bookingId: booking.id, kind: 'deposit' },
    });
    assert.equal(retry.status, 201);
    assert.notEqual(retry.body.id, pay.body.id);

    // Advance APP_NOW past retry's 15-minute window and verify Admin can cancel.
    await srv2.close();
    srv2 = null;
    process.env.APP_NOW = '2026-10-23T14:32:00+07:00';
    srv2 = await startServer({ fresh: false });
    const thao3 = await login(srv2, 'thao');
    const cancelAfter = await api(srv2, 'POST', `/api/bookings/${booking.id}/cancel`, {
      token: thao3,
      body: {},
    });
    assert.equal(cancelAfter.status, 200);
    assert.equal(cancelAfter.body.status, 'Đã hủy');
    void thao2;
  } finally {
    if (srv1) await srv1.close();
    if (srv2) await srv2.close();
    if (prevNow === undefined) delete process.env.APP_NOW;
    else process.env.APP_NOW = prevNow;
  }
});
