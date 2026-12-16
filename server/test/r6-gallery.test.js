// R6: the 70% only after the shoot and the photo choice; Nhận ảnh only when all is paid and the file link is there,
// and it makes the booking and its conversation Hoàn thành (09-gallery.md). The file link is set in the database, so
// these tests hold 09's rules alone.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { seed } from '../src/db/seed.js';
import { api, assertError, login, startServer } from './helpers.js';
import { resultFor, sendResult, startPayment, useTestVnpay } from './vnpay.js';

process.env.APP_NOW = '2026-10-23T14:00:00+07:00';
useTestVnpay();

const server = await startServer();
const tokens = {};
for (const name of ['customer2', 'thao']) tokens[name] = await login(server, name);
const { customer2, thao } = tokens;

beforeEach(async () => {
  await seed(server.pool);
});
after(async () => {
  await server.close();
});

const CHOICE = ['prv-gs-1022-1', 'prv-gs-1022-2'];
const choose = (id, previewIds) =>
  api(server, 'PUT', `/api/bookings/${id}/selection`, { token: customer2, body: { previewIds } });
const remainder = (bookingId) =>
  api(server, 'POST', '/api/payments', { token: customer2, body: { bookingId, kind: 'remainder' } });
const receive = (id) => api(server, 'POST', `/api/bookings/${id}/receive`, { token: customer2 });
function ok(res, status = 200) {
  assert.equal(res.status, status, res.text);
  return res.body;
}
const sql = (text, params) => server.pool.query(text, params);
const setStatus = (id, status) => sql('UPDATE bookings SET status = $2 WHERE id = $1', [id, status]);
const setLink = (id) =>
  sql('UPDATE bookings SET file_link = $2 WHERE id = $1', [id, `https://drive.gradstudio.test/${id}`]);
const row = async (id) =>
  (await sql('SELECT status, remainder_status, file_link FROM bookings WHERE id = $1', [id])).rows[0];
const conversationStatus = async (id) =>
  ok(await api(server, 'GET', `/api/conversations/${id}`, { token: thao })).status;

test('R6 the 70% waits for the shoot job to be Hoàn thành', async () => {
  ok(await choose('GS-1022', CHOICE));
  for (const status of ['Đang làm', 'Chưa bắt đầu']) {
    await sql(`UPDATE jobs SET status = $1 WHERE id = 'job-gs-1022-shoot'`, [status]);
    assertError(await remainder('GS-1022'), 409, 'CONFLICT');
  }
  await sql(`UPDATE jobs SET status = 'Hoàn thành' WHERE id = 'job-gs-1022-shoot'`);
  ok(await remainder('GS-1022'), 201);
});

// The refusal without a choice is also in r8-vnpay.test.js; here the choice is the one saved through PUT.
test('R6 the 70% waits for a photo choice saved through the gallery', async () => {
  assertError(await remainder('GS-1022'), 409, 'CONFLICT');
  ok(await choose('GS-1022', CHOICE));
  ok(await remainder('GS-1022'), 201);
});

test('R6 Nhận ảnh is refused before the 70% is paid, even with the file link there', async () => {
  await setLink('GS-1022');
  const before = await row('GS-1022');
  assertError(await receive('GS-1022'), 409, 'CONFLICT');
  assert.deepEqual(await row('GS-1022'), before);
});

test('R6 Nhận ảnh is refused until the studio has added the file link', async () => {
  const before = await row('GS-1019');
  assertError(await receive('GS-1019'), 409, 'CONFLICT');
  assert.deepEqual(await row('GS-1019'), before);
  await setLink('GS-1019');
  assert.equal(ok(await receive('GS-1019')).status, 'Hoàn thành');
});

test('R6 Nhận ảnh is refused for a booking that is not Đã đặt lịch', async () => {
  await setLink('GS-1019');
  for (const status of ['Chờ cọc 30%', 'Đã hủy', 'Hoàn thành']) {
    await setStatus('GS-1019', status);
    assertError(await receive('GS-1019'), 409, 'CONFLICT');
    assert.equal((await row('GS-1019')).status, status);
  }
  await setStatus('GS-1019', 'Đã đặt lịch');
  ok(await receive('GS-1019'));
});

