// docs/api/03-conversations.md: conversations, messages, booking requests, proposed times and the customer's answer.
import { currentUser, fail, forbidden, invalid, notFound, ok, unauthenticated } from '../lib.mjs';
import { checkSchedule, validateScheduleInput } from './schedule.mjs';

const STATUSES = ['Chưa trả lời', 'Đang tư vấn', 'Đã chốt lịch', 'Hoàn thành'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

// The mock's clock for new messages: the story's morning of 20/10/2026, one minute per message, so answers repeat.
let minutes = 0;
function now() {
  const t = 9 * 60 + 40 + minutes++;
  const hh = String(Math.floor(t / 60)).padStart(2, '0');
  const mm = String(t % 60).padStart(2, '0');
  return `2026-10-20T${hh}:${mm}:00+07:00`;
}
let nextMessage = 1;
let nextProposal = 1;

const isDate = (v) => typeof v === 'string' && DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const isTime = (v) => typeof v === 'string' && TIME.test(v);
const vnDate = (d) => d.split('-').reverse().join('/');
const name = (db, userId) => db.users.find((u) => u.id === userId)?.name;

// --- shapes of docs/api/03-conversations.md

function proposalOut(db, id) {
  const p = db.proposals.find((x) => x.id === id);
  return { id: p.id, date: p.date, makeup: p.makeup, shoot: p.shoot, status: p.status };
}

function messageOut(db, m) {
  return { ...m, proposal: m.proposal ? proposalOut(db, m.proposal) : null };
}

function listItem(db, c) {
  const last = c.messages[c.messages.length - 1];
  return {
    id: c.id,
    customer: { id: c.customerId, name: name(db, c.customerId) },
    status: c.status,
    lastMessage: { from: last.from, text: last.text, at: last.at },
    updatedAt: last.at,
    bookingId: c.bookingId,
  };
}

const full = (db, c) => ({ ...listItem(db, c), messages: c.messages.map((m) => messageOut(db, m)) });

// --- who may see what

function caller(req, db, roles) {
  const user = currentUser(req, db);
  if (!user) return { error: unauthenticated() };
  if (!roles.includes(user.role)) return { error: forbidden() };
  return { user };
}

// A customer's own conversation, or any for the Admin; another customer's answers 404, as if it did not exist.
function findFor(db, user, id) {
  const c = db.conversations.find((x) => x.id === id);
  if (!c || (user.role === 'customer' && c.customerId !== user.id)) return null;
  return c;
}

function addMessage(c, message) {
  const m = { id: `m-${nextMessage++}`, at: now(), request: null, proposal: null, ...message };
  c.messages.push(m);
  return m;
}

// Latest conversation of a customer by its newest message (product owners' follow-up answer 2).
function newestOf(db, customerId, keep) {
  let best = null;
  let bestAt = -Infinity;
  // A tie keeps the conversation made first, the one GET /api/conversations lists first (03-conversations.md).
  for (const c of db.conversations) {
    if (c.customerId !== customerId || !c.messages.length || !keep(c)) continue;
    const at = Date.parse(c.messages[c.messages.length - 1].at);
    if (at > bestAt) {
      best = c;
      bestAt = at;
    }
  }
  return best;
}

// --- handlers

function list({ req, db, query }) {
  const { user, error } = caller(req, db, ['customer', 'admin']);
  if (error) return error;
  const status = query.get('status');
  if (status !== null && !STATUSES.includes(status)) return invalid({ status: 'Trạng thái không hợp lệ.' });
  const items = db.conversations
    .filter((c) => user.role === 'admin' || c.customerId === user.id)
    .filter((c) => status === null || c.status === status)
    .map((c) => listItem(db, c))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return ok(items);
}

function checkRequest(db, r, fields) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) {
    fields['request.serviceId'] = 'Không có dịch vụ này.';
    return null;
  }
  const service = db.services.find((s) => s.id === r.serviceId);
  if (!service) fields['request.serviceId'] = 'Không có dịch vụ này.';
  const pack = r.packageId == null ? null : service?.packages.find((p) => p.id === r.packageId);
  if (service && r.packageId != null && !pack) fields['request.packageId'] = 'Gói không thuộc dịch vụ này.';
  if (!isDate(r.date)) fields['request.date'] = 'Ngày theo dạng YYYY-MM-DD.';
  if (!isTime(r.time)) fields['request.time'] = 'Giờ theo dạng HH:MM.';
  if (!Number.isInteger(r.people) || r.people < 1 || r.people > 200)
    fields['request.people'] = 'Số người từ 1 đến 200.';
  // docs/api/03-conversations.md: every extra other than a costume at most once; a costume once per size, one model,
  // a quantity of 1 to 200 each (1 when left out), adding up to at most the number of people.
  const extras = [];
  if (r.extras !== undefined) {
    let message = Array.isArray(r.extras) ? null : 'Dịch vụ thêm không hợp lệ.';
    const seen = new Set();
    const models = new Map();
    const totals = new Map();
    for (const x of Array.isArray(r.extras) ? r.extras : []) {
      const extra = db.extras.find((e) => e.id === x?.extraId);
      if (!extra) {
        message = 'Dịch vụ thêm không hợp lệ.';
        break;
      }
      if (extra.kind !== 'costume') {
        if (seen.has(extra.id)) {
          message = 'Dịch vụ thêm không hợp lệ.';
          break;
        }
        seen.add(extra.id);
        extras.push({ extraId: extra.id, name: extra.name, modelId: null, modelName: null, size: null, quantity: 1 });
        continue;
      }
      const model = extra.models.find((m) => m.id === x.modelId);
      if (!model || !model.sizes.includes(x.size)) {
        message = 'Dịch vụ thêm không hợp lệ.';
        break;
      }
      if (models.has(extra.id) && models.get(extra.id) !== model.id) {
        message = 'Chỉ chọn một mẫu trang phục.';
        break;
      }
      models.set(extra.id, model.id);
      const key = `${extra.id}:${x.size}`;
      if (seen.has(key)) {
        message = 'Mỗi size chỉ chọn một lần.';
        break;
      }
      seen.add(key);
      const quantity = x.quantity === undefined ? 1 : x.quantity;
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 200) {
        message = 'Số lượng từ 1 đến 200.';
        break;
      }
      totals.set(extra.id, (totals.get(extra.id) || 0) + quantity);
      extras.push({
        extraId: extra.id,
        name: extra.name,
        modelId: model.id,
        modelName: model.name,
        size: x.size,
        quantity,
      });
    }
    if (!message && Number.isInteger(r.people) && [...totals.values()].some((n) => n > r.people)) {
      message = 'Tổng số áo không quá số người.';
    }
    if (message) fields['request.extras'] = message;
  }
  if (!service) return null;
  return {
    serviceId: service.id,
    serviceName: service.name,
    packageId: pack ? pack.id : null,
    packageName: pack ? pack.name : null,
    date: r.date,
    time: r.time,
    people: r.people,
    extras,
  };
}

