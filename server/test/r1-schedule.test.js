// R1 & catalogue contract checks for 04-schedule.md (staff, rooms, day schedule, clash check, Q1, Q2, Q5).
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { api, login, startServer } from './helpers.js';

const F24 = { makeup: { from: '13:00', to: '14:00' }, shoot: { from: '14:00', to: '16:00' } };
const C1 = { makeup: { from: '09:00', to: '10:00' }, shoot: { from: '10:00', to: '12:00' } };
const C2 = F24;
const C3 = { makeup: { from: '15:00', to: '16:00' }, shoot: { from: '16:00', to: '18:00' } };

let server;
let thao;

before(async () => {
  server = await startServer();
  thao = await login(server, 'thao');
});

after(async () => {
  await server.close();
});

async function insertBooking(
  pool,
  {
    id,
    date,
    status = 'Đã đặt lịch',
    depositStatus = status === 'Chờ cọc 30%' ? 'unpaid' : 'paid',
    makeup = null,
    shoot,
  },
) {
  await pool.query(
    `INSERT INTO bookings (id, conversation_id, customer_id, admin_id, service_id, package_id, session_type, people,
       extras, date, makeup_from, makeup_to, makeup_staff_id, shoot_from, shoot_to, shoot_staff_id, room_id,
       edit_staff_id, status, deposit_status, remainder_status)
     VALUES ($1, NULL, 'u-linh', 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1,
       '[]'::jsonb, $2, $3, $4, $5, $6, $7, $8, $9, 'u-staff3', $10, $11, 'unpaid')`,
    [
      id,
      date,
      makeup?.from ?? null,
      makeup?.to ?? null,
      makeup?.staffId ?? null,
      shoot.from,
      shoot.to,
      shoot.staffId,
      shoot.roomId,
      status,
      depositStatus,
    ],
  );
}

const blockKey = (b) => `${b.bookingId}|${b.date}|${b.from}|${b.to}|${b.staffId}|${b.roomId ?? ''}`;
const sortBlocks = (list) => [...list].sort((a, b) => blockKey(a).localeCompare(blockKey(b)));
const conflictKey = (c) => `${c.kind}|${c.who}|${c.date}|${c.from ?? ''}|${c.to ?? ''}`;
const sortConflicts = (list) => [...list].sort((a, b) => conflictKey(a).localeCompare(conflictKey(b)));

async function deleteBookings(pool, ids) {
  await pool.query('DELETE FROM bookings WHERE id = ANY($1::text[])', [ids]);
}

async function withSettings(pool, mutate, fn) {
  const { rows } = await pool.query(
    'SELECT opening_hours, exceptions, reminder_hours_before FROM settings WHERE id = 1',
  );
  const original = rows[0];
  const nextOpening = structuredClone(original.opening_hours);
  const nextExceptions = structuredClone(original.exceptions);
  mutate({ openingHours: nextOpening, exceptions: nextExceptions });
  await pool.query('UPDATE settings SET opening_hours = $1, exceptions = $2 WHERE id = 1', [
    JSON.stringify(nextOpening),
    JSON.stringify(nextExceptions),
  ]);
  try {
    return await fn();
  } finally {
    await pool.query(
      'UPDATE settings SET opening_hours = $1, exceptions = $2, reminder_hours_before = $3 WHERE id = 1',
      [JSON.stringify(original.opening_hours), JSON.stringify(original.exceptions), original.reminder_hours_before],
    );
  }
}

test('CC-01 / CC-02 GET /api/staff returns exact seed order (Q2) and GET /api/rooms returns all rooms', async () => {
  const staff = await api(server, 'GET', '/api/staff', { token: thao });
  assert.equal(staff.status, 200, staff.text);
  assert.deepEqual(staff.body, [
    { id: 'u-mai', name: 'Mai', specialty: 'makeup' },
    { id: 'u-tuan', name: 'Tuấn', specialty: 'photographer' },
    { id: 'u-staff3', name: 'Hoàng Gia Huy', specialty: 'photographer' },
  ]);

  const rooms = await api(server, 'GET', '/api/rooms', { token: thao });
  assert.equal(rooms.status, 200, rooms.text);
  assert.deepEqual(rooms.body, [
    { id: 'r-a', name: 'Phòng A' },
    { id: 'r-b', name: 'Phòng B' },
  ]);
});

