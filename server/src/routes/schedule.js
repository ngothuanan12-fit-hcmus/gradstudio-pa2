// docs/api/04-schedule.md: staff, rooms, day schedule, and clash check (R1, S1, S4).
import { Router } from 'express';
import { checkSchedule, listRooms, listStaff, readDaySchedule } from '../db/schedule.js';
import { invalid } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { bodyOf } from '../validation.js';

const SPECIALTIES = ['makeup', 'photographer'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function isDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

const isTime = (value) => typeof value === 'string' && TIME_RE.test(value);

function validateSlot(prefix, raw, { staffById, roomsById, fields }) {
  const slot = isPlainObject(raw) ? raw : {};
  const fromOk = isTime(slot.from);
  const toOk = isTime(slot.to);
  if (!fromOk) fields[`${prefix}.from`] = 'Giờ theo dạng HH:MM.';
  if (!toOk) fields[`${prefix}.to`] = 'Giờ theo dạng HH:MM.';
  else if (fromOk && slot.to <= slot.from) fields[`${prefix}.to`] = 'Giờ kết thúc phải sau giờ bắt đầu.';

  const staff = typeof slot.staffId === 'string' ? staffById.get(slot.staffId) : null;
  if (!staff) fields[`${prefix}.staffId`] = 'Không có nhân viên này.';

  let room = null;
  if (roomsById) {
    room = typeof slot.roomId === 'string' ? roomsById.get(slot.roomId) : null;
    if (!room) fields[`${prefix}.roomId`] = 'Không có phòng này.';
  }
  return { slot, staff, room };
}

export default function scheduleRoutes({ pool }) {
  const router = Router();
  const admin = requireRole('admin');

  router.get('/staff', admin, async (req, res) => {
    const { specialty } = req.query;
    if (specialty !== undefined && (typeof specialty !== 'string' || !SPECIALTIES.includes(specialty))) {
      throw invalid({ specialty: 'Chuyên môn không hợp lệ.' });
    }
    res.json(await listStaff(pool, specialty ?? null));
  });

  router.get('/rooms', admin, async (_req, res) => {
    res.json(await listRooms(pool));
  });

  router.get('/schedule', admin, async (req, res) => {
    const { date } = req.query;
    if (!isDate(date)) throw invalid({ date: 'Ngày theo dạng YYYY-MM-DD.' });
    res.json(await readDaySchedule(pool, date));
  });

  router.post('/schedule/check', admin, async (req, res) => {
    const body = bodyOf(req);
    const fields = {};
    if (!isDate(body.date)) fields.date = 'Ngày theo dạng YYYY-MM-DD.';

    const [staffRows, roomRows] = await Promise.all([listStaff(pool), listRooms(pool)]);
    const staffById = new Map(staffRows.map((s) => [s.id, s]));
    const roomsById = new Map(roomRows.map((r) => [r.id, r]));

    const hasMakeup = body.makeup !== undefined && body.makeup !== null;
    const makeupCheck = hasMakeup ? validateSlot('makeup', body.makeup, { staffById, roomsById: null, fields }) : null;
    const shootCheck = validateSlot('shoot', body.shoot, { staffById, roomsById, fields });

    let excludeBookingId = null;
    if (body.excludeBookingId !== undefined && body.excludeBookingId !== null) {
      if (typeof body.excludeBookingId !== 'string' || body.excludeBookingId.trim() === '') {
        fields.excludeBookingId = 'Mã booking không hợp lệ.';
      } else {
        excludeBookingId = body.excludeBookingId;
      }
    }

    if (Object.keys(fields).length > 0) throw invalid(fields);

    const result = await checkSchedule(pool, {
      date: body.date,
      makeup: makeupCheck
        ? { from: makeupCheck.slot.from, to: makeupCheck.slot.to, staffId: makeupCheck.slot.staffId }
        : null,
      shoot: {
        from: shootCheck.slot.from,
        to: shootCheck.slot.to,
        staffId: shootCheck.slot.staffId,
        roomId: shootCheck.slot.roomId,
      },
      excludeBookingId,
      names: {
        makeup: makeupCheck?.staff.name ?? null,
        shoot: shootCheck.staff.name,
        room: shootCheck.room.name,
      },
    });
    res.json(result);
  });

  return router;
}
