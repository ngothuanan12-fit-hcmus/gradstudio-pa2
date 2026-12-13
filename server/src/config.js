// Every setting the server reads, from the environment only (server/.env, every name listed in .env.example).
// A secret has no fallback (S2): without JWT_SECRET or DATABASE_URL, loadConfig throws and the server does not start.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export class ConfigError extends Error {}

// Uploaded files live outside src/ (S5); a relative UPLOAD_DIR is relative to server/. Also used by the seed.
export function uploadDirFrom(env = process.env) {
  return path.resolve(SERVER_ROOT, env.UPLOAD_DIR || 'uploads');
}

export function loadConfig(env = process.env) {
  const missing = ['DATABASE_URL', 'JWT_SECRET'].filter((name) => !env[name]);
  if (missing.length) {
    throw new ConfigError(
      `GradStudio server: set ${missing.join(' and ')} in server/.env (copy .env.example and fill it in).`,
    );
  }
  const port = env.PORT === undefined || env.PORT === '' ? 3001 : Number(env.PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new ConfigError(`GradStudio server: PORT must be a port number (got "${env.PORT}").`);
  }
  if (env.APP_NOW && Number.isNaN(Date.parse(env.APP_NOW))) {
    throw new ConfigError(`GradStudio server: APP_NOW must be an ISO 8601 moment (got "${env.APP_NOW}").`);
  }
  return {
    port,
    databaseUrl: env.DATABASE_URL,
    jwtSecret: env.JWT_SECRET,
    // "Now" for every date comparison (the brief's dates are in the past when the course marks); null: the clock.
    appNow: env.APP_NOW || null,
    // An origin allowed to call the API from a browser; empty: no CORS header (S3).
    corsOrigin: env.CORS_ORIGIN || '',
    // VNPay sandbox (06-payments.md). The secret has no fallback; server.js stops without it (S2).
    vnpay: {
      tmnCode: env.VNP_TMN_CODE || '',
      hashSecret: env.VNP_HASH_SECRET || '',
      url: env.VNP_URL || 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
      returnUrl: env.VNP_RETURN_URL || 'http://localhost:4173/thanh-toan/ket-qua',
    },
    uploadDir: uploadDirFrom(env),
  };
}
