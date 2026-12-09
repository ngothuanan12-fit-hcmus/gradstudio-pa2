// R7 — Rescheduling re-runs R1 (excluding self), updates jobs & reminders, locks once shoot starts;
// cancelling releases people & room, removes reminders, locks jobs, and refuses Hoàn thành (05-bookings.md, 07-reminders.md, 08-jobs.md).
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

async function makeAgreedBooking(customerToken, thaoToken, { date, makeup, shoot, editStaffId = 'u-tuan' }) {
  const conv = await api(server, 'POST', '/api/conversations', {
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
  const prop = await api(server, 'POST', `/api/conversations/${conv.body.id}/proposals`, {
    token: thaoToken,
    body: { date, makeup, shoot },
  });
  assert.equal(prop.status, 201);
  const proposalId = prop.body.messages.at(-1).proposal.id;
  const ans = await api(server, 'POST', `/api/conversations/${conv.body.id}/proposals/${proposalId}/answer`, {
    token: customerToken,
    body: { answer: 'agree' },
  });
  assert.equal(ans.status, 200);

  const created = await api(server, 'POST', '/api/bookings', {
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
  return { booking: created.body, conversationId: conv.body.id };
}

test('R7 PATCH /api/bookings/:id runs R1 check, excludes self, updates jobs & reminders, and validates inputs', async () => {
  const thao = await login(server, 'thao');

  // Moving GS-1023 (Đã đặt lịch) onto GS-1022's held slot (2026-10-18 13:00-16:00) clashes with 409 and details.
  const clash = await api(server, 'PATCH', '/api/bookings/GS-1023', {
    token: thao,
    body: {
      date: '2026-10-18',
      makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assertError(clash, 409, 'CONFLICT');
  assert.ok(clash.body.error.details?.conflicts?.some((c) => c.who === 'Mai' || c.who === 'Tuấn'));

  // Shifting GS-1023 into a window overlapping its own previous block (09:00-13:00 on 24/10) succeeds (excludeBookingId).
  const shiftSelf = await api(server, 'PATCH', '/api/bookings/GS-1023', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '09:00', to: '13:00', staffId: 'u-mai' },
      shoot: { from: '09:00', to: '13:00', staffId: 'u-mai', roomId: 'r-a' },
    },
  });
  assert.equal(shiftSelf.status, 200);
  assert.equal(shiftSelf.body.makeup.from, '09:00');
  assert.equal(shiftSelf.body.shoot.to, '13:00');

  const jobs1 = await api(server, 'GET', '/api/jobs?bookingId=GS-1023', { token: thao });
  assert.equal(jobs1.status, 200);
  assert.equal(jobs1.body.find((j) => j.role === 'makeup').from, '09:00');
  assert.equal(jobs1.body.find((j) => j.role === 'makeup').to, '13:00');

  const rems1 = await api(server, 'GET', '/api/reminders?bookingId=GS-1023', { token: thao });
  assert.equal(rems1.status, 200);
  assert.equal(rems1.body.length, 1);
  assert.equal(rems1.body[0].id, 'rem-gs-1023');
  assert.equal(rems1.body[0].dueAt, '2026-10-23T09:00:00+07:00');
  assert.equal(rems1.body[0].hoursBefore, 24);
  assert.match(rems1.body[0].message, /09:00/);

  // Moving GS-1023 to 2026-10-27 releases 2026-10-24 08:00-13:00 and holds the new date.
  const moveDate = await api(server, 'PATCH', '/api/bookings/GS-1023', {
    token: thao,
    body: {
      date: '2026-10-27',
      makeup: { from: '08:00', to: '12:00', staffId: 'u-mai' },
      shoot: { from: '08:00', to: '12:00', staffId: 'u-mai', roomId: 'r-a' },
    },
  });
  assert.equal(moveDate.status, 200);
  assert.equal(moveDate.body.date, '2026-10-27');

  const oldSlotFree = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: null,
      shoot: { from: '08:00', to: '13:00', staffId: 'u-mai', roomId: 'r-a' },
    },
  });
  assert.equal(oldSlotFree.status, 200);
  assert.equal(oldSlotFree.body.available, true);

  const newSlotHeld = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-27',
      makeup: null,
      shoot: { from: '08:00', to: '12:00', staffId: 'u-mai', roomId: 'r-a' },
    },
  });
  assert.equal(newSlotHeld.status, 200);
  assert.equal(newSlotHeld.body.available, false);

  // Validation, 404, and completed booking refusal.
  const emptyPatch = await api(server, 'PATCH', '/api/bookings/GS-1023', { token: thao, body: {} });
  assertError(emptyPatch, 400, 'VALIDATION_ERROR');

  const badFields = await api(server, 'PATCH', '/api/bookings/GS-1023', {
    token: thao,
    body: { people: 0, sessionType: '' },
  });
  assertError(badFields, 400, 'VALIDATION_ERROR');
  assert.ok(badFields.body.error.fields?.people);
  assert.ok(badFields.body.error.fields?.sessionType);

  const notFound = await api(server, 'PATCH', '/api/bookings/GS-9999', {
    token: thao,
    body: { sessionType: 'Tốt nghiệp' },
  });
  assertError(notFound, 404, 'NOT_FOUND');

  const completed = await api(server, 'PATCH', '/api/bookings/GS-1021', {
    token: thao,
    body: { sessionType: 'Tốt nghiệp' },
  });
  assertError(completed, 409, 'CONFLICT');
});

