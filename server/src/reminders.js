// CLI entry point for `npm run reminders` (07-reminders.md, R9).
// Sends each due pending reminder of a `Đã đặt lịch` booking once via SMTP (nodemailer), using APP_NOW for both due
// comparison and `email_sent_at`. Safe to run concurrently (`FOR UPDATE OF r SKIP LOCKED LIMIT 1` per reminder).
import nodemailer from 'nodemailer';
import { now as clockNow } from './clock.js';
import { ConfigError, loadConfig } from './config.js';
import { createPool } from './db/pool.js';
import { processNextDueReminder } from './db/reminders.js';

function smtpConfigFrom(env = process.env) {
  const host = (env.SMTP_HOST || '').trim();
  if (!host) {
    throw new ConfigError('GradStudio reminders: set SMTP_HOST in server/.env before running npm run reminders.');
  }
  const port = env.SMTP_PORT === undefined || env.SMTP_PORT === '' ? 587 : Number(env.SMTP_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigError(`GradStudio reminders: SMTP_PORT must be a valid port (got "${env.SMTP_PORT}").`);
  }
  const user = (env.SMTP_USER || '').trim();
  const pass = env.SMTP_PASS || '';
  const from = (env.MAIL_FROM || '').trim() || 'GradStudio <no-reply@gradstudio.test>';
  return { host, port, secure: port === 465, user, pass, from };
}

async function main() {
  const smtp = smtpConfigFrom(process.env);
  const config = loadConfig(process.env);
  const pool = createPool(config.databaseUrl);
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    ...(smtp.user ? { auth: { user: smtp.user, pass: smtp.pass } } : {}),
  });

  const current = clockNow(config);
  const sendMail = ({ to, subject, text }) => transport.sendMail({ from: smtp.from, to, subject, text });

  let sent = 0;
  let failed = 0;
  try {
    try {
      await transport.verify();
    } catch (err) {
      throw new ConfigError(
        `GradStudio reminders: cannot connect to SMTP ${smtp.host}:${smtp.port}: ${err?.message || err}`,
      );
    }
    while (true) {
      const outcome = await processNextDueReminder(pool, { now: current, sendMail });
      if (!outcome) break;
      if (outcome.status === 'sent') sent += 1;
      else failed += 1;
    }
    console.log(`GradStudio reminders: ${sent} sent, ${failed} failed.`);
  } finally {
    transport.close();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err instanceof ConfigError ? err.message : err);
  process.exit(1);
});