function checkText(text, fields, emptyMessage) {
  if (typeof text !== 'string' || text.trim() === '') fields.text = emptyMessage;
  else if (text.length > 1000) fields.text = 'Tin nhắn tối đa 1000 ký tự.';
}

// 03-conversations.md, "A request that changes the time" (product owners, 2026-12-10, round 2 answer 3): a booking
// request voids the proposal in force (the open one, or the agreed one while Đã chốt lịch) when its date, shoot start or
// make-up differs, or its service or package differs from the latest earlier request (none: not compared); a Đã chốt
// lịch conversation goes back to Đang tư vấn. Costumes and the number of people do not count.
function voidIfMoved(db, c, request) {
  const inForce = db.proposals.filter(
    (p) => p.conversationId === c.id && (p.status === 'open' || (p.status === 'agreed' && c.status === 'Đã chốt lịch')),
  );
  const p = inForce[inForce.length - 1];
  if (!p) return;
  const previous = c.messages.filter((m) => m.kind === 'request').at(-1)?.request ?? null;
  const makeup = new Set(db.extras.filter((e) => e.kind === 'makeup').map((e) => e.id));
  const moved =
    request.date !== p.date ||
    request.time !== p.shoot.from ||
    request.extras.some((x) => makeup.has(x.extraId)) !== (p.makeup != null) ||
    (previous !== null &&
      (request.serviceId !== previous.serviceId || request.packageId !== (previous.packageId ?? null)));
  if (!moved) return;
  p.status = 'voided';
  if (c.status === 'Đã chốt lịch') c.status = 'Đang tư vấn';
}

