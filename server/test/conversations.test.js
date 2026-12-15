// 03-conversations.md on the server: conversations, messages, booking requests, proposed times (R1) and the customer's
// answer. Each test starts from a fresh seed and also sends requests that must succeed.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { seed } from '../src/db/seed.js';
import { api, assertError, login, startServer } from './helpers.js';

const APP_NOW = '2026-10-23T14:00:00+07:00';
process.env.APP_NOW = APP_NOW;

const server = await startServer();
const tokens = {};
for (const name of ['linh', 'customer2', 'thao']) tokens[name] = await login(server, name);
const { linh, customer2, thao } = tokens;

beforeEach(async () => {
  await seed(server.pool);
});
after(async () => {
  await server.close();
});

const REQUEST = {
  serviceId: 'tot-nghiep',
  packageId: 'tot-nghiep-premium',
  date: '2026-10-24',
  time: '09:00',
  people: 1,
  extras: [{ extraId: 'makeup' }],
};
const CLASS = { serviceId: 'ky-yeu', packageId: 'ky-yeu-lop', date: '2026-12-20', time: '08:00', people: 30 };
const costume = (size, quantity, modelId = 'ao-cu-nhan') => ({ extraId: 'trang-phuc', modelId, size, quantity });
const FREE = {
  date: '2026-10-24',
  makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
  shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
};
const portrait = (from, to) => ({
  date: '2026-10-27',
  makeup: null,
  shoot: { from, to, staffId: 'u-staff3', roomId: 'r-b' },
});

const post = (token, body) => api(server, 'POST', '/api/conversations', { token, body });
const read = (token, id) => api(server, 'GET', `/api/conversations/${id}`, { token });
const list = (token, query = '') => api(server, 'GET', `/api/conversations${query}`, { token });
const say = (token, id, text) => api(server, 'POST', `/api/conversations/${id}/messages`, { token, body: { text } });
const propose = (token, id, body) => api(server, 'POST', `/api/conversations/${id}/proposals`, { token, body });
const answer = (token, id, proposalId, value) =>
  api(server, 'POST', `/api/conversations/${id}/proposals/${proposalId}/answer`, { token, body: { answer: value } });

// The body of an answer that must have this status.
function ok(res, status = 200) {
  assert.equal(res.status, status, res.text);
  return res.body;
}
function fieldsOf(res) {
  assertError(res, 400, 'VALIDATION_ERROR');
  return Object.keys(res.body.error.fields ?? {}).sort();
}
const last = (conversation) => conversation.messages.at(-1);
async function stored() {
  const { rows } = await server.pool.query(
    `SELECT (SELECT count(*) FROM conversations)::int AS conversations, (SELECT count(*) FROM messages)::int AS messages,
            (SELECT count(*) FROM proposals)::int AS proposals`,
  );
  return rows[0];
}
// Proposes on c-anh and answers the new proposal.
const proposed = async (body) => last(ok(await propose(thao, 'c-anh', body), 201)).proposal;

test('Conversations the Admin lists all of them, newest first, and filters by status', async () => {
  const all = ok(await list(thao));
  assert.deepEqual(
    all.map((c) => c.id),
    ['c-anh', 'c-uyen', 'c-bao', 'c-customer2'],
  );
  for (const c of all) {
    assert.deepEqual(Object.keys(c).sort(), ['bookingId', 'customer', 'id', 'lastMessage', 'status', 'updatedAt']);
    assert.deepEqual(Object.keys(c.customer).sort(), ['id', 'name']);
    assert.deepEqual(Object.keys(c.lastMessage).sort(), ['at', 'from', 'text']);
    assert.equal(c.updatedAt, c.lastMessage.at);
    assert.match(c.updatedAt, /\+07:00$/);
  }
  assert.equal(all[3].bookingId, 'GS-1022');
  const expected = {
    'Chưa trả lời': ['c-anh'],
    'Đang tư vấn': ['c-uyen'],
    'Đã chốt lịch': ['c-customer2'],
    'Hoàn thành': ['c-bao'],
  };
  for (const [status, ids] of Object.entries(expected)) {
    const found = ok(await list(thao, `?status=${encodeURIComponent(status)}`));
    assert.deepEqual(
      found.map((c) => c.id),
      ids,
      status,
    );
  }
  assert.deepEqual(fieldsOf(await list(thao, '?status=Xong')), ['status']);
  assert.deepEqual(
    ok(await list(customer2)).map((c) => c.id),
    ['c-anh', 'c-customer2'],
  );
});

