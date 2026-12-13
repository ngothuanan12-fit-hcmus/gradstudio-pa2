// VNPay sandbox (06-payments.md, rule R8): the signed payment page, and the check of a signed result.
// vnp_SecureHash is HMAC-SHA512 with VNP_HASH_SECRET over every other vnp_ parameter (without vnp_SecureHashType),
// sorted by name, name=value joined with &, each value URL-encoded with + for a space.
import crypto from 'node:crypto';
import { compactVn } from '../moment.js';

const encode = (value) => encodeURIComponent(value).replace(/%20/g, '+');

export function sign(params, secret) {
  const data = Object.keys(params)
    .filter((k) => k.startsWith('vnp_') && k !== 'vnp_SecureHash' && k !== 'vnp_SecureHashType')
    .sort()
    .map((k) => `${k}=${encode(params[k])}`)
    .join('&');
  return crypto.createHmac('sha512', secret).update(Buffer.from(data, 'utf8')).digest('hex');
}

// True when every vnp_ value is a string and the signature is the server's own.
export function verify(params, secret) {
  if (!Object.values(params).every((v) => typeof v === 'string')) return false;
  const given = params.vnp_SecureHash;
  if (typeof given !== 'string') return false;
  const expected = Buffer.from(sign(params, secret), 'utf8');
  const actual = Buffer.from(given.toLowerCase(), 'utf8');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

// The page the customer is sent to. createdAt and expiresAt are real-clock moments: VNPay refuses any other (code 15).
export function paymentUrl(vnpay, { txnRef, amount, info, createdAt, expiresAt, ip }) {
  const params = {
    vnp_Version: '2.1.0',
    vnp_Command: 'pay',
    vnp_TmnCode: vnpay.tmnCode,
    vnp_Amount: String(amount * 100),
    vnp_CurrCode: 'VND',
    vnp_TxnRef: txnRef,
    vnp_OrderInfo: info,
    vnp_OrderType: 'other',
    vnp_Locale: 'vn',
    vnp_ReturnUrl: vnpay.returnUrl,
    vnp_IpAddr: ip,
    vnp_CreateDate: compactVn(createdAt),
    vnp_ExpireDate: compactVn(expiresAt),
  };
  const query = Object.keys(params)
    .sort()
    .map((k) => `${k}=${encode(params[k])}`)
    .join('&');
  return `${vnpay.url}?${query}&vnp_SecureHash=${sign(params, vnpay.hashSecret)}`;
}