test('R1-01 GET /api/schedule returns held GS-1023 block and freeTime on 2026-10-24, and empty day on 2026-10-25', async () => {
  const busyDay = await api(server, 'GET', '/api/schedule?date=2026-10-24', { token: thao });
  assert.equal(busyDay.status, 200, busyDay.text);
  assert.deepEqual(busyDay.body, {
    date: '2026-10-24',
    openingHours: { open: '08:00', close: '18:00' },
    blocks: [
      {
        bookingId: 'GS-1023',
        date: '2026-10-24',
        from: '08:00',
        to: '12:00',
        staffId: 'u-mai',
        staffName: 'Mai',
        roomId: 'r-a',
        roomName: 'Phòng A',
      },
    ],
    freeTime: F24,
  });

  const openDay = await api(server, 'GET', '/api/schedule?date=2026-10-25', { token: thao });
  assert.equal(openDay.status, 200, openDay.text);
  assert.deepEqual(openDay.body, {
    date: '2026-10-25',
    openingHours: { open: '08:00', close: '18:00' },
    blocks: [],
    freeTime: null,
  });
});

test('R1-02 POST /api/schedule/check detects Mai morning clash (08:00–09:00 and 09:00–10:00) and accepts suggested freeTime', async () => {
  const clash = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '08:00', to: '09:00', staffId: 'u-mai' },
      shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(clash.status, 200, clash.text);
  assert.deepEqual(clash.body, {
    available: false,
    message: 'Mai (makeup) bận 08:00–12:00 ngày 24/10/2026. Giờ trống: makeup 13:00–14:00, chụp 14:00–16:00.',
    conflicts: [{ who: 'Mai', kind: 'staff', date: '2026-10-24', from: '08:00', to: '12:00' }],
    freeTime: F24,
  });

  const recheck = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { ...clash.body.freeTime.makeup, staffId: 'u-mai' },
      shoot: { ...clash.body.freeTime.shoot, staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(recheck.status, 200, recheck.text);
  assert.deepEqual(recheck.body, {
    available: true,
    message: 'Lịch trống: makeup 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B.',
    conflicts: [],
    freeTime: null,
  });

  const variant = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '09:00', to: '10:00', staffId: 'u-mai' },
      shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(variant.status, 200, variant.text);
  assert.deepEqual(variant.body, {
    available: false,
    message: 'Mai (makeup) bận 08:00–12:00 ngày 24/10/2026. Giờ trống: makeup 13:00–14:00, chụp 14:00–16:00.',
    conflicts: [{ who: 'Mai', kind: 'staff', date: '2026-10-24', from: '08:00', to: '12:00' }],
    freeTime: F24,
  });
});

test('R1-03 POST /api/schedule/check detects room-only clash on Phòng A while Phòng B is available', async () => {
  const clash = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: null,
      shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-a' },
    },
  });
  assert.equal(clash.status, 200, clash.text);
  assert.deepEqual(clash.body, {
    available: false,
    message: 'Phòng A bận 08:00–12:00 ngày 24/10/2026. Giờ trống: makeup 13:00–14:00, chụp 14:00–16:00.',
    conflicts: [{ who: 'Phòng A', kind: 'room', date: '2026-10-24', from: '08:00', to: '12:00' }],
    freeTime: F24,
  });

  const free = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: null,
      shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(free.status, 200, free.text);
  assert.equal(free.body.available, true);
  assert.deepEqual(free.body.conflicts, []);
  assert.equal(free.body.freeTime, null);
});

