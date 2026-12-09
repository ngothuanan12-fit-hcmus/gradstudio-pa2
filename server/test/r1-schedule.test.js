// R1 — Clash check by person and room (04-schedule.md): held bookings (Đã đặt lịch) block people and rooms;
// Chờ cọc 30% holds nothing; slots [from, to) allow back-to-back windows; opening hours are enforced.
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

test('R1 GET /api/staff, /api/rooms and /api/schedule return seed schedule and validate queries', async () => {
  const thao = await login(server, 'thao');

  const staffAll = await api(server, 'GET', '/api/staff', { token: thao });
  assert.equal(staffAll.status, 200);
  assert.deepEqual(
    staffAll.body.map((s) => s.id),
    ['u-mai', 'u-tuan', 'u-staff3'],
  );

  const staffMakeup = await api(server, 'GET', '/api/staff?specialty=makeup', { token: thao });
  assert.equal(staffMakeup.status, 200);
  assert.deepEqual(staffMakeup.body, [{ id: 'u-mai', name: 'Mai', specialty: 'makeup' }]);

  const badSpecialty = await api(server, 'GET', '/api/staff?specialty=editor', { token: thao });
  assertError(badSpecialty, 400, 'VALIDATION_ERROR');
  assert.ok(badSpecialty.body.error.fields?.specialty);

  const rooms = await api(server, 'GET', '/api/rooms', { token: thao });
  assert.equal(rooms.status, 200);
  assert.deepEqual(rooms.body, [
    { id: 'r-a', name: 'Phòng A' },
    { id: 'r-b', name: 'Phòng B' },
  ]);

  const sat = await api(server, 'GET', '/api/schedule?date=2026-10-24', { token: thao });
  assert.equal(sat.status, 200);
  assert.equal(sat.body.date, '2026-10-24');
  assert.deepEqual(sat.body.openingHours, { open: '08:00', close: '18:00' });
  assert.ok(
    sat.body.blocks.some(
      (b) => b.bookingId === 'GS-1023' && b.staffId === 'u-mai' && b.from === '08:00' && b.to === '12:00',
    ),
  );
  assert.ok(sat.body.freeTime?.makeup && sat.body.freeTime?.shoot);

  const sun = await api(server, 'GET', '/api/schedule?date=2026-10-25', { token: thao });
  assert.equal(sun.status, 200);
  assert.deepEqual(sun.body.blocks, []);
  assert.equal(sun.body.freeTime, null);

  const badDate = await api(server, 'GET', '/api/schedule?date=24-10-2026', { token: thao });
  assertError(badDate, 400, 'VALIDATION_ERROR');
  assert.ok(badDate.body.error.fields?.date);
});

test('R1 24/10/2026 09:00 with Mai clashes with GS-1023 (08:00-12:00); 13:00-14:00 Mai and 14:00-16:00 Tuan Phòng B are free', async () => {
  const thao = await login(server, 'thao');

  const clash08 = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '08:00', to: '09:00', staffId: 'u-mai' },
      shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(clash08.status, 200);
  assert.equal(clash08.body.available, false);
  assert.match(clash08.body.message, /Mai/);
  assert.match(clash08.body.message, /08:00–12:00/);
  assert.ok(
    clash08.body.conflicts.some((c) => c.who === 'Mai' && c.kind === 'staff' && c.from === '08:00' && c.to === '12:00'),
  );
  assert.ok(clash08.body.freeTime?.makeup?.from && clash08.body.freeTime?.shoot?.from);

  const clash09 = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '09:00', to: '10:00', staffId: 'u-mai' },
      shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(clash09.status, 200);
  assert.equal(clash09.body.available, false);
  assert.ok(clash09.body.conflicts.some((c) => c.who === 'Mai' && c.from === '08:00' && c.to === '12:00'));

  const freeAfternoon = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(freeAfternoon.status, 200);
  assert.equal(freeAfternoon.body.available, true);
  assert.deepEqual(freeAfternoon.body.conflicts, []);
  assert.equal(freeAfternoon.body.freeTime, null);

  const excludedSelf = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: null,
      shoot: { from: '08:00', to: '12:00', staffId: 'u-mai', roomId: 'r-a' },
      excludeBookingId: 'GS-1023',
    },
  });
  assert.equal(excludedSelf.status, 200);
  assert.equal(excludedSelf.body.available, true);

  const invalid = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '24/10/2026',
      shoot: { from: '16:00', to: '14:00', staffId: 'u-nobody', roomId: 'r-z' },
    },
  });
  assertError(invalid, 400, 'VALIDATION_ERROR');
  assert.ok(invalid.body.error.fields?.date);
  assert.ok(invalid.body.error.fields?.['shoot.to']);
  assert.ok(invalid.body.error.fields?.['shoot.staffId']);
  assert.ok(invalid.body.error.fields?.['shoot.roomId']);
});

