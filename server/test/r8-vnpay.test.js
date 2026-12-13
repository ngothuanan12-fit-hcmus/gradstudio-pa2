// R8 — payments through the VNPay sandbox (PA#4 rubric): the server signs the request with its own amount, and a
// booking moves only on a result whose signature it has checked. 06-payments.md.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';
import {
  VNP,
  bookingRow,
  count,
  paramsOf,
  pendingBooking,
  resultFor,
  sendResult,
  sign,
  startPayment,
  useTestVnpay,
} from './vnpay.js';

let server;
let linh;
before(async () => {
  useTestVnpay();
  server = await startServer();
  linh = await login(server, 'linh');
});
after(async () => {
  await server.close();
});

const unpaid = { status: 'Chờ cọc 30%', deposit_status: 'unpaid', remainder_status: 'unpaid' };
const paymentRows = async (bookingId) => count(server.pool, 'payments', bookingId);

test('R8 the deposit is a signed VNPay page with the server’s 30%, whatever amount the body says', async () => {
  await pendingBooking(server.pool, 'GS-9001', '2026-11-03');
  const payment = await startPayment(server, linh, 'GS-9001', 'deposit', { amount: 1000 });
  assert.equal(payment.amount, 540000);
  assert.equal(payment.status, 'pending');
  const url = new URL(payment.paymentUrl);
  assert.equal(`${url.origin}${url.pathname}`, VNP.VNP_URL);
  const params = paramsOf(payment);
  assert.equal(params.vnp_Amount, '54000000');
  assert.equal(params.vnp_TmnCode, VNP.VNP_TMN_CODE);
  assert.equal(params.vnp_ReturnUrl, VNP.VNP_RETURN_URL);
  assert.equal(params.vnp_CurrCode, 'VND');
  assert.ok(
    params.vnp_TxnRef.startsWith(payment.id),
    `vnp_TxnRef ${params.vnp_TxnRef} does not start with ${payment.id}`,
  );
  assert.equal(params.vnp_SecureHash, sign(params), 'the request is not signed with VNP_HASH_SECRET');
  // The limit VNPay gets is the payment's own expiry, 15 minutes after it was made (product owners).
  const vnTime = (iso) => new Date(Date.parse(iso) + 7 * 3600e3).toISOString().replace(/[-:T]/g, '').slice(0, 14);
  assert.equal(params.vnp_ExpireDate, vnTime(payment.expiresAt));
  assert.equal(Date.parse(payment.expiresAt) - Date.parse(payment.createdAt), 15 * 60e3);
});

test('R8 a correctly signed success marks the deposit paid, the payment succeeded and the URL gone', async () => {
  await pendingBooking(server.pool, 'GS-9002', '2026-11-04');
  const payment = await startPayment(server, linh, 'GS-9002');
  const res = await sendResult(server, linh, resultFor(payment));
  assert.equal(res.status, 200, res.text);
  assert.equal(res.body.payment.status, 'succeeded');
  assert.equal(res.body.payment.paymentUrl, null);
  assert.equal(res.body.booking.id, 'GS-9002');
  assert.equal(res.body.booking.payment.depositStatus, 'paid');
  assert.equal((await bookingRow(server.pool, 'GS-9002')).deposit_status, 'paid');
});

test('R8 a result with one parameter changed, or signed with another secret, is 400 and changes nothing', async () => {
  await pendingBooking(server.pool, 'GS-9003', '2026-11-05');
  const payment = await startPayment(server, linh, 'GS-9003');
  const good = resultFor(payment);
  const forged = [
    { ...good, vnp_Amount: '100' },
    { ...good, vnp_ResponseCode: '00', vnp_TransactionNo: '999' },
    { ...good, vnp_TxnRef: 'pay-999' },
    resultFor(payment, { secret: 'not-the-secret' }),
    { ...good, vnp_SecureHash: undefined },
  ];
  for (const params of forged) {
    const res = await sendResult(server, linh, params);
    assertError(res, 400, 'VALIDATION_ERROR');
    assert.ok(res.body.error.fields?.vnp_SecureHash, res.text);
  }
  assert.deepEqual(await bookingRow(server.pool, 'GS-9003'), unpaid);
  const ok = await sendResult(server, linh, good);
  assert.equal(ok.status, 200, ok.text);
});

test('R8 a correct signature over another amount is 409 and changes nothing', async () => {
  await pendingBooking(server.pool, 'GS-9004', '2026-11-06');
  const payment = await startPayment(server, linh, 'GS-9004');
  const res = await sendResult(server, linh, resultFor(payment, { change: { vnp_Amount: '100000' } }));
  assertError(res, 409, 'CONFLICT');
  assert.deepEqual(await bookingRow(server.pool, 'GS-9004'), unpaid);
  const ok = await sendResult(server, linh, resultFor(payment));
  assert.equal(ok.status, 200, ok.text);
});

