// R2 — a booking is made only from the time the customer agreed to; a booking request that changes that time voids it
// (03-conversations.md, "A request that changes the time"; product owners, 2026-12-10, round 2 answer 3; issue #47
// item 5). Compared with the proposal in force, a request changes the time when its date, its time (the proposal's
// shoot.from) or its make-up differs, or when its service or package differs from the customer's latest earlier
// request in the conversation. Costumes, the number of people and a plain message change nothing. Each test also
// shows a request that keeps the time and ends with a booking that is made (201). The last two hold the conversation
// row on a connection of their own and wait in pg_stat_activity until both requests queue behind it (as CONC-08-02),
// so which of a request and Tạo booking comes first is fixed and no test depends on timing.
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { seed } from '../src/db/seed.js';
import { api, assertError, login, startServer } from './helpers.js';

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

// Linh's request for her graduation shoot on 24/10 at 14:00 with make-up, and the times the Admin may propose for it.
const REQUEST = {
  serviceId: 'tot-nghiep',
  packageId: 'tot-nghiep-premium',
  date: '2026-10-24',
  time: '14:00',
  people: 1,
  extras: [{ extraId: 'makeup' }],
};
const NO_PACKAGE = {
  serviceId: 'tot-nghiep',
  date: '2026-10-24',
  time: '14:00',
  people: 1,
  extras: [{ extraId: 'makeup' }],
};
const PORTRAIT = { ...REQUEST, serviceId: 'chan-dung', packageId: 'chan-dung-cv' };
const WITH_MAKEUP = {
  date: '2026-10-24',
  makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
  shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
};
const NO_MAKEUP = { ...WITH_MAKEUP, makeup: null };
const costume = (size) => ({ extraId: 'trang-phuc', modelId: 'ao-dai-trang', size, quantity: 1 });

const KEPT = { status: 'Đã chốt lịch', proposal: 'agreed' };
const VOIDED = { status: 'Đang tư vấn', proposal: 'voided' };

const post = (token, body) => api(server, 'POST', '/api/conversations', { token, body });
const read = (token, id) => api(server, 'GET', `/api/conversations/${id}`, { token });
const answer = (token, id, proposalId, value) =>
  api(server, 'POST', `/api/conversations/${id}/proposals/${proposalId}/answer`, { token, body: { answer: value } });
const book = (conversationId = 'c-linh') =>
  api(server, 'POST', '/api/bookings', {
    token: thao,
    body: {
      conversationId,
      serviceId: 'tot-nghiep',
      packageId: 'tot-nghiep-premium',
      people: 1,
      editStaffId: 'u-tuan',
    },
  });

function ok(res, status = 200) {
  assert.equal(res.status, status, res.text);
  return res.body;
}
const statusOf = (conversation, proposalId) =>
  conversation.messages.find((m) => m.kind === 'proposal' && m.proposal.id === proposalId)?.proposal.status;

// The conversation's status and the proposal's after a message added to it (200).
function state(res, proposalId) {
  const conversation = ok(res);
  return { status: conversation.status, proposal: statusOf(conversation, proposalId) };
}

// The Admin proposes on the conversation; answers the open proposal's id.
async function proposed(id, body) {
  const conversation = ok(await api(server, 'POST', `/api/conversations/${id}/proposals`, { token: thao, body }), 201);
  return conversation.messages.at(-1).proposal.id;
}

// The Admin proposes and the customer agrees: the conversation is Đã chốt lịch. Answers the proposal's id.
async function agreed(body = WITH_MAKEUP, { id = 'c-linh', token = linh } = {}) {
  const proposalId = await proposed(id, body);
  assert.equal(ok(await answer(token, id, proposalId, 'agree')).status, 'Đã chốt lịch');
  return proposalId;
}

async function bookingsOf(conversationId) {
  const { rows } = await server.pool.query('SELECT count(*)::int AS n FROM bookings WHERE conversation_id = $1', [
    conversationId,
  ]);
  return rows[0].n;
}

