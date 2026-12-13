// S1 — input validation, SQL injection, repeated query params (Q4), and excludeBookingId (Q3) on 04-schedule.md.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, assertError, login, startServer } from './helpers.js';

const ATTACKS = ["' OR 1=1 --", "'; DROP TABLE staff; --", "makeup' UNION SELECT password_hash FROM users --"];
const ALL_STAFF = [
  { id: 'u-mai', name: 'Mai', specialty: 'makeup' },
  { id: 'u-tuan', name: 'Tuấn', specialty: 'photographer' },
  { id: 'u-staff3', name: 'Hoàng Gia Huy', specialty: 'photographer' },
];

let server;
let thao;

before(async () => {
  server = await startServer();
  thao = await login(server, 'thao');
});

after(async () => {
  await server.close();
});

test('S1-01 GET /api/staff filters by makeup or photographer in seed order and rejects invalid specialty', async () => {
  const makeup = await api(server, 'GET', '/api/staff?specialty=makeup', { token: thao });
  assert.equal(makeup.status, 200, makeup.text);
  assert.deepEqual(makeup.body, [{ id: 'u-mai', name: 'Mai', specialty: 'makeup' }]);

  const photo = await api(server, 'GET', '/api/staff?specialty=photographer', { token: thao });
  assert.equal(photo.status, 200, photo.text);
  assert.deepEqual(photo.body, [
    { id: 'u-tuan', name: 'Tuấn', specialty: 'photographer' },
    { id: 'u-staff3', name: 'Hoàng Gia Huy', specialty: 'photographer' },
  ]);

  const invalid = await api(server, 'GET', '/api/staff?specialty=editor', { token: thao });
  assertError(invalid, 400, 'VALIDATION_ERROR');
  assert.equal(invalid.body.error.fields?.specialty, 'Chuyên môn không hợp lệ.');
});

test('S1-02 GET /api/staff refuses empty, SQL injection, and repeated specialty, and ignores bracket keys (Q4)', async () => {
  for (const bad of ['', ...ATTACKS]) {
    const res = await api(server, 'GET', `/api/staff?specialty=${encodeURIComponent(bad)}`, { token: thao });
    assertError(res, 400, 'VALIDATION_ERROR');
    assert.equal(res.body.error.fields?.specialty, 'Chuyên môn không hợp lệ.');
  }

  for (const query of ['specialty=makeup&specialty=editor', 'specialty=editor&specialty=makeup']) {
    const res = await api(server, 'GET', `/api/staff?${query}`, { token: thao });
    assertError(res, 400, 'VALIDATION_ERROR');
    assert.equal(res.body.error.fields?.specialty, 'Chuyên môn không hợp lệ.');
  }

  const bracket = await api(server, 'GET', '/api/staff?specialty[]=makeup', { token: thao });
  assert.equal(bracket.status, 200, bracket.text);
  assert.deepEqual(bracket.body, ALL_STAFF);
});

test('S1-03 GET /api/schedule refuses missing, empty, malformed, impossible, SQL, repeated, and bracket date (Q4)', async () => {
  const badPaths = [
    '/api/schedule',
    '/api/schedule?date=',
    '/api/schedule?date=24-10-2026',
    '/api/schedule?date=2026/10/24',
    '/api/schedule?date=2026-02-29',
    '/api/schedule?date=2026-10-32',
    ...ATTACKS.map((a) => `/api/schedule?date=${encodeURIComponent(a)}`),
    '/api/schedule?date=2026-10-25&date=2026-02-29',
    '/api/schedule?date=2026-02-29&date=2026-10-25',
    '/api/schedule?date[]=2026-10-25',
  ];

  for (const path of badPaths) {
    const res = await api(server, 'GET', path, { token: thao });
    assertError(res, 400, 'VALIDATION_ERROR');
    assert.equal(res.body.error.fields?.date, 'Ngày theo dạng YYYY-MM-DD.', path);
  }

  const ok = await api(server, 'GET', '/api/schedule?date=2026-10-25', { token: thao });
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ok.body.date, '2026-10-25');
  assert.deepEqual(ok.body.blocks, []);
});

test('S1-04 POST /api/schedule/check returns the exact contract 4-field validation error', async () => {
  const res = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '24/10/2026',
      shoot: { from: '16:00', to: '14:00', staffId: 'u-nobody', roomId: 'r-z' },
    },
  });
  assertError(res, 400, 'VALIDATION_ERROR');
  assert.deepEqual(res.body.error.fields, {
    date: 'Ngày theo dạng YYYY-MM-DD.',
    'shoot.to': 'Giờ kết thúc phải sau giờ bắt đầu.',
    'shoot.staffId': 'Không có nhân viên này.',
    'shoot.roomId': 'Không có phòng này.',
  });

  const ok = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-25',
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ok.body.available, true);
});

