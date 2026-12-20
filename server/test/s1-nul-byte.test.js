// S1, a NUL byte: PostgreSQL cannot store one in text, so a value carrying it must be refused before any query. A
// text field answers 400 on that field; an id answers 404, as an id that does not exist. Each request below
// answered 500 on main (6a2d621) when this file was written. Sign-in is checked first: on a route that needs it,
// the same request without a token is 401. The error handler keeps a last net for the codes PostgreSQL gives
// (22021 in text, 22P05 in jsonb).
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { after, beforeEach, test } from 'node:test';
import express from 'express';
import { seed } from '../src/db/seed.js';
import { errorHandler } from '../src/middleware/errors.js';
import { api, assertError, login, startServer } from './helpers.js';
import { paramsOf, pendingBooking, resultFor, sendResult, startPayment, useTestVnpay } from './vnpay.js';

process.env.APP_NOW = '2026-10-23T14:00:00+07:00';
useTestVnpay();

const server = await startServer();
const tokens = {};
for (const name of ['linh', 'customer2', 'thao', 'mai']) tokens[name] = await login(server, name);
const { linh, customer2, thao, mai } = tokens;

beforeEach(async () => {
  await seed(server.pool);
});
after(async () => {
  await server.close();
});

const NUL = '\u0000';
const q = async (sql, params) => (await server.pool.query(sql, params)).rows;
const bookingRows = () => q('SELECT * FROM bookings ORDER BY id');
const paymentRows = () => q('SELECT id, booking_id, status FROM payments ORDER BY id');
const count = async (table) => (await q(`SELECT count(*)::int AS n FROM ${table}`))[0].n;

function ok(res, status = 200) {
  assert.equal(res.status, status, res.text);
  return res.body;
}
function refused(res, keys) {
  assertError(res, 400, 'VALIDATION_ERROR');
  assert.deepEqual(Object.keys(res.body.error.fields ?? {}).sort(), [...keys].sort(), res.text);
}
const notFound = (res) => assertError(res, 404, 'NOT_FOUND');
// The same request with no token: sign-in comes before any check of the NUL byte.
const signInFirst = (res) => assertError(res, 401, 'UNAUTHENTICATED');
const anonymous = (method, path, body) => api(server, method, path, { body });

