// Data access and the money rules of 06-payments.md. Every request value goes in as a parameter (S1). Payment moments
// and the 15 minutes use the real clock, as VNPay does (rule 6).
import { conflict, notFound } from '../errors.js';
import { isoVn } from '../moment.js';
import { paymentUrl } from '../payments/vnpay.js';
import { bookingOut, clashDetails, clashMessage, findBooking, findClashes, holdSlot, pricingOf } from './bookings.js';
import { hasNul } from '../validation.js';
import { withTransaction } from './pool.js';

const MINUTES = 15;
const EXPIRED = 'Giao dịch đã hết hạn thanh toán (15 phút).';
const RECORDED = 'Kết quả thanh toán này đã được ghi nhận.';
const nowToTheSecond = () => new Date(Math.floor(Date.now() / 1000) * 1000);

// The Payment object: the VNPay page only while it is pending and unexpired.
export function paymentOut(row) {
  const open = row.status === 'pending' && row.expires_at > new Date();
  return {
    id: row.id,
    bookingId: row.booking_id,
    customerId: row.customer_id,
    kind: row.kind,
    amount: row.amount,
    status: row.status,
    message: row.message,
    createdAt: isoVn(row.created_at),
    expiresAt: isoVn(row.expires_at),
    completedAt: isoVn(row.completed_at),
    paymentUrl: open ? row.pay_url : null,
    receivedLateAmount: row.received_late_amount,
    receivedLateAt: isoVn(row.received_late_at),
  };
}

// Pending payments past their time are failed (rule 6). It locks every booking's expired payment, so it runs only where
// no payment of another booking is held: on its own (the lists) or holding one booking (startPayment), where it can
// wait but never deadlock. applyResult fails only its own payment (R8).
export async function expirePayments(db) {
  await db.query(
    `UPDATE payments SET status = 'failed', message = $1, completed_at = expires_at
     WHERE status = 'pending' AND expires_at <= now()`,
    [EXPIRED],
  );
}

export async function listPayments(db, { customerId, bookingId }) {
  await expirePayments(db);
  const { rows } = await db.query(
    `SELECT * FROM payments WHERE ($1::text IS NULL OR customer_id = $1) AND ($2::text IS NULL OR booking_id = $2)
     ORDER BY created_at DESC, id DESC`,
    [customerId, bookingId],
  );
  return rows.map(paymentOut);
}

export async function findPayment(db, id) {
  // An id with a NUL byte is one that does not exist (S1); PostgreSQL would refuse it as text.
  if (hasNul(id)) return null;
  await expirePayments(db);
  const { rows } = await db.query('SELECT * FROM payments WHERE id = $1', [id]);
  return rows[0] ?? null;
}

const hasSelection = async (db, bookingId) =>
  (await db.query('SELECT 1 FROM selections WHERE booking_id = $1 LIMIT 1', [bookingId])).rowCount > 0;

const shootDone = async (db, bookingId) =>
  (await db.query(`SELECT 1 FROM jobs WHERE booking_id = $1 AND role = 'shoot' AND status = 'Hoàn thành'`, [bookingId]))
    .rowCount > 0;

// What the 70% needs (rule 5): the deposit paid and the slot held, the shoot done and the photos chosen.
async function checkRemainder(db, booking) {
  if (booking.deposit_status !== 'paid') throw conflict('Cần thanh toán cọc 30% trước khi thanh toán phần còn lại.');
  if (booking.status !== 'Đã đặt lịch') {
    throw conflict('Booking chưa giữ lịch thành công, không thể thanh toán phần còn lại.');
  }
  if (booking.remainder_status === 'paid') throw conflict('Booking này đã thanh toán phần còn lại.');
  if (!(await shootDone(db, booking.id))) {
    throw conflict('Buổi chụp chưa hoàn thành, chưa thể thanh toán 70% còn lại.');
  }
  if (!(await hasSelection(db, booking.id))) throw conflict('Cần chọn ảnh trước khi thanh toán 70% còn lại.');
}

