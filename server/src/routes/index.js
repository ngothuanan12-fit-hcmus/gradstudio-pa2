// Every resource router under /api, one module per file of docs/api/. Each is added by its own pull request, after
// its tests (CLAUDE.md, How we work 6). Owner by the PA#3 contract files: An 01, 02, 03, 09, 10; Khánh 04-08.
import { Router } from 'express';
import adminRoutes from './admin.js';
import authRoutes from './auth.js';
import conversationRoutes from './conversations.js';
import galleryRoutes from './gallery.js';
import bookingRoutes from './bookings.js';
import catalogueRoutes from './catalogue.js';
import jobRoutes from './jobs.js';
import paymentRoutes from './payments.js';
import reminderRoutes from './reminders.js';
import scheduleRoutes from './schedule.js';

// A router module exports `default function (deps) => Router`, where deps = { config, pool }.
const RESOURCES = [
  authRoutes, //        01-auth.md          An
  catalogueRoutes, //   02-catalogue.md     An
  conversationRoutes, //  03-conversations.md An (R1 on proposals)
  scheduleRoutes, //    04-schedule.md      Khánh (R1, S1, S4)
  bookingRoutes, //     05-bookings.md      Khánh (Wave 1: Read)
  paymentRoutes, //     06-payments.md      An (R8, R4)
  reminderRoutes, //    07-reminders.md     Khánh (R9, S1, S4)
  jobRoutes, //         08-jobs.md          Khánh (Wave 1: Jobs)
  galleryRoutes, //     09-gallery.md       An (R5, R6)
  adminRoutes, //       10-admin.md         An (S4: Superadmin only)
];

export function apiRouter(deps, resources = RESOURCES) {
  const router = Router();
  for (const make of resources) router.use(make(deps));
  return router;
}