test('S1-05 POST /api/schedule/check handles missing, malformed, and wrong-type container bodies with leaf field errors (Q4)', async () => {
  const rootLeafFields = {
    date: 'Ngày theo dạng YYYY-MM-DD.',
    'shoot.from': 'Giờ theo dạng HH:MM.',
    'shoot.to': 'Giờ theo dạng HH:MM.',
    'shoot.staffId': 'Không có nhân viên này.',
    'shoot.roomId': 'Không có phòng này.',
  };

  const noBody = await api(server, 'POST', '/api/schedule/check', { token: thao });
  assertError(noBody, 400, 'VALIDATION_ERROR');
  assert.deepEqual(noBody.body.error.fields, rootLeafFields);

  for (const body of [{}, []]) {
    const res = await api(server, 'POST', '/api/schedule/check', { token: thao, body });
    assertError(res, 400, 'VALIDATION_ERROR');
    assert.deepEqual(res.body.error.fields, rootLeafFields);
  }

  const nullBody = await api(server, 'POST', '/api/schedule/check', { token: thao, body: null });
  assertError(nullBody, 400, 'VALIDATION_ERROR');

  const brokenJson = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    raw: '{',
    headers: { 'content-type': 'application/json' },
  });
  assertError(brokenJson, 400, 'VALIDATION_ERROR');

  for (const badShoot of [[], 'x', 123]) {
    const res = await api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: { date: '2026-10-25', shoot: badShoot },
    });
    assertError(res, 400, 'VALIDATION_ERROR');
    assert.deepEqual(res.body.error.fields, {
      'shoot.from': 'Giờ theo dạng HH:MM.',
      'shoot.to': 'Giờ theo dạng HH:MM.',
      'shoot.staffId': 'Không có nhân viên này.',
      'shoot.roomId': 'Không có phòng này.',
    });
  }

  for (const badMakeup of [[], 'x', 123]) {
    const res = await api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: {
        date: '2026-10-25',
        makeup: badMakeup,
        shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
      },
    });
    assertError(res, 400, 'VALIDATION_ERROR');
    assert.deepEqual(res.body.error.fields, {
      'makeup.from': 'Giờ theo dạng HH:MM.',
      'makeup.to': 'Giờ theo dạng HH:MM.',
      'makeup.staffId': 'Không có nhân viên này.',
    });
  }

  const ok = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-25',
      makeup: { from: '09:00', to: '10:00', staffId: 'u-mai' },
      shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ok.body.available, true);
});

test('S1-06 POST /api/schedule/check validates nested leaf fields for date, time, staffId, and roomId', async () => {
  const badDateNum = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: 20261025,
      shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assertError(badDateNum, 400, 'VALIDATION_ERROR');
  assert.equal(badDateNum.body.error.fields?.date, 'Ngày theo dạng YYYY-MM-DD.');

  const badDateImpossible = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-02-29',
      shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assertError(badDateImpossible, 400, 'VALIDATION_ERROR');
  assert.equal(badDateImpossible.body.error.fields?.date, 'Ngày theo dạng YYYY-MM-DD.');

  const badTimes = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-25',
      makeup: { from: '9:00', to: '25:00', staffId: 'u-linh' },
      shoot: { from: '10:00', to: '10:00', staffId: 'u-nobody', roomId: "' OR 1=1 --" },
    },
  });
  assertError(badTimes, 400, 'VALIDATION_ERROR');
  assert.deepEqual(badTimes.body.error.fields, {
    'makeup.from': 'Giờ theo dạng HH:MM.',
    'makeup.to': 'Giờ theo dạng HH:MM.',
    'makeup.staffId': 'Không có nhân viên này.',
    'shoot.to': 'Giờ kết thúc phải sau giờ bắt đầu.',
    'shoot.staffId': 'Không có nhân viên này.',
    'shoot.roomId': 'Không có phòng này.',
  });

  const ok = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-25',
      makeup: { from: '09:00', to: '10:00', staffId: 'u-mai' },
      shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ok.body.available, true);
});

test('S1-Q3 excludeBookingId rejects non-string/blank with 400 and ignores null or unknown id with 200', async () => {
  const base = {
    date: '2026-10-24',
    makeup: null,
    shoot: { from: '08:00', to: '12:00', staffId: 'u-mai', roomId: 'r-a' },
  };

  for (const excludeBookingId of [123, '', '   ', [], {}]) {
    const res = await api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: { ...base, excludeBookingId },
    });
    assertError(res, 400, 'VALIDATION_ERROR');
    assert.equal(res.body.error.fields?.excludeBookingId, 'Mã booking không hợp lệ.');
  }

  for (const excludeBookingId of [null, 'GS-9999']) {
    const res = await api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: { ...base, excludeBookingId },
    });
    assert.equal(res.status, 200, res.text);
    assert.equal(res.body.available, false);
    assert.ok(res.body.conflicts.some((c) => c.who === 'Mai' && c.kind === 'staff'));
  }
});
