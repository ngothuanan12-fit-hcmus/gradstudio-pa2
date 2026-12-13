// docs/api/06-payments.md: deposit (30%) and remainder (70%) through VNPay. The mock plays no gateway: it answers a
// signed-looking `paymentUrl` and checks a return against a secret made when it starts, so no outside caller can sign one.
// POST /api/payments/:id/result is the PA#3 test gateway and exists only here: it is not in the contract, the client
// does not call it and the real server does not have it (R8 test "the unsigned test-gateway route is gone"). Kept
// because test/mock.test.mjs uses it, and it is the only way to give a payment a result while running on the mock.
import crypto from 'node:crypto';
import { currentUser, fail, forbidden, invalid, notFound, ok, unauthenticated } from '../lib.mjs';
import { bookingOut, syncBookingBusy } from './bookings.mjs';
import { syncJobsForBooking } from './jobs.mjs';
import { syncReminderForBooking } from './reminders.mjs';
import { checkSchedule } from './schedule.mjs';

const DEFAULT_TTL_MS = 15 * 60 * 1000;
const MOCK_VNPAY_URL = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
// New at every start and never written down: the mock accepts no result signed anywhere else.
const HASH_KEY = crypto.randomBytes(32);
let nextPayment = 1;

function paymentTtlMs() {
  const raw = Number(process.env.MOCK_PAYMENT_TTL_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TTL_MS;
}

function toVnIso(ms) {
  const vn = new Date(ms + 7 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${vn.getUTCFullYear()}-${pad(vn.getUTCMonth() + 1)}-${pad(vn.getUTCDate())}T${pad(vn.getUTCHours())}:${pad(vn.getUTCMinutes())}:${pad(vn.getUTCSeconds())}+07:00`;
}

function isExpired(payment, nowMs = Date.now()) {
  if (!payment?.expiresAt) return false;
  const expMs = Date.parse(payment.expiresAt);
  return Number.isFinite(expMs) && nowMs >= expMs;
}

export function expirePendingPayments(db, nowMs = Date.now()) {
  if (!Array.isArray(db.payments)) return;
  for (const p of db.payments) {
    if (p.status === 'pending' && isExpired(p, nowMs)) {
      p.status = 'failed';
      p.completedAt = toVnIso(nowMs);
      p.message = 'Giao dịch đã hết hạn thanh toán (15 phút).';
    }
  }
}

export function activePendingPayment(db, bookingId, nowMs = Date.now()) {
  expirePendingPayments(db, nowMs);
  return (db.payments || []).find((p) => p.bookingId === bookingId && p.status === 'pending') || null;
}

// The signature of 06-payments.md: HMAC-SHA512 over the vnp_ parameters sorted by name, values with + for a space.
function sign(params) {
  const data = Object.keys(params)
    .filter((k) => k.startsWith('vnp_') && k !== 'vnp_SecureHash' && k !== 'vnp_SecureHashType')
    .sort()
    .map((k) => `${k}=${encodeURIComponent(params[k]).replace(/%20/g, '+')}`)
    .join('&');
  return crypto.createHmac('sha512', HASH_KEY).update(data).digest('hex');
}

function paymentUrl(payment) {
  const params = { vnp_TxnRef: payment.id, vnp_Amount: String(payment.amount * 100) };
  return `${MOCK_VNPAY_URL}?${new URLSearchParams({ ...params, vnp_SecureHash: sign(params) })}`;
}

// The Payment object of 06-payments.md: the URL only while pending, the late money (rule 7) otherwise null.
function paymentOut(payment) {
  return {
    ...payment,
    paymentUrl: payment.status === 'pending' ? paymentUrl(payment) : null,
    receivedLateAmount: payment.receivedLateAmount ?? null,
    receivedLateAt: payment.receivedLateAt ?? null,
  };
}

function caller(req, db, roles) {
  const user = currentUser(req, db);
  if (!user) return { error: unauthenticated() };
  if (!roles.includes(user.role)) return { error: forbidden() };
  return { user };
}

function checkBookingResources(db, booking) {
  return checkSchedule(db, {
    date: booking.date,
    makeup: booking.makeup,
    shoot: booking.shoot,
    excludeBookingId: booking.id,
    // Product owners (2026-11-28 part II, answer 4): deposit resource checks look at people and rooms only.
    checkHours: false,
  });
}

function hasChosenItems(entry) {
  if (!entry) return false;
  if (Array.isArray(entry)) return entry.length > 0;
  if (typeof entry === 'object') {
    return Object.values(entry).some((v) => Array.isArray(v) && v.length > 0);
  }
  return Boolean(entry);
}

function hasPhotoSelection(db, bookingId) {
  const sel = db.selections;
  if (!sel) return false;
  if (Array.isArray(sel)) return sel.some((item) => item && item.bookingId === bookingId && hasChosenItems(item));
  if (typeof sel === 'object') return hasChosenItems(sel[bookingId]);
  return false;
}

function isShootDone(db, bookingId) {
  return (
    Array.isArray(db.jobs) &&
    db.jobs.some((j) => j.bookingId === bookingId && j.role === 'shoot' && j.status === 'Hoàn thành')
  );
}

// --- handlers

function list({ req, db, query }) {
  const { user, error } = caller(req, db, ['customer', 'admin']);
  if (error) return error;
  expirePendingPayments(db);
  const bookingId = query.get('bookingId');
  if (bookingId !== null) {
    const booking = db.bookings.find((b) => b.id === bookingId);
    if (!booking || (user.role === 'customer' && booking.customerId !== user.id)) return notFound();
  }
  const items = db.payments
    .filter((p) => user.role === 'admin' || p.customerId === user.id)
    .filter((p) => bookingId === null || p.bookingId === bookingId)
    .slice()
    .reverse();
  return ok(items.map(paymentOut));
}

function start({ req, db, body }) {
  const { user, error } = caller(req, db, ['customer']);
  if (error) return error;
  expirePendingPayments(db);
  const b = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const fields = {};
  if (typeof b.bookingId !== 'string' || b.bookingId.trim() === '') fields.bookingId = 'Chọn booking.';
  if (b.kind !== 'deposit' && b.kind !== 'remainder') {
    fields.kind = 'Chọn thanh toán cọc hoặc phần còn lại.';
  }
  if (Object.keys(fields).length) return invalid(fields);

  const booking = db.bookings.find((x) => x.id === b.bookingId);
  if (!booking || booking.customerId !== user.id) return notFound();
  if (booking.status === 'Đã hủy' || booking.status === 'Hoàn thành') {
    return fail(409, 'CONFLICT', 'Booking không ở trạng thái thanh toán.');
  }
  const existingPending = activePendingPayment(db, booking.id);
  if (existingPending) {
    return fail(409, 'CONFLICT', `Đang có giao dịch chờ thanh toán đến ${existingPending.expiresAt.slice(11, 16)}.`);
  }

  if (b.kind === 'deposit') {
    if (booking.payment.depositStatus === 'paid') {
      return fail(409, 'CONFLICT', 'Booking này đã thanh toán cọc 30%.');
    }
    const check = checkBookingResources(db, booking);
    if (!check.available) {
      return fail(409, 'CONFLICT', check.message, {
        details: { conflicts: check.conflicts, freeTime: check.freeTime },
      });
    }
  } else {
    if (booking.payment.depositStatus !== 'paid') {
      return fail(409, 'CONFLICT', 'Cần thanh toán cọc 30% trước khi thanh toán phần còn lại.');
    }
    if (booking.status !== 'Đã đặt lịch') {
      return fail(409, 'CONFLICT', 'Booking chưa giữ lịch thành công, không thể thanh toán phần còn lại.');
    }
    if (booking.payment.remainderStatus === 'paid') {
      return fail(409, 'CONFLICT', 'Booking này đã thanh toán phần còn lại.');
    }
    if (!isShootDone(db, booking.id)) {
      return fail(409, 'CONFLICT', 'Buổi chụp chưa hoàn thành, chưa thể thanh toán 70% còn lại.');
    }
    if (!hasPhotoSelection(db, booking.id)) {
      return fail(409, 'CONFLICT', 'Cần chọn ảnh trước khi thanh toán 70% còn lại.');
    }
  }

  const pricing = bookingOut(db, booking).pricing;
  const amount = b.kind === 'deposit' ? pricing.deposit : pricing.remainder;
  if (typeof amount !== 'number') {
    return fail(409, 'CONFLICT', 'Chưa xác định số tiền thanh toán.');
  }

  const nowMs = Date.now();
  const payment = {
    id: `pay-${nextPayment++}`,
    bookingId: booking.id,
    customerId: user.id,
    kind: b.kind,
    amount,
    status: 'pending',
    message: null,
    createdAt: toVnIso(nowMs),
    expiresAt: toVnIso(nowMs + paymentTtlMs()),
    completedAt: null,
  };
  db.payments.push(payment);
  return ok(paymentOut(payment), 201);
}

function readOne({ req, db, params }) {
  const { user, error } = caller(req, db, ['customer', 'admin']);
  if (error) return error;
  expirePendingPayments(db);
  const payment = db.payments.find((p) => p.id === params.id);
  if (!payment || (user.role === 'customer' && payment.customerId !== user.id)) return notFound();
  return ok(paymentOut(payment));
}

export function applyResult({ req, db, params, body }) {
  const { user, error } = caller(req, db, ['customer']);
  if (error) return error;
  const payment = db.payments.find((p) => p.id === params.id);
  if (!payment || payment.customerId !== user.id) return notFound();
  const result = body?.result;
  if (result !== 'success' && result !== 'fail') {
    return invalid({ result: 'Chọn thành công hoặc thất bại.' });
  }
  const nowMs = Date.now();
  if (payment.status === 'pending' && isExpired(payment, nowMs)) {
    expirePendingPayments(db, nowMs);
    return fail(409, 'CONFLICT', 'Giao dịch đã hết hạn thanh toán (15 phút).');
  }
  if (payment.status !== 'pending') {
    return fail(409, 'CONFLICT', 'Kết quả thanh toán này đã được ghi nhận.');
  }

  const booking = db.bookings.find((b) => b.id === payment.bookingId);
  if (!booking) return notFound();

  const at = toVnIso(nowMs);
  if (result === 'fail') {
    payment.status = 'failed';
    payment.completedAt = at;
    payment.message =
      payment.kind === 'deposit'
        ? 'Thanh toán không thành công, booking vẫn chờ cọc.'
        : 'Thanh toán không thành công, booking vẫn chờ thanh toán 70% còn lại.';
    return ok({ payment, booking: bookingOut(db, booking) });
  }

  if (booking.status === 'Hoàn thành') {
    return fail(409, 'CONFLICT', 'Booking không ở trạng thái thanh toán.');
  }

  if (booking.status === 'Đã hủy') {
    if (payment.kind === 'deposit') {
      if (booking.payment.depositStatus === 'paid') {
        return fail(409, 'CONFLICT', 'Booking này đã thanh toán cọc 30%.');
      }
      booking.paidDeposit = payment.amount;
      booking.payment.depositStatus = 'paid';
      booking.payment.depositPaidAt = at;
      payment.status = 'succeeded';
      payment.completedAt = at;
      payment.message =
        'Đã ghi nhận tiền cọc 30%, nhưng booking đã ở trạng thái Đã hủy. Studio sẽ xử lý hoàn tiền ngoài hệ thống.';
      return ok({ payment, booking: bookingOut(db, booking) });
    }
    if (booking.payment.remainderStatus === 'paid') {
      return fail(409, 'CONFLICT', 'Booking này đã thanh toán phần còn lại.');
    }
    booking.payment.remainderStatus = 'paid';
    booking.payment.remainderPaidAt = at;
    payment.status = 'succeeded';
    payment.completedAt = at;
    payment.message =
      'Đã ghi nhận thanh toán 70% còn lại, nhưng booking đã ở trạng thái Đã hủy. Studio sẽ xử lý hoàn tiền ngoài hệ thống.';
    return ok({ payment, booking: bookingOut(db, booking) });
  }

  if (payment.kind === 'deposit') {
    if (booking.payment.depositStatus === 'paid') {
      return fail(409, 'CONFLICT', 'Booking này đã thanh toán cọc 30%.');
    }
    const check = checkBookingResources(db, booking);
    if (!check.available) {
      // Product owners (2026-11-22): record second concurrent customer's deposit as received while keeping booking Chờ cọc 30%.
      booking.paidDeposit = payment.amount;
      booking.payment.depositStatus = 'paid';
      booking.payment.depositPaidAt = at;
      payment.status = 'succeeded';
      payment.completedAt = at;
      payment.message = `Đã nhận tiền cọc 30%, nhưng ${check.message} Booking vẫn ở trạng thái Chờ cọc 30%; studio sẽ hoàn tiền ngoài hệ thống hoặc hỗ trợ đổi lịch/hủy.`;
      return ok({ payment, booking: bookingOut(db, booking) });
    }
    booking.status = 'Đã đặt lịch';
    booking.paidDeposit = payment.amount;
    booking.payment.depositStatus = 'paid';
    booking.payment.depositPaidAt = at;
    // R1: slot is held once the deposit succeeds, so add the booking's blocks to db.busy.
    syncBookingBusy(db, booking);
    syncReminderForBooking(db, booking);
    syncJobsForBooking(db, booking);
    payment.status = 'succeeded';
    payment.completedAt = at;
    payment.message = 'Thanh toán cọc 30% thành công. Lịch chụp đã được giữ.';
    return ok({ payment, booking: bookingOut(db, booking) });
  }

  if (booking.payment.depositStatus !== 'paid') {
    return fail(409, 'CONFLICT', 'Cần thanh toán cọc 30% trước khi thanh toán phần còn lại.');
  }
  if (booking.status !== 'Đã đặt lịch') {
    return fail(409, 'CONFLICT', 'Booking chưa giữ lịch thành công, không thể thanh toán phần còn lại.');
  }
  if (booking.payment.remainderStatus === 'paid') {
    return fail(409, 'CONFLICT', 'Booking này đã thanh toán phần còn lại.');
  }
  if (!isShootDone(db, booking.id)) {
    return fail(409, 'CONFLICT', 'Buổi chụp chưa hoàn thành, chưa thể thanh toán 70% còn lại.');
  }
  if (!hasPhotoSelection(db, booking.id)) {
    return fail(409, 'CONFLICT', 'Cần chọn ảnh trước khi thanh toán 70% còn lại.');
  }
  booking.payment.remainderStatus = 'paid';
  booking.payment.remainderPaidAt = at;
  payment.status = 'succeeded';
  payment.completedAt = at;
  payment.message = 'Thanh toán 70% còn lại thành công.';
  return ok({ payment, booking: bookingOut(db, booking) });
}

function vnpayReturn({ req, db, body }) {
  const { user, error } = caller(req, db, ['customer']);
  if (error) return error;
  const b = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const signed =
    typeof b.vnp_SecureHash === 'string' &&
    Object.values(b).every((v) => typeof v === 'string') &&
    b.vnp_SecureHash === sign(b);
  if (!signed) return invalid({ vnp_SecureHash: 'Kết quả thanh toán không hợp lệ.' });
  const payment = db.payments.find((p) => p.id === b.vnp_TxnRef && p.customerId === user.id);
  if (!payment) return notFound();
  return fail(409, 'CONFLICT', 'Mock không nhận kết quả từ cổng thật.');
}

export default [
  { method: 'GET', path: '/api/payments', handler: list },
  { method: 'POST', path: '/api/payments', handler: start },
  { method: 'GET', path: '/api/payments/:id', handler: readOne },
  { method: 'POST', path: '/api/payments/vnpay/return', handler: vnpayReturn },
  { method: 'POST', path: '/api/payments/:id/result', handler: applyResult },
];