test('R8 the same result twice answers the same and is applied once', async () => {
  await pendingBooking(server.pool, 'GS-9005', '2026-11-10');
  const payment = await startPayment(server, linh, 'GS-9005');
  const params = resultFor(payment);
  const first = await sendResult(server, linh, params);
  const second = await sendResult(server, linh, params);
  assert.equal(first.status, 200, first.text);
  assert.equal(second.status, 200, second.text);
  assert.deepEqual(second.body, first.body);
  assert.equal(await paymentRows('GS-9005'), 1);
  assert.equal(await count(server.pool, 'jobs', 'GS-9005'), 3);
  assert.equal(await count(server.pool, 'reminders', 'GS-9005'), 1);
});

test('R8 a cancelled or failed result fails the payment, changes nothing, and a new payment can start', async () => {
  await pendingBooking(server.pool, 'GS-9006', '2026-11-11');
  const payment = await startPayment(server, linh, 'GS-9006');
  const res = await sendResult(server, linh, resultFor(payment, { code: '24' }));
  assert.equal(res.status, 200, res.text);
  assert.equal(res.body.payment.status, 'failed');
  assert.equal(res.body.payment.message, 'Thanh toán không thành công, booking vẫn chờ cọc.');
  assert.deepEqual(await bookingRow(server.pool, 'GS-9006'), unpaid);
  const next = await startPayment(server, linh, 'GS-9006');
  assert.notEqual(paramsOf(next).vnp_TxnRef, paramsOf(payment).vnp_TxnRef);
});

test('R8 while a payment is pending, a second one is 409 with its time, and the first keeps its URL', async () => {
  await pendingBooking(server.pool, 'GS-9007', '2026-11-12');
  const payment = await startPayment(server, linh, 'GS-9007');
  const again = await api(server, 'POST', '/api/payments', {
    token: linh,
    body: { bookingId: 'GS-9007', kind: 'deposit' },
  });
  assertError(again, 409, 'CONFLICT');
  assert.ok(again.body.error.message.includes(payment.expiresAt.slice(11, 16)), again.text);
  const read = await api(server, 'GET', `/api/payments/${payment.id}`, { token: linh });
  assert.equal(read.status, 200, read.text);
  assert.equal(read.body.paymentUrl, payment.paymentUrl);
  assert.equal(await paymentRows('GS-9007'), 1);
});

test('R8 a success that arrives after expiry is 409: the payment stays failed and the money is recorded as late', async () => {
  await pendingBooking(server.pool, 'GS-9008', '2026-11-13');
  const payment = await startPayment(server, linh, 'GS-9008');
  const params = resultFor(payment);
  await server.pool.query(
    `UPDATE payments SET created_at = now() - interval '20 minutes', expires_at = now() - interval '5 minutes'
     WHERE id = $1`,
    [payment.id],
  );
  const res = await sendResult(server, linh, params);
  assertError(res, 409, 'CONFLICT');
  const read = await api(server, 'GET', `/api/payments/${payment.id}`, { token: linh });
  assert.equal(read.body.status, 'failed');
  assert.equal(read.body.paymentUrl, null);
  assert.equal(read.body.receivedLateAmount, 540000);
  assert.ok(read.body.receivedLateAt);
  assert.deepEqual(await bookingRow(server.pool, 'GS-9008'), unpaid);
});

test('R8 the unsigned test-gateway route is gone: {"result":"success"} changes nothing', async () => {
  await pendingBooking(server.pool, 'GS-9009', '2026-11-17');
  const payment = await startPayment(server, linh, 'GS-9009');
  const res = await api(server, 'POST', `/api/payments/${payment.id}/result`, {
    token: linh,
    body: { result: 'success' },
  });
  assertError(res, 404, 'NOT_FOUND');
  assert.deepEqual(await bookingRow(server.pool, 'GS-9009'), unpaid);
  const ok = await sendResult(server, linh, resultFor(payment));
  assert.equal(ok.status, 200, ok.text);
});

