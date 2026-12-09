// R2 — Bookings only after customer agrees (05-bookings.md).
// R3 — Server computes price, 30% deposit and 70% remainder from the package (05-bookings.md, 06-payments.md).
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

async function createAgreedConversation(linhToken, thaoToken, date = '2026-10-26') {
  const conv = await api(server, 'POST', '/api/conversations', {
    token: linhToken,
    body: {
      text: `Đặt lịch ngày ${date}`,
      request: {
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        date,
        time: '13:00',
        people: 1,
        extras: [{ extraId: 'makeup' }],
      },
    },
  });
  assert.equal(conv.status, 201);
  const prop = await api(server, 'POST', `/api/conversations/${conv.body.id}/proposals`, {
    token: thaoToken,
    body: {
      date,
      makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(prop.status, 201);
  const proposalId = prop.body.messages.at(-1).proposal.id;
  const ans = await api(server, 'POST', `/api/conversations/${conv.body.id}/proposals/${proposalId}/answer`, {
    token: linhToken,
    body: { answer: 'agree' },
  });
  assert.equal(ans.status, 200);
  return conv.body.id;
}

test('R2 booking only from agreed conversation without existing booking; created linked in Chờ cọc 30%', async () => {
  const thao = await login(server, 'thao');
  const linh = await login(server, 'linh');

  const notAgreed = await api(server, 'POST', '/api/bookings', {
    token: thao,
    body: {
      conversationId: 'c-uyen',
      serviceId: 'ky-yeu',
      packageId: 'ky-yeu-lop',
      people: 25,
      editStaffId: 'u-tuan',
    },
  });
  assertError(notAgreed, 409, 'CONFLICT');

  const alreadyBooked = await api(server, 'POST', '/api/bookings', {
    token: thao,
    body: {
      conversationId: 'c-customer2',
      serviceId: 'tot-nghiep',
      packageId: 'tot-nghiep-premium',
      people: 1,
      editStaffId: 'u-tuan',
    },
  });
  assertError(alreadyBooked, 409, 'CONFLICT');

  const missingConv = await api(server, 'POST', '/api/bookings', {
    token: thao,
    body: {
      conversationId: 'c-khong-ton-tai',
      serviceId: 'tot-nghiep',
      packageId: 'tot-nghiep-premium',
      people: 1,
      editStaffId: 'u-tuan',
    },
  });
  assertError(missingConv, 404, 'NOT_FOUND');

  const convId = await createAgreedConversation(linh, thao, '2026-10-24');

  const invalidFields = await api(server, 'POST', '/api/bookings', {
    token: thao,
    body: {
      conversationId: convId,
      serviceId: 'dam-cuoi',
      packageId: 'vip',
      people: 0,
      editStaffId: 'u-tuan',
    },
  });
  assertError(invalidFields, 400, 'VALIDATION_ERROR');
  assert.ok(invalidFields.body.error.fields?.serviceId);
  assert.ok(invalidFields.body.error.fields?.packageId);
  assert.ok(invalidFields.body.error.fields?.people);

  const created = await api(server, 'POST', '/api/bookings', {
    token: thao,
    body: {
      conversationId: convId,
      serviceId: 'tot-nghiep',
      packageId: 'tot-nghiep-premium',
      sessionType: 'Tốt nghiệp cá nhân',
      people: 1,
      makeupStaffId: 'u-mai',
      shootStaffId: 'u-tuan',
      editStaffId: 'u-tuan',
      extras: [{ extraId: 'makeup' }],
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.conversationId, convId);
  assert.equal(created.body.status, 'Chờ cọc 30%');
  assert.equal(created.body.payment?.depositStatus, 'unpaid');

  // Same agreed conversation cannot create a second booking.
  const secondTry = await api(server, 'POST', '/api/bookings', {
    token: thao,
    body: {
      conversationId: convId,
      serviceId: 'tot-nghiep',
      packageId: 'tot-nghiep-premium',
      people: 1,
      editStaffId: 'u-tuan',
    },
  });
  assertError(secondTry, 409, 'CONFLICT');

  const linhList = await api(server, 'GET', '/api/bookings?status=Ch%E1%BB%9D%20c%E1%BB%8Dc%2030%25', { token: linh });
  assert.equal(linhList.status, 200);
  assert.ok(linhList.body.some((b) => b.id === created.body.id && b.conversationId === convId));

  const badStatusQuery = await api(server, 'GET', '/api/bookings?status=Moi', { token: thao });
  assertError(badStatusQuery, 400, 'VALIDATION_ERROR');
  assert.ok(badStatusQuery.body.error.fields?.status);
});

test('R3 server computes tot-nghiep-premium and ky-yeu-lop prices, ignores/refuses forged amounts, extras add 0đ, and locks people after deposit', async () => {
  const thao = await login(server, 'thao');
  const linh = await login(server, 'linh');

  // 1. tot-nghiep-premium (1800000 / 540000 / 1260000) with forged pricing fields and costume extra.
  const convGrad = await createAgreedConversation(linh, thao, '2026-10-27');
  const forgedBooking = await api(server, 'POST', '/api/bookings', {
    token: thao,
    body: {
      conversationId: convGrad,
      serviceId: 'tot-nghiep',
      packageId: 'tot-nghiep-premium',
      people: 1,
      editStaffId: 'u-tuan',
      extras: [{ extraId: 'makeup' }, { extraId: 'trang-phuc', modelId: 'ao-cu-nhan', size: 'M', quantity: 1 }],
      price: 1000,
      total: 1000,
      deposit: 300,
      pricing: { total: 1000, deposit: 300, remainder: 700 },
    },
  });
  assert.ok(
    forgedBooking.status === 201 || forgedBooking.status === 400,
    `expected 201 or 400, got ${forgedBooking.status}: ${forgedBooking.text}`,
  );
  let gradBooking;
  if (forgedBooking.status === 400) {
    assertError(forgedBooking, 400, 'VALIDATION_ERROR');
    const clean = await api(server, 'POST', '/api/bookings', {
      token: thao,
      body: {
        conversationId: convGrad,
        serviceId: 'tot-nghiep',
        packageId: 'tot-nghiep-premium',
        people: 1,
        editStaffId: 'u-tuan',
        extras: [{ extraId: 'makeup' }, { extraId: 'trang-phuc', modelId: 'ao-cu-nhan', size: 'M', quantity: 1 }],
      },
    });
    assert.equal(clean.status, 201);
    gradBooking = clean.body;
  } else {
    gradBooking = forgedBooking.body;
  }
  assert.equal(gradBooking.pricing.total, 1800000);
  assert.equal(gradBooking.pricing.deposit, 540000);
  assert.equal(gradBooking.pricing.remainder, 1260000);

  // Forged amount on POST /api/payments must be refused or ignored (server sets 540000).
  const forgedPay = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: gradBooking.id, kind: 'deposit', amount: 1000 },
  });
  assert.ok(
    forgedPay.status === 201 || forgedPay.status === 400,
    `expected 201 or 400, got ${forgedPay.status}: ${forgedPay.text}`,
  );
  let paymentId;
  if (forgedPay.status === 400) {
    assertError(forgedPay, 400, 'VALIDATION_ERROR');
    const cleanPay = await api(server, 'POST', '/api/payments', {
      token: linh,
      body: { bookingId: gradBooking.id, kind: 'deposit' },
    });
    assert.equal(cleanPay.status, 201);
    assert.equal(cleanPay.body.amount, 540000);
    paymentId = cleanPay.body.id;
  } else {
    assert.equal(forgedPay.body.amount, 540000);
    paymentId = forgedPay.body.id;
  }

  const paid = await api(server, 'POST', `/api/payments/${paymentId}/result`, {
    token: linh,
    body: { result: 'success' },
  });
  assert.equal(paid.status, 200);
  assert.equal(paid.body.booking.payment.depositStatus, 'paid');

  // Locked people after deposit is paid (both newly paid booking and seeded GS-1023).
  const lockGrad = await api(server, 'PATCH', `/api/bookings/${gradBooking.id}`, {
    token: thao,
    body: { people: 3 },
  });
  assertError(lockGrad, 409, 'CONFLICT');

  const lock1023 = await api(server, 'PATCH', '/api/bookings/GS-1023', {
    token: thao,
    body: { people: 22 },
  });
  assertError(lock1023, 409, 'CONFLICT');

  // 2. ky-yeu-lop (people * 350000), extras add 0đ, editable people while Chờ cọc 30% unpaid.
  const convClass = await createAgreedConversation(linh, thao, '2026-10-28');
  const classBooking = await api(server, 'POST', '/api/bookings', {
    token: thao,
    body: {
      conversationId: convClass,
      serviceId: 'ky-yeu',
      packageId: 'ky-yeu-lop',
      people: 25,
      editStaffId: 'u-tuan',
      extras: [{ extraId: 'makeup' }, { extraId: 'trang-phuc', modelId: 'ao-cu-nhan', size: 'L', quantity: 10 }],
    },
  });
  assert.equal(classBooking.status, 201);
  assert.equal(classBooking.body.pricing.total, 25 * 350000);
  assert.equal(classBooking.body.pricing.deposit, 2625000);
  assert.equal(classBooking.body.pricing.remainder, 6125000);

  const patchedPeople = await api(server, 'PATCH', `/api/bookings/${classBooking.body.id}`, {
    token: thao,
    body: { people: 10 },
  });
  assert.equal(patchedPeople.status, 200);
  assert.equal(patchedPeople.body.people, 10);
  assert.equal(patchedPeople.body.pricing.total, 3500000);
  assert.equal(patchedPeople.body.pricing.deposit, 1050000);
  assert.equal(patchedPeople.body.pricing.remainder, 2450000);

  // Attempting to switch package or alter total via PATCH cannot change stored package/price.
  const tamperPatch = await api(server, 'PATCH', `/api/bookings/${classBooking.body.id}`, {
    token: thao,
    body: { packageId: 'chan-dung-cv', total: 100 },
  });
  assert.ok(tamperPatch.status === 400 || tamperPatch.status === 409 || tamperPatch.status === 200);
  const checkAfter = await api(server, 'GET', `/api/bookings/${classBooking.body.id}`, { token: thao });
  assert.equal(checkAfter.status, 200);
  assert.equal(checkAfter.body.packageId, 'ky-yeu-lop');
  assert.equal(checkAfter.body.pricing.total, 3500000);
});
