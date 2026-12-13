// What the payment tests share, beside helpers.js: a test-only VNPay setup, a booking waiting for its deposit, and the
// signed result VNPay would send the browser back with. The secret here signs only test results: the real one is in
// server/.env and marking.env. Set before startServer(), which reads the environment.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { api } from './helpers.js';

export const VNP = {
  VNP_TMN_CODE: 'TESTCODE',
  VNP_HASH_SECRET: 'test-only-vnpay-secret-not-a-real-one',
  VNP_URL: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
  VNP_RETURN_URL: 'http://localhost:4173/thanh-toan/ket-qua',
};

export function useTestVnpay() {
  Object.assign(process.env, VNP);
}

// docs/api/06-payments.md "The signature": HMAC-SHA512 over the vnp_ parameters sorted by name, values URL-encoded
// with + for a space.
export function sign(params, secret = VNP.VNP_HASH_SECRET) {
  const data = Object.keys(params)
    .filter((k) => k.startsWith('vnp_') && k !== 'vnp_SecureHash' && k !== 'vnp_SecureHashType')
    .sort()
    .map((k) => `${k}=${encodeURIComponent(params[k]).replace(/%20/g, '+')}`)
    .join('&');
  return crypto.createHmac('sha512', secret).update(Buffer.from(data, 'utf8')).digest('hex');
}

// The parameters of the signed page in payment.paymentUrl.
export const paramsOf = (payment) => Object.fromEntries(new URL(payment.paymentUrl).searchParams);

// What VNPay sends back for that payment: its reference and amount, a result code ('00' success, '24' cancelled),
// signed. `change` replaces parameters before signing.
export function resultFor(payment, { code = '00', change = {}, secret } = {}) {
  const asked = paramsOf(payment);
  const params = {
    vnp_TmnCode: VNP.VNP_TMN_CODE,
    vnp_TxnRef: asked.vnp_TxnRef,
    vnp_Amount: asked.vnp_Amount,
    vnp_OrderInfo: asked.vnp_OrderInfo,
    vnp_ResponseCode: code,
    vnp_TransactionStatus: code,
    vnp_TransactionNo: '14000001',
    vnp_BankCode: 'NCB',
    vnp_PayDate: '20261023140100',
    ...change,
  };
  return { ...params, vnp_SecureHash: sign(params, secret) };
}

export const sendResult = (server, token, params) =>
  api(server, 'POST', '/api/payments/vnpay/return', { token, body: params });

// A new pending payment for this booking, asserted 201.
export async function startPayment(server, token, bookingId, kind = 'deposit', extra = {}) {
  const res = await api(server, 'POST', '/api/payments', { token, body: { bookingId, kind, ...extra } });
  assert.equal(res.status, 201, `POST /api/payments ${bookingId} ${kind}: ${res.status} ${res.text}`);
  return res.body;
}

// A booking in Chờ cọc 30% for Gói Tốt nghiệp Premium (1.800.000đ), written straight to the database (POST
// /api/bookings is 05-bookings.md, built in another part).
export async function pendingBooking(pool, id, date, { customer = 'u-linh', status = 'Chờ cọc 30%' } = {}) {
  await pool.query(
    `INSERT INTO bookings (id, customer_id, admin_id, service_id, package_id, session_type, people, extras, date,
       makeup_from, makeup_to, makeup_staff_id, shoot_from, shoot_to, shoot_staff_id, room_id, edit_staff_id, status,
       deposit_status)
     VALUES ($1, $2, 'u-thao', 'tot-nghiep', 'tot-nghiep-premium', 'Tốt nghiệp cá nhân', 1, '[]', $3,
       '13:00', '14:00', 'u-mai', '14:00', '16:00', 'u-tuan', 'r-b', 'u-tuan', $4, $5)`,
    [id, customer, date, status, status === 'Đã đặt lịch' ? 'paid' : 'unpaid'],
  );
}

export async function bookingRow(pool, id) {
  const { rows } = await pool.query('SELECT status, deposit_status, remainder_status FROM bookings WHERE id = $1', [
    id,
  ]);
  return rows[0];
}

export const count = async (pool, table, bookingId) =>
  (await pool.query(`SELECT count(*)::int AS n FROM "${table}" WHERE booking_id = $1`, [bookingId])).rows[0].n;