test('R8 the 70% is the server’s amount, only after the shoot is done and the photos are chosen', async () => {
  const customer2 = await login(server, 'customer2');
  const early = await api(server, 'POST', '/api/payments', {
    token: customer2,
    body: { bookingId: 'GS-1022', kind: 'remainder' },
  });
  assertError(early, 409, 'CONFLICT');
  await server.pool.query(
    `INSERT INTO selections (booking_id, preview_id) VALUES ('GS-1022', 'prv-gs-1022-1'), ('GS-1022', 'prv-gs-1022-2')`,
  );
  const payment = await startPayment(server, customer2, 'GS-1022', 'remainder', { amount: 1 });
  assert.equal(payment.amount, 1260000);
  assert.equal(paramsOf(payment).vnp_Amount, '126000000');
  const res = await sendResult(server, customer2, resultFor(payment));
  assert.equal(res.status, 200, res.text);
  assert.equal(res.body.booking.payment.remainderStatus, 'paid');
  assert.equal((await bookingRow(server.pool, 'GS-1022')).status, 'Đã đặt lịch');
});

test('S4 only the booking’s customer can start, read or apply its payment', async () => {
  await pendingBooking(server.pool, 'GS-9010', '2026-11-18');
  const customer2 = await login(server, 'customer2');
  const thao = await login(server, 'thao');
  const body = { bookingId: 'GS-9010', kind: 'deposit' };
  assertError(await api(server, 'POST', '/api/payments', { body }), 401, 'UNAUTHENTICATED');
  assertError(await api(server, 'POST', '/api/payments', { token: thao, body }), 403, 'FORBIDDEN');
  assertError(await api(server, 'POST', '/api/payments', { token: customer2, body }), 404, 'NOT_FOUND');
  const payment = await startPayment(server, linh, 'GS-9010');
  assertError(await api(server, 'GET', `/api/payments/${payment.id}`, { token: customer2 }), 404, 'NOT_FOUND');
  assertError(await sendResult(server, customer2, resultFor(payment)), 404, 'NOT_FOUND');
  assertError(await sendResult(server, undefined, resultFor(payment)), 401, 'UNAUTHENTICATED');
  assert.deepEqual(await bookingRow(server.pool, 'GS-9010'), unpaid);
  const list = await api(server, 'GET', '/api/payments', { token: customer2 });
  assert.equal(list.status, 200);
  assert.ok(
    list.body.every((p) => p.customerId === 'u-customer2'),
    list.text,
  );
  const ok = await sendResult(server, linh, resultFor(payment));
  assert.equal(ok.status, 200, ok.text);
});

test('R8 the same result sent twice at the same moment is applied once and never answers 500', async () => {
  await pendingBooking(server.pool, 'GS-9011', '2026-11-19');
  const payment = await startPayment(server, linh, 'GS-9011');
  const params = resultFor(payment);
  const [first, second] = await Promise.all([sendResult(server, linh, params), sendResult(server, linh, params)]);
  assert.equal(first.status, 200, first.text);
  assert.equal(second.status, 200, second.text);
  assert.deepEqual(second.body, first.body);
  assert.equal(await paymentRows('GS-9011'), 1);
  assert.equal(await count(server.pool, 'jobs', 'GS-9011'), 3);
  assert.equal(await count(server.pool, 'reminders', 'GS-9011'), 1);
});

test('R8 a success for a cancelled booking is recorded as money to refund, and holds nothing', async () => {
  await pendingBooking(server.pool, 'GS-9012', '2026-11-20');
  const payment = await startPayment(server, linh, 'GS-9012');
  await server.pool.query(`UPDATE bookings SET status = 'Đã hủy' WHERE id = 'GS-9012'`);
  const res = await sendResult(server, linh, resultFor(payment));
  assert.equal(res.status, 200, res.text);
  assert.equal(res.body.payment.status, 'succeeded');
  assert.equal(res.body.booking.status, 'Đã hủy');
  assert.equal(res.body.booking.payment.depositStatus, 'paid');
  assert.match(res.body.payment.message, /Đã hủy.*hoàn tiền ngoài hệ thống/);
  assert.equal(await count(server.pool, 'jobs', 'GS-9012'), 0);
  assert.equal(await count(server.pool, 'reminders', 'GS-9012'), 0);
});

test('R8 a result for a Hoàn thành booking is 409 and changes nothing', async () => {
  await pendingBooking(server.pool, 'GS-9013', '2026-11-26');
  await pendingBooking(server.pool, 'GS-9014', '2026-11-27');
  const done = await startPayment(server, linh, 'GS-9013');
  const open = await startPayment(server, linh, 'GS-9014');
  await server.pool.query(`UPDATE bookings SET status = 'Hoàn thành' WHERE id = 'GS-9013'`);
  const res = await sendResult(server, linh, resultFor(done));
  assertError(res, 409, 'CONFLICT');
  assert.deepEqual(await bookingRow(server.pool, 'GS-9013'), { ...unpaid, status: 'Hoàn thành' });
  assert.equal(await count(server.pool, 'jobs', 'GS-9013'), 0);
  const ok = await sendResult(server, linh, resultFor(open));
  assert.equal(ok.status, 200, ok.text);
});
