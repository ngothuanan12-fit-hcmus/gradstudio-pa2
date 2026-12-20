// docs/api/03-conversations.md: conversations, messages, booking requests, proposed times (R1) and the answer (S1, S4).
import { Router } from 'express';
import { stamp } from '../clock.js';
import {
  STATUSES,
  addMessage,
  createConversation,
  findConversation,
  findProposal,
  fullConversation,
  insertProposal,
  latestRequest,
  listConversations,
  lockCustomer,
  lockUnbooked,
  newestOf,
  proposalInForce,
  readCatalogue,
  replaceProposals,
  setProposalStatus,
  setStatus,
} from '../db/conversations.js';
import { withTransaction } from '../db/pool.js';
import { checkSchedule, listRooms, listStaff } from '../db/schedule.js';
import { conflict, invalid, notFound } from '../errors.js';
import { vnDate } from '../moment.js';
import { requireRole } from '../middleware/auth.js';
import { bodyOf, isDate, isPlainObject, isTime, validateSlot } from '../validation.js';

const EMPTY_FIRST = 'Nhập tin nhắn hoặc gửi yêu cầu đặt lịch.';

function checkText(text, fields, emptyMessage) {
  if (typeof text !== 'string' || text.trim() === '') fields.text = emptyMessage;
  else if (text.length > 1000) fields.text = 'Tin nhắn tối đa 1000 ký tự.';
  else if (text.includes('\u0000')) fields.text = 'Tin nhắn có ký tự không hợp lệ.';
}

// The extras of a request: every one but a costume at most once; a costume once per size, one model, 1 to 200 each,
// adding up to at most the number of people. Answers { extras } or { message }.
function checkExtras(list, people, catalogue) {
  if (!Array.isArray(list)) return { message: 'Dịch vụ thêm không hợp lệ.' };
  const extras = [];
  const seen = new Set();
  const models = new Map();
  const totals = new Map();
  for (const x of list) {
    const extra = catalogue.extras.find((e) => e.id === x?.extraId);
    if (!extra) return { message: 'Dịch vụ thêm không hợp lệ.' };
    if (extra.kind !== 'costume') {
      if (seen.has(extra.id)) return { message: 'Dịch vụ thêm không hợp lệ.' };
      seen.add(extra.id);
      extras.push({ extraId: extra.id, name: extra.name, modelId: null, modelName: null, size: null, quantity: 1 });
      continue;
    }
    const model = extra.models.find((m) => m.id === x.modelId);
    if (!model || !model.sizes.includes(x.size)) return { message: 'Dịch vụ thêm không hợp lệ.' };
    if (models.has(extra.id) && models.get(extra.id) !== model.id) return { message: 'Chỉ chọn một mẫu trang phục.' };
    models.set(extra.id, model.id);
    const key = `${extra.id}:${x.size}`;
    if (seen.has(key)) return { message: 'Mỗi size chỉ chọn một lần.' };
    seen.add(key);
    const quantity = x.quantity === undefined ? 1 : x.quantity;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 200) return { message: 'Số lượng từ 1 đến 200.' };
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
  if (Number.isInteger(people) && [...totals.values()].some((n) => n > people)) {
    return { message: 'Tổng số áo không quá số người.' };
  }
  return { extras };
}

// Whether a booking request changes the time of the proposal in force (03-conversations.md, "A request that changes
// the time"; product owners, 2026-12-10, round 2 answer 3): another date, another start of the shoot, make-up added or
// dropped, or another service or package than the latest earlier request (none: not compared). Costumes and the
// number of people do not count.
function changesTime(request, proposal, previous, catalogue) {
  const makeup = new Set(catalogue.extras.filter((e) => e.kind === 'makeup').map((e) => e.id));
  if (request.date !== proposal.date || request.time !== proposal.shoot.from) return true;
  if (request.extras.some((x) => makeup.has(x.extraId)) !== (proposal.makeup !== null)) return true;
  if (!previous) return false;
  return request.serviceId !== previous.serviceId || request.packageId !== (previous.packageId ?? null);
}