test('R7 reschedule locked when shoot is Đang làm or Hoàn thành; sent reminder stays in history on reschedule', async () => {
  const thao = await login(server, 'thao');
  const tuan = await login(server, 'tuan');
  const customer2 = await login(server, 'customer2');

  // Seed GS-1022 has shoot job Hoàn thành -> schedule change refused 409.
  const locked1022 = await api(server, 'PATCH', '/api/bookings/GS-1022', {
    token: thao,
    body: { date: '2026-10-19' },
  });
  assertError(locked1022, 409, 'CONFLICT');

  // Reset GS-1020 shoot job to Chưa bắt đầu -> reschedule GS-1020 (which has a sent reminder) keeps history and adds pending.
  const resetShoot = await api(server, 'PATCH', '/api/jobs/job-gs-1020-shoot', {
    token: tuan,
    body: { status: 'Chưa bắt đầu' },
  });
  assert.equal(resetShoot.status, 200);

  const moved1020 = await api(server, 'PATCH', '/api/bookings/GS-1020', {
    token: thao,
    body: { date: '2026-10-29' },
  });
  assert.equal(moved1020.status, 200);
  assert.equal(moved1020.body.date, '2026-10-29');

  const rem1020 = await api(server, 'GET', '/api/reminders?bookingId=GS-1020', { token: customer2 });
  assert.equal(rem1020.status, 200);
  assert.equal(rem1020.body.length, 2);
  assert.ok(rem1020.body.some((r) => r.id === 'rem-gs-1020' && r.emailStatus === 'sent'));
  assert.ok(rem1020.body.some((r) => r.emailStatus === 'pending' && r.dueAt === '2026-10-28T13:00:00+07:00'));

  // Once shoot job on GS-1020 becomes Đang làm, rescheduling is refused 409 (while sessionType edit works).
  const startShoot = await api(server, 'PATCH', '/api/jobs/job-gs-1020-shoot', {
    token: tuan,
    body: { status: 'Đang làm' },
  });
  assert.equal(startShoot.status, 200);

  const lockedShoot = await api(server, 'PATCH', '/api/bookings/GS-1020', {
    token: thao,
    body: { date: '2026-10-30' },
  });
  assertError(lockedShoot, 409, 'CONFLICT');

  const metaEdit = await api(server, 'PATCH', '/api/bookings/GS-1020', {
    token: thao,
    body: { sessionType: 'Tốt nghiệp nhóm' },
  });
  assert.equal(metaEdit.status, 200);
  assert.equal(metaEdit.body.sessionType, 'Tốt nghiệp nhóm');
});

