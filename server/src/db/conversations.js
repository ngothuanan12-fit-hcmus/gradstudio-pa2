// Conversations, messages and proposals (03-conversations.md). Request values go in as parameters only (S1).
import { isoVn } from '../moment.js';

export const STATUSES = ['Chưa trả lời', 'Đang tư vấn', 'Đã chốt lịch', 'Hoàn thành'];

const LIST = `
  SELECT c.id, c.customer_id, u.name AS customer_name, c.status, c.booking_id, l.from_role, l.text, l.at
  FROM conversations c
  JOIN users u ON u.id = c.customer_id
  JOIN LATERAL (SELECT from_role, text, at FROM messages WHERE conversation_id = c.id ORDER BY position DESC LIMIT 1) l
    ON true`;

const summary = (row) => ({
  id: row.id,
  customer: { id: row.customer_id, name: row.customer_name },
  status: row.status,
  lastMessage: { from: row.from_role, text: row.text, at: isoVn(row.at) },
  updatedAt: isoVn(row.at),
  bookingId: row.booking_id,
});

export async function listConversations(db, { customerId, status }) {
  const { rows } = await db.query(
    `${LIST}
     WHERE ($1::text IS NULL OR c.customer_id = $1) AND ($2::text IS NULL OR c.status = $2)
     ORDER BY l.at DESC, c.position`,
    [customerId, status],
  );
  return rows.map(summary);
}

// The row of one conversation, locked until the transaction ends when `lock` is true.
export async function findConversation(db, id, { lock = false } = {}) {
  if (id.includes('\u0000')) return null;
  const { rows } = await db.query(`SELECT * FROM conversations WHERE id = $1${lock ? ' FOR UPDATE' : ''}`, [id]);
  return rows[0] ?? null;
}

async function namesOf(db) {
  const users = await db.query("SELECT id, name FROM users WHERE role = 'staff'");
  const rooms = await db.query('SELECT id, name FROM rooms');
  return new Map([...users.rows, ...rooms.rows].map((r) => [r.id, r.name]));
}

function proposalOut(row, names) {
  const { makeup, shoot } = row;
  return {
    id: row.proposal_id,
    date: row.date,
    makeup: makeup && {
      from: makeup.from,
      to: makeup.to,
      staffId: makeup.staffId,
      staffName: names.get(makeup.staffId),
    },
    shoot: {
      from: shoot.from,
      to: shoot.to,
      staffId: shoot.staffId,
      staffName: names.get(shoot.staffId),
      roomId: shoot.roomId,
      roomName: names.get(shoot.roomId),
    },
    status: row.proposal_status,
  };
}

const requestOut = (request) =>
  request && { ...request, extras: (request.extras ?? []).map((x) => ({ ...x, quantity: x.quantity ?? 1 })) };

// One conversation with its messages, oldest first.
export async function fullConversation(db, id) {
  const head = await db.query(`${LIST} WHERE c.id = $1`, [id]);
  const names = await namesOf(db);
  const { rows } = await db.query(
    `SELECT m.id, m.from_role, m.author_name, m.kind, m.text, m.at, m.request, m.proposal_id,
            p.date, p.makeup, p.shoot, p.status AS proposal_status
     FROM messages m LEFT JOIN proposals p ON p.id = m.proposal_id
     WHERE m.conversation_id = $1 ORDER BY m.position`,
    [id],
  );
  return {
    ...summary(head.rows[0]),
    messages: rows.map((m) => ({
      id: m.id,
      from: m.from_role,
      authorName: m.author_name,
      kind: m.kind,
      text: m.text,
      at: isoVn(m.at),
      request: requestOut(m.request),
      proposal: m.proposal_id ? proposalOut(m, names) : null,
    })),
  };
}

// A new message, never timed before the newest one stored (a restarted server starts again from APP_NOW).
export async function addMessage(db, conversationId, at, { from, authorName, kind, text, request, proposalId }) {
  await db.query(
    `INSERT INTO messages (id, conversation_id, from_role, author_name, kind, text, at, request, proposal_id)
     VALUES ('m-' || nextval('message_number'), $1, $2, $3, $4, $5,
             GREATEST($6::timestamptz, (SELECT max(at) + interval '1 millisecond' FROM messages)), $7, $8)`,
    [conversationId, from, authorName, kind, text, at, request ? JSON.stringify(request) : null, proposalId ?? null],
  );
}