function checkRequest(raw, catalogue, fields) {
  if (!isPlainObject(raw)) {
    fields['request.serviceId'] = 'Không có dịch vụ này.';
    return null;
  }
  const service = catalogue.services.find((s) => s.id === raw.serviceId);
  if (!service) fields['request.serviceId'] = 'Không có dịch vụ này.';
  const wanted = raw.packageId ?? null;
  const pack = catalogue.packages.find((p) => p.id === wanted && p.service_id === service?.id);
  if (service && wanted !== null && !pack) fields['request.packageId'] = 'Gói không thuộc dịch vụ này.';
  if (!isDate(raw.date)) fields['request.date'] = 'Ngày theo dạng YYYY-MM-DD.';
  if (!isTime(raw.time)) fields['request.time'] = 'Giờ theo dạng HH:MM.';
  const people = raw.people;
  if (!Number.isInteger(people) || people < 1 || people > 200) fields['request.people'] = 'Số người từ 1 đến 200.';
  let extras = [];
  if (raw.extras !== undefined) {
    const checked = checkExtras(raw.extras, people, catalogue);
    if (checked.message) fields['request.extras'] = checked.message;
    else extras = checked.extras;
  }
  if (!service) return null;
  return {
    serviceId: service.id,
    serviceName: service.name,
    packageId: pack?.id ?? null,
    packageName: pack?.name ?? null,
    date: raw.date,
    time: raw.time,
    people,
    extras,
  };
}

