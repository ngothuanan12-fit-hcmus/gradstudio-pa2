// R9 — Customer account reminders and offline SMTP delivery (07-reminders.md, R9).
// Running the reminder sender (`src/reminders/send.js`) delivers due emails once, skips cancelled/future/sent ones.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { api, assertError, login, startServer } from './helpers.js';

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let server;
before(async () => {
  server = await startServer();
});
after(async () => {
  await server.close();
});

function startMockSmtp() {
  const sent = [];
  const srv = net.createServer((socket) => {
    let buf = '';
    let inData = false;
    let dataLines = [];
    let current = { mailFrom: '', rcptTo: [] };

    socket.write('220 gradstudio-mock-smtp ESMTP\r\n');

    socket.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      while (true) {
        const idx = buf.indexOf('\r\n');
        if (idx === -1) break;
        const line = buf.slice(0, idx);
        buf = buf.slice(idx + 2);

        if (inData) {
          if (line === '.') {
            inData = false;
            const raw = dataLines.map((l) => (l.startsWith('..') ? l.slice(1) : l)).join('\r\n');
            sent.push({ ...current, raw });
            dataLines = [];
            current = { mailFrom: '', rcptTo: [] };
            socket.write('250 2.0.0 OK\r\n');
          } else {
            dataLines.push(line);
          }
          continue;
        }

        const upper = line.toUpperCase();
        if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
          socket.write('250 localhost\r\n');
        } else if (upper.startsWith('AUTH')) {
          socket.write('235 2.7.0 OK\r\n');
        } else if (upper.startsWith('MAIL FROM:')) {
          current.mailFrom = line.slice(10).trim();
          socket.write('250 2.1.0 OK\r\n');
        } else if (upper.startsWith('RCPT TO:')) {
          current.rcptTo.push(line.slice(8).trim());
          socket.write('250 2.1.5 OK\r\n');
        } else if (upper === 'DATA') {
          inData = true;
          dataLines = [];
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
        } else if (upper === 'RSET') {
          current = { mailFrom: '', rcptTo: [] };
          socket.write('250 2.0.0 OK\r\n');
        } else if (upper === 'QUIT') {
          socket.write('221 2.0.0 Bye\r\n');
          socket.end();
        } else {
          socket.write('250 OK\r\n');
        }
      }
    });
  });

  return new Promise((resolve, reject) => {
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      resolve({
        port: srv.address().port,
        sent,
        close: () => new Promise((done) => srv.close(done)),
      });
    });
  });
}

function decodeEmailBody(raw) {
  const splitIdx = raw.indexOf('\r\n\r\n');
  const headers = splitIdx === -1 ? '' : raw.slice(0, splitIdx);
  const body = splitIdx === -1 ? raw : raw.slice(splitIdx + 4);
  if (/content-transfer-encoding:\s*base64/i.test(headers)) {
    return Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('utf8');
  }
  if (/content-transfer-encoding:\s*quoted-printable/i.test(headers)) {
    const soft = body.replace(/=\r?\n/g, '');
    const bytes = [];
    for (let i = 0; i < soft.length; i += 1) {
      if (soft[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(soft.slice(i + 1, i + 3))) {
        bytes.push(parseInt(soft.slice(i + 1, i + 3), 16));
        i += 2;
      } else {
        bytes.push(soft.charCodeAt(i));
      }
    }
    return Buffer.from(bytes).toString('utf8');
  }
  return body;
}

function runReminderSender(env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['src/reminders/send.js'], {
      cwd: SERVER_ROOT,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`reminder sender timed out: ${out}`));
    }, 15000);
    child.stdout.on('data', (c) => {
      out += c;
    });
    child.stderr.on('data', (c) => {
      out += c;
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      resolve({ code, out });
    });
  });
}

