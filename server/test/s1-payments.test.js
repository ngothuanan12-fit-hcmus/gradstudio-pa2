// S1 — SQL and wrong types on the payment routes (06-payments.md): text that looks like SQL stays text, a value of the
// wrong type is refused, nothing answers 500 and nothing changes. Each test also sends a request that must succeed.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, login, startServer } from './helpers.js';
import { bookingRow, pendingBooking, resultFor, sendResult, sign, startPayment, useTestVnpay } from './vnpay.js';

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

const ATTACKS = ["' OR 1=1 --", "'; DROP TABLE payments; --", "pay-1' UNION SELECT password_hash FROM users --"];
const unpaid = { status: 'Chờ cọc 30%', deposit_status: 'unpaid', remainder_status: 'unpaid' };

// How many rows each table the payment routes touch holds.
async function sizes() {
  const { rows } = await server.pool.query(
    `SELECT (SELECT count(*) FROM payments)::int AS payments, (SELECT count(*) FROM bookings)::int AS bookings,
            (SELECT count(*) FROM users)::int AS users, (SELECT count(*) FROM jobs)::int AS jobs`,
  );
  return rows[0];
}

function refused(res, allowed, what) {
  assert.ok(allowed.includes(res.status), `${what} answered ${res.status} ${res.text}`);
  assert.equal(typeof res.body?.error?.code, 'string', `${what}: not the error shape: ${res.text}`);
}

test('S1 SQL and wrong types in POST /api/payments are refused and add nothing', async () => {
  await pendingBooking(server.pool, 'GS-9201', '2026-12-01');
  const before = await sizes();
  for (const attack of ATTACKS) {
    const byId = await api(server, 'POST', '/api/payments', {
      token: linh,
      body: { bookingId: attack, kind: 'deposit' },
    });
    refused(byId, [400, 404], `bookingId ${attack}`);
    const byKind = await api(server, 'POST', '/api/payments', {
      token: linh,
      body: { bookingId: 'GS-9201', kind: attack },
    });
    refused(byKind, [400], `kind ${attack}`);
  }
  for (const bookingId of [9201, ['GS-9201'], { id: 'GS-9201' }, true, null]) {
    const res = await api(server, 'POST', '/api/payments', { token: linh, body: { bookingId, kind: 'deposit' } });
    refused(res, [400], `bookingId ${JSON.stringify(bookingId)}`);
  }
  for (const body of [[], 'GS-9201', 1]) {
    const res = await api(server, 'POST', '/api/payments', { token: linh, body });
    refused(res, [400], `body ${JSON.stringify(body)}`);
  }
  assert.deepEqual(await sizes(), before);
  await startPayment(server, linh, 'GS-9201');
});

test('S1 SQL in the booking filter and the payment id finds nothing', async () => {
  await pendingBooking(server.pool, 'GS-9202', '2026-12-02');
  await startPayment(server, linh, 'GS-9202');
  const thao = await login(server, 'thao');
  const before = await sizes();
  for (const attack of ATTACKS) {
    const q = encodeURIComponent(attack);
    for (const token of [linh, thao]) {
      refused(await api(server, 'GET', `/api/payments?bookingId=${q}`, { token }), [400, 404], `filter ${attack}`);
      refused(await api(server, 'GET', `/api/payments/${q}`, { token }), [404], `payment id ${attack}`);
    }
  }
  const twice = await api(server, 'GET', '/api/payments?bookingId=GS-9202&bookingId=GS-1022', { token: linh });
  refused(twice, [400, 404], 'bookingId given twice');
  assert.deepEqual(await sizes(), before);
  const own = await api(server, 'GET', '/api/payments?bookingId=GS-9202', { token: linh });
  assert.equal(own.status, 200, own.text);
  assert.equal(own.body.length, 1);
});

test('S1 SQL and wrong types in a VNPay result are refused and change nothing, even when signed', async () => {
  await pendingBooking(server.pool, 'GS-9203', '2026-12-03');
  const payment = await startPayment(server, linh, 'GS-9203');
  const good = resultFor(payment);
  const before = await sizes();
  // A correct signature over SQL reaches the lookup: it must be read as a reference that does not exist.
  for (const attack of ATTACKS) {
    const res = await sendResult(server, linh, resultFor(payment, { change: { vnp_TxnRef: attack } }));
    refused(res, [404], `signed vnp_TxnRef ${attack}`);
  }
  const text = resultFor(payment, { change: { vnp_Amount: '54000000 OR 1=1' } });
  refused(await sendResult(server, linh, text), [400, 409], 'signed vnp_Amount with SQL');
  const odd = [
    { ...good, vnp_TxnRef: [good.vnp_TxnRef] },
    { ...good, vnp_Amount: 54000000 },
    { ...good, vnp_ResponseCode: { code: '00' } },
    { ...good, vnp_SecureHash: 1 },
    { ...good, vnp_SecureHash: [good.vnp_SecureHash] },
    [good],
    'vnp_TxnRef=1',
    {},
  ];
  for (const body of odd) refused(await sendResult(server, linh, body), [400], JSON.stringify(body).slice(0, 80));
  // A required parameter left out of an otherwise correctly signed result.
  const rest = { ...good };
  delete rest.vnp_ResponseCode;
  delete rest.vnp_SecureHash;
  refused(await sendResult(server, linh, { ...rest, vnp_SecureHash: sign(rest) }), [400], 'no vnp_ResponseCode');
  assert.deepEqual(await sizes(), before);
  assert.deepEqual(await bookingRow(server.pool, 'GS-9203'), unpaid);
  const ok = await sendResult(server, linh, good);
  assert.equal(ok.status, 200, ok.text);
});