test('Conversations a first booking request opens c-linh with the names the server fills in', async () => {
  // Names sent by the client are not the names stored.
  const named = { ...REQUEST, serviceName: 'Giả', packageName: 'Giả', extras: [{ extraId: 'makeup', name: 'Giả' }] };
  const made = ok(await post(linh, { text: 'Còn lịch 24/10 không?', request: named }), 201);
  assert.equal(made.id, 'c-linh');
  assert.equal(made.status, 'Chưa trả lời');
  assert.equal(made.bookingId, null);
  assert.deepEqual(made.customer, { id: 'u-linh', name: 'Nguyễn Thùy Linh' });
  assert.equal(made.messages.length, 1);
  const message = made.messages[0];
  assert.deepEqual(Object.keys(message).sort(), [
    'at',
    'authorName',
    'from',
    'id',
    'kind',
    'proposal',
    'request',
    'text',
  ]);
  assert.equal(message.from, 'customer');
  assert.equal(message.authorName, 'Nguyễn Thùy Linh');
  assert.equal(message.kind, 'request');
  assert.equal(message.text, 'Còn lịch 24/10 không?');
  assert.equal(message.proposal, null);
  assert.deepEqual(message.request, {
    serviceId: 'tot-nghiep',
    serviceName: 'Tốt nghiệp',
    packageId: 'tot-nghiep-premium',
    packageName: 'Gói Tốt nghiệp Premium',
    date: '2026-10-24',
    time: '09:00',
    people: 1,
    extras: [{ extraId: 'makeup', name: 'Makeup', modelId: null, modelName: null, size: null, quantity: 1 }],
  });
  assert.deepEqual(ok(await read(linh, 'c-linh')), made);
  assert.deepEqual(ok(await read(thao, 'c-linh')), made);
  assertError(await read(thao, 'c-nobody'), 404, 'NOT_FOUND');

  const only = ok(await post(linh, { request: REQUEST }), 200);
  assert.ok(last(only).text.length > 0, 'a request sent without text still shows a line in the chat');
});