// A conversation whose time the customer agreed, so POST /api/bookings can create from it.
async function agreedConversation(id) {
  await q(
    `INSERT INTO conversations (id, customer_id, status, booking_id) VALUES ($1, 'u-linh', 'Đã chốt lịch', NULL)`,
    [id],
  );
  await q(
    `INSERT INTO proposals (id, conversation_id, date, makeup, shoot, status) VALUES ($1, $2, '2026-11-25', $3, $4, 'agreed')`,
    [
      `p-${id}`,
      id,
      JSON.stringify({ from: '13:00', to: '14:00', staffId: 'u-mai' }),
      JSON.stringify({ from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' }),
    ],
  );
}
// A booking ready for its file link: both payments made and the edit job done (05-bookings.md, file-link).
async function linkReady(id) {
  await q(
    `INSERT INTO bookings (id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people,
       extras, date, shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id, status, deposit_status,
       deposit_paid_at, remainder_status, remainder_paid_at)
     VALUES ($1, NULL, 'u-linh', 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1, '[]'::jsonb,
       '2026-11-29', '14:00', '16:00', 'u-tuan', 'r-b', 'u-staff3', 'Đã đặt lịch', 'paid',
       '2026-10-15T10:00:00+07:00', 'paid', '2026-10-18T10:00:00+07:00')`,
    [id],
  );
  await q(
    `INSERT INTO jobs (id, booking_id, staff_id, role, date, time_from, time_to, room_name, status)
     VALUES ($1, $2, 'u-staff3', 'edit', '2026-11-29', '16:00', '18:00', NULL, 'Hoàn thành')`,
    [`job-${id.toLowerCase()}-edit`, id],
  );
}
// A 1×1 PNG.
const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010806000000' +
    '1f15c4890000000d49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);
// A `null` token sends the upload with no token at all.
function upload(bookingPath, token = mai) {
  const form = new FormData();
  form.append('file', new Blob([PNG], { type: 'image/png' }), 'preview.png');
  return api(server, 'POST', `/api/bookings/${bookingPath}/previews`, { token, raw: form });
}
// The accepted upload is taken away again, row and file: the seed does not empty UPLOAD_DIR, and a later file's
// upload gets the same preview id.
async function removePreview(id) {
  const [row] = await q('DELETE FROM previews WHERE id = $1 RETURNING stored_name', [id]);
  if (row) fs.rmSync(path.join(server.config.uploadDir, row.stored_name), { force: true });
}
const BOOKING = {
  conversationId: 'c-nul',
  serviceId: 'tot-nghiep',
  packageId: 'tot-nghiep-premium',
  sessionType: 'Tốt nghiệp nhóm',
  people: 1,
  makeupStaffId: 'u-mai',
  shootStaffId: 'u-tuan',
  editStaffId: 'u-tuan',
};

test('S1 a NUL byte in the sign-up name or e-mail is 400 on that field and creates nobody', async () => {
  const before = await count('users');
  const body = { name: 'Lý Văn Tâm', email: 'tam@gradstudio.test', password: 'tam-demo-2026' };
  const register = (b) => api(server, 'POST', '/api/auth/register', { body: b });
  refused(await register({ ...body, name: `Lý Văn${NUL}Tâm` }), ['name']);
  refused(await register({ ...body, email: `tam${NUL}@gradstudio.test` }), ['email']);
  assert.equal(await count('users'), before);
  ok(await register(body), 201);
});

test('S1 a NUL byte in the sign-in e-mail is 400 on the e-mail', async () => {
  const signIn = (email) => api(server, 'POST', '/api/auth/login', { body: { email, password: 'linh-demo' } });
  refused(await signIn(`linh${NUL}@gradstudio.test`), ['email']);
  ok(await signIn('linh@gradstudio.test'));
});

test('S1 a NUL byte in sessionType of PATCH /api/bookings/:id is 400 on sessionType and changes nothing', async () => {
  await pendingBooking(server.pool, 'GS-9301', '2026-11-20');
  const before = await bookingRows();
  const patch = (sessionType) => api(server, 'PATCH', '/api/bookings/GS-9301', { token: thao, body: { sessionType } });
  refused(await patch(`Tốt nghiệp${NUL}nhóm`), ['sessionType']);
  signInFirst(await anonymous('PATCH', '/api/bookings/GS-9301', { sessionType: `Tốt nghiệp${NUL}nhóm` }));
  assert.deepEqual(await bookingRows(), before);
  assert.equal(ok(await patch('Tốt nghiệp nhóm')).sessionType, 'Tốt nghiệp nhóm');
});

test('S1 a NUL byte in sessionType of POST /api/bookings is 400 on sessionType and creates nothing', async () => {
  await agreedConversation('c-nul');
  const before = await bookingRows();
  const create = (body) => api(server, 'POST', '/api/bookings', { token: thao, body });
  refused(await create({ ...BOOKING, sessionType: `Tốt nghiệp${NUL}nhóm` }), ['sessionType']);
  signInFirst(await anonymous('POST', '/api/bookings', { ...BOOKING, sessionType: `Tốt nghiệp${NUL}nhóm` }));
  assert.deepEqual(await bookingRows(), before);
  assert.equal(ok(await create(BOOKING), 201).sessionType, 'Tốt nghiệp nhóm');
});

test('S1 a NUL byte in fileLink of PUT /api/bookings/:id/file-link is 400 on fileLink and stores no link', async () => {
  await linkReady('GS-9303');
  const put = (fileLink) => api(server, 'PUT', '/api/bookings/GS-9303/file-link', { token: thao, body: { fileLink } });
  refused(await put(`https://drive.gradstudio.test/gs-9303${NUL}`), ['fileLink']);
  signInFirst(
    await anonymous('PUT', '/api/bookings/GS-9303/file-link', {
      fileLink: `https://drive.gradstudio.test/gs-9303${NUL}`,
    }),
  );
  assert.equal((await q(`SELECT file_link FROM bookings WHERE id = 'GS-9303'`))[0].file_link, null);
  ok(await put('https://drive.gradstudio.test/gs-9303'));
  assert.equal(
    (await q(`SELECT file_link FROM bookings WHERE id = 'GS-9303'`))[0].file_link,
    'https://drive.gradstudio.test/gs-9303',
  );
});

test('S1 a NUL byte in a booking or conversation id is 404 on the booking routes and changes nothing', async () => {
  await pendingBooking(server.pool, 'GS-9302', '2026-11-20');
  await linkReady('GS-9303');
  await agreedConversation('c-nul');
  const before = await bookingRows();
  const previews = await count('previews');
  notFound(await api(server, 'GET', '/api/bookings/GS-1022%00', { token: customer2 }));
  notFound(await api(server, 'PATCH', '/api/bookings/GS-9302%00', { token: thao, body: { people: 2 } }));
  notFound(await api(server, 'POST', '/api/bookings/GS-9302%00/cancel', { token: thao, body: {} }));
  const link = { fileLink: 'https://drive.gradstudio.test/gs-9303' };
  notFound(await api(server, 'PUT', '/api/bookings/GS-9303%00/file-link', { token: thao, body: link }));
  notFound(await upload('GS-1023%00'));
  notFound(
    await api(server, 'POST', '/api/bookings', { token: thao, body: { ...BOOKING, conversationId: `c-nul${NUL}` } }),
  );
  signInFirst(await anonymous('GET', '/api/bookings/GS-1022%00'));
  signInFirst(await anonymous('PATCH', '/api/bookings/GS-9302%00', { people: 2 }));
  signInFirst(await anonymous('POST', '/api/bookings/GS-9302%00/cancel', {}));
  signInFirst(await anonymous('PUT', '/api/bookings/GS-9303%00/file-link', link));
  signInFirst(await upload('GS-1023%00', null));
  signInFirst(await anonymous('POST', '/api/bookings', { ...BOOKING, conversationId: `c-nul${NUL}` }));
  assert.deepEqual(await bookingRows(), before);
  assert.equal(await count('previews'), previews);

  ok(await api(server, 'GET', '/api/bookings/GS-1022', { token: customer2 }));
  ok(await api(server, 'PATCH', '/api/bookings/GS-9302', { token: thao, body: { people: 2 } }));
  ok(await api(server, 'POST', '/api/bookings/GS-9302/cancel', { token: thao, body: {} }));
  ok(await api(server, 'PUT', '/api/bookings/GS-9303/file-link', { token: thao, body: link }));
  await removePreview(ok(await upload('GS-1023'), 201).id);
  ok(await api(server, 'POST', '/api/bookings', { token: thao, body: BOOKING }), 201);
});

test('S1 a NUL byte in a payment or booking id is 404 on the payment routes and changes nothing', async () => {
  await pendingBooking(server.pool, 'GS-9304', '2026-11-20');
  const before = await paymentRows();
  notFound(await api(server, 'GET', '/api/payments/pay-gs-1022-deposit%00', { token: customer2 }));
  notFound(await api(server, 'GET', '/api/payments?bookingId=GS-1022%00', { token: customer2 }));
  notFound(
    await api(server, 'POST', '/api/payments', { token: linh, body: { bookingId: `GS-9304${NUL}`, kind: 'deposit' } }),
  );
  signInFirst(await anonymous('GET', '/api/payments/pay-gs-1022-deposit%00'));
  signInFirst(await anonymous('GET', '/api/payments?bookingId=GS-1022%00'));
  signInFirst(await anonymous('POST', '/api/payments', { bookingId: `GS-9304${NUL}`, kind: 'deposit' }));
  assert.deepEqual(await paymentRows(), before);

  const payment = await startPayment(server, linh, 'GS-9304');
  const started = await paymentRows();
  const ref = paramsOf(payment).vnp_TxnRef;
  notFound(await sendResult(server, linh, resultFor(payment, { change: { vnp_TxnRef: `${ref}${NUL}` } })));
  signInFirst(await sendResult(server, undefined, resultFor(payment, { change: { vnp_TxnRef: `${ref}${NUL}` } })));
  assert.deepEqual(await paymentRows(), started);
  assert.equal((await q(`SELECT status FROM bookings WHERE id = 'GS-9304'`))[0].status, 'Chờ cọc 30%');

  ok(await api(server, 'GET', '/api/payments/pay-gs-1022-deposit', { token: customer2 }));
  ok(await api(server, 'GET', '/api/payments?bookingId=GS-1022', { token: customer2 }));
  ok(await sendResult(server, linh, resultFor(payment)));
});

test('S1 a NUL byte in bookingId of GET /api/reminders is 404', async () => {
  notFound(await api(server, 'GET', '/api/reminders?bookingId=GS-1022%00', { token: customer2 }));
  notFound(await api(server, 'GET', '/api/reminders?bookingId=GS-1022%00', { token: thao }));
  signInFirst(await anonymous('GET', '/api/reminders?bookingId=GS-1022%00'));
  assert.equal(ok(await api(server, 'GET', '/api/reminders?bookingId=GS-1022', { token: customer2 })).length, 1);
});

test('S1 a NUL byte in a job or preview id is 404, and in the bookingId filter of GET /api/jobs it is an unknown booking', async () => {
  const jobs = () => q('SELECT id, status FROM jobs ORDER BY id');
  const before = await jobs();
  const patch = (path) => api(server, 'PATCH', `/api/jobs/${path}`, { token: thao, body: { status: 'Đang làm' } });
  notFound(await patch('job-gs-1023-makeup%00'));
  signInFirst(await anonymous('PATCH', '/api/jobs/job-gs-1023-makeup%00', { status: 'Đang làm' }));
  assert.deepEqual(await jobs(), before);
  notFound(await api(server, 'GET', '/api/previews/prv-gs-1022-1%00', { token: customer2 }));
  signInFirst(await anonymous('GET', '/api/previews/prv-gs-1022-1%00'));

  // The filter answers as for a booking that does not exist: 200 and an empty list.
  const nul = await api(server, 'GET', '/api/jobs?bookingId=GS-1022%00', { token: thao });
  assert.equal(nul.status, 200, nul.text);
  assert.deepEqual(nul.body, []);
  signInFirst(await anonymous('GET', '/api/jobs?bookingId=GS-1022%00'));

  ok(await patch('job-gs-1023-makeup'));
  ok(await api(server, 'GET', '/api/previews/prv-gs-1022-1', { token: customer2 }));
  assert.ok(ok(await api(server, 'GET', '/api/jobs?bookingId=GS-1022', { token: thao })).length > 0);
});

test('S1 a NUL byte in excludeBookingId of POST /api/schedule/check is answered as an id that does not exist', async () => {
  // The contract's clash: make-up with Mai at 08:00 on 24/10/2026, while GS-1023 holds her 08:00–12:00.
  const body = {
    date: '2026-10-24',
    makeup: { from: '08:00', to: '09:00', staffId: 'u-mai' },
    shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
  };
  const check = (excludeBookingId) =>
    api(server, 'POST', '/api/schedule/check', { token: thao, body: { ...body, excludeBookingId } });
  const unknown = ok(await check('GS-9999'));
  assert.equal(unknown.available, false);
  const nul = ok(await check(`GS-1023${NUL}`));
  assert.equal(nul.available, false);
  assert.deepEqual(nul, unknown);
  signInFirst(await anonymous('POST', '/api/schedule/check', { ...body, excludeBookingId: `GS-1023${NUL}` }));
  assert.equal(ok(await check('GS-1023')).available, true);
});

// errorHandler mounted on a small Express app of its own and reached by a real HTTP request.
async function answerOf(error) {
  const app = express();
  app.get('/fail', (req, res, next) => next(error));
  app.use(errorHandler);
  const listener = app.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  try {
    return await api({ baseUrl: `http://127.0.0.1:${listener.address().port}` }, 'GET', '/fail');
  } finally {
    listener.closeAllConnections();
    await new Promise((resolve) => listener.close(resolve));
  }
}

test('S1 a NUL byte refused by PostgreSQL (22021 in text, 22P05 in jsonb) is a 400 in the error shape; any other database error is a 500', async () => {
  const quiet = console.error;
  console.error = () => {};
  try {
    const dbError = (code, message) => Object.assign(new Error(message), { code });
    for (const [code, message] of [
      ['22021', 'invalid byte sequence for encoding "UTF8": 0x00'],
      ['22P05', 'unsupported Unicode escape sequence'],
    ]) {
      const res = await answerOf(dbError(code, message));
      assertError(res, 400, 'VALIDATION_ERROR');
      assert.ok(!res.text.includes(message), `the database message reached the answer: ${res.text}`);
    }

    const other = await answerOf(dbError('57P01', 'terminating connection due to administrator command'));
    assertError(other, 500, 'SERVER_ERROR');
    assert.deepEqual(Object.keys(other.body), ['error']);
    assert.ok(!other.text.includes('administrator'), `the database message reached the answer: ${other.text}`);
  } finally {
    console.error = quiet;
  }
});