test('R1 [from, to) back-to-back slots do not clash, outside hours returns kind hours, and only Đã đặt lịch blocks slots', async () => {
  const thao = await login(server, 'thao');
  const linh = await login(server, 'linh');

  const outsideHours = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-25',
      makeup: null,
      shoot: { from: '17:00', to: '19:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(outsideHours.status, 200);
  assert.equal(outsideHours.body.available, false);
  assert.ok(outsideHours.body.conflicts.some((c) => c.kind === 'hours' && c.from === '08:00' && c.to === '18:00'));
  assert.equal(outsideHours.body.freeTime, null);

  // GS-1023 holds Mai and Phòng A 08:00–12:00; [12:00, 14:00) starts right at 12:00 and must not overlap.
  const backToBack = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '12:00', to: '13:00', staffId: 'u-mai' },
      shoot: { from: '13:00', to: '14:00', staffId: 'u-mai', roomId: 'r-a' },
    },
  });
  assert.equal(backToBack.status, 200);
  assert.equal(backToBack.body.available, true);

  // Create a booking in Chờ cọc 30% on 2026-10-24 (13:00–14:00 Mai, 14:00–16:00 Tuấn Phòng B).
  const convRes = await api(server, 'POST', '/api/conversations', {
    token: linh,
    body: {
      text: 'Gói tốt nghiệp có makeup còn lịch 24/10 lúc 13:00 không?',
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
  assert.equal(convRes.status, 201);
  const propRes = await api(server, 'POST', `/api/conversations/${convRes.body.id}/proposals`, {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(propRes.status, 201);
  const proposalId = propRes.body.messages.at(-1).proposal.id;
  const ansRes = await api(server, 'POST', `/api/conversations/${convRes.body.id}/proposals/${proposalId}/answer`, {
    token: linh,
    body: { answer: 'agree' },
  });
  assert.equal(ansRes.status, 200);

  const created = await api(server, 'POST', '/api/bookings', {
    token: thao,
    body: {
      conversationId: convRes.body.id,
      serviceId: 'tot-nghiep',
      packageId: 'tot-nghiep-premium',
      people: 1,
      makeupStaffId: 'u-mai',
      shootStaffId: 'u-tuan',
      editStaffId: 'u-tuan',
      extras: [{ extraId: 'makeup' }],
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.status, 'Chờ cọc 30%');

  const whilePending = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(whilePending.status, 200);
  assert.equal(whilePending.body.available, true);

  // Once the 30% deposit succeeds, the booking becomes Đã đặt lịch and blocks Mai, Tuấn, and Phòng B.
  const payStart = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: created.body.id, kind: 'deposit' },
  });
  assert.equal(payStart.status, 201);
  const payOk = await api(server, 'POST', `/api/payments/${payStart.body.id}/result`, {
    token: linh,
    body: { result: 'success' },
  });
  assert.equal(payOk.status, 200);
  assert.equal(payOk.body.booking.status, 'Đã đặt lịch');

  const afterDeposit = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: null,
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(afterDeposit.status, 200);
  assert.equal(afterDeposit.body.available, false);
  assert.ok(afterDeposit.body.conflicts.some((c) => c.who === 'Tuấn' && c.kind === 'staff'));
  assert.ok(afterDeposit.body.conflicts.some((c) => c.who === 'Phòng B' && c.kind === 'room'));
});