function start({ req, db, body }) {
  const { user, error } = caller(req, db, ['customer']);
  if (error) return error;
  const b = body && typeof body === 'object' ? body : {};
  const fields = {};
  const hasText = b.text !== undefined;
  const hasRequest = b.request !== undefined;
  if (!hasText && !hasRequest) return invalid({ text: 'Nhập tin nhắn hoặc gửi yêu cầu đặt lịch.' });
  if (hasText) checkText(b.text, fields, 'Nhập tin nhắn hoặc gửi yêu cầu đặt lịch.');
  const request = hasRequest ? checkRequest(db, b.request, fields) : null;
  if (Object.keys(fields).length) return invalid(fields);

  // Product owners, part II answer 6: the conversation without a booking first, then (plain text only) the newest open one.
  const unbooked = newestOf(db, user.id, (c) => c.bookingId === null && c.status !== 'Hoàn thành');
  const target = unbooked || (request ? null : newestOf(db, user.id, (c) => c.status !== 'Hoàn thành'));
  const text = hasText
    ? b.text
    : `Yêu cầu đặt lịch: ${request.serviceName}, ${vnDate(request.date)} lúc ${request.time}, ${request.people} người.`;
  const message = { from: 'customer', authorName: user.name, kind: request ? 'request' : 'text', text, request };

  if (unbooked && request) voidIfMoved(db, unbooked, request);
  if (target) {
    addMessage(target, message);
    return ok(full(db, target));
  }

  const short = user.id.replace(/^u-/, '');
  let id = `c-${short}`;
  for (let n = 2; db.conversations.some((c) => c.id === id); n++) id = `c-${short}-${n}`;
  const c = { id, customerId: user.id, status: 'Chưa trả lời', bookingId: null, messages: [] };
  addMessage(c, message);
  db.conversations.push(c);
  return ok(full(db, c), 201);
}

function readOne({ req, db, params }) {
  const { user, error } = caller(req, db, ['customer', 'admin']);
  if (error) return error;
  const c = findFor(db, user, params.id);
  return c ? ok(full(db, c)) : notFound();
}

function reply({ req, db, params, body }) {
  const { user, error } = caller(req, db, ['customer', 'admin']);
  if (error) return error;
  const c = findFor(db, user, params.id);
  if (!c) return notFound();
  const fields = {};
  checkText(body?.text, fields, 'Nhập tin nhắn.');
  if (Object.keys(fields).length) return invalid(fields);
  const fromStudio = user.role === 'admin';
  addMessage(c, { from: fromStudio ? 'studio' : 'customer', authorName: user.name, kind: 'text', text: body.text });
  if (fromStudio && c.status === 'Chưa trả lời') c.status = 'Đang tư vấn';
  return ok(full(db, c), 201);
}