// A new pending payment with its signed VNPay page; the server's amount, whatever the request said (R3).
export function startPayment(pool, config, { customerId, bookingId, kind, ip }) {
  return withTransaction(pool, async (db) => {
    const booking = await findBooking(db, bookingId, { lock: true });
    if (!booking || booking.customer_id !== customerId) throw notFound();
    if (booking.status === 'Đã hủy' || booking.status === 'Hoàn thành') {
      throw conflict('Booking không ở trạng thái thanh toán.');
    }
    await expirePayments(db);
    const pending = await db.query(
      `SELECT expires_at FROM payments WHERE booking_id = $1 AND kind = $2 AND status = 'pending'`,
      [bookingId, kind],
    );
    if (pending.rows[0]) {
      throw conflict(`Đang có giao dịch chờ thanh toán đến ${isoVn(pending.rows[0].expires_at).slice(11, 16)}.`);
    }
    if (kind === 'deposit') {
      if (booking.deposit_status === 'paid') throw conflict('Booking này đã thanh toán cọc 30%.');
      const clashes = await findClashes(db, booking);
      if (clashes.length) throw conflict(clashMessage(clashes), clashDetails(clashes));
    } else {
      await checkRemainder(db, booking);
    }
    const pricing = await pricingOf(db, booking);
    const amount = kind === 'deposit' ? pricing.deposit : pricing.remainder;
    const { rows } = await db.query(`SELECT 'pay-' || nextval('payment_number') AS id`);
    const { id } = rows[0];
    const createdAt = nowToTheSecond();
    const expiresAt = new Date(createdAt.getTime() + MINUTES * 60_000);
    // Unique at VNPay even when the ids start again after a seed.
    const txnRef = `${id}-${createdAt.getTime()}`;
    const url = paymentUrl(config.vnpay, {
      txnRef,
      amount,
      info: `${kind === 'deposit' ? 'Coc 30' : 'Con lai 70'} ${booking.id}`,
      createdAt,
      expiresAt,
      ip,
    });
    const inserted = await db.query(
      `INSERT INTO payments (id, booking_id, customer_id, kind, amount, status, created_at, expires_at, txn_ref, pay_url)
       VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7, $8, $9) RETURNING *`,
      [id, bookingId, customerId, kind, amount, createdAt, expiresAt, txnRef, url],
    );
    return paymentOut(inserted.rows[0]);
  });
}

async function finish(db, id, { status, message, resultCode }) {
  const { rows } = await db.query(
    `UPDATE payments SET status = $2, message = $3, result_code = $4, completed_at = $5 WHERE id = $1 RETURNING *`,
    [id, status, message, resultCode, nowToTheSecond()],
  );
  return rows[0];
}

const markPaid = (db, bookingId, kind) =>
  db.query(
    kind === 'deposit'
      ? `UPDATE bookings SET deposit_status = 'paid', deposit_paid_at = $2 WHERE id = $1`
      : `UPDATE bookings SET remainder_status = 'paid', remainder_paid_at = $2 WHERE id = $1`,
    [bookingId, nowToTheSecond()],
  );

const KIND_TEXT = { deposit: 'tiền cọc 30%', remainder: 'thanh toán 70% còn lại' };

// Applies a successful result to the booking and answers the payment's message.
async function applySuccess(db, booking, kind) {
  if (booking.status === 'Đã hủy') {
    await markPaid(db, booking.id, kind);
    return `Đã ghi nhận ${KIND_TEXT[kind]}, nhưng booking đã ở trạng thái Đã hủy. Studio sẽ xử lý hoàn tiền ngoài hệ thống.`;
  }
  if (kind === 'remainder') {
    await checkRemainder(db, booking);
    await markPaid(db, booking.id, kind);
    return 'Thanh toán 70% còn lại thành công.';
  }
  if (booking.deposit_status === 'paid') throw conflict('Booking này đã thanh toán cọc 30%.');
  // Two deposits for the same day are checked one after the other, so only one can hold a slot (R4).
  await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [booking.date]);
  const clashes = await findClashes(db, booking);
  await markPaid(db, booking.id, kind);
  if (clashes.length) {
    return `Đã nhận tiền cọc 30%, nhưng ${clashMessage(clashes)} Booking vẫn ở trạng thái Chờ cọc 30%; studio sẽ hoàn tiền ngoài hệ thống hoặc hỗ trợ đổi lịch/hủy.`;
  }
  await db.query(`UPDATE bookings SET status = 'Đã đặt lịch' WHERE id = $1`, [booking.id]);
  await holdSlot(db, booking);
  return 'Thanh toán cọc 30% thành công. Lịch chụp đã được giữ.';
}

