// docs/api/05-bookings.md (Waves 1–5): GET /api/bookings, GET /:id, POST /api/bookings, PATCH /:id, POST /:id/cancel, PUT /:id/file-link.
import { Router } from 'express';
import {
  bookingOut,
  cancelBooking,
  createBooking,
  findBooking,
  listBookings,
  readBookingCatalog,
  setBookingFileLink,
  updateBooking,
} from '../db/bookings.js';
import { listRooms, listStaff } from '../db/schedule.js';
import { invalid, notFound } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { isoVn } from '../moment.js';
import { bodyOf, hasNul, isDate, isPlainObject, validateSlot } from '../validation.js';

const BOOKING_STATUSES = ['Chờ cọc 30%', 'Đã đặt lịch', 'Hoàn thành', 'Đã hủy'];

function isHttpUrl(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 500 || hasNul(value)) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

// The session type of POST and PATCH: 1 to 100 characters, no NUL byte (S1).
const isSessionType = (value) =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= 100 && !hasNul(value);

function parseExtras(raw, extrasById, fields) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    fields.extras = 'Dịch vụ thêm không hợp lệ.';
    return [];
  }
  const normalized = [];
  for (const item of raw) {
    if (!isPlainObject(item) || typeof item.extraId !== 'string') {
      fields.extras = 'Dịch vụ thêm không hợp lệ.';
      return [];
    }
    const def = extrasById.get(item.extraId);
    if (!def) {
      fields.extras = 'Dịch vụ thêm không hợp lệ.';
      return [];
    }
    const quantity = item.quantity === undefined ? 1 : item.quantity;
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 200) {
      fields.extras = 'Dịch vụ thêm không hợp lệ.';
      return [];
    }
    let modelId = null;
    let size = null;
    if (def.kind === 'costume') {
      const model = typeof item.modelId === 'string' ? def.models.find((m) => m.id === item.modelId) : null;
      if (!model || typeof item.size !== 'string' || !model.sizes.includes(item.size)) {
        fields.extras = 'Dịch vụ thêm không hợp lệ.';
        return [];
      }
      modelId = model.id;
      size = item.size;
    }
    normalized.push({ extraId: def.id, modelId, size, quantity });
  }
  return normalized;
}

