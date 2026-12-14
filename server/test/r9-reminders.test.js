// R9 — reminders HTTP read (GET /api/reminders), CLI email delivery (`npm run reminders`), APP_NOW, idempotency,
// cancelled-booking skip, SMTP failure handling, and concurrent 2-process claim safety (07-reminders.md).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { api, login, startServer } from './helpers.js';

const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ISO_VN_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/;
const EXPECTED_KEYS = [
  'id',
  'bookingId',
  'customerId',
  'dueAt',
  'hoursBefore',
  'channels',
  'emailStatus',
  'emailSentAt',
  'message',
].sort();

let server;
let linh;
let customer2;
let thao;

before(async () => {
  server = await startServer();
  linh = await login(server, 'linh');
  customer2 = await login(server, 'customer2');
  thao = await login(server, 'thao');
});

after(async () => {
  await server.close();
});

// Minimal in-process SMTP server on 127.0.0.1:0 (no external network) for real nodemailer delivery tests.
async function startLocalSmtp({ delayMs = 0, rejectTo = [] } = {}) {
  const messages = [];
  const rejectedRecipients = [];
  const rejected = new Set(rejectTo.map((a) => a.toLowerCase()));
  const sockets = new Set();

  const smtp = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.write('220 gradstudio-test.local ESMTP\r\n');

    let buffer = '';
    let inData = false;
    let from = '';
    let to = [];

    const processBuffer = () => {
      while (true) {
        if (inData) {
          const endIdx = buffer.indexOf('\r\n.\r\n');
          if (endIdx === -1) return;
          const raw = buffer.slice(0, endIdx).replace(/\r\n\.\./g, '\r\n.');
          buffer = buffer.slice(endIdx + 5);
          inData = false;
          const snapshot = { from, to: [...to], raw };
          from = '';
          to = [];
          if (delayMs > 0) {
            setTimeout(() => {
              messages.push(snapshot);
              if (!socket.destroyed) socket.write('250 OK\r\n');
            }, delayMs);
            return;
          }
          messages.push(snapshot);
          socket.write('250 OK\r\n');
          continue;
        }

        const lineEnd = buffer.indexOf('\r\n');
        if (lineEnd === -1) return;
        const line = buffer.slice(0, lineEnd);
        buffer = buffer.slice(lineEnd + 2);
        const upper = line.toUpperCase();

        if (upper.startsWith('EHLO')) {
          socket.write('250-gradstudio-test.local\r\n250 OK\r\n');
        } else if (upper.startsWith('HELO') || upper.startsWith('NOOP')) {
          socket.write('250 OK\r\n');
        } else if (upper.startsWith('RSET')) {
          from = '';
          to = [];
          socket.write('250 OK\r\n');
        } else if (upper.startsWith('MAIL FROM:')) {
          const match = line.match(/<([^>]+)>/);
          from = match ? match[1] : line.slice(10).trim();
          socket.write('250 OK\r\n');
        } else if (upper.startsWith('RCPT TO:')) {
          const match = line.match(/<([^>]+)>/);
          const addr = (match ? match[1] : line.slice(8).trim()).toLowerCase();
          if (rejected.has(addr)) {
            rejectedRecipients.push(addr);
            socket.write('550 Mailbox unavailable\r\n');
          } else {
            to.push(addr);
            socket.write('250 OK\r\n');
          }
        } else if (upper === 'DATA') {
          inData = true;
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
        } else if (upper === 'QUIT') {
          socket.write('221 Bye\r\n');
          socket.end();
          return;
        } else {
          socket.write('250 OK\r\n');
        }
      }
    };

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      processBuffer();
    });
  });

  await new Promise((resolve, reject) => {
    smtp.listen(0, '127.0.0.1', resolve);
    smtp.on('error', reject);
  });

  return {
    host: '127.0.0.1',
    port: smtp.address().port,
    messages,
    rejectedRecipients,
    async close() {
      for (const s of sockets) s.destroy();
      await new Promise((resolve) => smtp.close(resolve));
    },
  };
}