// A result whose signature is already checked. Answers { payment, booking }.
// Locks in the order every other path takes them, the booking and then its payment (cancelBooking, updateBooking,
// PATCH /api/jobs/:id), so a result and one of those never deadlock (R8). The payment is read once without a lock to
// find its booking, then read again under both locks: whatever a cancel or the same result sent twice changed in
// between is what counts, and the same result is applied once (rule 8).
export async function applyResult(pool, { customerId, txnRef, amount, code, status }) {
  // A reference with a NUL byte is one that does not exist (S1).
  if (hasNul(txnRef)) throw notFound();
  const outcome = await withTransaction(pool, async (db) => {
    const found = await db.query(
      'SELECT id, booking_id, amount FROM payments WHERE txn_ref = $1 AND customer_id = $2',
      [txnRef, customerId],
    );
    const seen = found.rows[0];
    if (!seen) throw notFound();
    if (amount !== String(seen.amount * 100)) throw conflict('Số tiền không khớp với giao dịch.');
    const booking = await findBooking(db, seen.booking_id, { lock: true });
    let payment = (await db.query('SELECT * FROM payments WHERE id = $1 FOR UPDATE', [seen.id])).rows[0];
    const resultCode = `${code}:${status}`;
    const paid = code === '00' && status === '00';
    const answer = async (row) => {
      const booking = await findBooking(db, row.booking_id);
      return { payment: paymentOut(row), booking: await bookingOut(db, booking, isoVn) };
    };
    if (payment.result_code === resultCode) return answer(payment);
    if (payment.result_code !== null) throw conflict(RECORDED);
    const expired = payment.status === 'pending' && payment.expires_at <= new Date();
    // Only this payment: sweeping every booking's (expirePayments) would wait for payments other results hold, and
    // two late results would each hold what the other asks for (R8).
    if (expired) {
      await db.query(
        `UPDATE payments SET status = 'failed', message = $2, completed_at = expires_at
         WHERE id = $1 AND status = 'pending'`,
        [payment.id, EXPIRED],
      );
    }
    if (expired || payment.status === 'failed') {
      // Too late (rule 7): nothing moves; money the gateway took is recorded for the Admin, once.
      if (paid) {
        await db.query(
          `UPDATE payments SET received_late_amount = $2, received_late_at = $3
           WHERE id = $1 AND received_late_at IS NULL`,
          [payment.id, payment.amount, nowToTheSecond()],
        );
      }
      return { late: true };
    }
    if (payment.status !== 'pending') throw conflict(RECORDED);
    if (booking.status === 'Hoàn thành') throw conflict('Booking không ở trạng thái thanh toán.');
    if (!paid) {
      const still = payment.kind === 'deposit' ? 'chờ cọc' : 'chờ thanh toán 70% còn lại';
      payment = await finish(db, payment.id, {
        status: 'failed',
        message: `Thanh toán không thành công, booking vẫn ${still}.`,
        resultCode,
      });
      return answer(payment);
    }
    const message = await applySuccess(db, booking, payment.kind);
    payment = await finish(db, payment.id, { status: 'succeeded', message, resultCode });
    return answer(payment);
  });
  // Thrown after the transaction, so what was recorded about a late result stays.
  if (outcome.late) throw conflict(EXPIRED);
  return outcome;
}