test('R2 a request at another time voids the agreed time; costumes, more people or a plain message keep it', async () => {
  ok(await post(linh, { request: REQUEST }), 201);
  const first = await agreed();

  assert.deepEqual(
    state(await post(linh, { request: { ...REQUEST, extras: [...REQUEST.extras, costume('M')] } }), first),
    KEPT,
  );
  assert.deepEqual(state(await post(linh, { request: { ...REQUEST, people: 2 } }), first), KEPT);
  assert.deepEqual(state(await post(linh, { text: 'Cho em đổi sang 16h được không ạ?' }), first), KEPT);

  const moved = await post(linh, { text: 'Em đổi sang 16:00 ạ.', request: { ...REQUEST, time: '16:00' } });
  assert.deepEqual(state(moved, first), VOIDED);
  assert.equal(moved.body.id, 'c-linh');
  assert.equal(moved.body.messages.at(-1).kind, 'request');
  assertError(await book(), 409, 'CONFLICT');
  assertError(await answer(linh, 'c-linh', first, 'agree'), 409, 'CONFLICT');
  assert.equal(await bookingsOf('c-linh'), 0);

  // The Admin may propose the same time again; once Linh agrees, the booking is made.
  const again = await agreed();
  assert.notEqual(again, first);
  const made = ok(await book(), 201);
  assert.equal(made.conversationId, 'c-linh');
});

test('R2 a request on another day, or adding or dropping make-up, voids the agreed time', async () => {
  ok(await post(linh, { request: REQUEST }), 201);

  const day = await agreed(WITH_MAKEUP);
  assert.deepEqual(state(await post(linh, { request: { ...REQUEST, date: '2026-10-25' } }), day), VOIDED);
  assertError(await book(), 409, 'CONFLICT');

  const dropped = await agreed(WITH_MAKEUP);
  assert.deepEqual(state(await post(linh, { request: { ...REQUEST, extras: [] } }), dropped), VOIDED);
  assertError(await book(), 409, 'CONFLICT');

  const added = await agreed(NO_MAKEUP);
  assert.deepEqual(state(await post(linh, { request: { ...REQUEST, extras: [] } }), added), KEPT);
  assert.deepEqual(state(await post(linh, { request: REQUEST }), added), VOIDED);
  assertError(await book(), 409, 'CONFLICT');

  await agreed(WITH_MAKEUP);
  ok(await book(), 201);
});

test('R2 a request with another service or package than the latest earlier request voids the agreed time, not the first', async () => {
  ok(await post(linh, { request: REQUEST }), 201);
  // Before any proposal a request changes nothing.
  assert.equal(ok(await post(linh, { request: NO_PACKAGE })).status, 'Chưa trả lời');

  const first = await agreed();
  // The same as the latest earlier request (no package), though not as the first one (Premium): the time is kept.
  assert.deepEqual(state(await post(linh, { request: NO_PACKAGE }), first), KEPT);
  assert.deepEqual(state(await post(linh, { request: REQUEST }), first), VOIDED);
  assertError(await book(), 409, 'CONFLICT');

  const second = await agreed();
  assert.deepEqual(state(await post(linh, { request: PORTRAIT }), second), VOIDED);
  assertError(await book(), 409, 'CONFLICT');

  await agreed();
  ok(await book(), 201);
});

test('R2 a first request in a conversation is compared on its date, time and make-up only', async () => {
  // c-anh holds only Anh's question, no request: nothing to compare the service and package with.
  const portrait = {
    date: '2026-10-27',
    makeup: null,
    shoot: { from: '15:00', to: '16:00', staffId: 'u-staff3', roomId: 'r-b' },
  };
  const first = await agreed(portrait, { id: 'c-anh', token: customer2 });
  const request = { serviceId: 'chan-dung', packageId: 'chan-dung-cv', date: '2026-10-27', time: '15:00', people: 1 };
  const kept = await post(customer2, { request });
  assert.equal(kept.body?.id, 'c-anh');
  assert.deepEqual(state(kept, first), KEPT);
  assert.deepEqual(state(await post(customer2, { request: { ...request, time: '14:00' } }), first), VOIDED);
  assertError(await book('c-anh'), 409, 'CONFLICT');

  await agreed(portrait, { id: 'c-anh', token: customer2 });
  ok(await book('c-anh'), 201);
});