test('Conversations a wrong message or request is refused field by field and nothing is stored', async () => {
  const before = await stored();
  const every = await post(linh, { request: { serviceId: 'dam-cuoi', date: '24/10/2026', time: '9h', people: 0 } });
  assert.deepEqual(fieldsOf(every), ['request.date', 'request.people', 'request.serviceId', 'request.time']);
  assert.deepEqual(fieldsOf(await post(linh, {})), ['text']);
  for (const text of ['', '   ', '\n \n', 'x'.repeat(1001), 5]) {
    assert.deepEqual(fieldsOf(await post(linh, { text })), ['text'], JSON.stringify(text).slice(0, 20));
  }
  assert.deepEqual(fieldsOf(await post(linh, { text: '  ', request: REQUEST })), ['text']);
  const wrong = [
    [{ ...REQUEST, packageId: 'chan-dung-cv' }, 'request.packageId'],
    [{ ...REQUEST, date: '2026-02-30' }, 'request.date'],
    [{ ...REQUEST, people: 201 }, 'request.people'],
    [{ ...REQUEST, people: 1.5 }, 'request.people'],
    [{ ...REQUEST, extras: [{ extraId: 'drone' }] }, 'request.extras'],
    [{ ...REQUEST, extras: [{ extraId: 'makeup' }, { extraId: 'makeup' }] }, 'request.extras'],
    [{ ...CLASS, extras: [costume('M', 20), costume('L', 12)] }, 'request.extras'],
    [{ ...CLASS, extras: [costume('M', 2), costume('L', 2, 'ao-dai-trang')] }, 'request.extras'],
    [{ ...CLASS, extras: [costume('M', 2), costume('M', 3)] }, 'request.extras'],
    [{ ...CLASS, extras: [costume('XXL', 1)] }, 'request.extras'],
    [{ ...CLASS, extras: [costume('M', 0)] }, 'request.extras'],
    [{ ...CLASS, people: 200, extras: [costume('M', 201)] }, 'request.extras'],
  ];
  for (const [request, field] of wrong) {
    assert.deepEqual(fieldsOf(await post(linh, { request })), [field], JSON.stringify(request));
  }
  // A good text beside a wrong request is not kept on its own.
  const half = await post(linh, { text: 'Còn lịch không?', request: { ...REQUEST, date: '24/10/2026' } });
  assert.deepEqual(fieldsOf(half), ['request.date']);
  assert.deepEqual(await stored(), before);
  ok(await post(linh, { request: { ...CLASS, extras: [costume('M', 20), costume('L', 10)] } }), 201);
});

test('Conversations a second message or request joins the one without a booking and keeps its status', async () => {
  ok(await post(linh, { request: REQUEST }), 201);
  ok(await say(thao, 'c-linh', 'Studio kiểm tra lịch nhé.'), 201);
  const text = ok(await post(linh, { text: 'Dạ em chờ ạ.' }), 200);
  assert.equal(text.id, 'c-linh');
  assert.equal(text.status, 'Đang tư vấn');
  const request = ok(await post(linh, { request: { ...REQUEST, time: '14:00' } }), 200);
  assert.equal(request.id, 'c-linh');
  assert.equal(request.status, 'Đang tư vấn');
  assert.equal(request.messages.length, 4);
  assert.equal(last(request).kind, 'request');
  assert.equal(ok(await list(linh)).length, 1);
});

test('Conversations without choosing one, the conversation without a booking wins over a newer booked one', async () => {
  ok(await say(customer2, 'c-customer2', 'Ảnh xem trước có chưa ạ?'), 201);
  assert.equal(ok(await list(customer2))[0].id, 'c-customer2');
  const text = ok(await post(customer2, { text: 'Em hỏi thêm ạ.' }), 200);
  assert.equal(text.id, 'c-anh');
  ok(await say(customer2, 'c-customer2', 'Em cảm ơn.'), 201);
  const request = ok(await post(customer2, { request: REQUEST }), 200);
  assert.equal(request.id, 'c-anh');
});

test('Conversations with only booked ones, text joins the newest open one and a request opens a new one', async () => {
  await server.pool.query("UPDATE conversations SET booking_id = 'GS-9301' WHERE id = 'c-anh'");
  const text = ok(await post(customer2, { text: 'Em hỏi thêm ạ.' }), 200);
  assert.equal(text.id, 'c-anh');
  const request = ok(await post(customer2, { request: REQUEST }), 201);
  assert.ok(!['c-anh', 'c-customer2'].includes(request.id), request.id);
  assert.equal(request.status, 'Chưa trả lời');
  assert.equal(request.bookingId, null);

  await server.pool.query("UPDATE conversations SET status = 'Hoàn thành', booking_id = 'GS-' || id");
  const fresh = ok(await post(customer2, { text: 'Em muốn chụp lại ạ.' }), 201);
  assert.equal(fresh.messages.length, 1);
});

