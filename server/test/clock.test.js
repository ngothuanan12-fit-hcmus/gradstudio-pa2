// 02-catalogue.md, GET /api/clock: the moment the server takes as now (APP_NOW, else the clock) and its date in
// Vietnam, open to visitors, so the client's calendars start on the server's today. No database row is read.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/db/pool.js';

const base = loadConfig(process.env);
const pool = createPool(base.databaseUrl);
const servers = [];

// The app with this appNow, on a free port of 127.0.0.1.
async function appWith(appNow) {
  const app = createApp({ config: { ...base, appNow }, pool });
  const http = await new Promise((resolve, reject) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
    s.on('error', reject);
  });
  servers.push(http);
  return `http://127.0.0.1:${http.address().port}`;
}

after(async () => {
  for (const http of servers) {
    http.closeAllConnections();
    await new Promise((resolve) => http.close(resolve));
  }
  await pool.end();
});

async function clock(url) {
  const res = await fetch(`${url}/api/clock`);
  return { status: res.status, type: res.headers.get('content-type'), body: await res.json() };
}

// The date in Vietnam of a moment, as YYYY-MM-DD.
function vietnamDate(ms) {
  return new Date(ms + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

test('CLOCK-01 GET /api/clock with the APP_NOW of .env.example answers the example of the contract', async () => {
  const res = await clock(await appWith('2026-10-23T14:00:00+07:00'));
  assert.equal(res.status, 200);
  assert.match(res.type, /^application\/json/);
  assert.deepEqual(res.body, { now: '2026-10-23T14:00:00+07:00', today: '2026-10-23' });
});

test('CLOCK-02 an APP_NOW written in UTC is answered in Vietnam time, and today is the date in Vietnam', async () => {
  const res = await clock(await appWith('2026-10-23T20:30:00Z'));
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { now: '2026-10-24T03:30:00+07:00', today: '2026-10-24' });
});

test('CLOCK-03 without APP_NOW the answer is the clock, in Vietnam time', async () => {
  const before = Date.now();
  const res = await clock(await appWith(null));
  const afterMs = Date.now();
  assert.equal(res.status, 200);
  assert.match(res.body.now, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/);
  const now = Date.parse(res.body.now);
  assert.ok(now >= Math.floor(before / 1000) * 1000 && now <= afterMs, `${res.body.now} is the clock`);
  assert.equal(res.body.today, vietnamDate(now));
});