test('R2 an open proposal is voided by a request that changes the time and can no longer be answered', async () => {
  ok(await post(linh, { request: REQUEST }), 201);
  // A declined proposal is not in force: a request at another time leaves it as it is.
  const declined = await proposed('c-linh', WITH_MAKEUP);
  ok(await answer(linh, 'c-linh', declined, 'decline'));
  assert.deepEqual(state(await post(linh, { request: { ...REQUEST, time: '16:00' } }), declined), {
    status: 'Đang tư vấn',
    proposal: 'declined',
  });

  // An open one is: a request at its time keeps it open, one at another time voids it.
  const open = await proposed('c-linh', WITH_MAKEUP);
  assert.deepEqual(state(await post(linh, { request: REQUEST }), open), { status: 'Đang tư vấn', proposal: 'open' });
  assert.deepEqual(state(await post(linh, { request: { ...REQUEST, time: '16:00' } }), open), VOIDED);
  assertError(await answer(linh, 'c-linh', open, 'agree'), 409, 'CONFLICT');
  assertError(await answer(linh, 'c-linh', open, 'decline'), 409, 'CONFLICT');
  assertError(await book(), 409, 'CONFLICT');
  assert.equal(statusOf(ok(await read(thao, 'c-linh')), open), 'voided');

  const next = await proposed('c-linh', WITH_MAKEUP);
  assert.equal(ok(await answer(linh, 'c-linh', next, 'agree')).status, 'Đã chốt lịch');
  ok(await book(), 201);
});

// A transaction on its own connection holding the conversation row, as POST /api/bookings does while it works.
async function holdConversation(id) {
  const client = await server.pool.connect();
  await client.query('BEGIN');
  await client.query('SELECT id FROM conversations WHERE id = $1 FOR UPDATE', [id]);
  return {
    async release() {
      await client.query('ROLLBACK');
      client.release();
    },
  };
}

// Sends a request and notes when it has answered.
function track(promise) {
  const sent = { settled: false };
  sent.promise = promise.finally(() => {
    sent.settled = true;
  });
  return sent;
}

// Until `n` requests of this database wait for a lock (true), or the last one sent answered without waiting (false).
// The 10 s limit only ends a run that hangs; a correct or a broken server gets there in milliseconds.
async function queued(n, sent) {
  const deadline = Date.now() + 10_000;
  while (!sent.settled && Date.now() < deadline) {
    const { rows } = await server.pool.query(
      "SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'",
    );
    if (rows[0].n >= n) return true;
  }
  return false;
}

test('R2 a request and Tạo booking at the same moment: the request first voids the agreement, the booking is refused', async () => {
  ok(await post(linh, { request: REQUEST }), 201);
  const first = await agreed();

  const hold = await holdConversation('c-linh');
  let request;
  let booking;
  let waited;
  try {
    request = track(post(linh, { request: { ...REQUEST, time: '16:00' } }));
    const requestWaited = await queued(1, request);
    booking = track(book());
    waited = requestWaited && (await queued(2, booking));
  } finally {
    await hold.release();
  }
  const [moved, refused] = await Promise.all([request.promise, booking.promise]);

  assert.deepEqual(state(moved, first), VOIDED);
  assertError(refused, 409, 'CONFLICT');
  assert.equal(await bookingsOf('c-linh'), 0);
  assert.equal(waited, true, 'the request and the booking both waited for the conversation');

  await agreed();
  ok(await book(), 201);
});

test('R2 a request and Tạo booking at the same moment: the booking first, the request opens a new conversation', async () => {
  ok(await post(linh, { request: REQUEST }), 201);
  const first = await agreed();
  const before = ok(await read(linh, 'c-linh')).messages.length;

  const hold = await holdConversation('c-linh');
  let booking;
  let request;
  let waited;
  try {
    booking = track(book());
    const bookingWaited = await queued(1, booking);
    request = track(post(linh, { request: { ...REQUEST, time: '16:00' } }));
    waited = bookingWaited && (await queued(2, request));
  } finally {
    await hold.release();
  }
  const [made, sent] = await Promise.all([booking.promise, request.promise]);

  const created = ok(made, 201);
  const opened = ok(sent, 201);
  assert.notEqual(opened.id, 'c-linh');
  assert.equal(opened.status, 'Chưa trả lời');
  assert.equal(opened.bookingId, null);
  assert.equal(opened.messages.length, 1);
  const booked = ok(await read(linh, 'c-linh'));
  assert.equal(booked.bookingId, created.id);
  assert.equal(booked.status, 'Đã chốt lịch');
  assert.equal(statusOf(booked, first), 'agreed');
  assert.equal(booked.messages.length, before);
  assert.equal(waited, true, 'the booking and the request both waited for the conversation');
});
