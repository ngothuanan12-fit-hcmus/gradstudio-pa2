// S1 — SQL and wrong types on the conversation routes (03-conversations.md): text that looks like SQL stays text, a
// value of the wrong type is refused, nothing answers 500. Each test also sends a request that must succeed.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { seed } from '../src/db/seed.js';
import { api, login, startServer } from './helpers.js';

process.env.APP_NOW = '2026-10-23T14:00:00+07:00';

const server = await startServer();
const linh = await login(server, 'linh');
const customer2 = await login(server, 'customer2');
const thao = await login(server, 'thao');

beforeEach(async () => {
  await seed(server.pool);
});
after(async () => {
  await server.close();
});

const ATTACKS = ["' OR '1'='1", "'; DROP TABLE users; --", "c-anh' UNION SELECT password_hash FROM users --"];
const PROPOSAL = {
  date: '2026-10-27',
  makeup: null,
  shoot: { from: '09:00', to: '10:00', staffId: 'u-staff3', roomId: 'r-b' },
};
const REQUEST = { serviceId: 'chan-dung', date: '2026-10-27', time: '09:00', people: 1 };

async function sizes() {
  const { rows } = await server.pool.query(
    `SELECT (SELECT count(*) FROM conversations)::int AS conversations, (SELECT count(*) FROM messages)::int AS messages,
            (SELECT count(*) FROM proposals)::int AS proposals, (SELECT count(*) FROM users)::int AS users`,
  );
  return rows[0];
}
function refused(res, allowed, what) {
  assert.ok(allowed.includes(res.status), `${what} answered ${res.status} ${res.text}`);
  assert.equal(typeof res.body?.error?.code, 'string', `${what}: not the error shape: ${res.text}`);
}

test('S1 SQL in the status filter and in the ids finds nothing and breaks nothing', async () => {
  const before = await sizes();
  for (const attack of ATTACKS) {
    const bad = encodeURIComponent(attack);
    refused(await api(server, 'GET', `/api/conversations?status=${bad}`, { token: thao }), [400], `status ${attack}`);
  }
  const twice = `?status=${encodeURIComponent('Đang tư vấn')}&status=x`;
  refused(await api(server, 'GET', `/api/conversations${twice}`, { token: thao }), [400], 'status twice');
  refused(await api(server, 'GET', '/api/conversations?status=%00', { token: thao }), [400], 'status NUL');
  for (const id of [...ATTACKS.map(encodeURIComponent), '%00']) {
    const base = `/api/conversations/${id}`;
    refused(await api(server, 'GET', base, { token: thao }), [404], `GET ${id}`);
    refused(await api(server, 'POST', `${base}/messages`, { token: thao, body: { text: 'x' } }), [404], `msg ${id}`);
    refused(await api(server, 'POST', `${base}/proposals`, { token: thao, body: PROPOSAL }), [404], `propose ${id}`);
    const answer = await api(server, 'POST', `/api/conversations/c-anh/proposals/${id}/answer`, {
      token: customer2,
      body: { answer: 'agree' },
    });
    refused(answer, [404], `answer ${id}`);
  }
  assert.deepEqual(await sizes(), before);
  const list = await api(server, 'GET', '/api/conversations', { token: thao });
  assert.equal(list.status, 200, list.text);
  assert.equal(list.body.length, 4, list.text);
});

test('S1 SQL in a message is stored as written; wrong types are refused and add nothing', async () => {
  const before = await sizes();
  for (const text of [5, ['x'], { a: 1 }, true]) {
    refused(await api(server, 'POST', '/api/conversations', { token: linh, body: { text } }), [400], 'text');
    const reply = await api(server, 'POST', '/api/conversations/c-anh/messages', { token: thao, body: { text } });
    refused(reply, [400], 'reply text');
  }
  for (const body of [[], 'xin chào', 1, { request: 'x' }, { request: [] }, { request: null }]) {
    refused(await api(server, 'POST', '/api/conversations', { token: linh, body }), [400], JSON.stringify(body));
  }
  for (const attack of ATTACKS) {
    for (const request of [
      { ...REQUEST, serviceId: attack },
      { ...REQUEST, packageId: attack },
      { ...REQUEST, date: attack },
      { ...REQUEST, extras: [{ extraId: attack }] },
      { ...REQUEST, extras: attack },
    ]) {
      refused(await api(server, 'POST', '/api/conversations', { token: linh, body: { request } }), [400], attack);
    }
    const proposal = { ...PROPOSAL, shoot: { ...PROPOSAL.shoot, staffId: attack, roomId: attack } };
    const res = await api(server, 'POST', '/api/conversations/c-anh/proposals', { token: thao, body: proposal });
    refused(res, [400], `proposal ${attack}`);
  }
  assert.deepEqual(await sizes(), before);
  // PostgreSQL cannot hold a NUL character: refused or cleaned, but never a 500.
  const nul = await api(server, 'POST', '/api/conversations/c-anh/messages', {
    token: thao,
    body: { text: 'a\u0000b' },
  });
  assert.ok([201, 400].includes(nul.status), `a NUL character answered ${nul.status} ${nul.text}`);

  for (const text of ATTACKS) {
    const res = await api(server, 'POST', '/api/conversations', { token: linh, body: { text } });
    assert.ok([200, 201].includes(res.status), res.text);
    assert.equal(res.body.messages.at(-1).text, text);
  }
  const chat = await api(server, 'GET', '/api/conversations/c-linh', { token: thao });
  assert.equal(chat.status, 200, chat.text);
  assert.deepEqual(
    chat.body.messages.map((m) => m.text),
    ATTACKS,
  );
  assert.equal((await sizes()).users, before.users);
  await login(server, 'linh');
});