test('R7 cancel transitions to Đã hủy, frees people & room, removes reminders, locks jobs, and refuses Hoàn thành', async () => {
  const thao = await login(server, 'thao');
  const linh = await login(server, 'linh');

  const cantCancelDone = await api(server, 'POST', '/api/bookings/GS-1021/cancel', {
    token: thao,
    body: { reason: 'Khách yêu cầu hủy.' },
  });
  assertError(cantCancelDone, 409, 'CONFLICT');

  const longReason = await api(server, 'POST', '/api/bookings/GS-1023/cancel', {
    token: thao,
    body: { reason: 'a'.repeat(501) },
  });
  assertError(longReason, 400, 'VALIDATION_ERROR');
  assert.ok(longReason.body.error.fields?.reason);

  const missingCancel = await api(server, 'POST', '/api/bookings/GS-9999/cancel', { token: thao, body: {} });
  assertError(missingCancel, 404, 'NOT_FOUND');

  // Cancel GS-1023 (Đã đặt lịch, holds Mai & Phòng A on 2026-10-27 from test 1, or 2026-10-24 if run standalone).
  const beforeCancel = await api(server, 'GET', '/api/bookings/GS-1023', { token: thao });
  assert.equal(beforeCancel.status, 200);

  const cancelled1023 = await api(server, 'POST', '/api/bookings/GS-1023/cancel', {
    token: thao,
    body: { reason: 'Khách đổi kế hoạch.' },
  });
  assert.equal(cancelled1023.status, 200);
  assert.equal(cancelled1023.body.status, 'Đã hủy');
  assert.equal(cancelled1023.body.payment.depositStatus, 'paid');

  // Held slot is now free!
  const freed = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: beforeCancel.body.date,
      makeup: null,
      shoot: {
        from: beforeCancel.body.shoot.from,
        to: beforeCancel.body.shoot.to,
        staffId: beforeCancel.body.shoot.staffId,
        roomId: beforeCancel.body.shoot.roomId,
      },
    },
  });
  assert.equal(freed.status, 200);
  assert.equal(freed.body.available, true);

  // Reminder removed, jobs retained with canUpdate: false.
  const rems1023 = await api(server, 'GET', '/api/reminders?bookingId=GS-1023', { token: thao });
  assert.equal(rems1023.status, 200);
  assert.deepEqual(rems1023.body, []);

  const jobs1023 = await api(server, 'GET', '/api/jobs?bookingId=GS-1023', { token: thao });
  assert.equal(jobs1023.status, 200);
  assert.ok(jobs1023.body.length >= 1);
  assert.ok(jobs1023.body.every((j) => j.bookingStatus === 'Đã hủy' && j.canUpdate === false));

  // Cannot cancel an already cancelled booking again.
  const doubleCancel = await api(server, 'POST', '/api/bookings/GS-1023/cancel', { token: thao, body: {} });
  assertError(doubleCancel, 409, 'CONFLICT');

  // Cancelling a conversation-linked booking keeps conversation status Đã chốt lịch.
  const { booking: linhBooking, conversationId } = await makeAgreedBooking(linh, thao, {
    date: '2026-10-25',
    makeup: null,
    shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
  });
  const cancelLinh = await api(server, 'POST', `/api/bookings/${linhBooking.id}/cancel`, {
    token: thao,
    body: {},
  });
  assert.equal(cancelLinh.status, 200);
  assert.equal(cancelLinh.body.status, 'Đã hủy');

  const convAfter = await api(server, 'GET', `/api/conversations/${conversationId}`, { token: linh });
  assert.equal(convAfter.status, 200);
  assert.equal(convAfter.body.status, 'Đã chốt lịch');

  // file-link validation & state guards (05-bookings.md).
  const badUrl = await api(server, 'PUT', '/api/bookings/GS-1022/file-link', {
    token: thao,
    body: { fileLink: 'khong-phai-link' },
  });
  assertError(badUrl, 400, 'VALIDATION_ERROR');
  assert.ok(badUrl.body.error.fields?.fileLink);

  const unpaidLink = await api(server, 'PUT', '/api/bookings/GS-1022/file-link', {
    token: thao,
    body: { fileLink: 'https://drive.gradstudio.test/gs-1022-final' },
  });
  assertError(unpaidLink, 409, 'CONFLICT');

  const cancelledLink = await api(server, 'PUT', `/api/bookings/${linhBooking.id}/file-link`, {
    token: thao,
    body: { fileLink: 'https://drive.gradstudio.test/cancelled' },
  });
  assertError(cancelledLink, 409, 'CONFLICT');

  const missingLink = await api(server, 'PUT', '/api/bookings/GS-9999/file-link', {
    token: thao,
    body: { fileLink: 'https://drive.gradstudio.test/missing' },
  });
  assertError(missingLink, 404, 'NOT_FOUND');
});