test('Conversations two first messages at the same moment make one conversation', async () => {
  const answers = await Promise.all([1, 2, 3, 4, 5].map((n) => post(linh, { text: `Tin ${n}` })));
  assert.deepEqual(answers.map((r) => r.status).sort(), [200, 200, 200, 200, 201]);
  assert.equal(new Set(answers.map((r) => r.body.id)).size, 1);
  assert.equal(ok(await read(linh, 'c-linh')).messages.length, 5);
});

test('Conversations a studio reply moves Chưa trả lời to Đang tư vấn, a customer reply does not', async () => {
  const mine = ok(await say(customer2, 'c-anh', '  Em hỏi lại ạ.  '), 201);
  assert.equal(mine.status, 'Chưa trả lời');
  assert.equal(last(mine).from, 'customer');
  assert.equal(last(mine).text, '  Em hỏi lại ạ.  ');
  assert.equal(last(mine).kind, 'text');
  assert.equal(last(mine).request, null);
  const before = await stored();
  for (const text of ['', '    ', 'x'.repeat(1001), null]) {
    assert.deepEqual(fieldsOf(await say(thao, 'c-anh', text)), ['text']);
  }
  assert.deepEqual(await stored(), before);
  assertError(await say(thao, 'c-nobody', 'Chào bạn'), 404, 'NOT_FOUND');
  const reply = ok(await say(thao, 'c-anh', 'Dạ gói chân dung CV ạ.'), 201);
  assert.equal(reply.status, 'Đang tư vấn');
  assert.equal(last(reply).from, 'studio');
  assert.equal(last(reply).authorName, 'Thảo');
  assert.equal(reply.lastMessage.text, 'Dạ gói chân dung CV ạ.');
});

test('R1 a proposal is checked against held slots and opening hours before it reaches the chat', async () => {
  ok(await post(linh, { request: REQUEST }), 201);
  const before = await stored();
  const clash = await propose(thao, 'c-linh', {
    date: '2026-10-24',
    makeup: { from: '08:00', to: '09:00', staffId: 'u-mai' },
    shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
  });
  assertError(clash, 409, 'CONFLICT');
  assert.deepEqual(clash.body.error.details, {
    conflicts: [{ who: 'Mai', kind: 'staff', date: '2026-10-24', from: '08:00', to: '12:00' }],
    freeTime: { makeup: { from: '13:00', to: '14:00' }, shoot: { from: '14:00', to: '16:00' } },
  });
  const closed = await propose(thao, 'c-linh', {
    date: '2026-10-25',
    makeup: null,
    shoot: { from: '17:00', to: '19:00', staffId: 'u-tuan', roomId: 'r-b' },
  });
  assertError(closed, 409, 'CONFLICT');
  assert.equal(closed.body.error.details.conflicts[0].kind, 'hours');
  assert.equal(closed.body.error.details.freeTime, null);
  const bad = await propose(thao, 'c-linh', {
    date: '24/10/2026',
    makeup: { from: '9h', to: '10:00', staffId: 'u-nobody' },
    shoot: { from: '14:00', to: '13:00', staffId: 'u-tuan', roomId: 'r-z' },
  });
  assert.deepEqual(fieldsOf(bad), ['date', 'makeup.from', 'makeup.staffId', 'shoot.roomId', 'shoot.to']);
  assert.deepEqual(await stored(), before);

  const made = ok(await propose(thao, 'c-linh', FREE), 201);
  assert.equal(made.status, 'Đang tư vấn');
  const message = last(made);
  assert.equal(message.kind, 'proposal');
  assert.equal(message.from, 'studio');
  assert.ok(message.text.length > 0);
  const { id, ...proposal } = message.proposal;
  assert.match(id, /^pr-/);
  assert.deepEqual(proposal, {
    date: '2026-10-24',
    makeup: { from: '13:00', to: '14:00', staffId: 'u-mai', staffName: 'Mai' },
    shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', staffName: 'Tuấn', roomId: 'r-b', roomName: 'Phòng B' },
    status: 'open',
  });
});

