// Every resource router under /api, one module per file of docs/api/. Each is added by its own pull request, after
// its tests (CLAUDE.md, How we work 6). Owner by the PA#3 contract files: An 01, 02, 03, 09, 10; Khánh 04-08.
import { Router } from 'express';
import authRoutes from './auth.js';
import conversationRoutes from './conversations.js';
import paymentRoutes from './payments.js';
import scheduleRoutes from './schedule.js';

// A router module exports `default function (deps) => Router`, where deps = { config, pool }.
const RESOURCES = [
  authRoutes, //        01-auth.md          An
  // './catalogue.js'    02-catalogue.md     An
  conversationRoutes, //  03-conversations.md An (R1 on proposals)
  scheduleRoutes, //    04-schedule.md      Khánh (R1, S1, S4)
  // './bookings.js'     05-bookings.md      Khánh
  paymentRoutes, //     06-payments.md      An (R8, R4)
  // './reminders.js'    07-reminders.md     Khánh
  // './jobs.js'         08-jobs.md          Khánh
  // './gallery.js'      09-gallery.md       An
  // './admin.js'        10-admin.md         An
];

export function apiRouter(deps, resources = RESOURCES) {
  const router = Router();
  for (const make of resources) router.use(make(deps));
  return router;
}