test('R9 GET /api/reminders shows booking details, SMTP sends due reminders once, skips cancelled & future', async () => {
  const thao = await login(server, 'thao');
  const tuan = await login(server, 'tuan');
  const customer2 = await login(server, 'customer2');

  // 1. Reschedule GS-1020 (u-customer2) to 2026-10-24 (13:00-14:00 Mai, 14:00-16:00 Tuấn Phòng B),
  //    creating a due pending reminder at 2026-10-23T13:00:00+07:00 (<= APP_NOW 14:00).
  assert.equal(
    (
      await api(server, 'PATCH', '/api/jobs/job-gs-1020-shoot', {
        token: tuan,
        body: { status: 'Chưa bắt đầu' },
      })
    ).status,
    200,
  );
  const dueBooking = await api(server, 'PATCH', '/api/bookings/GS-1020', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(dueBooking.status, 200);

  // 2. Reschedule GS-1022 (u-customer2) to 2026-10-30 so its new pending reminder is in the future (2026-10-29T13:00).
  assert.equal(
    (
      await api(server, 'PATCH', '/api/jobs/job-gs-1022-shoot', {
        token: tuan,
        body: { status: 'Chưa bắt đầu' },
      })
    ).status,
    200,
  );
  const futureBooking = await api(server, 'PATCH', '/api/bookings/GS-1022', {
    token: thao,
    body: {
      date: '2026-10-30',
      makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(futureBooking.status, 200);

  // 3. Cancel GS-1023 (whose seed reminder was due at 2026-10-23T08:00:00+07:00) so it must NOT be emailed.
  const cancelled = await api(server, 'POST', '/api/bookings/GS-1023/cancel', {
    token: thao,
    body: { reason: 'Hủy trước khi gửi nhắc lịch.' },
  });
  assert.equal(cancelled.status, 200);

  const custRems = await api(server, 'GET', '/api/reminders', { token: customer2 });
  assert.equal(custRems.status, 200);
  const dueRem = custRems.body.find((r) => r.bookingId === 'GS-1020' && r.emailStatus === 'pending');
  assert.ok(dueRem);
  assert.equal(dueRem.dueAt, '2026-10-23T13:00:00+07:00');
  assert.equal(dueRem.hoursBefore, 24);
  assert.equal(dueRem.emailSentAt, null);
  assert.match(dueRem.message, /GS-1020/);
  assert.match(dueRem.message, /24\/10\/2026/);
  assert.match(dueRem.message, /13:00/);
  assert.match(dueRem.message, /Mai/);
  assert.match(dueRem.message, /Tuấn/);
  assert.match(dueRem.message, /Phòng B/);

  const unknownFilter = await api(server, 'GET', '/api/reminders?bookingId=GS-9999', { token: thao });
  assertError(unknownFilter, 404, 'NOT_FOUND');

  const smtp = await startMockSmtp();
  try {
    const senderEnv = {
      ...process.env,
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: String(smtp.port),
      SMTP_USER: '',
      SMTP_PASS: '',
      MAIL_FROM: 'studio@gradstudio.test',
      APP_NOW: '2026-10-23T14:00:00+07:00',
    };

    const run1 = await runReminderSender(senderEnv);
    assert.equal(run1.code, 0, `first reminder run failed (${run1.code}): ${run1.out}`);
    assert.equal(smtp.sent.length, 1, `expected 1 email on first run, got ${smtp.sent.length}`);
    assert.ok(smtp.sent[0].rcptTo.some((r) => r.includes('customer2@gradstudio.test')));
    const emailText = decodeEmailBody(smtp.sent[0].raw);
    assert.match(emailText, /GS-1020/);
    assert.match(emailText, /24\/10\/2026/);
    assert.match(emailText, /13:00/);
    assert.match(emailText, /Phòng B/);

    // Second run must send nothing new (idempotent, no duplicates).
    const run2 = await runReminderSender(senderEnv);
    assert.equal(run2.code, 0, `second reminder run failed (${run2.code}): ${run2.out}`);
    assert.equal(smtp.sent.length, 1, `expected no duplicate emails on second run, got ${smtp.sent.length}`);
  } finally {
    await smtp.close();
  }

  const afterSend = await api(server, 'GET', '/api/reminders?bookingId=GS-1020', { token: customer2 });
  assert.equal(afterSend.status, 200);
  const sentNow = afterSend.body.find((r) => r.id === dueRem.id);
  assert.ok(sentNow);
  assert.equal(sentNow.emailStatus, 'sent');
  assert.ok(sentNow.emailSentAt);

  const futureAfter = await api(server, 'GET', '/api/reminders?bookingId=GS-1022', { token: customer2 });
  assert.equal(futureAfter.status, 200);
  const futurePending = futureAfter.body.find((r) => r.dueAt === '2026-10-29T13:00:00+07:00');
  assert.ok(futurePending);
  assert.equal(futurePending.emailStatus, 'pending');
  assert.equal(futurePending.emailSentAt, null);
});
