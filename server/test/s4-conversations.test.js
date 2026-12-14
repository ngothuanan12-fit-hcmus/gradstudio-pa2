// S4 — access control on the six routes of 03-conversations.md: 401 without a token, 403 for another role, 404 for
// another customer's conversation, and nothing the request claims about itself is believed.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { seed } from '../src/db/seed.js';
import { api, assertError, login, startServer } from './helpers.js';

process.env.APP_NOW = '2026-10-23T14:00:00+07:00';

const server = await startServer();
const tokens = {};
for (const name of ['linh', 'customer2', 'thao', 'mai', 'superadmin']) tokens[name] = await login(server, name);
const { linh, customer2, thao } = tokens;

beforeEach(async () => {
  await seed(server.pool);
});
after(async () => {
  await server.close();
});

const PROPOSAL = {
  date: '2026-10-27',
  makeup: null,
  shoot: { from: '09:00', to: '10:00', staffId: 'u-staff3', roomId: 'r-b' },
};

async function snapshot() {
  const { rows } = await server.pool.query(
    `SELECT (SELECT json_agg(c ORDER BY c.id) FROM conversations c) AS conversations,
            (SELECT json_agg(m ORDER BY m.id) FROM messages m) AS messages,
            (SELECT json_agg(p ORDER BY p.id) FROM proposals p) AS proposals`,
  );
  return rows[0];
}
// An open proposal on c-anh, the conversation of customer2.
async function openProposal() {
  const res = await api(server, 'POST', '/api/conversations/c-anh/proposals', { token: thao, body: PROPOSAL });
  assert.equal(res.status, 201, res.text);
  return res.body.messages.at(-1).proposal.id;
}
const routes = (proposalId) => [
  ['GET', '/api/conversations', undefined],
  ['POST', '/api/conversations', { text: 'Chào studio' }],
  ['GET', '/api/conversations/c-anh', undefined],
  ['POST', '/api/conversations/c-anh/messages', { text: 'Chào bạn' }],
  ['POST', '/api/conversations/c-anh/proposals', PROPOSAL],
  ['POST', `/api/conversations/c-anh/proposals/${proposalId}/answer`, { answer: 'agree' }],
];

test('S4 no conversation route answers without a token', async () => {
  const proposalId = await openProposal();
  const before = await snapshot();
  for (const [method, path, body] of routes(proposalId)) {
    assertError(await api(server, method, path, { body }), 401, 'UNAUTHENTICATED');
  }
  assert.deepEqual(await snapshot(), before);
  const mine = await api(server, 'GET', '/api/conversations/c-anh', { token: customer2 });
  assert.equal(mine.status, 200, mine.text);
});

test('S4 staff and the Superadmin get 403 everywhere, and each side only its own actions', async () => {
  const proposalId = await openProposal();
  const before = await snapshot();
  const all = routes(proposalId);
  const [, start, , , propose, respond] = all;
  const refused = [
    ['mai', all],
    ['superadmin', all],
    ['thao', [start, respond]],
    ['customer2', [propose]],
  ];
  for (const [who, forbidden] of refused) {
    for (const [method, path, body] of forbidden) {
      assertError(await api(server, method, path, { token: tokens[who], body }), 403, 'FORBIDDEN');
    }
  }
  assert.deepEqual(await snapshot(), before);
  const answered = await api(server, 'POST', respond[1], { token: customer2, body: respond[2] });
  assert.equal(answered.status, 200, answered.text);
});

test('S4 another customer’s conversation is not found and stays as it was', async () => {
  const proposalId = await openProposal();
  const before = await snapshot();
  const [, , readOne, reply, , respond] = routes(proposalId);
  for (const [method, path, body] of [readOne, reply, respond]) {
    assertError(await api(server, method, path, { token: linh, body }), 404, 'NOT_FOUND');
  }
  assert.deepEqual(await snapshot(), before);
  const list = await api(server, 'GET', '/api/conversations', { token: linh });
  assert.equal(list.status, 200, list.text);
  assert.deepEqual(list.body, []);
  const own = await api(server, 'GET', '/api/conversations/c-anh', { token: customer2 });
  assert.equal(own.status, 200, own.text);
});

test('S4 a request cannot set its own owner, author, status, time, names or proposal state', async () => {
  const claims = {
    id: 'c-uyen',
    customerId: 'u-customer2',
    customer: { id: 'u-customer2' },
    status: 'Hoàn thành',
    bookingId: 'GS-1022',
    from: 'studio',
    authorName: 'Thảo',
    kind: 'proposal',
    at: '2030-01-01T00:00:00+07:00',
    proposal: { id: 'pr-c2', status: 'agreed' },
  };
  const made = await api(server, 'POST', '/api/conversations', {
    token: linh,
    body: {
      ...claims,
      text: 'Chào studio',
      request: {
        serviceId: 'tot-nghiep',
        serviceName: 'Giả',
        packageId: 'tot-nghiep-premium',
        packageName: 'Giả',
        date: '2026-10-24',
        time: '14:00',
        people: 1,
        extras: [{ extraId: 'makeup', name: 'Giả', quantity: 9, modelId: 'ao-cu-nhan', size: 'M' }],
      },
    },
  });
  assert.equal(made.status, 201, made.text);
  assert.equal(made.body.id, 'c-linh');
  assert.equal(made.body.customer.id, 'u-linh');
  assert.equal(made.body.status, 'Chưa trả lời');
  assert.equal(made.body.bookingId, null);
  const [message] = made.body.messages;
  assert.equal(message.from, 'customer');
  assert.equal(message.authorName, 'Nguyễn Thùy Linh');
  assert.equal(message.kind, 'request');
  assert.equal(message.proposal, null);
  assert.ok(message.at.startsWith('2026-10-23'), message.at);
  assert.equal(message.request.serviceName, 'Tốt nghiệp');
  assert.equal(message.request.packageName, 'Gói Tốt nghiệp Premium');
  assert.deepEqual(message.request.extras, [
    { extraId: 'makeup', name: 'Makeup', modelId: null, modelName: null, size: null, quantity: 1 },
  ]);

  const reply = await api(server, 'POST', '/api/conversations/c-linh/messages', {
    token: linh,
    body: { ...claims, text: 'Em hỏi thêm' },
  });
  assert.equal(reply.status, 201, reply.text);
  assert.equal(reply.body.status, 'Chưa trả lời');
  assert.equal(reply.body.messages.at(-1).from, 'customer');
  assert.equal(reply.body.messages.at(-1).authorName, 'Nguyễn Thùy Linh');

  const offered = await api(server, 'POST', '/api/conversations/c-anh/proposals', {
    token: thao,
    body: { ...PROPOSAL, status: 'agreed', id: 'pr-c2', conversationId: 'c-uyen' },
  });
  assert.equal(offered.status, 201, offered.text);
  const proposal = offered.body.messages.at(-1).proposal;
  assert.equal(proposal.status, 'open');
  assert.notEqual(proposal.id, 'pr-c2');
  assert.equal(offered.body.status, 'Đang tư vấn');

  const declined = await api(server, 'POST', `/api/conversations/c-anh/proposals/${proposal.id}/answer`, {
    token: customer2,
    body: { ...claims, answer: 'decline', status: 'Đã chốt lịch' },
  });
  assert.equal(declined.status, 200, declined.text);
  assert.equal(declined.body.status, 'Đang tư vấn');
  assert.equal(declined.body.messages.at(-1).proposal.status, 'declined');
  const other = await api(server, 'GET', '/api/conversations/c-uyen', { token: thao });
  assert.equal(other.status, 200, other.text);
  assert.equal(other.body.messages.length, 2);
});
