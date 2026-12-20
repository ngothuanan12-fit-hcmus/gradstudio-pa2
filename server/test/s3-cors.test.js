// S3 (PA#4 rubric): no Access-Control-Allow-Origin: * and no echo of another origin. The one origin allowed is read
// from CORS_ORIGIN; with CORS_ORIGIN empty or "*", no CORS header at all. Each test starts its own server with the
// CORS_ORIGIN it needs and puts the old value back.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { api, startServer } from './helpers.js';

process.env.APP_NOW = '2026-10-23T14:00:00+07:00';

const ALLOWED = 'http://localhost:4173';
const ATTACKER = 'http://attacker.example';

async function withCorsOrigin(value, run) {
  const saved = process.env.CORS_ORIGIN;
  process.env.CORS_ORIGIN = value;
  let server;
  try {
    server = await startServer();
    await run(server);
  } finally {
    if (server) await server.close();
    if (saved === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = saved;
  }
}

const get = (server, origin) => api(server, 'GET', '/api/services', { headers: { origin } });
const preflight = (server, origin) =>
  api(server, 'OPTIONS', '/api/bookings/GS-1022', {
    headers: {
      origin,
      'access-control-request-method': 'PATCH',
      'access-control-request-headers': 'authorization, content-type',
    },
  });
const corsHeaders = (res) => [...res.headers.keys()].filter((name) => name.startsWith('access-control-'));
const listOf = (value) => (value ?? '').split(',').map((v) => v.trim().toLowerCase());

function allowsOnly(res, origin) {
  assert.equal(res.headers.get('access-control-allow-origin'), origin);
  assert.ok(listOf(res.headers.get('vary')).includes('origin'), `Vary: ${res.headers.get('vary')}`);
  assert.equal(res.headers.get('access-control-allow-credentials'), null);
}

test('S3 a request from CORS_ORIGIN gets that origin back with Vary: Origin; any other origin gets no CORS header', async () => {
  await withCorsOrigin(ALLOWED, async (server) => {
    const res = await get(server, ALLOWED);
    assert.equal(res.status, 200, res.text);
    allowsOnly(res, ALLOWED);
    for (const origin of [ATTACKER, `${ALLOWED}.attacker.example`, 'http://localhost:5173', 'null']) {
      const other = await get(server, origin);
      assert.equal(other.status, 200, other.text);
      assert.deepEqual(corsHeaders(other), [], origin);
    }
  });
});

test('S3 a preflight from CORS_ORIGIN is answered for the API’s methods and headers; from another origin it gets none', async () => {
  await withCorsOrigin(ALLOWED, async (server) => {
    const res = await preflight(server, ALLOWED);
    assert.ok([200, 204].includes(res.status), `${res.status} ${res.text}`);
    allowsOnly(res, ALLOWED);
    const methods = listOf(res.headers.get('access-control-allow-methods'));
    for (const method of ['get', 'post', 'put', 'patch']) assert.ok(methods.includes(method), methods.join(','));
    const headers = listOf(res.headers.get('access-control-allow-headers'));
    for (const header of ['authorization', 'content-type']) assert.ok(headers.includes(header), headers.join(','));

    const other = await preflight(server, ATTACKER);
    assert.notEqual(other.status, 500, other.text);
    assert.deepEqual(corsHeaders(other), []);
  });
});

test('S3 with CORS_ORIGIN empty or "*" no CORS header is sent, and "*" is never answered', async () => {
  for (const value of ['', '*']) {
    await withCorsOrigin(value, async (server) => {
      for (const origin of [ALLOWED, ATTACKER]) {
        for (const res of [await get(server, origin), await preflight(server, origin)]) {
          assert.notEqual(res.status, 500, res.text);
          assert.deepEqual(corsHeaders(res), [], `CORS_ORIGIN="${value}", Origin ${origin}`);
        }
      }
    });
  }
  await withCorsOrigin(ALLOWED, async (server) => {
    allowsOnly(await get(server, ALLOWED), ALLOWED);
  });
});