test('R6 choice, signed 70%, file link and Nhận ảnh complete the booking and its conversation', async () => {
  ok(await choose('GS-1022', CHOICE));
  const payment = await startPayment(server, customer2, 'GS-1022', 'remainder');
  ok(await sendResult(server, customer2, resultFor(payment)));
  await setLink('GS-1022');
  const others = [await conversationStatus('c-anh'), await conversationStatus('c-uyen')];

  const done = ok(await receive('GS-1022'));
  assert.equal(done.id, 'GS-1022');
  assert.equal(done.status, 'Hoàn thành');
  assert.equal(done.payment.remainderStatus, 'paid');
  assert.deepEqual(ok(await api(server, 'GET', '/api/bookings/GS-1022', { token: customer2 })), done);
  assert.equal(await conversationStatus('c-customer2'), 'Hoàn thành');
  assert.deepEqual([await conversationStatus('c-anh'), await conversationStatus('c-uyen')], others);

  assertError(await receive('GS-1022'), 409, 'CONFLICT');
  const message = await api(server, 'POST', '/api/conversations', { token: customer2, body: { text: 'Em cảm ơn ạ.' } });
  assert.ok(message.status === 200 || message.status === 201, message.text);
  assert.notEqual(message.body.id, 'c-customer2');
});

// Holds the booking's row, completes it, and lets the request run into it.
async function whileItIsCompleted(id, request) {
  const client = await server.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT 1 FROM bookings WHERE id = $1 FOR UPDATE', [id]);
    await client.query(`UPDATE bookings SET status = 'Hoàn thành' WHERE id = $1`, [id]);
    let done = false;
    const answer = request().finally(() => {
      done = true;
    });
    for (let i = 0; i < 100 && !done; i += 1) {
      const waiting = await server.pool.query(
        `SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`,
      );
      if (waiting.rowCount > 0) break;
      await sleep(50);
    }
    await client.query('COMMIT');
    return await answer;
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
}

test('R6 Nhận ảnh is taken once, also when two arrive together', { timeout: 20000 }, async () => {
  await setLink('GS-1019');
  assertError(await whileItIsCompleted('GS-1019', () => receive('GS-1019')), 409, 'CONFLICT');
  for (let round = 0; round < 5; round += 1) {
    await setStatus('GS-1019', 'Đã đặt lịch');
    const answers = await Promise.all([receive('GS-1019'), receive('GS-1019')]);
    assert.deepEqual(answers.map((a) => a.status).sort(), [200, 409]);
  }
});

// Added beside the tests written first: the code these two hold was built with 05 and 06.
test('R6 a PATCH of the booking cannot make it Hoàn thành', async () => {
  await api(server, 'PATCH', '/api/bookings/GS-1022', {
    token: thao,
    body: { sessionType: 'Tốt nghiệp nhóm', status: 'Hoàn thành' },
  });
  assert.equal((await row('GS-1022')).status, 'Đã đặt lịch');
});

test('R6 no 70% and no deposit on a booking that is Hoàn thành or Đã hủy', async () => {
  await sql(
    `INSERT INTO selections (booking_id, preview_id) VALUES ('GS-1022', 'prv-gs-1022-1'), ('GS-1022', 'prv-gs-1022-2')`,
  );
  for (const status of ['Hoàn thành', 'Đã hủy']) {
    await setStatus('GS-1022', status);
    const before = await row('GS-1022');
    assertError(await remainder('GS-1022'), 409, 'CONFLICT');
    assert.deepEqual(await row('GS-1022'), before);
  }
  await setStatus('GS-1022', 'Đã đặt lịch');
  ok(await remainder('GS-1022'), 201);

  // The 70% is also refused for not being Đã đặt lịch; for a deposit only the closed status stops it.
  await sql(`UPDATE bookings SET deposit_status = 'unpaid' WHERE id = 'GS-1022'`);
  const deposit = () =>
    api(server, 'POST', '/api/payments', { token: customer2, body: { bookingId: 'GS-1022', kind: 'deposit' } });
  for (const status of ['Hoàn thành', 'Đã hủy']) {
    await setStatus('GS-1022', status);
    const before = await row('GS-1022');
    assertError(await deposit(), 409, 'CONFLICT');
    assert.deepEqual(await row('GS-1022'), before);
  }
  await setStatus('GS-1022', 'Chờ cọc 30%');
  ok(await deposit(), 201);
});