export const setStatus = (db, id, status) =>
  db.query('UPDATE conversations SET status = $2 WHERE id = $1', [id, status]);

// The customer's newest conversation by its newest message, among those `unbooked` or merely not Hoàn thành.
export async function newestOf(db, customerId, { unbooked }) {
  const { rows } = await db.query(
    `${LIST}
     WHERE c.customer_id = $1 AND c.status <> 'Hoàn thành' AND ($2::boolean = false OR c.booking_id IS NULL)
     ORDER BY l.at DESC, c.position LIMIT 1`,
    [customerId, unbooked],
  );
  return rows[0]?.id ?? null;
}

export async function createConversation(db, customerId) {
  const short = customerId.replace(/^u-/, '');
  let id = `c-${short}`;
  for (let n = 2; (await db.query('SELECT 1 FROM conversations WHERE id = $1', [id])).rowCount; n += 1) {
    id = `c-${short}-${n}`;
  }
  await db.query("INSERT INTO conversations (id, customer_id, status) VALUES ($1, $2, 'Chưa trả lời')", [
    id,
    customerId,
  ]);
  return id;
}

// One customer's first messages are taken one at a time, so two of them cannot open two conversations.
export const lockCustomer = (db, customerId) =>
  db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`conversation:${customerId}`]);

// The customer's conversation without a booking that is not Hoàn thành, its row locked (FOR UPDATE) as POST
// /api/bookings locks it before anything else, or null. The row is read again under the lock: one booked while this
// waited is passed over, so a message never joins a conversation that has just got its booking (R2).
export async function lockUnbooked(db, customerId) {
  for (;;) {
    const id = await newestOf(db, customerId, { unbooked: true });
    if (!id) return null;
    const row = await findConversation(db, id, { lock: true });
    if (row.booking_id === null && row.status !== 'Hoàn thành') return row;
  }
}

// The proposal in force on a conversation without a booking: the open one, or the agreed one while it is Đã chốt lịch.
export async function proposalInForce(db, conversation) {
  const { rows } = await db.query(
    `SELECT id, date, makeup, shoot FROM proposals
     WHERE conversation_id = $1 AND (status = 'open' OR (status = 'agreed' AND $2::text = 'Đã chốt lịch'))
     ORDER BY position DESC LIMIT 1`,
    [conversation.id, conversation.status],
  );
  return rows[0] ?? null;
}

// The latest booking request already in the conversation, or null.
export async function latestRequest(db, conversationId) {
  const { rows } = await db.query(
    "SELECT request FROM messages WHERE conversation_id = $1 AND kind = 'request' ORDER BY position DESC LIMIT 1",
    [conversationId],
  );
  return rows[0]?.request ?? null;
}

// The services, packages and extras a booking request may name.
export async function readCatalogue(db) {
  const services = await db.query('SELECT id, name FROM services');
  const packages = await db.query('SELECT id, service_id, name FROM packages');
  const extras = await db.query('SELECT id, name, kind, models FROM extras');
  return { services: services.rows, packages: packages.rows, extras: extras.rows };
}

// An open proposal, or an agreed one while there is no booking, gives way to the new one.
export const replaceProposals = (db, conversationId) =>
  db.query("UPDATE proposals SET status = 'replaced' WHERE conversation_id = $1 AND status IN ('open', 'agreed')", [
    conversationId,
  ]);

export async function insertProposal(db, conversationId, { date, makeup, shoot }) {
  const { rows } = await db.query(
    `INSERT INTO proposals (id, conversation_id, date, makeup, shoot, status)
     VALUES ('pr-' || nextval('proposal_number'), $1, $2, $3, $4, 'open') RETURNING id`,
    [conversationId, date, makeup && JSON.stringify(makeup), JSON.stringify(shoot)],
  );
  return rows[0].id;
}

export async function findProposal(db, conversationId, proposalId) {
  if (proposalId.includes('\u0000')) return null;
  const { rows } = await db.query('SELECT id, status FROM proposals WHERE id = $1 AND conversation_id = $2', [
    proposalId,
    conversationId,
  ]);
  return rows[0] ?? null;
}

export const setProposalStatus = (db, id, status) =>
  db.query('UPDATE proposals SET status = $2 WHERE id = $1', [id, status]);
