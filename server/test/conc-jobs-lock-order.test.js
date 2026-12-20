// CONC-08-04 (PR #61 review): PATCH /api/jobs/:id must lock the booking before the job row (same order as
// reschedule syncHeldBooking, cancelBooking, file-link, and applyResult) so a concurrent reschedule never deadlocks.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, login, startServer } from './helpers.js';

let server;
let mai;

before(async () => {
  server = await startServer();
  mai = await login(server, 'mai');
});

after(async () => {
  await server.close();
});

async function holder() {
  const client = await server.pool.connect();
  const { rows } = await client.query('SELECT pg_backend_pid() AS pid');
  await client.query('BEGIN');
  return { client, pid: rows[0].pid, open: true };
}

async function blockedBy(hold, sent) {
  const deadline = Date.now() + 10_000;
  while (!sent.settled && Date.now() < deadline) {
    const { rows } = await server.pool.query(
      `SELECT pid FROM pg_stat_activity
       WHERE datname = current_database() AND wait_event_type = 'Lock' AND $1 = ANY (pg_blocking_pids(pid))`,
      [hold.pid],
    );
    if (rows.length > 0) return true;
  }
  return false;
}

async function ask(hold, sql, params) {
  try {
    await hold.client.query(sql, params);
    return null;
  } catch (error) {
    return error.code ?? error.message;
  }
}

async function end(hold, how) {
  if (hold.open) {
    hold.open = false;
    await hold.client.query(how).catch(() => hold.client.query('ROLLBACK'));
  }
  hold.client.release();
}

test('CONC-08-04 PATCH /api/jobs/:id waits for a booking held by a reschedule without holding the job row: no deadlock, no 500', async () => {
  const hold = await holder();
  const sent = { settled: false };
  let waited = false;
  let holderError = null;

  try {
    await hold.client.query('SELECT id FROM bookings WHERE id = $1 FOR UPDATE', ['GS-1023']);
    sent.promise = api(server, 'PATCH', '/api/jobs/job-gs-1023-makeup', {
      token: mai,
      body: { status: 'Đang làm' },
    }).finally(() => {
      sent.settled = true;
    });
    waited = await blockedBy(hold, sent);
    // What syncHeldBooking does next while holding the booking lock: updates the booking's job row.
    if (waited) {
      holderError = await ask(hold, 'UPDATE jobs SET time_from = time_from WHERE id = $1', ['job-gs-1023-makeup']);
    }
  } finally {
    await end(hold, 'COMMIT');
  }

  try {
    const res = await sent.promise;
    assert.ok(waited, `PATCH /api/jobs/:id did not wait for the booking lock: ${res.status} ${res.text}`);
    assert.equal(holderError, null, `reschedule update on job row failed with ${holderError}`);
    assert.equal(res.status, 200, `expected 200, got ${res.status} ${res.text}`);
    assert.equal(res.body.status, 'Đang làm');
    const dbRow = (await server.pool.query('SELECT status FROM jobs WHERE id = $1', ['job-gs-1023-makeup'])).rows[0];
    assert.equal(dbRow.status, 'Đang làm');
  } finally {
    await server.pool.query(`UPDATE jobs SET status = 'Chưa bắt đầu' WHERE id = 'job-gs-1023-makeup'`);
  }
});