test('Conversations one that has a booking takes no new proposal', async () => {
  const before = await stored();
  const booked = await propose(thao, 'c-customer2', portrait('14:00', '16:00'));
  assertError(booked, 409, 'CONFLICT');
  assert.deepEqual(booked.body.error.details, { bookingId: 'GS-1022' });
  assertError(await propose(thao, 'c-nobody', portrait('14:00', '16:00')), 404, 'NOT_FOUND');
  assert.deepEqual(await stored(), before);
  ok(await propose(thao, 'c-anh', portrait('09:00', '10:00')), 201);
});

test('Conversations only the open proposal can be answered, once', async () => {
  const first = await proposed(portrait('09:00', '10:00'));
  assert.deepEqual(fieldsOf(await answer(customer2, 'c-anh', first.id, 'maybe')), ['answer']);
  assertError(await answer(customer2, 'c-anh', 'pr-none', 'agree'), 404, 'NOT_FOUND');
  assertError(await answer(customer2, 'c-anh', 'pr-c2', 'agree'), 404, 'NOT_FOUND');
  const agreed = ok(await answer(customer2, 'c-anh', first.id, 'agree'));
  assert.equal(agreed.status, 'Đã chốt lịch');
  assert.equal(last(agreed).kind, 'answer');
  assert.equal(last(agreed).from, 'customer');
  assert.equal(last(agreed).proposal.status, 'agreed');
  const twice = await answer(customer2, 'c-anh', first.id, 'agree');
  assertError(twice, 409, 'CONFLICT');

  // A newer proposal voids the agreed time (product owners, part II answer 5).
  const second = ok(await propose(thao, 'c-anh', portrait('10:00', '11:00')), 201);
  assert.equal(second.status, 'Đang tư vấn');
  const replaced = await answer(customer2, 'c-anh', first.id, 'agree');
  assertError(replaced, 409, 'CONFLICT');
  assert.notEqual(replaced.body.error.message, twice.body.error.message);
  const third = await proposed(portrait('14:00', '15:00'));
  assertError(await answer(customer2, 'c-anh', last(second).proposal.id, 'agree'), 409, 'CONFLICT');
  const statuses = ok(await read(thao, 'c-anh'))
    .messages.filter((m) => m.kind === 'proposal')
    .map((m) => m.proposal.status);
  assert.deepEqual(statuses, ['replaced', 'replaced', 'open']);
  const declined = ok(await answer(customer2, 'c-anh', third.id, 'decline'));
  assert.equal(declined.status, 'Đang tư vấn');
  assert.equal(last(declined).proposal.status, 'declined');
});

test('Conversations two answers at the same moment apply only one', async () => {
  for (let round = 0; round < 5; round += 1) {
    const proposal = await proposed(portrait('09:00', '10:00'));
    const answers = await Promise.all(['agree', 'decline'].map((v) => answer(customer2, 'c-anh', proposal.id, v)));
    assert.deepEqual(answers.map((r) => r.status).sort(), [200, 409], `round ${round}`);
    const { messages } = ok(await read(thao, 'c-anh'));
    assert.equal(messages.filter((m) => m.kind === 'answer' && m.proposal.id === proposal.id).length, 1);
  }
});

test('Conversations the values at both ends of every limit are accepted', async () => {
  const one = ok(await post(linh, { text: 'a' }), 201);
  assert.equal(last(one).text, 'a');
  const thousand = 'ă'.repeat(1000);
  assert.equal(last(ok(await post(linh, { text: thousand }), 200)).text, thousand);
  assert.equal(last(ok(await say(linh, 'c-linh', 'b'), 201)).text, 'b');
  assert.equal(last(ok(await say(thao, 'c-linh', thousand), 201)).text, thousand);
  for (const people of [1, 200]) {
    const made = ok(await post(linh, { request: { ...CLASS, people } }), 200);
    assert.equal(last(made).request.people, people);
  }
  for (const quantity of [1, 200]) {
    const made = ok(await post(linh, { request: { ...CLASS, people: 200, extras: [costume('M', quantity)] } }), 200);
    assert.equal(last(made).request.extras[0].quantity, quantity);
  }
  const all = ok(await post(linh, { request: { ...CLASS, extras: [costume('M', 20), costume('L', 10)] } }), 200);
  assert.deepEqual(
    last(all).request.extras.map((x) => [x.name, x.modelName, x.size, x.quantity]),
    [
      ['Thuê trang phục', 'Áo cử nhân', 'M', 20],
      ['Thuê trang phục', 'Áo cử nhân', 'L', 10],
    ],
  );
});

