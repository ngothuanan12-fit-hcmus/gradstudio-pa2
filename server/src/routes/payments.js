// docs/api/06-payments.md: the payments, the VNPay page and its signed result (rules R3, R4, R8; S1, S4).
import { Router } from 'express';
import { findBooking } from '../db/bookings.js';
import { applyResult, findPayment, listPayments, paymentOut, startPayment } from '../db/payments.js';
import { invalid, notFound } from '../errors.js';
import { requireRole } from '../middleware/auth.js';
import { verify } from '../payments/vnpay.js';
import { bodyOf } from '../validation.js';

const REQUIRED = ['vnp_TxnRef', 'vnp_Amount', 'vnp_ResponseCode', 'vnp_TransactionStatus', 'vnp_SecureHash'];
const BAD_RESULT = { vnp_SecureHash: 'Kết quả thanh toán không hợp lệ.' };

export default function paymentRoutes({ config, pool }) {
  const router = Router();
  const reader = requireRole('customer', 'admin');
  const customer = requireRole('customer');

  router.get('/payments', reader, async (req, res) => {
    const { bookingId } = req.query;
    const own = req.user.role === 'customer' ? req.user.id : null;
    if (bookingId !== undefined) {
      const booking = typeof bookingId === 'string' ? await findBooking(pool, bookingId) : null;
      if (!booking || (own && booking.customer_id !== own)) throw notFound();
    }
    res.json(await listPayments(pool, { customerId: own, bookingId: bookingId ?? null }));
  });

  router.get('/payments/:id', reader, async (req, res) => {
    const payment = await findPayment(pool, req.params.id);
    if (!payment || (req.user.role === 'customer' && payment.customer_id !== req.user.id)) throw notFound();
    res.json(paymentOut(payment));
  });

  router.post('/payments', customer, async (req, res) => {
    const { bookingId, kind } = bodyOf(req);
    const fields = {};
    if (typeof bookingId !== 'string' || bookingId.trim() === '') fields.bookingId = 'Chọn booking.';
    if (kind !== 'deposit' && kind !== 'remainder') fields.kind = 'Chọn thanh toán cọc hoặc phần còn lại.';
    if (Object.keys(fields).length) throw invalid(fields);
    const ip = req.ip?.includes('.') ? req.ip.replace('::ffff:', '') : '127.0.0.1';
    res.status(201).json(await startPayment(pool, config, { customerId: req.user.id, bookingId, kind, ip }));
  });

  router.post('/payments/vnpay/return', customer, async (req, res) => {
    const body = bodyOf(req);
    const complete = REQUIRED.every((name) => typeof body[name] === 'string' && body[name] !== '');
    // The signature before anything else is believed, and our own merchant code.
    if (!complete || !verify(body, config.vnpay.hashSecret) || body.vnp_TmnCode !== config.vnpay.tmnCode) {
      throw invalid(BAD_RESULT);
    }
    res.json(
      await applyResult(pool, {
        customerId: req.user.id,
        txnRef: body.vnp_TxnRef,
        amount: body.vnp_Amount,
        code: body.vnp_ResponseCode,
        status: body.vnp_TransactionStatus,
      }),
    );
  });

  return router;
}