export default function bookingRoutes({ pool }) {
  const router = Router();
  const canRead = requireRole('customer', 'admin');
  const adminOnly = requireRole('admin');

  router.get('/bookings', canRead, async (req, res) => {
    const { status } = req.query;
    if (status !== undefined && (typeof status !== 'string' || !BOOKING_STATUSES.includes(status))) {
      throw invalid({ status: 'Trạng thái không hợp lệ.' });
    }
    const customerId = req.user.role === 'customer' ? req.user.id : null;
    const rows = await listBookings(pool, { customerId, status: status ?? null });
    const out = await Promise.all(rows.map((row) => bookingOut(pool, row, isoVn)));
    res.json(out);
  });

  router.get('/bookings/:id', canRead, async (req, res) => {
    const row = await findBooking(pool, req.params.id);
    if (!row) throw notFound();
    if (req.user.role === 'customer' && row.customer_id !== req.user.id) throw notFound();
    res.json(await bookingOut(pool, row, isoVn));
  });

  router.post('/bookings', adminOnly, async (req, res) => {
    const body = bodyOf(req);
    const fields = {};
    const catalog = await readBookingCatalog(pool);
    const servicesById = new Map(catalog.services.map((s) => [s.id, s]));
    const packagesById = new Map(catalog.packages.map((p) => [p.id, p]));
    const extrasById = new Map(catalog.extras.map((e) => [e.id, e]));
    const staffById = new Map(catalog.staff.map((s) => [s.id, s]));
    const roomsById = new Map(catalog.rooms.map((r) => [r.id, r]));

    if (typeof body.conversationId !== 'string' || body.conversationId.trim() === '') {
      fields.conversationId = 'Chọn hội thoại đã chốt lịch.';
    }

    const service = typeof body.serviceId === 'string' ? servicesById.get(body.serviceId) : null;
    if (!service) fields.serviceId = 'Không có dịch vụ này.';

    const pkg = typeof body.packageId === 'string' ? packagesById.get(body.packageId) : null;
    if (!pkg || (service && pkg.service_id !== service.id)) {
      fields.packageId = 'Gói không thuộc dịch vụ này.';
    }

    let sessionType = service ? service.name : '';
    if (body.sessionType !== undefined) {
      if (!isSessionType(body.sessionType)) {
        fields.sessionType = 'Loại buổi chụp từ 1 đến 100 ký tự.';
      } else {
        sessionType = body.sessionType.trim();
      }
    }

    if (!Number.isInteger(body.people) || body.people < 1 || body.people > 200) {
      fields.people = 'Số người từ 1 đến 200.';
    }

    let makeupStaffId = null;
    if (body.makeupStaffId !== undefined && body.makeupStaffId !== null) {
      if (typeof body.makeupStaffId !== 'string' || !staffById.has(body.makeupStaffId)) {
        fields.makeupStaffId = 'Không có nhân viên này.';
      } else {
        makeupStaffId = body.makeupStaffId;
      }
    }

    let shootStaffId = null;
    if (body.shootStaffId !== undefined) {
      if (typeof body.shootStaffId !== 'string' || !staffById.has(body.shootStaffId)) {
        fields.shootStaffId = 'Không có nhân viên này.';
      } else {
        shootStaffId = body.shootStaffId;
      }
    }

    if (typeof body.editStaffId !== 'string' || !staffById.has(body.editStaffId)) {
      fields.editStaffId = 'Không có nhân viên này.';
    }

    const extras = parseExtras(body.extras, extrasById, fields);

    if (Object.keys(fields).length > 0) throw invalid(fields);

    const created = await createBooking(pool, {
      conversationId: body.conversationId,
      adminId: req.user.id,
      serviceId: service.id,
      packageId: pkg.id,
      sessionType,
      people: body.people,
      extras,
      makeupStaffId,
      shootStaffId,
      editStaffId: body.editStaffId,
      staffById,
      roomsById,
    });
    res.status(201).json(created);
  });

  router.patch('/bookings/:id', adminOnly, async (req, res) => {
    const body = bodyOf(req);
    const hasDate = body.date !== undefined;
    const hasMakeup = body.makeup !== undefined;
    const hasShoot = body.shoot !== undefined;
    const hasPeople = body.people !== undefined;
    const hasSessionType = body.sessionType !== undefined;
    const hasExtras = body.extras !== undefined;
    if (!hasDate && !hasMakeup && !hasShoot && !hasPeople && !hasSessionType && !hasExtras) {
      throw invalid({}, 'Chọn thông tin cần thay đổi.');
    }

    const fields = {};
    let date;
    if (hasDate) {
      if (!isDate(body.date)) fields.date = 'Ngày theo dạng YYYY-MM-DD.';
      else date = body.date;
    }

    let staffById;
    let roomsById;
    if (hasMakeup || hasShoot) {
      const [staff, rooms] = await Promise.all([listStaff(pool), listRooms(pool)]);
      staffById = new Map(staff.map((s) => [s.id, s]));
      roomsById = new Map(rooms.map((r) => [r.id, r]));
    }

    let makeup;
    if (hasMakeup) {
      if (body.makeup === null) {
        makeup = null;
      } else {
        const { slot } = validateSlot('makeup', body.makeup, { staffById, fields });
        makeup = { from: slot.from, to: slot.to, staffId: slot.staffId };
      }
    }

    let shoot;
    if (hasShoot) {
      const { slot } = validateSlot('shoot', body.shoot, { staffById, roomsById, fields });
      shoot = { from: slot.from, to: slot.to, staffId: slot.staffId, roomId: slot.roomId };
    }

    let people;
    if (hasPeople) {
      if (!Number.isInteger(body.people) || body.people < 1 || body.people > 200) {
        fields.people = 'Số người từ 1 đến 200.';
      } else {
        people = body.people;
      }
    }

    let sessionType;
    if (hasSessionType) {
      if (!isSessionType(body.sessionType)) {
        fields.sessionType = 'Loại buổi chụp từ 1 đến 100 ký tự.';
      } else {
        sessionType = body.sessionType.trim();
      }
    }

    let extras;
    if (hasExtras) {
      const { rows } = await pool.query('SELECT id, name, kind, models FROM extras');
      const extrasById = new Map(rows.map((e) => [e.id, e]));
      extras = parseExtras(body.extras, extrasById, fields);
    }

    if (Object.keys(fields).length > 0) throw invalid(fields);

    const updated = await updateBooking(pool, req.params.id, {
      date,
      makeup,
      shoot,
      people,
      sessionType,
      extras,
      staffById,
      roomsById,
    });
    res.json(updated);
  });

  router.post('/bookings/:id/cancel', adminOnly, async (req, res) => {
    const body = bodyOf(req);
    if (body.reason !== undefined && (typeof body.reason !== 'string' || body.reason.length > 500)) {
      throw invalid({ reason: 'Lý do hủy tối đa 500 ký tự.' });
    }
    res.json(await cancelBooking(pool, req.params.id));
  });

  router.put('/bookings/:id/file-link', adminOnly, async (req, res) => {
    const body = bodyOf(req);
    if (!isHttpUrl(body.fileLink)) {
      throw invalid({ fileLink: 'Nhập đường dẫn file hợp lệ (http:// hoặc https://).' });
    }
    res.json(await setBookingFileLink(pool, req.params.id, body.fileLink));
  });

  return router;
}
