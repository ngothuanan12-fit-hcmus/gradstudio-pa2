// R9 (SMTP unreachable): when SMTP cannot connect, `npm run reminders` exits non-zero and keeps reminders `pending`.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startServer } from './helpers.js';

const SERVER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let server;

before(async () => {
  server = await startServer();
});

after(async () => {
  await server.close();
});

// Allocates a free localhost port and immediately closes it so connections reliably fail with ECONNREFUSED.
async function closedLocalPort() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => {
    probe.listen(0, '127.0.0.1', resolve);
    probe.on('error', reject);
  });
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

// Minimal in-process SMTP server for the positive control.
async function startLocalSmtp() {
  const messages = [];
  const sockets = new Set();
  const smtp = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.write('220 gradstudio-test.local ESMTP\r\n');
    let buffer = '';
    let inData = false;
    let to = [];
    const processBuffer = () => {
      while (true) {
        if (inData) {
          const endIdx = buffer.indexOf('\r\n.\r\n');
          if (endIdx === -1) return;
          buffer = buffer.slice(endIdx + 5);
          inData = false;
          messages.push({ to: [...to] });
          to = [];
          socket.write('250 OK\r\n');
          continue;
        }
        const lineEnd = buffer.indexOf('\r\n');
        if (lineEnd === -1) return;
        const line = buffer.slice(0, lineEnd);
        buffer = buffer.slice(lineEnd + 2);
        const upper = line.toUpperCase();
        if (upper.startsWith('EHLO')) socket.write('250-gradstudio-test.local\r\n250 OK\r\n');
        else if (upper.startsWith('RCPT TO:')) {
          const match = line.match(/<([^>]+)>/);
          to.push((match ? match[1] : line.slice(8).trim()).toLowerCase());
          socket.write('250 OK\r\n');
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
    async close() {
      for (const s of sockets) s.destroy();
      await new Promise((resolve) => smtp.close(resolve));
    },
  };
}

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

test('R9-09 unreachable SMTP exits non-zero and keeps due reminder pending until SMTP recovers', async () => {
  const appNow = '2026-10-23T14:00:00+07:00';
  const deadPort = await closedLocalPort();
  const smtp = await startLocalSmtp();
  try {
    const failedRun = await runReminders({
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: String(deadPort),
      APP_NOW: appNow,
    });
    assert.notEqual(failedRun.code, 0, `expected non-zero exit when SMTP is unreachable, got 0: ${failedRun.stdout}`);

    const { rows: stillPending } = await server.pool.query(
      `SELECT email_status, email_sent_at FROM reminders WHERE id = 'rem-gs-1023'`,
    );
    assert.equal(stillPending[0].email_status, 'pending');
    assert.equal(stillPending[0].email_sent_at, null);

    // Positive control: once SMTP is reachable, the still-pending reminder is sent once.
    const okRun = await runReminders({
      SMTP_HOST: smtp.host,
      SMTP_PORT: String(smtp.port),
      APP_NOW: appNow,
    });
    assert.equal(okRun.code, 0, `${okRun.stderr}\n${okRun.stdout}`);
    assert.equal(smtp.messages.length, 1);
    assert.deepEqual(smtp.messages[0].to, ['khoa@gradstudio.test']);

    const { rows: sent } = await server.pool.query(
      `SELECT email_status, email_sent_at FROM reminders WHERE id = 'rem-gs-1023'`,
    );
    assert.equal(sent[0].email_status, 'sent');
    assert.notEqual(sent[0].email_sent_at, null);
  } finally {
    await smtp.close();
    await server.pool.query(
      `UPDATE reminders SET email_status = 'pending', email_sent_at = NULL WHERE id = 'rem-gs-1023'`,
    );
  }
});