test('R1-04 Chờ cọc 30% does not block staff or room, whereas Đã đặt lịch blocks both', async () => {
  const id = 'GS-1901';
  const date = '2026-10-26';
  try {
    await insertBooking(server.pool, {
      id,
      date,
      status: 'Chờ cọc 30%',
      shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
    });

    const pendingGet = await api(server, 'GET', `/api/schedule?date=${date}`, { token: thao });
    assert.equal(pendingGet.status, 200, pendingGet.text);
    assert.deepEqual(pendingGet.body.blocks, []);
    assert.equal(pendingGet.body.freeTime, null);

    const pendingCheck = await api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: { date, makeup: null, shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' } },
    });
    assert.equal(pendingCheck.status, 200, pendingCheck.text);
    assert.equal(pendingCheck.body.available, true);

    await server.pool.query("UPDATE bookings SET status = 'Đã đặt lịch', deposit_status = 'paid' WHERE id = $1", [id]);

    const heldGet = await api(server, 'GET', `/api/schedule?date=${date}`, { token: thao });
    assert.equal(heldGet.status, 200, heldGet.text);
    assert.equal(heldGet.body.blocks.length, 1);
    assert.equal(heldGet.body.blocks[0].bookingId, id);

    const staffClash = await api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: { date, makeup: null, shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-a' } },
    });
    assert.equal(staffClash.status, 200, staffClash.text);
    assert.equal(staffClash.body.available, false);
    assert.deepEqual(staffClash.body.conflicts, [{ who: 'Tuấn', kind: 'staff', date, from: '10:00', to: '12:00' }]);

    const roomClash = await api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: { date, makeup: null, shoot: { from: '10:00', to: '12:00', staffId: 'u-staff3', roomId: 'r-b' } },
    });
    assert.equal(roomClash.status, 200, roomClash.text);
    assert.equal(roomClash.body.available, false);
    assert.deepEqual(roomClash.body.conflicts, [{ who: 'Phòng B', kind: 'room', date, from: '10:00', to: '12:00' }]);
  } finally {
    await deleteBookings(server.pool, [id]);
  }
});

test('R1-05 make-up-only block has roomId and roomName null alongside shoot block with room', async () => {
  const res = await api(server, 'GET', '/api/schedule?date=2026-10-18', { token: thao });
  assert.equal(res.status, 200, res.text);
  assert.deepEqual(
    sortBlocks(res.body.blocks),
    sortBlocks([
      {
        bookingId: 'GS-1022',
        date: '2026-10-18',
        from: '13:00',
        to: '14:00',
        staffId: 'u-mai',
        staffName: 'Mai',
        roomId: null,
        roomName: null,
      },
      {
        bookingId: 'GS-1022',
        date: '2026-10-18',
        from: '14:00',
        to: '16:00',
        staffId: 'u-tuan',
        staffName: 'Tuấn',
        roomId: 'r-b',
        roomName: 'Phòng B',
      },
    ]),
  );
});

test('R1-06 half-open intervals [from, to) allow back-to-back slots and reject 1-minute overlap', async () => {
  const afterOk = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: null,
      shoot: { from: '12:00', to: '13:00', staffId: 'u-mai', roomId: 'r-a' },
    },
  });
  assert.equal(afterOk.status, 200, afterOk.text);
  assert.equal(afterOk.body.available, true);

  const afterClash = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: null,
      shoot: { from: '11:59', to: '13:00', staffId: 'u-mai', roomId: 'r-a' },
    },
  });
  assert.equal(afterClash.status, 200, afterClash.text);
  assert.equal(afterClash.body.available, false);

  const beforeOk = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-18',
      makeup: null,
      shoot: { from: '13:00', to: '14:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(beforeOk.status, 200, beforeOk.text);
  assert.equal(beforeOk.body.available, true);

  const beforeClash = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-18',
      makeup: null,
      shoot: { from: '13:00', to: '14:01', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(beforeClash.status, 200, beforeClash.text);
  assert.equal(beforeClash.body.available, false);
});

