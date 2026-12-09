// R7 — Rescheduling re-runs R1 (excluding self), updates jobs & reminders, locks once shoot starts;
// cancelling releases people & room, removes reminders, and refuses Hoàn thành (05-bookings.md, 07-reminders.md, 08-jobs.md).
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
  assert.equal(conv.status, 201);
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

async function payDeposit(customerToken, bookingId) {
  const pay = await api(server, 'POST', '/api/payments', {
    token: customerToken,
    body: { bookingId, kind: 'deposit' },
  });
  assert.equal(pay.status, 201);
  const res = await api(server, 'POST', `/api/payments/${pay.body.id}/result`, {
    token: customerToken,
    body: { result: 'success' },
  });
  assert.equal(res.status, 200);
  return res.body;
}

test('R7 PATCH /api/bookings/:id runs R1 check, excludes self, updates jobs & reminders, and validates inputs', async () => {
  const thao = await login(server, 'thao');
  const linh = await login(server, 'linh');

  const { booking } = await makeAgreedBooking(linh, thao, {
    date: '2026-10-24',
    makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
    shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
  });
  await payDeposit(linh, booking.id);

  // Moving into GS-1023's held block (Mai 08:00-12:00) is refused with 409 and clash details.
  const clash = await api(server, 'PATCH', `/api/bookings/${booking.id}`, {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '08:00', to: '09:00', staffId: 'u-mai' },
      shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assertError(clash, 409, 'CONFLICT');
  assert.ok(clash.body.error.details?.conflicts?.some((c) => c.who === 'Mai'));
  assert.ok(clash.body.error.details?.freeTime);

  // Shifting into a window overlapping its own previous slot succeeds (excludeBookingId).
  const shiftSelf = await api(server, 'PATCH', `/api/bookings/${booking.id}`, {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '13:30', to: '14:30', staffId: 'u-mai' },
      shoot: { from: '14:30', to: '16:30', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(shiftSelf.status, 200);
  assert.equal(shiftSelf.body.makeup.from, '13:30');
  assert.equal(shiftSelf.body.shoot.from, '14:30');

  const jobs1 = await api(server, 'GET', `/api/jobs?bookingId=${booking.id}`, { token: thao });
  assert.equal(jobs1.status, 200);
  assert.equal(jobs1.body.find((j) => j.role === 'makeup').from, '13:30');
  assert.equal(jobs1.body.find((j) => j.role === 'shoot').from, '14:30');
  assert.equal(jobs1.body.find((j) => j.role === 'edit').from, '16:30');
  assert.equal(jobs1.body.find((j) => j.role === 'edit').to, '18:30');

  const rems1 = await api(server, 'GET', `/api/reminders?bookingId=${booking.id}`, { token: linh });
  assert.equal(rems1.status, 200);
  assert.equal(rems1.body.length, 1);
  assert.equal(rems1.body[0].dueAt, '2026-10-23T13:30:00+07:00');
  assert.equal(rems1.body[0].hoursBefore, 24);
  assert.match(rems1.body[0].message, /13:30/);

  // Moving to another date releases the old 24/10 afternoon slot and holds the new date.
  const moveDate = await api(server, 'PATCH', `/api/bookings/${booking.id}`, {
    token: thao,
    body: {
      date: '2026-10-27',
      makeup: { from: '10:00', to: '11:00', staffId: 'u-mai' },
      shoot: { from: '11:00', to: '13:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(moveDate.status, 200);
  assert.equal(moveDate.body.date, '2026-10-27');

  const oldSlotFree = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '13:30', to: '14:30', staffId: 'u-mai' },
      shoot: { from: '14:30', to: '16:30', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(oldSlotFree.status, 200);
  assert.equal(oldSlotFree.body.available, true);

  const newSlotHeld = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-27',
      makeup: null,
      shoot: { from: '11:00', to: '13:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(newSlotHeld.status, 200);
  assert.equal(newSlotHeld.body.available, false);

  // Validation & 404 & completed booking refusal.
  const emptyPatch = await api(server, 'PATCH', `/api/bookings/${booking.id}`, { token: thao, body: {} });
  assertError(emptyPatch, 400, 'VALIDATION_ERROR');

  const badFields = await api(server, 'PATCH', `/api/bookings/${booking.id}`, {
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

test('R7 reschedule locked when shoot is Đang làm or Hoàn thành; deposit-paid Chờ cọc 30% promotes on free PATCH', async () => {
  const thao = await login(server, 'thao');
  const linh = await login(server, 'linh');
  const customer2 = await login(server, 'customer2');
  const tuan = await login(server, 'tuan');

  // Seed GS-1022 has shoot job Hoàn thành -> schedule change refused 409.
  const locked1022 = await api(server, 'PATCH', '/api/bookings/GS-1022', {
    token: thao,
    body: { date: '2026-10-19' },
  });
  assertError(locked1022, 409, 'CONFLICT');

  // Concurrent race: Linh pays first on 2026-10-28 14:00-16:00; customer2 pays second (stays Chờ cọc 30%).
  const slot = { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' };
  const { booking: bookingA } = await makeAgreedBooking(linh, thao, {
    date: '2026-10-28',
    makeup: null,
    shoot: slot,
  });
  const { booking: bookingB } = await makeAgreedBooking(customer2, thao, {
    date: '2026-10-28',
    makeup: null,
    shoot: slot,
  });

  const payA = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: bookingA.id, kind: 'deposit' },
  });
  const payB = await api(server, 'POST', '/api/payments', {
    token: customer2,
    body: { bookingId: bookingB.id, kind: 'deposit' },
  });
  assert.equal(payA.status, 201);
  assert.equal(payB.status, 201);

  assert.equal(
    (await api(server, 'POST', `/api/payments/${payA.body.id}/result`, { token: linh, body: { result: 'success' } }))
      .status,
    200,
  );
  const raceB = await api(server, 'POST', `/api/payments/${payB.body.id}/result`, {
    token: customer2,
    body: { result: 'success' },
  });
  assert.equal(raceB.status, 200);
  assert.equal(raceB.body.booking.status, 'Chờ cọc 30%');

  // Moving deposit-paid unheld bookingB to a free date promotes it to Đã đặt lịch.
  const recovered = await api(server, 'PATCH', `/api/bookings/${bookingB.id}`, {
    token: thao,
    body: { date: '2026-10-30', makeup: null, shoot: slot },
  });
  assert.equal(recovered.status, 200);
  assert.equal(recovered.body.status, 'Đã đặt lịch');

  // Once shoot job on bookingA becomes Đang làm, rescheduling bookingA is refused 409 (while sessionType edit works).
  const jobsA = await api(server, 'GET', `/api/jobs?bookingId=${bookingA.id}`, { token: thao });
  const shootJobA = jobsA.body.find((j) => j.role === 'shoot');
  const startShoot = await api(server, 'PATCH', `/api/jobs/${shootJobA.id}`, {
    token: tuan,
    body: { status: 'Đang làm' },
  });
  assert.equal(startShoot.status, 200);

  const lockedShoot = await api(server, 'PATCH', `/api/bookings/${bookingA.id}`, {
    token: thao,
    body: { date: '2026-10-29' },
  });
  assertError(lockedShoot, 409, 'CONFLICT');

  const metaEdit = await api(server, 'PATCH', `/api/bookings/${bookingA.id}`, {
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

  // Cancel GS-1023 (which holds Mai 08:00-12:00 and Phòng A on 2026-10-24 and has pending rem-gs-1023).
  const cancelled1023 = await api(server, 'POST', '/api/bookings/GS-1023/cancel', {
    token: thao,
    body: { reason: 'Khách đổi kế hoạch.' },
  });
  assert.equal(cancelled1023.status, 200);
  assert.equal(cancelled1023.body.status, 'Đã hủy');
  assert.equal(cancelled1023.body.payment.depositStatus, 'paid');

  // Slot 08:00-12:00 with Mai and Phòng A is now free!
  const freed = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: null,
      shoot: { from: '08:00', to: '12:00', staffId: 'u-mai', roomId: 'r-a' },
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