// Decodes a raw RFC 2822 message body (handles 8bit, quoted-printable, or base64 emitted by nodemailer).
function decodeEmailText(raw) {
  const splitIdx = raw.indexOf('\r\n\r\n');
  if (splitIdx === -1) return raw;
  const headers = raw.slice(0, splitIdx);
  const body = raw.slice(splitIdx + 4);
  if (/content-transfer-encoding:\s*base64/i.test(headers)) {
    return `${headers}\n${Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('utf8')}`;
  }
  if (/content-transfer-encoding:\s*quoted-printable/i.test(headers)) {
    const joined = body.replace(/=\r\n/g, '');
    const decoded = joined.replace(/=([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    return `${headers}\n${Buffer.from(decoded, 'latin1').toString('utf8')}`;
  }
  return raw;
}

// Runs `npm run reminders` in server/ with explicit environment overrides.
function runReminders(envOverrides = {}) {
  return new Promise((resolve, reject) => {
    const env = {
      ...process.env,
      DATABASE_URL: server.config.databaseUrl,
      JWT_SECRET: server.config.jwtSecret,
      MAIL_FROM: 'GradStudio <no-reply@gradstudio.test>',
      ...envOverrides,
    };
    const child = spawn('npm', ['run', 'reminders'], {
      cwd: SERVER_DIR,
      env,
      shell: process.platform === 'win32',
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d.toString('utf8');
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString('utf8');
    });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

async function insertFixtureBooking(pool, { id, customerId, status, date = '2026-10-23' }) {
  await pool.query(
    `INSERT INTO bookings (id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people,
       extras, date, makeup_from, makeup_to, makeup_staff_id, shoot_from, shoot_to, shoot_staff_id, room_id,
       edit_staff_id, status, deposit_status, deposit_paid_at, remainder_status, remainder_paid_at, file_link)
     VALUES ($1, NULL, $2, 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1, '[]'::jsonb,
       $3, NULL, NULL, NULL, '10:00', '12:00', 'u-tuan', 'r-b', 'u-staff3', $4, 'paid',
       '2026-10-15T10:00:00+07:00', 'unpaid', NULL, NULL)`,
    [id, customerId, date, status],
  );
}

async function insertFixtureReminder(pool, { id, bookingId, customerId, dueAt, emailStatus = 'pending', message }) {
  await pool.query(
    `INSERT INTO reminders (id, booking_id, customer_id, due_at, hours_before, channels, email_status, email_sent_at, message)
     VALUES ($1, $2, $3, $4, 24, ARRAY['inApp', 'email'], $5, NULL, $6)`,
    [id, bookingId, customerId, dueAt, emailStatus, message],
  );
}

async function resetSeededRem1023(pool) {
  await pool.query(`UPDATE reminders SET email_status = 'pending', email_sent_at = NULL WHERE id = 'rem-gs-1023'`);
}

function assertReminderShape(item) {
  assert.deepEqual(Object.keys(item).sort(), EXPECTED_KEYS);
  assert.match(item.dueAt, ISO_VN_RE);
  assert.equal(typeof item.hoursBefore, 'number');
  assert.deepEqual(item.channels, ['inApp', 'email']);
  assert.ok(['pending', 'sent', 'failed'].includes(item.emailStatus), `unexpected emailStatus ${item.emailStatus}`);
  if (item.emailStatus === 'sent') {
    assert.match(item.emailSentAt, ISO_VN_RE);
  } else {
    assert.equal(item.emailSentAt, null);
  }
  assert.equal(typeof item.message, 'string');
  assert.ok(item.message.length > 0);
}

test('R9-01 customer reads own reminders ordered by dueAt DESC with exact shape and empty-list control', async () => {
  const res = await api(server, 'GET', '/api/reminders', { token: customer2 });
  assert.equal(res.status, 200, res.text);
  assert.ok(Array.isArray(res.body));
  assert.deepEqual(
    res.body.map((r) => r.id),
    ['rem-gs-1022', 'rem-gs-1020', 'rem-gs-1019'],
  );
  for (const item of res.body) {
    assertReminderShape(item);
    assert.equal(item.customerId, 'u-customer2');
  }
  assert.equal(res.body[0].dueAt, '2026-10-17T13:00:00+07:00');
  assert.equal(res.body[0].emailStatus, 'sent');

  // Positive control: customer with no booked reminders receives 200 [].
  const empty = await api(server, 'GET', '/api/reminders', { token: linh });
  assert.equal(empty.status, 200, empty.text);
  assert.deepEqual(empty.body, []);
});

test('R9-02 admin lists all reminders ordered by dueAt DESC and filters by bookingId', async () => {
  const all = await api(server, 'GET', '/api/reminders', { token: thao });
  assert.equal(all.status, 200, all.text);
  assert.deepEqual(
    all.body.map((r) => r.id),
    ['rem-gs-1023', 'rem-gs-1022', 'rem-gs-1020', 'rem-gs-1019', 'rem-gs-1021'],
  );
  for (const item of all.body) assertReminderShape(item);
  assert.equal(all.body[0].emailStatus, 'pending');
  assert.equal(all.body[0].emailSentAt, null);

  const byAdmin = await api(server, 'GET', '/api/reminders?bookingId=GS-1022', { token: thao });
  assert.equal(byAdmin.status, 200, byAdmin.text);
  assert.deepEqual(
    byAdmin.body.map((r) => r.id),
    ['rem-gs-1022'],
  );

  // Positive control: booking owner filters their own bookingId.
  const byOwner = await api(server, 'GET', '/api/reminders?bookingId=GS-1022', { token: customer2 });
  assert.equal(byOwner.status, 200, byOwner.text);
  assert.deepEqual(
    byOwner.body.map((r) => r.id),
    ['rem-gs-1022'],
  );
});

test('R9-03 npm run reminders sends 1 real SMTP email for due pending reminder at APP_NOW and skips already-sent', async () => {
  const smtp = await startLocalSmtp();
  try {
    const appNow = '2026-10-23T14:00:00+07:00';
    const run = await runReminders({
      SMTP_HOST: smtp.host,
      SMTP_PORT: String(smtp.port),
      APP_NOW: appNow,
    });
    assert.equal(run.code, 0, `reminders failed (${run.code}): ${run.stderr}\n${run.stdout}`);
    assert.equal(smtp.messages.length, 1, `expected 1 email, got ${smtp.messages.length}`);
    assert.equal(smtp.messages[0].from, 'no-reply@gradstudio.test');
    assert.deepEqual(smtp.messages[0].to, ['khoa@gradstudio.test']);
    const text = decodeEmailText(smtp.messages[0].raw);
    assert.match(text, /GS-1023/);
    assert.match(text, /24\/10\/2026/);
    assert.match(text, /08:00/);

    const read = await api(server, 'GET', '/api/reminders?bookingId=GS-1023', { token: thao });
    assert.equal(read.status, 200, read.text);
    assert.equal(read.body.length, 1);
    assert.equal(read.body[0].emailStatus, 'sent');
    assert.equal(read.body[0].emailSentAt, appNow);
  } finally {
    await smtp.close();
    await resetSeededRem1023(server.pool);
  }
});

test('R9-04 re-running npm run reminders is idempotent (0 duplicates) while a newly inserted due reminder sends once', async () => {
  const smtp = await startLocalSmtp();
  const appNow = '2026-10-23T14:00:00+07:00';
  try {
    const first = await runReminders({ SMTP_HOST: smtp.host, SMTP_PORT: String(smtp.port), APP_NOW: appNow });
    assert.equal(first.code, 0, `${first.stderr}\n${first.stdout}`);
    assert.equal(smtp.messages.length, 1);

    const second = await runReminders({ SMTP_HOST: smtp.host, SMTP_PORT: String(smtp.port), APP_NOW: appNow });
    assert.equal(second.code, 0, `${second.stderr}\n${second.stdout}`);
    assert.equal(smtp.messages.length, 1, 'second run must not re-send rem-gs-1023');

    // Positive control: a newly inserted due pending reminder is sent exactly once.
    await insertFixtureBooking(server.pool, { id: 'GS-9401', customerId: 'u-linh', status: 'Đã đặt lịch' });
    await insertFixtureReminder(server.pool, {
      id: 'rem-gs-9401',
      bookingId: 'GS-9401',
      customerId: 'u-linh',
      dueAt: '2026-10-23T10:00:00+07:00',
      message: 'Nhắc lịch GS-9401 ngày 24/10/2026: chụp 10:00–12:00 với Tuấn tại Phòng B.',
    });
    const third = await runReminders({ SMTP_HOST: smtp.host, SMTP_PORT: String(smtp.port), APP_NOW: appNow });
    assert.equal(third.code, 0, `${third.stderr}\n${third.stdout}`);
    assert.equal(smtp.messages.length, 2);
    assert.deepEqual(smtp.messages[1].to, ['linh@gradstudio.test']);
  } finally {
    await smtp.close();
    await server.pool.query(`DELETE FROM reminders WHERE id = 'rem-gs-9401'`);
    await server.pool.query(`DELETE FROM bookings WHERE id = 'GS-9401'`);
    await resetSeededRem1023(server.pool);
  }
});

test('R9-05 reminders with due_at > APP_NOW are skipped and sent once APP_NOW reaches due_at', async () => {
  const smtp = await startLocalSmtp();
  try {
    const beforeDue = await runReminders({
      SMTP_HOST: smtp.host,
      SMTP_PORT: String(smtp.port),
      APP_NOW: '2026-10-23T07:59:59+07:00',
    });
    assert.equal(beforeDue.code, 0, `${beforeDue.stderr}\n${beforeDue.stdout}`);
    assert.equal(smtp.messages.length, 0);

    const { rows: stillPending } = await server.pool.query(
      `SELECT email_status, email_sent_at FROM reminders WHERE id = 'rem-gs-1023'`,
    );
    assert.equal(stillPending[0].email_status, 'pending');
    assert.equal(stillPending[0].email_sent_at, null);

    // Positive control: at exact due_at boundary (<= APP_NOW), email is sent.
    const atDue = await runReminders({
      SMTP_HOST: smtp.host,
      SMTP_PORT: String(smtp.port),
      APP_NOW: '2026-10-23T08:00:00+07:00',
    });
    assert.equal(atDue.code, 0, `${atDue.stderr}\n${atDue.stdout}`);
    assert.equal(smtp.messages.length, 1);
    assert.deepEqual(smtp.messages[0].to, ['khoa@gradstudio.test']);
  } finally {
    await smtp.close();
    await resetSeededRem1023(server.pool);
  }
});

test('R9-06 completed booking fixture in DB is skipped while active Đã đặt lịch booking is sent', async () => {
  const smtp = await startLocalSmtp();
  const appNow = '2026-10-22T12:00:00+07:00';
  try {
    await insertFixtureBooking(server.pool, { id: 'GS-9601', customerId: 'u-linh', status: 'Hoàn thành' });
    await insertFixtureReminder(server.pool, {
      id: 'rem-gs-9601',
      bookingId: 'GS-9601',
      customerId: 'u-linh',
      dueAt: '2026-10-22T10:00:00+07:00',
      message: 'Nhắc lịch GS-9601 ngày 23/10/2026: chụp 10:00–12:00 với Tuấn tại Phòng B.',
    });
    await insertFixtureBooking(server.pool, { id: 'GS-9602', customerId: 'u-customer2', status: 'Đã đặt lịch' });
    await insertFixtureReminder(server.pool, {
      id: 'rem-gs-9602',
      bookingId: 'GS-9602',
      customerId: 'u-customer2',
      dueAt: '2026-10-22T10:00:00+07:00',
      message: 'Nhắc lịch GS-9602 ngày 23/10/2026: chụp 10:00–12:00 với Tuấn tại Phòng B.',
    });

    const run = await runReminders({ SMTP_HOST: smtp.host, SMTP_PORT: String(smtp.port), APP_NOW: appNow });
    assert.equal(run.code, 0, `${run.stderr}\n${run.stdout}`);
    assert.equal(smtp.messages.length, 1, `expected only active booking email, got ${smtp.messages.length}`);
    assert.deepEqual(smtp.messages[0].to, ['customer2@gradstudio.test']);

    const { rows } = await server.pool.query(
      `SELECT id, email_status, email_sent_at FROM reminders WHERE id IN ('rem-gs-9601', 'rem-gs-9602') ORDER BY id`,
    );
    assert.equal(rows[0].id, 'rem-gs-9601');
    assert.equal(rows[0].email_status, 'pending');
    assert.equal(rows[0].email_sent_at, null);
    assert.equal(rows[1].id, 'rem-gs-9602');
    assert.equal(rows[1].email_status, 'sent');
    assert.notEqual(rows[1].email_sent_at, null);
  } finally {
    await smtp.close();
    await server.pool.query(`DELETE FROM reminders WHERE id IN ('rem-gs-9601', 'rem-gs-9602')`);
    await server.pool.query(`DELETE FROM bookings WHERE id IN ('GS-9601', 'GS-9602')`);
  }
});

test('R9-07 SMTP 550 error marks reminder failed without blocking other reminders and is not retried', async () => {
  const smtp = await startLocalSmtp({ rejectTo: ['linh@gradstudio.test'] });
  const appNow = '2026-10-22T12:00:00+07:00';
  try {
    await insertFixtureBooking(server.pool, { id: 'GS-9701', customerId: 'u-linh', status: 'Đã đặt lịch' });
    await insertFixtureReminder(server.pool, {
      id: 'rem-gs-9701',
      bookingId: 'GS-9701',
      customerId: 'u-linh',
      dueAt: '2026-10-22T10:00:00+07:00',
      message: 'Nhắc lịch GS-9701 ngày 23/10/2026: chụp 10:00–12:00 với Tuấn tại Phòng B.',
    });
    await insertFixtureBooking(server.pool, { id: 'GS-9702', customerId: 'u-customer2', status: 'Đã đặt lịch' });
    await insertFixtureReminder(server.pool, {
      id: 'rem-gs-9702',
      bookingId: 'GS-9702',
      customerId: 'u-customer2',
      dueAt: '2026-10-22T10:00:00+07:00',
      message: 'Nhắc lịch GS-9702 ngày 23/10/2026: chụp 10:00–12:00 với Tuấn tại Phòng B.',
    });

    const first = await runReminders({ SMTP_HOST: smtp.host, SMTP_PORT: String(smtp.port), APP_NOW: appNow });
    assert.equal(first.code, 0, `${first.stderr}\n${first.stdout}`);
    assert.equal(smtp.messages.length, 1);
    assert.deepEqual(smtp.messages[0].to, ['customer2@gradstudio.test']);
    assert.deepEqual(smtp.rejectedRecipients, ['linh@gradstudio.test']);

    const list = await api(server, 'GET', '/api/reminders', { token: thao });
    assert.equal(list.status, 200, list.text);
    const failed = list.body.find((r) => r.id === 'rem-gs-9701');
    const sent = list.body.find((r) => r.id === 'rem-gs-9702');
    assert.equal(failed?.emailStatus, 'failed');
    assert.equal(failed?.emailSentAt, null);
    assert.equal(sent?.emailStatus, 'sent');
    assert.equal(sent?.emailSentAt, appNow);

    // Second run must not retry failed or sent reminders.
    const second = await runReminders({ SMTP_HOST: smtp.host, SMTP_PORT: String(smtp.port), APP_NOW: appNow });
    assert.equal(second.code, 0, `${second.stderr}\n${second.stdout}`);
    assert.equal(smtp.messages.length, 1);
    assert.deepEqual(smtp.rejectedRecipients, ['linh@gradstudio.test']);
  } finally {
    await smtp.close();
    await server.pool.query(`DELETE FROM reminders WHERE id IN ('rem-gs-9701', 'rem-gs-9702')`);
    await server.pool.query(`DELETE FROM bookings WHERE id IN ('GS-9701', 'GS-9702')`);
  }
});

test('R9-08 missing SMTP_HOST stops npm run reminders with a clear error while HTTP server still serves reminders', async () => {
  const run = await runReminders({ SMTP_HOST: '', APP_NOW: '2026-10-23T14:00:00+07:00' });
  assert.notEqual(run.code, 0, 'expected non-zero exit without SMTP_HOST');
  assert.match(`${run.stderr}\n${run.stdout}`, /SMTP_HOST/);

  const { rows } = await server.pool.query(
    `SELECT email_status, email_sent_at FROM reminders WHERE id = 'rem-gs-1023'`,
  );
  assert.equal(rows[0].email_status, 'pending');
  assert.equal(rows[0].email_sent_at, null);

  // Positive control: HTTP server does not require SMTP_HOST to serve GET /api/reminders.
  const res = await api(server, 'GET', '/api/reminders', { token: thao });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.body.length, 5);
});

test('CONC-07-01 two simultaneous npm run reminders processes send exactly 1 email with 0 crashes', async () => {
  const smtp = await startLocalSmtp({ delayMs: 1500 });
  const appNow = '2026-10-23T14:00:00+07:00';
  try {
    const [a, b] = await Promise.all([
      runReminders({ SMTP_HOST: smtp.host, SMTP_PORT: String(smtp.port), APP_NOW: appNow }),
      runReminders({ SMTP_HOST: smtp.host, SMTP_PORT: String(smtp.port), APP_NOW: appNow }),
    ]);
    assert.equal(a.code, 0, `process A failed (${a.code}): ${a.stderr}\n${a.stdout}`);
    assert.equal(b.code, 0, `process B failed (${b.code}): ${b.stderr}\n${b.stdout}`);
    assert.equal(smtp.messages.length, 1, `expected exactly 1 email across 2 processes, got ${smtp.messages.length}`);
    assert.deepEqual(smtp.messages[0].to, ['khoa@gradstudio.test']);

    const { rows } = await server.pool.query(
      `SELECT email_status, email_sent_at FROM reminders WHERE id = 'rem-gs-1023'`,
    );
    assert.equal(rows[0].email_status, 'sent');
    assert.notEqual(rows[0].email_sent_at, null);
  } finally {
    await smtp.close();
    await resetSeededRem1023(server.pool);
  }
});