test('R1-07 excludeBookingId ignores GS-1023 itself for rescheduling, and clashes without it', async () => {
  const base = {
    date: '2026-10-24',
    makeup: null,
    shoot: { from: '08:00', to: '12:00', staffId: 'u-mai', roomId: 'r-a' },
  };
  const excluded = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: { ...base, excludeBookingId: 'GS-1023' },
  });
  assert.equal(excluded.status, 200, excluded.text);
  assert.deepEqual(excluded.body, {
    available: true,
    message: 'Lịch trống: chụp 08:00–12:00 với Mai tại Phòng A.',
    conflicts: [],
    freeTime: null,
  });

  const withoutExclude = await api(server, 'POST', '/api/schedule/check', { token: thao, body: base });
  assert.equal(withoutExclude.status, 200, withoutExclude.text);
  assert.equal(withoutExclude.body.available, false);
  assert.deepEqual(
    sortConflicts(withoutExclude.body.conflicts),
    sortConflicts([
      { who: 'Mai', kind: 'staff', date: '2026-10-24', from: '08:00', to: '12:00' },
      { who: 'Phòng A', kind: 'room', date: '2026-10-24', from: '08:00', to: '12:00' },
    ]),
  );
});

test('R1-08 excludeBookingId does not hide another held booking and skips excluded booking in freeTime (Q1)', async () => {
  const id = 'GS-1903';
  try {
    await insertBooking(server.pool, {
      id,
      date: '2026-10-24',
      status: 'Đã đặt lịch',
      shoot: { from: '13:00', to: '15:00', staffId: 'u-tuan', roomId: 'r-b' },
    });

    const res = await api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: {
        date: '2026-10-24',
        makeup: null,
        shoot: { from: '13:00', to: '15:00', staffId: 'u-tuan', roomId: 'r-b' },
        excludeBookingId: 'GS-1023',
      },
    });
    assert.equal(res.status, 200, res.text);
    assert.equal(res.body.available, false);
    assert.deepEqual(
      sortConflicts(res.body.conflicts),
      sortConflicts([
        { who: 'Tuấn', kind: 'staff', date: '2026-10-24', from: '13:00', to: '15:00' },
        { who: 'Phòng B', kind: 'room', date: '2026-10-24', from: '13:00', to: '15:00' },
      ]),
    );
    assert.deepEqual(res.body.freeTime, C1);
  } finally {
    await deleteBookings(server.pool, [id]);
  }
});