export default function conversationRoutes({ config, pool }) {
  const router = Router();
  const customer = requireRole('customer');
  const admin = requireRole('admin');
  const either = requireRole('customer', 'admin');

  // The conversation if the caller may see it: the Admin any, a customer their own; otherwise 404.
  async function visible(db, req, options) {
    const c = await findConversation(db, req.params.id, options);
    if (!c || (req.user.role === 'customer' && c.customer_id !== req.user.id)) throw notFound();
    return c;
  }

  router.get('/conversations', either, async (req, res) => {
    const { status } = req.query;
    if (status !== undefined && !STATUSES.includes(status)) throw invalid({ status: 'Trạng thái không hợp lệ.' });
    const customerId = req.user.role === 'customer' ? req.user.id : null;
    res.json(await listConversations(pool, { customerId, status: status ?? null }));
  });

  router.post('/conversations', customer, async (req, res) => {
    const body = bodyOf(req);
    const hasText = body.text !== undefined;
    const hasRequest = body.request !== undefined;
    if (!hasText && !hasRequest) throw invalid({ text: EMPTY_FIRST });
    const fields = {};
    if (hasText) checkText(body.text, fields, EMPTY_FIRST);
    const catalogue = hasRequest ? await readCatalogue(pool) : null;
    const request = hasRequest ? checkRequest(body.request, catalogue, fields) : null;
    if (Object.keys(fields).length > 0) throw invalid(fields);

    const answer = await withTransaction(pool, async (db) => {
      await lockCustomer(db, req.user.id);
      // Product owners, part II answer 6: the conversation without a booking first, then (plain text) the newest open one.
      // Its row is locked, so a request and Tạo booking on it are taken one after the other (R2).
      const unbooked = await lockUnbooked(db, req.user.id);
      let id = unbooked?.id ?? null;
      if (!id && !request) id = await newestOf(db, req.user.id, { unbooked: false });
      if (unbooked && request) {
        const proposal = await proposalInForce(db, unbooked);
        if (proposal && changesTime(request, proposal, await latestRequest(db, unbooked.id), catalogue)) {
          await setProposalStatus(db, proposal.id, 'voided');
          if (unbooked.status === 'Đã chốt lịch') await setStatus(db, unbooked.id, 'Đang tư vấn');
        }
      }
      const created = !id;
      if (created) id = await createConversation(db, req.user.id);
      const text = hasText
        ? body.text
        : `Yêu cầu đặt lịch: ${request.serviceName}, ${vnDate(request.date)} lúc ${request.time}, ${request.people} người.`;
      await addMessage(db, id, stamp(config), {
        from: 'customer',
        authorName: req.user.name,
        kind: request ? 'request' : 'text',
        text,
        request,
      });
      return { created, conversation: await fullConversation(db, id) };
    });
    res.status(answer.created ? 201 : 200).json(answer.conversation);
  });

  router.get('/conversations/:id', either, async (req, res) => {
    const c = await visible(pool, req);
    res.json(await fullConversation(pool, c.id));
  });

  router.post('/conversations/:id/messages', either, async (req, res) => {
    const conversation = await withTransaction(pool, async (db) => {
      const c = await visible(db, req, { lock: true });
      const { text } = bodyOf(req);
      const fields = {};
      checkText(text, fields, 'Nhập tin nhắn.');
      if (Object.keys(fields).length > 0) throw invalid(fields);
      const fromStudio = req.user.role === 'admin';
      await addMessage(db, c.id, stamp(config), {
        from: fromStudio ? 'studio' : 'customer',
        authorName: req.user.name,
        kind: 'text',
        text,
      });
      if (fromStudio && c.status === 'Chưa trả lời') await setStatus(db, c.id, 'Đang tư vấn');
      return fullConversation(db, c.id);
    });
    res.status(201).json(conversation);
  });

  // Once booked, the time is changed in the booking (05-bookings.md), not by a new proposal in the chat.
  function refuseBooked(c) {
    if (c.booking_id !== null) {
      throw conflict(`Hội thoại này đã có booking ${c.booking_id}. Đổi giờ trong booking.`, {
        bookingId: c.booking_id,
      });
    }
  }

  router.post('/conversations/:id/proposals', admin, async (req, res) => {
    refuseBooked(await visible(pool, req));
    const body = bodyOf(req);
    const [staffRows, roomRows] = await Promise.all([listStaff(pool), listRooms(pool)]);
    const staffById = new Map(staffRows.map((s) => [s.id, s]));
    const roomsById = new Map(roomRows.map((r) => [r.id, r]));
    const fields = {};
    if (!isDate(body.date)) fields.date = 'Ngày theo dạng YYYY-MM-DD.';
    const hasMakeup = body.makeup !== undefined && body.makeup !== null;
    const m = hasMakeup ? validateSlot('makeup', body.makeup, { staffById, roomsById: null, fields }) : null;
    const s = validateSlot('shoot', body.shoot, { staffById, roomsById, fields });
    if (Object.keys(fields).length > 0) throw invalid(fields);
    const makeup = m && { from: m.slot.from, to: m.slot.to, staffId: m.slot.staffId };
    const shoot = { from: s.slot.from, to: s.slot.to, staffId: s.slot.staffId, roomId: s.slot.roomId };

    // The clash check of 04-schedule.md, the same rules as POST /api/schedule/check (R1).
    const check = await checkSchedule(pool, {
      date: body.date,
      makeup,
      shoot,
      names: { makeup: m?.staff.name ?? null, shoot: s.staff.name, room: s.room.name },
    });
    if (!check.available) throw conflict(check.message, { conflicts: check.conflicts, freeTime: check.freeTime });

    const conversation = await withTransaction(pool, async (db) => {
      const c = await visible(db, req, { lock: true });
      refuseBooked(c);
      await replaceProposals(db, c.id);
      const proposalId = await insertProposal(db, c.id, { date: body.date, makeup, shoot });
      const parts = [
        makeup ? `makeup ${makeup.from}–${makeup.to} với ${m.staff.name}` : null,
        `chụp ${shoot.from}–${shoot.to} với ${s.staff.name} tại ${s.room.name}`,
      ].filter(Boolean);
      await addMessage(db, c.id, stamp(config), {
        from: 'studio',
        authorName: req.user.name,
        kind: 'proposal',
        text: `Studio đề xuất ngày ${vnDate(body.date)}: ${parts.join(', ')}.`,
        proposalId,
      });
      if (c.status === 'Chưa trả lời' || c.status === 'Đã chốt lịch') await setStatus(db, c.id, 'Đang tư vấn');
      return fullConversation(db, c.id);
    });
    res.status(201).json(conversation);
  });

  router.post('/conversations/:id/proposals/:proposalId/answer', customer, async (req, res) => {
    const conversation = await withTransaction(pool, async (db) => {
      const c = await visible(db, req, { lock: true });
      const { answer } = bodyOf(req);
      if (answer !== 'agree' && answer !== 'decline') throw invalid({ answer: 'Chọn agree hoặc decline.' });
      const proposal = await findProposal(db, c.id, req.params.proposalId);
      if (!proposal) throw notFound();
      if (proposal.status === 'replaced') throw conflict('Đề xuất này đã được thay bằng đề xuất mới.');
      if (proposal.status === 'voided') throw conflict('Đề xuất này không còn hiệu lực vì bạn đã gửi yêu cầu đổi giờ.');
      if (proposal.status !== 'open') throw conflict('Đề xuất này đã được trả lời.');
      const agreed = answer === 'agree';
      await setProposalStatus(db, proposal.id, agreed ? 'agreed' : 'declined');
      await setStatus(db, c.id, agreed ? 'Đã chốt lịch' : 'Đang tư vấn');
      await addMessage(db, c.id, stamp(config), {
        from: 'customer',
        authorName: req.user.name,
        kind: 'answer',
        text: agreed ? 'Đồng ý lịch đề xuất.' : 'Chưa đồng ý lịch đề xuất.',
        proposalId: proposal.id,
      });
      return fullConversation(db, c.id);
    });
    res.json(conversation);
  });

  return router;
}
