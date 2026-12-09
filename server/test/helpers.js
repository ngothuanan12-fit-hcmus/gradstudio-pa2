// Shared by every test file. Its exports and the app modules it imports are fixed from the first commit of PA#4:
// each test file is run as first committed against the final code (PA#4 rubric, criterion 7), so these names,
// arguments and answers never change; a new need gets a new export.
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { createPool } from '../src/db/pool.js';
import { seed } from '../src/db/seed.js';

// The demo accounts of the PA#4 rubric: e-mail <name>@gradstudio.test, password <name>-demo.
export const DEMO = ['linh', 'customer2', 'thao', 'mai', 'tuan', 'staff3', 'superadmin'];

// The app on a free port of 127.0.0.1, with the database in DATABASE_URL seeded first (npm test runs on an empty
// database, so each file seeds what it needs). Call close() at the end of the file.
export async function startServer({ fresh = true } = {}) {
  const config = loadConfig(process.env);
  const pool = createPool(config.databaseUrl);
  if (fresh) await seed(pool);
  const app = createApp({ config, pool });
  const http = await new Promise((resolve, reject) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
    s.on('error', reject);
  });
  const baseUrl = `http://127.0.0.1:${http.address().port}`;
  return {
    baseUrl,
    pool,
    config,
    async close() {
      http.closeAllConnections();
      await new Promise((resolve) => http.close(resolve));
      await pool.end();
    },
  };
}

// One real HTTP request to the running app. `body` is sent as JSON; `raw` is sent as it is (a string, a Buffer or a
// FormData), with `headers` as given. Answers { status, body (parsed JSON or null), text, headers }.
export async function api(server, method, path, { token, body, raw, headers = {} } = {}) {
  const sent = { ...headers };
  if (token) sent.authorization = `Bearer ${token}`;
  let payload;
  if (raw !== undefined) payload = raw;
  else if (body !== undefined) {
    payload = JSON.stringify(body);
    sent['content-type'] = 'application/json';
  }
  const res = await fetch(server.baseUrl + path, { method, headers: sent, body: payload });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, body: json, text, headers: res.headers };
}

// Signs a demo account in through POST /api/auth/login and answers its token.
export async function login(server, name) {
  const res = await api(server, 'POST', '/api/auth/login', {
    body: { email: `${name}@gradstudio.test`, password: `${name}-demo` },
  });
  assert.equal(res.status, 200, `sign-in as ${name}: ${res.status} ${res.text}`);
  assert.equal(typeof res.body?.token, 'string', `sign-in as ${name} answered no token`);
  return res.body.token;
}

// An answer in the one error shape of docs/api/README.md, with this status and code.
export function assertError(res, status, code) {
  assert.equal(res.status, status, `expected ${status} ${code}, got ${res.status} ${res.text}`);
  assert.equal(res.body?.error?.code, code, `expected code ${code}: ${res.text}`);
  assert.equal(typeof res.body.error.message, 'string');
  assert.ok(res.body.error.message.length > 0);
  assert.ok(!/\bat\s+\S+\s+\(|node_modules|\.js:\d+/.test(res.text), `a stack trace in the answer: ${res.text}`);
}