test('R1-09 opening hours accept exact open–close endpoints and reject crossing open or close', async () => {
  const ok = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-25',
      makeup: null,
      shoot: { from: '08:00', to: '18:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ok.body.available, true);

  const expectedHours = {
    available: false,
    message: 'Chủ nhật studio mở 08:00–18:00.',
    conflicts: [{ who: 'Giờ mở cửa studio', kind: 'hours', date: '2026-10-25', from: '08:00', to: '18:00' }],
    freeTime: null,
  };

  const pastClose = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-25',
      makeup: null,
      shoot: { from: '17:00', to: '19:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(pastClose.status, 200, pastClose.text);
  assert.deepEqual(pastClose.body, expectedHours);

  const beforeOpen = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-25',
      makeup: null,
      shoot: { from: '07:59', to: '09:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(beforeOpen.status, 200, beforeOpen.text);
  assert.deepEqual(beforeOpen.body, expectedHours);

  const makeupBeforeOpen = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-25',
      makeup: { from: '07:30', to: '08:30', staffId: 'u-mai' },
      shoot: { from: '08:30', to: '10:30', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(makeupBeforeOpen.status, 200, makeupBeforeOpen.text);
  assert.deepEqual(makeupBeforeOpen.body, expectedHours);
});

test('R1-10 weekly closure returns openingHours null on GET and hours conflict with null from/to on POST', async () => {
  await withSettings(
    server.pool,
    ({ openingHours }) => {
      openingHours.mon = null;
    },
    async () => {
      const sched = await api(server, 'GET', '/api/schedule?date=2026-10-26', { token: thao });
      assert.equal(sched.status, 200, sched.text);
      assert.deepEqual(sched.body, {
        date: '2026-10-26',
        openingHours: null,
        blocks: [],
        freeTime: null,
      });

      const check = await api(server, 'POST', '/api/schedule/check', {
        token: thao,
        body: {
          date: '2026-10-26',
          makeup: null,
          shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
        },
      });
      assert.equal(check.status, 200, check.text);
      assert.deepEqual(check.body, {
        available: false,
        message: 'Thứ Hai studio nghỉ.',
        conflicts: [{ who: 'Giờ mở cửa studio', kind: 'hours', date: '2026-10-26', from: null, to: null }],
        freeTime: null,
      });

      const openWeekday = await api(server, 'POST', '/api/schedule/check', {
        token: thao,
        body: {
          date: '2026-10-27',
          makeup: null,
          shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
        },
      });
      assert.equal(openWeekday.status, 200, openWeekday.text);
      assert.equal(openWeekday.body.available, true);
    },
  );
});

test('R1-11 closed date exception overrides weekly opening hours', async () => {
  await withSettings(
    server.pool,
    ({ exceptions }) => {
      exceptions.push({ date: '2027-01-01', name: 'Tết Dương lịch', closed: true });
    },
    async () => {
      const sched = await api(server, 'GET', '/api/schedule?date=2027-01-01', { token: thao });
      assert.equal(sched.status, 200, sched.text);
      assert.deepEqual(sched.body, {
        date: '2027-01-01',
        openingHours: null,
        blocks: [],
        freeTime: null,
      });

      const check = await api(server, 'POST', '/api/schedule/check', {
        token: thao,
        body: {
          date: '2027-01-01',
          makeup: null,
          shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
        },
      });
      assert.equal(check.status, 200, check.text);
      assert.deepEqual(check.body, {
        available: false,
        message: 'Ngày 01/01/2027 studio nghỉ (Tết Dương lịch).',
        conflicts: [{ who: 'Giờ mở cửa studio', kind: 'hours', date: '2027-01-01', from: null, to: null }],
        freeTime: null,
      });

      const normalDay = await api(server, 'POST', '/api/schedule/check', {
        token: thao,
        body: {
          date: '2027-01-02',
          makeup: null,
          shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
        },
      });
      assert.equal(normalDay.status, 200, normalDay.text);
      assert.equal(normalDay.body.available, true);
    },
  );
});

test('R1-12 custom-window date exception enforces its own hours with real holiday name', async () => {
  await withSettings(
    server.pool,
    ({ exceptions }) => {
      exceptions.push({ date: '2026-12-24', name: 'Giáng sinh', closed: false, open: '08:00', close: '15:00' });
    },
    async () => {
      const sched = await api(server, 'GET', '/api/schedule?date=2026-12-24', { token: thao });
      assert.equal(sched.status, 200, sched.text);
      assert.deepEqual(sched.body.openingHours, { open: '08:00', close: '15:00' });

      const inside = await api(server, 'POST', '/api/schedule/check', {
        token: thao,
        body: {
          date: '2026-12-24',
          makeup: null,
          shoot: { from: '14:00', to: '15:00', staffId: 'u-tuan', roomId: 'r-b' },
        },
      });
      assert.equal(inside.status, 200, inside.text);
      assert.equal(inside.body.available, true);

      const outside = await api(server, 'POST', '/api/schedule/check', {
        token: thao,
        body: {
          date: '2026-12-24',
          makeup: null,
          shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
        },
      });
      assert.equal(outside.status, 200, outside.text);
      assert.deepEqual(outside.body, {
        available: false,
        message: 'Ngày 24/12/2026 studio mở 08:00–15:00 (Giáng sinh).',
        conflicts: [{ who: 'Giờ mở cửa studio', kind: 'hours', date: '2026-12-24', from: '08:00', to: '15:00' }],
        freeTime: null,
      });
    },
  );
});

test('R1-13 hours conflict alongside staff conflict suppresses freeTime', async () => {
  const res = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '07:30', to: '09:00', staffId: 'u-mai' },
      shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(res.status, 200, res.text);
  assert.equal(res.body.available, false);
  assert.equal(res.body.freeTime, null);
  assert.ok(res.body.conflicts.some((c) => c.kind === 'staff' && c.who === 'Mai'));
  assert.ok(res.body.conflicts.some((c) => c.kind === 'hours'));

  const ok = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
      shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(ok.status, 200, ok.text);
  assert.equal(ok.body.available, true);
});

test('R1-14 past dates and optional makeup (omitted or null) are accepted', async () => {
  const omitted = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-05',
      shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(omitted.status, 200, omitted.text);
  assert.equal(omitted.body.available, true);

  const nulled = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-05',
      makeup: null,
      shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(nulled.status, 200, nulled.text);
  assert.equal(nulled.body.available, true);
});

test('R1-15 POST /api/schedule/check never mutates database state', async () => {
  const snapshot = async () => {
    const { rows } = await server.pool.query(
      `SELECT (SELECT count(*) FROM bookings)::int AS bookings,
              (SELECT count(*) FROM payments)::int AS payments,
              (SELECT count(*) FROM jobs)::int AS jobs,
              (SELECT count(*) FROM reminders)::int AS reminders,
              (SELECT opening_hours FROM settings WHERE id = 1) AS opening_hours,
              (SELECT exceptions FROM settings WHERE id = 1) AS exceptions`,
    );
    return rows[0];
  };
  const before = await snapshot();

  const res1 = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-24',
      makeup: { from: '08:00', to: '09:00', staffId: 'u-mai' },
      shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(res1.status, 200, res1.text);

  const res2 = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-25',
      makeup: null,
      shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(res2.status, 200, res2.text);

  assert.deepEqual(await snapshot(), before);
});

test('R1-16 Hoàn thành and Đã hủy bookings stay out of GET /api/schedule and POST /api/schedule/check', async () => {
  const doneGet = await api(server, 'GET', '/api/schedule?date=2026-10-10', { token: thao });
  assert.equal(doneGet.status, 200, doneGet.text);
  assert.deepEqual(doneGet.body.blocks, []);
  assert.equal(doneGet.body.freeTime, null);

  const doneCheck = await api(server, 'POST', '/api/schedule/check', {
    token: thao,
    body: {
      date: '2026-10-10',
      makeup: { from: '09:00', to: '10:00', staffId: 'u-mai' },
      shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
    },
  });
  assert.equal(doneCheck.status, 200, doneCheck.text);
  assert.equal(doneCheck.body.available, true);

  const id = 'GS-1904';
  try {
    await insertBooking(server.pool, {
      id,
      date: '2026-10-27',
      status: 'Đã hủy',
      shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
    });

    const cancelGet = await api(server, 'GET', '/api/schedule?date=2026-10-27', { token: thao });
    assert.equal(cancelGet.status, 200, cancelGet.text);
    assert.deepEqual(cancelGet.body.blocks, []);
    assert.equal(cancelGet.body.freeTime, null);

    const cancelCheck = await api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: {
        date: '2026-10-27',
        makeup: null,
        shoot: { from: '10:00', to: '12:00', staffId: 'u-tuan', roomId: 'r-b' },
      },
    });
    assert.equal(cancelCheck.status, 200, cancelCheck.text);
    assert.equal(cancelCheck.body.available, true);
  } finally {
    await deleteBookings(server.pool, [id]);
  }
});

test('R1-17 closed day still returns held blocks in GET /api/schedule with openingHours null and freeTime null', async () => {
  await withSettings(
    server.pool,
    ({ openingHours }) => {
      openingHours.sat = null;
    },
    async () => {
      const res = await api(server, 'GET', '/api/schedule?date=2026-10-24', { token: thao });
      assert.equal(res.status, 200, res.text);
      assert.equal(res.body.openingHours, null);
      assert.equal(res.body.freeTime, null);
      assert.equal(res.body.blocks.length, 1);
      assert.equal(res.body.blocks[0].bookingId, 'GS-1023');

      const openSun = await api(server, 'GET', '/api/schedule?date=2026-10-25', { token: thao });
      assert.equal(openSun.status, 200, openSun.text);
      assert.deepEqual(openSun.body.openingHours, { open: '08:00', close: '18:00' });
    },
  );
});

test('R1-F1 freeTime skips blocked and outside-hours candidates and returns first eligible fixed candidate', async () => {
  const id1 = 'GS-1905';
  const id2 = 'GS-1906';
  const date = '2026-10-28';
  try {
    await insertBooking(server.pool, {
      id: id1,
      date,
      status: 'Đã đặt lịch',
      shoot: { from: '09:00', to: '12:00', staffId: 'u-staff3', roomId: 'r-a' },
    });

    const sched = await api(server, 'GET', `/api/schedule?date=${date}`, { token: thao });
    assert.equal(sched.status, 200, sched.text);
    assert.deepEqual(sched.body.freeTime, C2);

    await deleteBookings(server.pool, [id1]);

    await insertBooking(server.pool, {
      id: id2,
      date,
      status: 'Đã đặt lịch',
      shoot: { from: '13:00', to: '15:00', staffId: 'u-staff3', roomId: 'r-a' },
    });

    await withSettings(
      server.pool,
      ({ openingHours }) => {
        openingHours.wed = { open: '12:00', close: '18:00' };
      },
      async () => {
        const afternoonOnly = await api(server, 'GET', `/api/schedule?date=${date}`, { token: thao });
        assert.equal(afternoonOnly.status, 200, afternoonOnly.text);
        assert.deepEqual(afternoonOnly.body.freeTime, C3);
      },
    );
  } finally {
    await deleteBookings(server.pool, [id1, id2]);
  }
});

test('R1-F2 freeTime is null when all fixed candidates are blocked or outside openingHours and message omits Giờ trống', async () => {
  const id = 'GS-1907';
  const date = '2026-10-29';
  try {
    await insertBooking(server.pool, {
      id,
      date,
      status: 'Đã đặt lịch',
      shoot: { from: '09:00', to: '12:00', staffId: 'u-staff3', roomId: 'r-a' },
    });

    await withSettings(
      server.pool,
      ({ openingHours }) => {
        openingHours.thu = { open: '09:00', close: '15:00' };
      },
      async () => {
        const sched = await api(server, 'GET', `/api/schedule?date=${date}`, { token: thao });
        assert.equal(sched.status, 200, sched.text);
        assert.equal(sched.body.freeTime, null);

        const clash = await api(server, 'POST', '/api/schedule/check', {
          token: thao,
          body: {
            date,
            makeup: null,
            shoot: { from: '09:00', to: '11:00', staffId: 'u-staff3', roomId: 'r-b' },
          },
        });
        assert.equal(clash.status, 200, clash.text);
        assert.equal(clash.body.available, false);
        assert.equal(clash.body.freeTime, null);
        assert.ok(!clash.body.message.includes('Giờ trống:'), clash.body.message);

        const openSlot = await api(server, 'POST', '/api/schedule/check', {
          token: thao,
          body: {
            date,
            makeup: null,
            shoot: { from: '12:00', to: '14:00', staffId: 'u-tuan', roomId: 'r-b' },
          },
        });
        assert.equal(openSlot.status, 200, openSlot.text);
        assert.equal(openSlot.body.available, true);
      },
    );
  } finally {
    await deleteBookings(server.pool, [id]);
  }
});

test('R1-F3a (server-only) 2026-10-24 with extra 13:00–16:00 held block leaves freeTime null', async () => {
  const id = 'GS-1908';
  try {
    await insertBooking(server.pool, {
      id,
      date: '2026-10-24',
      status: 'Đã đặt lịch',
      shoot: { from: '13:00', to: '16:00', staffId: 'u-staff3', roomId: 'r-a' },
    });

    const sched = await api(server, 'GET', '/api/schedule?date=2026-10-24', { token: thao });
    assert.equal(sched.status, 200, sched.text);
    assert.equal(sched.body.freeTime, null);

    const clash = await api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: {
        date: '2026-10-24',
        makeup: { from: '08:00', to: '09:00', staffId: 'u-mai' },
        shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
      },
    });
    assert.equal(clash.status, 200, clash.text);
    assert.equal(clash.body.available, false);
    assert.equal(clash.body.freeTime, null);

    const eveningOk = await api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: {
        date: '2026-10-24',
        makeup: null,
        shoot: { from: '16:00', to: '18:00', staffId: 'u-tuan', roomId: 'r-b' },
      },
    });
    assert.equal(eveningOk.status, 200, eveningOk.text);
    assert.equal(eveningOk.body.available, true);
  } finally {
    await deleteBookings(server.pool, [id]);
  }
});