test('Conversations a message is timed from APP_NOW, in GMT+7, and later messages are later', async () => {
  const first = last(ok(await say(thao, 'c-anh', 'Tin một'), 201)).at;
  await sleep(1100);
  const second = last(ok(await say(thao, 'c-anh', 'Tin hai'), 201)).at;
  for (const at of [first, second]) {
    assert.match(at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+07:00$/);
    const since = Date.parse(at) - Date.parse(APP_NOW);
    assert.ok(since >= 0 && since < 10 * 60_000, `${at} is not just after APP_NOW`);
  }
  assert.ok(Date.parse(second) > Date.parse(first), `${second} is not after ${first}`);
});

test('Conversations the list follows the newest message and the chat keeps its order', async () => {
  const moved = ok(await say(thao, 'c-customer2', 'Chào bạn'), 201);
  assert.equal(ok(await list(thao))[0].id, 'c-customer2');
  assert.equal(moved.lastMessage.text, 'Chào bạn');
  // The text of each message sent from here on, null for a proposal or an answer.
  const sent = [];
  const note = async (token, text) => {
    ok(await say(token, 'c-anh', text), 201);
    sent.push(text);
  };
  await note(customer2, 'một');
  const proposal = await proposed(portrait('09:00', '10:00'));
  sent.push(null);
  await note(thao, 'hai');
  ok(await answer(customer2, 'c-anh', proposal.id, 'agree'));
  sent.push(null);
  ok(await propose(thao, 'c-anh', portrait('10:00', '11:00')), 201);
  sent.push(null);
  await note(customer2, 'ba');
  const chat = ok(await read(thao, 'c-anh')).messages.slice(1);
  assert.deepEqual(
    chat.map((m) => (m.kind === 'text' ? m.text : null)),
    sent,
  );
  const times = chat.map((m) => Date.parse(m.at));
  assert.deepEqual(
    times,
    [...times].sort((a, b) => a - b),
  );
  const updated = ok(await list(thao)).map((c) => Date.parse(c.updatedAt));
  assert.deepEqual(
    updated,
    [...updated].sort((a, b) => b - a),
  );
});

test('Conversations refused requests leave no database connection behind', { timeout: 30_000 }, async () => {
  const open = await proposed(portrait('09:00', '10:00'));
  ok(await answer(customer2, 'c-anh', open.id, 'decline'));
  for (let n = 0; n < 10; n += 1) {
    assertError(await answer(customer2, 'c-anh', open.id, 'agree'), 409, 'CONFLICT');
    assertError(await answer(customer2, 'c-anh', 'pr-none', 'agree'), 404, 'NOT_FOUND');
    assertError(await propose(thao, 'c-customer2', portrait('14:00', '16:00')), 409, 'CONFLICT');
  }
  const before = await stored();
  const answers = await Promise.all(Array.from({ length: 30 }, (_, n) => say(customer2, 'c-anh', `Tin ${n}`)));
  assert.deepEqual([...new Set(answers.map((r) => r.status))], [201]);
  assert.equal((await stored()).messages, before.messages + 30);
  const ids = ok(await read(customer2, 'c-anh')).messages.map((m) => m.id);
  assert.equal(new Set(ids).size, ids.length);
});
