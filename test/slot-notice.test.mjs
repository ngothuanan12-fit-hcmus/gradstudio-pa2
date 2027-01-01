// What the two forms that pick a slot say about it (PA#3 G5). The answers are the examples of docs/api/:
// 04-schedule.md for the check, 03-conversations.md for the refused proposal. The tests look at which answer is shown,
// never at its wording.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { slotNotices } from '../client/src/utils/slotNotice.js';

const MORNING = {
  date: '2026-10-24',
  makeup: { from: '08:00', to: '09:00', staffId: 'u-mai' },
  shoot: { from: '09:00', to: '11:00', staffId: 'u-tuan', roomId: 'r-b' },
};
const AFTERNOON = {
  date: '2026-10-24',
  makeup: { from: '13:00', to: '14:00', staffId: 'u-mai' },
  shoot: { from: '14:00', to: '16:00', staffId: 'u-tuan', roomId: 'r-b' },
};

const FREE = {
  available: true,
  message: 'Lịch trống: makeup 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B.',
  conflicts: [],
  freeTime: null,
};
const BUSY_MESSAGE = 'Mai (makeup) bận 08:00–12:00 ngày 24/10/2026. Giờ trống: makeup 13:00–14:00, chụp 14:00–16:00.';
const BUSY_DETAILS = {
  conflicts: [{ who: 'Mai', kind: 'staff', date: '2026-10-24', from: '08:00', to: '12:00' }],
  freeTime: { makeup: { from: '13:00', to: '14:00' }, shoot: { from: '14:00', to: '16:00' } },
};

test('a refusal says nothing about the slot picked after it', () => {
  const refusal = { slot: MORNING, message: BUSY_MESSAGE, details: BUSY_DETAILS };

  const shown = slotNotices({ slot: AFTERNOON, check: FREE, refusal });

  assert.equal(shown.error, null);
  assert.equal(shown.notice.available, true);
});

test('a slot refused for the clash already on screen is said once, as refused, with its free time', () => {
  const check = { available: false, message: BUSY_MESSAGE, ...BUSY_DETAILS };
  const refusal = { slot: MORNING, message: BUSY_MESSAGE, details: BUSY_DETAILS };

  const shown = slotNotices({ slot: MORNING, check, refusal });

  assert.equal(shown.error, null);
  assert.equal(shown.notice.available, false);
  assert.equal(shown.notice.refused, true);
  assert.equal(shown.notice.freeTime.shoot.from, '14:00');
});

// The Sunday example of 03-conversations.md: outside opening hours there is no free time to offer.
test('a refused clash with no free time takes the place of a check that had said free', () => {
  const refusal = {
    slot: MORNING,
    message: 'Chủ nhật studio mở 08:00–18:00.',
    details: {
      conflicts: [{ who: 'Giờ mở cửa studio', kind: 'hours', date: '2026-10-25', from: '08:00', to: '18:00' }],
      freeTime: null,
    },
  };

  const shown = slotNotices({ slot: MORNING, check: FREE, refusal });

  assert.equal(shown.error, null);
  assert.equal(shown.notice.available, false);
  assert.equal(shown.notice.refused, true);
  assert.equal(shown.notice.freeTime, null);
});

test('a refusal that is no clash stays an error, and the check keeps its answer', () => {
  const refusal = { slot: AFTERNOON, message: 'Máy chủ gặp lỗi. Thử lại sau.', details: undefined };

  const shown = slotNotices({ slot: AFTERNOON, check: FREE, refusal });

  assert.equal(shown.error, refusal);
  assert.equal(shown.notice, FREE);
});

// "Tạo booking" explains its locked button by what the slot clashes with: people and rooms, or the opening hours.
test('a refused clash keeps who is busy and when, as an answer of the check does', () => {
  const refusal = { slot: MORNING, message: BUSY_MESSAGE, details: BUSY_DETAILS };

  const shown = slotNotices({ slot: MORNING, check: FREE, refusal });

  assert.deepEqual(shown.notice.conflicts, BUSY_DETAILS.conflicts);
});

// The booking page clears its own answers on every edit, so it names no slot.
test('a form that names no slot gets the refused clash all the same', () => {
  const shown = slotNotices({ refusal: { message: BUSY_MESSAGE, details: BUSY_DETAILS } });

  assert.equal(shown.error, null);
  assert.equal(shown.notice.refused, true);
});