test('R1-F3b (server-only) 2026-10-24 with extra 13:00–15:00 held block yields candidate 3 while parallel check succeeds', async () => {
  const id = 'GS-1909';
  try {
    await insertBooking(server.pool, {
      id,
      date: '2026-10-24',
      status: 'Đã đặt lịch',
      shoot: { from: '13:00', to: '15:00', staffId: 'u-staff3', roomId: 'r-a' },
    });

    const sched = await api(server, 'GET', '/api/schedule?date=2026-10-24', { token: thao });
    assert.equal(sched.status, 200, sched.text);
    assert.deepEqual(sched.body.freeTime, C3);

    const clash = await api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: {
        date: '2026-10-24',
        makeup: { from: '08:00', to: '09:00', staffId: 'u-mai' },
        shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
      },
    });
    assert.equal(clash.status, 200, clash.text);
    assert.equal(clash.body.available, false);
    assert.deepEqual(clash.body.freeTime, C3);

    const parallel = await api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: {
        date: '2026-10-24',
        makeup: null,
        shoot: { from: '13:00', to: '15:00', staffId: 'u-tuan', roomId: 'r-b' },
      },
    });
    assert.equal(parallel.status, 200, parallel.text);
    assert.equal(parallel.body.available, true);
    assert.deepEqual(parallel.body.conflicts, []);
    assert.equal(parallel.body.freeTime, null);
  } finally {
    await deleteBookings(server.pool, [id]);
  }
});