function propose({ req, db, params, body }) {
  const { user, error } = caller(req, db, ['admin']);
  if (error) return error;
  const c = db.conversations.find((x) => x.id === params.id);
  if (!c) return notFound();
  // Once booked, the time is changed in the booking (05-bookings.md), not by a new proposal in the chat.
  if (c.bookingId !== null) {
    return fail(409, 'CONFLICT', `Hội thoại này đã có booking ${c.bookingId}. Đổi giờ trong booking.`, {
      details: { bookingId: c.bookingId },
    });
  }
  // The clash check of 04-schedule.md, so a proposal and POST /api/schedule/check follow the same rules: people and
  // room, opening hours, and a free time offered only when it is really free. No costumes: the product owners decided
  // costume stock is not checked.
  const b = body && typeof body === 'object' ? body : {};
  const { fields, parsed } = validateScheduleInput(db, { date: b.date, makeup: b.makeup, shoot: b.shoot });
  if (Object.keys(fields).length) return invalid(fields);
  const check = checkSchedule(db, parsed);
  if (!check.available) {
    return fail(409, 'CONFLICT', check.message, {
      details: { conflicts: check.conflicts, freeTime: check.freeTime },
    });
  }
  const { makeup, shoot } = parsed;

  // An open proposal, or an agreed one while there is no booking (product owners, part II answer 5), is replaced.
  for (const p of db.proposals) {
    if (p.conversationId === c.id && (p.status === 'open' || p.status === 'agreed')) p.status = 'replaced';
  }
  const room = db.rooms.find((r) => r.id === shoot.roomId);
  const proposal = {
    id: `pr-${nextProposal++}`,
    conversationId: c.id,
    date: b.date,
    makeup: makeup && {
      from: makeup.from,
      to: makeup.to,
      staffId: makeup.staffId,
      staffName: name(db, makeup.staffId),
    },
    shoot: {
      from: shoot.from,
      to: shoot.to,
      staffId: shoot.staffId,
      staffName: name(db, shoot.staffId),
      roomId: room.id,
      roomName: room.name,
    },
    status: 'open',
  };
  db.proposals.push(proposal);
  const parts = [
    makeup ? `makeup ${makeup.from}–${makeup.to} với ${proposal.makeup.staffName}` : null,
    `chụp ${shoot.from}–${shoot.to} với ${proposal.shoot.staffName} tại ${room.name}`,
  ].filter(Boolean);
  const text = `Studio đề xuất ngày ${vnDate(b.date)}: ${parts.join(', ')}.`;
  addMessage(c, { from: 'studio', authorName: user.name, kind: 'proposal', text, proposal: proposal.id });
  if (c.status === 'Chưa trả lời' || c.status === 'Đã chốt lịch') c.status = 'Đang tư vấn';
  return ok(full(db, c), 201);
}

function answer({ req, db, params, body }) {
  const { user, error } = caller(req, db, ['customer']);
  if (error) return error;
  const c = findFor(db, user, params.id);
  if (!c) return notFound();
  const choice = body?.answer;
  if (choice !== 'agree' && choice !== 'decline') return invalid({ answer: 'Chọn agree hoặc decline.' });
  const p = db.proposals.find((x) => x.id === params.proposalId && x.conversationId === c.id);
  if (!p) return notFound();
  if (p.status === 'replaced') return fail(409, 'CONFLICT', 'Đề xuất này đã được thay bằng đề xuất mới.');
  if (p.status === 'voided') {
    return fail(409, 'CONFLICT', 'Đề xuất này không còn hiệu lực vì bạn đã gửi yêu cầu đổi giờ.');
  }
  if (p.status !== 'open') return fail(409, 'CONFLICT', 'Đề xuất này đã được trả lời.');
  p.status = choice === 'agree' ? 'agreed' : 'declined';
  c.status = choice === 'agree' ? 'Đã chốt lịch' : 'Đang tư vấn';
  const text = choice === 'agree' ? 'Đồng ý lịch đề xuất.' : 'Chưa đồng ý lịch đề xuất.';
  addMessage(c, { from: 'customer', authorName: user.name, kind: 'answer', text, proposal: p.id });
  return ok(full(db, c));
}

export default [
  { method: 'GET', path: '/api/conversations', handler: list },
  { method: 'POST', path: '/api/conversations', handler: start },
  { method: 'GET', path: '/api/conversations/:id', handler: readOne },
  { method: 'POST', path: '/api/conversations/:id/messages', handler: reply },
  { method: 'POST', path: '/api/conversations/:id/proposals', handler: propose },
  { method: 'POST', path: '/api/conversations/:id/proposals/:proposalId/answer', handler: answer },
];