test('R1-Q5 partial overlap keeps separate blocks and conflicts without over-blocking room', async () => {
  const ids = ['GS-1910'];
  try {
    await insertBooking(server.pool, {
      id: 'GS-1910',
      date: '2026-10-30',
      status: 'Đã đặt lịch',
      makeup: { from: '08:00', to: '10:00', staffId: 'u-mai' },
      shoot: { from: '09:00', to: '12:00', staffId: 'u-mai', roomId: 'r-a' },
    });

    const sched = await api(server, 'GET', '/api/schedule?date=2026-10-30', { token: thao });
    assert.equal(sched.status, 200, sched.text);
    assert.deepEqual(
      sortBlocks(sched.body.blocks),
      sortBlocks([
        {
          bookingId: 'GS-1910',
          date: '2026-10-30',
          from: '08:00',
          to: '10:00',
          staffId: 'u-mai',
          staffName: 'Mai',
          roomId: null,
          roomName: null,
        },
        {
          bookingId: 'GS-1910',
          date: '2026-10-30',
          from: '09:00',
          to: '12:00',
          staffId: 'u-mai',
          staffName: 'Mai',
          roomId: 'r-a',
          roomName: 'Phòng A',
        },
      ]),
    );

    const partialClash = await api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: {
        date: '2026-10-30',
        makeup: null,
        shoot: { from: '09:00', to: '10:00', staffId: 'u-mai', roomId: 'r-b' },
      },
    });
    assert.equal(partialClash.status, 200, partialClash.text);
    assert.equal(partialClash.body.available, false);
    assert.deepEqual(
      sortConflicts(partialClash.body.conflicts),
      sortConflicts([
        { who: 'Mai', kind: 'staff', date: '2026-10-30', from: '08:00', to: '10:00' },
        { who: 'Mai', kind: 'staff', date: '2026-10-30', from: '09:00', to: '12:00' },
      ]),
    );

    // Room A is only held 09:00–12:00, so another photographer can still use Room A at 08:00–09:00.
    const roomFreeEarly = await api(server, 'POST', '/api/schedule/check', {
      token: thao,
      body: {
        date: '2026-10-30',
        makeup: null,
        shoot: { from: '08:00', to: '09:00', staffId: 'u-tuan', roomId: 'r-a' },
      },
    });
    assert.equal(roomFreeEarly.status, 200, roomFreeEarly.text);
    assert.equal(roomFreeEarly.body.available, true);
  } finally {
    await deleteBookings(server.pool, ids);
  }
});
