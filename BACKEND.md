# BACKEND — GradStudio (PA#4)

The Express server in `server/`, implementing the contract in `docs/api/` on PostgreSQL. Sections follow the PA#4 rubric.

## 1. Team

- Ngô Thuận An, 23120206
- Nguyễn Hữu Khánh, 24120340

## 2. How to run it

PostgreSQL 17. Locally we run it in Docker, reachable only from this machine, with a long random password:

```sh
docker run -d --name gradstudio-pg -e POSTGRES_USER=gradstudio -e POSTGRES_PASSWORD=<long random password> \
  -e POSTGRES_DB=gradstudio -p 127.0.0.1:5433:5432 -v gradstudio-pg-data:/var/lib/postgresql/data postgres:17
```

Then, in `server/`:

```sh
npm ci --ignore-scripts
cp .env.example .env   # then set DATABASE_URL, a long random JWT_SECRET, the VNPay sandbox values and the SMTP_ values
npm run seed           # makes the tables and loads the story; same state every time
npm start              # http://localhost:3001/api
npm test               # offline, on the database in DATABASE_URL (each test file seeds it first)
npm run reminders      # sends the reminders that are due (section 8)
```

| Variable | What it is |
|---|---|
| `PORT` | Port the API listens on, every interface (3001; the client's Vite proxy forwards `/api` here) |
| `DATABASE_URL` | PostgreSQL connection string, the only way the server finds its database |
| `JWT_SECRET` | Signs the JWTs; the server stops with a message without it |
| `APP_NOW` | "Now" for every date comparison, so the brief's October 2026 story still works (`2026-10-23T14:00:00+07:00`); `GET /api/clock` gives it to the client, whose calendars start on its date |
| `CORS_ORIGIN` | The one origin allowed to call the API from a browser (only a request from exactly that origin gets it back); empty or `*` means no CORS header at all |
| `UPLOAD_DIR` | Folder of uploaded preview photos, relative to `server/`, outside `src/`, never committed |
| `VNP_TMN_CODE` | The merchant (terminal) code of the VNPay sandbox account; the server stops without it |
| `VNP_HASH_SECRET` | Signs payment requests and checks results; no fallback, the server stops without it |
| `VNP_URL` | VNPay's sandbox payment page (`https://sandbox.vnpayment.vn/paymentv2/vpcpay.html`) |
| `VNP_RETURN_URL` | Where VNPay sends the browser back (`http://localhost:4173/thanh-toan/ket-qua`, the port of `vite preview`) |
| `SMTP_HOST` | The mail server for reminder e-mails; `npm start` does not need it, `npm run reminders` stops without it |
| `SMTP_PORT` | Its port (`587` in the example) |
| `SMTP_USER` | Its user name; empty for a server that takes mail without signing in, such as a mail catcher |
| `SMTP_PASS` | Its password, never committed; empty with an empty `SMTP_USER` |
| `MAIL_FROM` | The sender of reminder e-mails (`GradStudio <no-reply@gradstudio.test>`) |

## 3. Demo accounts

| Name in examples | Role | E-mail | Password |
|---|---|---|---|
| `linh` | customer | `linh@gradstudio.test` | `linh-demo` |
| `customer2` | customer | `customer2@gradstudio.test` | `customer2-demo` |
| `thao` | admin | `thao@gradstudio.test` | `thao-demo` |
| `mai` | staff | `mai@gradstudio.test` | `mai-demo` |
| `tuan` | staff | `tuan@gradstudio.test` | `tuan-demo` |
| `staff3` | staff | `staff3@gradstudio.test` | `staff3-demo` |
| `superadmin` | superadmin | `superadmin@gradstudio.test` | `superadmin-demo` |

Stored hashed with Node's `crypto.scrypt` (`server/src/auth/password.js`); the users table holds no password as text.

## 4. Data model

The schema is `server/src/db/schema.sql`; the seed (`server/src/db/seed.js`, data in `server/src/db/seed-data/`, the PA#3 mock's starting data) drops and makes every table, so it gives the same state on an empty and on a seeded database.

| Table | Main fields | Links |
|---|---|---|
| `users` | `id`, `name`, `email` (unique, any case), `password_hash`, `role` | — |
| `staff` | `specialty` (`makeup`, `photographer`) | `user_id` → `users` |
| `rooms` | `id`, `name` | — |
| `services`, `packages` | name, prices in đồng, `duration_minutes`, `edited_photos`, `includes` | `packages.service_id` → `services` |
| `extras`, `photos`, `reviews`, `holidays` | the catalogue and sample content | `service_id` → `services` |
| `settings` | one row: `opening_hours` per day, `exceptions`, `reminder_hours_before` | — |
| `conversations`, `messages`, `proposals` | status, messages in order, proposed times (`open`, `agreed`, `declined`, `replaced`) | → `users`, → `conversations`; `messages.proposal_id` → `proposals` |
| `bookings` | status, date, make-up and shoot slots (`*_from`, `*_to`, `*_staff_id`), `room_id`, payment states, `file_link`; price, deposit and remainder computed, not stored (R3) | → `conversations`, `users`, `packages`, `rooms` |
| `payments` | `kind` (`deposit`, `remainder`), `amount`, `status`, times; `txn_ref` (unique, sent to VNPay), `pay_url`, `result_code`, `received_late_amount`; at most one `pending` per booking and kind | → `bookings`, `users` |
| `reminders` | `due_at`, `hours_before`, `channels`, `email_status` | → `bookings`, `users` |
| `jobs` | `role` (`makeup`, `shoot`, `edit`), date and times, `status` | → `bookings`, `users` |
| `previews`, `selections` | file name sent, `stored_name` made by the server, size, type; the customer's choice | → `bookings`, `previews` |

## 5. Rules and checks

Each row: where the server enforces it, the test that proves it (named with its id first, in `server/test/`), and its check: the requests that show it, written out after the table, each to be sent on a fresh seed.

| Id | Enforced in | Test | Check |
|---|---|---|---|
| R1 | `server/src/db/schedule.js` (`heldBlocksForDate`, `freeTimeFor`, `checkSchedule`, `hoursFor`), `server/src/routes/schedule.js`, `server/src/db/bookings.js` (`findClashes`): only *Đã đặt lịch* bookings block people and rooms on half-open `[from, to)` windows; `POST /api/schedule/check` enforces weekly opening hours and dated exceptions (`kind: "hours"`), supports `excludeBookingId`, and computes `freeTime` from the fixed 3-candidate list avoiding all held blocks on `date` (done by Khánh); a time proposed in the chat (`server/src/routes/conversations.js`) runs the same `checkSchedule` (done by An) | the `R1-…` tests of `server/test/r1-schedule.test.js` (`R1-01`..`R1-17`, `R1-F1`, `R1-F2`, `R1-F3a`, `R1-F3b`, `R1-Q5`), `R1 a proposal is checked against held slots and opening hours …` (`server/test/conversations.test.js`) | [below](#r1--clash-check-by-person-and-room): `GET /api/schedule`, the 09:00 clash (Mai, 08:00–12:00, a free time), the room, the free 13:00/14:00, the same check on a chat proposal, a *Chờ cọc 30%* booking that does not block |
| R2 | `server/src/db/bookings.js` (`listBookings`, `findBooking`, `createBooking` with `FOR UPDATE` on `conversations`, `booking_number` sequence, and `bookings_conversation_id_unique` index), `server/src/routes/bookings.js` (`GET /api/bookings`, `GET /api/bookings/:id`, `POST /api/bookings`): creates a booking only from an agreed (*Đã chốt lịch*) conversation with no existing booking, starts in *Chờ cọc 30%* without holding a slot or creating jobs/reminders, checks clashes on assigned staff/room and opening hours via `checkSchedule`, and serializes duplicate creation (`CONC-05-01`) (done by Khánh); `server/src/routes/conversations.js` (`changesTime`) and `server/src/db/conversations.js` (`lockUnbooked`, `proposalInForce`, `latestRequest`): a booking request whose date, shoot start or make-up differs from the open or agreed proposal, or whose service or package differs from the latest earlier request, marks that proposal `voided` and moves *Đã chốt lịch* back to *Đang tư vấn*, so the booking is refused (`"Khách đã gửi yêu cầu đổi giờ."` while the voided proposal is the latest) until the customer agrees again; `POST /api/conversations` locks the conversation row as `createBooking` does and reads it again, so a request and a booking are taken one after the other (#47 item 5, done by An) | `R2-06` (`server/test/r2-bookings-read.test.js`), `R2-01`..`R2-05`, `R2-07`, `CONC-05-01` (`server/test/r2-bookings-create.test.js`), `R2-08` (`server/test/r3-bookings-pricing.test.js`), the `R2 …` tests of `server/test/r2-conversations-request-change.test.js` | [below](#r2--a-booking-only-after-the-customer-agrees): refused before Linh agrees, created after it in *Chờ cọc 30%* and linked to `c-linh`, refused a second time; the time-change case is the `c-anh` examples of `03-conversations.md` |
| R3 | `server/src/db/bookings.js` (`pricingOf`, `totalOf`, `updateBooking` with `FOR UPDATE OF b` before checking active `pending` payments), `server/src/routes/bookings.js` (`PATCH /api/bookings/:id` for `people`, `sessionType`, `extras`): server always computes `pricing` from the package's unit price and `people` (extras add no price; locked/fake price fields are ignored), refuses `people` edits once deposit is `paid` or status is not *Chờ cọc 30%*, refuses `people` edits while an active `pending` payment exists (Q4, stating `HH:MM` expiry), and serializes concurrent `PATCH people` vs deposit creation (`CONC-05-05`) (done by Khánh) | `R3-01`..`R3-05`, `R3-Q4`, `CONC-05-05` (`server/test/r3-bookings-pricing.test.js`) | [below](#r3--the-server-decides-the-money): a price and amounts sent by the Admin ignored (1.800.000đ, 540.000đ, 1.260.000đ), a change that sends only a price refused, the deposit at the server’s 540.000đ whatever amount is sent |
| R4 | `server/src/db/payments.js` (`applySuccess`), `server/src/db/bookings.js` (`findClashes`, `holdSlot`): the signed successful deposit re-checks people and rooms under a lock for that day; free → *Đã đặt lịch*, three jobs and the reminder; taken → *Chờ cọc 30%* with the reason (done by An) | `R4 a deposit on a free slot makes Đã đặt lịch, …`, `R4 the reminder follows the Superadmin’s hours before`, `R4 a slot taken meanwhile keeps Chờ cọc 30%, …`, `R4 a slot already held refuses the deposit before VNPay, …` (`server/test/r4-deposit-vnpay.test.js`) | [below](#r4--the-deposit-holds-the-slot-and-only-then): before a signed result nothing is held, no jobs, no reminder, and an unsigned success is refused; the success needs VNPay’s signature: the sandbox steps and what they show |
| R5 | `server/src/routes/gallery.js` (`requireRole('customer')`), `server/src/db/gallery.js` (`saveSelection`): the booking’s row is locked, another customer’s is `404`; `previewIds` is 1 to the package’s `editedPhotos` ids of this booking’s previews, none twice; refused with `409` outside *Đã đặt lịch*, once the 70% is paid, or when the package gives no number. A wrong body is `400` before the state is looked at | the `R5 …` tests of `server/test/r5-gallery.test.js` | [below](#r5--photo-choice): another booking’s photo, 31 of 30, a photo twice, another customer, the Admin, after the 70%: refused; the customer’s own choice saved |
| R6 | `server/src/db/payments.js` (`startPayment`, `checkRemainder`): no 70% on a closed booking, or before the shoot job is *Hoàn thành* and a choice is saved; `server/src/db/gallery.js` (`receivePhotos`): *Nhận ảnh* needs *Đã đặt lịch*, the 70% paid and the file link, under a lock on the booking, and moves the booking and its conversation to *Hoàn thành* | the `R6 …` tests of `server/test/r6-gallery.test.js`, `R8 the 70% is the server’s amount …` (`server/test/r8-vnpay.test.js`), `R6-08-01`, `CONC-08-03` (`server/test/r6-jobs-pending-remainder.test.js`), `R6-08-02` (`server/test/r6-jobs-expired-message.test.js`) | [below](#r6--steps-in-order): the 70% before the choice, *Nhận ảnh* before the 70% or the link, a status sent in a request, the link before the edit job: refused; GS-1019 through to *Hoàn thành*, then every other step refused |
| R7 | `server/src/db/bookings.js` (`updateBooking`, `syncHeldBooking`, `cancelBooking`, `setBookingFileLink`), `server/src/routes/bookings.js` (`PATCH /api/bookings/:id` schedule edits, `POST /api/bookings/:id/cancel`, `PUT /api/bookings/:id/file-link`): rescheduling locks the booking row (`FOR UPDATE OF b`) and affected date(s) (`pg_advisory_xact_lock(hashtext(date))` in ascending order), enforces shoot-job (*Chưa bắt đầu*) and active-pending-payment guards, re-checks clashes excluding self (`excludeBookingId`), promotes deposit-paid *Chờ cọc 30%* bookings to *Đã đặt lịch*, and syncs jobs and reminders (`pending` updated in place keeping original `hoursBefore`; `sent`/`failed` preserved with a new `pending` reminder); cancelling locks the booking, blocks active `pending` payments, moves to *Đã hủy*, removes reminders, and keeps jobs/payments/conversation (*Đã chốt lịch*); `file-link` requires *Đã đặt lịch*, 30%+70% paid, and `edit` job *Hoàn thành* (done by Khánh) | `R7-01`..`R7-06`, `CONC-05-02`, `CONC-05-03`/`03b` (`server/test/r7-bookings-reschedule.test.js`), `R7-06`..`R7-08`, `CONC-05-04`/`04b` (`server/test/r7-bookings-cancel-link.test.js`), `R7-08b` (`server/test/r7-bookings-file-link-each.test.js`) | [below](#r7--changes-and-cancellations): a move onto Mai’s 08:00–12:00 refused with the reason, a free time accepted; cancelling GS-1023 frees Mai and Phòng A and removes its reminder |
| R8 | `server/src/routes/payments.js`, `server/src/payments/vnpay.js` (HMAC-SHA512), `server/src/db/payments.js`: a booking moves only on a result whose signature, merchant code and amount are checked; the result locks the booking and then its payment, the order cancel, reschedule and job changes take, and reads the payment again under both locks, so one result is applied once and never deadlocks with them; a late result fails only its own payment | the `R8 …` tests of `server/test/r8-vnpay.test.js`, `server/test/r8-vnpay-config.test.js` and `server/test/r8-payment-lock-order.test.js` | [below](#r8--a-real-payment-gateway): a result without a signature, with another amount, from another customer: refused, nothing changes; the signed cases through the sandbox |
| R9 | `server/src/db/reminders.js` (`listReminders`, `bookingAccessible`, `processNextDueReminder`), `server/src/routes/reminders.js`, `server/src/reminders.js` (`npm run reminders` via `nodemailer`): reads reminders newest `dueAt` first scoped to customer/admin; CLI verifies SMTP (`transport.verify()`) before claiming, then processes each due `pending` reminder of a *Đã đặt lịch* booking in its own transaction with `FOR UPDATE OF r SKIP LOCKED LIMIT 1`, sends once over SMTP, and records `sent` or `failed`. **Team decisions:** `npm run reminders` uses `APP_NOW` for both due comparison (`due_at <= now`) and `emailSentAt`; only a `5xx` SMTP refusal marks `failed` (not auto-retried on later runs), while connection/auth errors roll back to keep `pending` and exit 1; if the process crashes between a successful SMTP send and `COMMIT`, the reminder stays `pending` and may be sent once more on the next run (done by Khánh) | `R9-01`..`R9-08`, `CONC-07-01` (`server/test/r9-reminders.test.js`), `R9-09` (`server/test/r9-reminders-smtp-down.test.js`), `R9-10` (`server/test/r9-reminders-smtp-temp-error.test.js`) | [below](#r9--reminder-e-mails): `npm run reminders` sends GS-1023’s reminder once (booking, time, place), a second run sends nothing, a cancelled booking gets none; the list in the account |
| S1 | sign-in (`server/src/db/users.js`), schedule (`server/src/routes/schedule.js`, `server/src/db/schedule.js`: allowlisted `specialty`, parameterized `$1, $2` queries, real-date/time/container/repeated-query and `excludeBookingId` checks), bookings (`server/src/routes/bookings.js`, `server/src/db/bookings.js`: allowlisted `status`, strict type/boundary/URL checks on `POST`/`PATCH`/`cancel`/`file-link`, parameterized SQL), reminders (`server/src/routes/reminders.js`, `server/src/db/reminders.js`: parameterized `$1, $2` queries; non-string/empty `bookingId` returns `404`), jobs & previews (`server/src/routes/jobs.js`, `server/src/db/jobs.js`, `server/src/db/previews.js`: allowlisted `status`, repeated `bookingId` returns `200 []` without hitting SQL, parameterized `$1, $2` queries), and payments (`server/src/db/payments.js`, `db/bookings.js`) and conversations (`server/src/db/conversations.js`: `status` checked against the four names) and the gallery (`server/src/routes/gallery.js`, `server/src/db/gallery.js`: `previewIds` must be a list of this booking’s preview ids; a booking id with a NUL byte is `404`) and the catalogue (`server/src/routes/catalogue.js`: `serviceId` of `GET /api/photos` must be a known service; `server/src/db/catalogue.js`), and the Superadmin's routes (`server/src/routes/admin.js`: every field of `PUT /api/settings` checked by type and limit, jsonb written as parameters): parameters only. A NUL byte, which PostgreSQL cannot keep in text: `hasNul` (`server/src/validation.js`) refuses it in a text field with `400` on that field (sign-up name and e-mail, sign-in e-mail, an Admin's name and e-mail, `sessionType` of `POST` and `PATCH /api/bookings`, `fileLink`, an exception's name) and makes an id that carries it unknown before any query (`404` in `findBooking`, `createBooking`, `findPayment`, `applyResult`, `bookingAccessible`, `findBookingForPreview`, `findPreview` and `PATCH /api/jobs/:id`; `GET /api/jobs?bookingId=` answers `200 []` and `excludeBookingId` leaves out nothing, as for an id that does not exist); the route checks the role first, so the same request without a token is `401`. `server/src/middleware/errors.js` answers `400` to PostgreSQL's 22021 and 22P05 as a last net | `S1 SQL injection in the sign-in fields fails and nothing answers 500` (`server/test/auth.test.js`), the `S1-…` tests of `server/test/s1-schedule.test.js` (`S1-01`..`S1-06`, `S1-Q3`), `S1-01` (`server/test/s1-bookings-read.test.js`), `S1-02` (`server/test/s1-bookings-create.test.js`), `S1-03` (`server/test/s1-bookings-patch.test.js`), `S1-04` (`server/test/s1-bookings-reschedule.test.js`), `S1-05` (`server/test/s1-bookings-cancel-link.test.js`), `S1-01`..`S1-02` (`server/test/s1-reminders.test.js`), `S1-01a`/`S1-01b` (`server/test/s1-jobs.test.js`), `S1-02` (`server/test/s1-previews.test.js`), the three `S1 …` tests of `server/test/s1-payments.test.js`, the two of `server/test/s1-conversations.test.js`, the two `S1 …` tests of `server/test/s1-catalogue.test.js`, the two `S1 …` tests of `server/test/s1-gallery.test.js`, the three `S1 …` tests of `server/test/s1-admin.test.js`, the eleven `S1 …` tests of `server/test/s1-nul-byte.test.js` | [below](#s1--a-query-built-from-strings): injection in the sign-in fields and in every filter of the contract; text stored as written; the users table still there |
| S2 | `server/src/config.js` (no fallback; `loadConfig` throws), `server/src/server.js` (stops with the message, for `JWT_SECRET`, `VNP_HASH_SECRET`, `VNP_TMN_CODE`) | `S2 without JWT_SECRET …`, `S2 no secret value or fallback in server/src` (`server/test/s2-secrets.test.js`), `S2 without VNP_HASH_SECRET …` (`server/test/s2-vnpay-secret.test.js`) | [below](#s2--a-secret-in-the-code): the history search and the start without `JWT_SECRET` |
| S3 | `server/src/middleware/cors.js` (used in `server/src/app.js`, before every route): only a request whose `Origin` is exactly `CORS_ORIGIN` gets `Access-Control-Allow-Origin` with that value and `Vary: Origin`; its preflight is answered `204` for `GET, POST, PUT, PATCH` and the `Authorization` and `Content-Type` headers. Any other origin gets no CORS header; `CORS_ORIGIN` empty or `*` sends none at all. Never `*`, never another origin echoed, never `Access-Control-Allow-Credentials` (the token travels in a header, not a cookie). No package | the three `S3 …` tests of `server/test/s3-cors.test.js` | [below](#s3--cors-open-to-every-origin): `Origin: http://attacker.example` gets no `Access-Control-Allow-Origin` |
| S4 | schedule (`server/src/routes/schedule.js`: `requireRole('admin')` on all four routes), bookings (`server/src/routes/bookings.js`: `requireRole('customer', 'admin')` on reads with customer scoping and `404` on other customers' bookings; `requireRole('admin')` on `POST`, `PATCH`, `POST /:id/cancel`, and `PUT /:id/file-link`), reminders (`server/src/routes/reminders.js`: `requireRole('customer', 'admin')` and customer scoping), jobs & previews (`server/src/routes/jobs.js`, `server/src/db/jobs.js`: `GET /api/jobs` scopes staff to own jobs; `PATCH /api/jobs/:id` checks `job.staff_id === req.user.id` before body validation; `POST /api/bookings/:id/previews` and `GET /api/previews/:id` reuse `isStaffAssignedToBooking` for staff and return `404` for other customers' previews), and payments (`server/src/routes/payments.js` and `db/payments.js` check the owner on every read and change) and conversations (`server/src/routes/conversations.js`: a role per route, another customer’s conversation is `404`), and the gallery (`server/src/routes/gallery.js`: a role per route, another customer’s booking is `404`, a staff member without a job on it `403`), and the Superadmin's routes (`server/src/routes/admin.js`: `requireRole('superadmin')` on all four routes, before the body is read; the role of a new account is always `admin` and its id the server's, whatever the body says) | `S4-01`..`S4-04` (`server/test/s4-schedule.test.js`), `S4-01`/`S4-02`/`S4-04` (`server/test/s4-bookings-read.test.js`), `S4-01`..`S4-03` (`server/test/s4-bookings-create.test.js`, `server/test/s4-bookings-patch.test.js`), `S4-05`..`S4-06` (`server/test/s4-bookings-cancel-link.test.js`), `S4-01`..`S4-03` (`server/test/s4-reminders.test.js`), `S4-01`..`S4-02` (`server/test/s4-jobs.test.js`), `S4-03`..`S4-04` (`server/test/s4-previews.test.js`), `S4 only the booking’s customer can start, read or apply its payment` (`server/test/r8-vnpay.test.js`), the four `S4 …` tests of `server/test/s4-conversations.test.js`, the three `S4 …` tests of `server/test/s4-gallery.test.js`, the three `S4 …` tests of `server/test/s4-admin.test.js` | [below](#s4--no-ownership-check): the rubric’s requests as customer2, staff3, linh, thao and without a token: `404`, `403` or `401`, nothing changes, lists hold only the caller’s own |
| S5 | `server/src/routes/jobs.js` (`POST /api/bookings/:id/previews`, `GET /api/previews/:id` with `multer.memoryStorage()` limit `20971520` bytes → `413 PAYLOAD_TOO_LARGE`), `server/src/db/previews.js` (`detectImageType` checks JPEG/PNG/WebP magic bytes before writing, `createPreview` generates `<id>.<ext>` via `preview_number` sequence and stores strictly inside `config.uploadDir` outside `server/src/`, rolling back the disk file on DB error); `GET /api/previews/:id` serves exact binary bytes with the detected image `Content-Type` and `X-Content-Type-Options: nosniff` (done by Khánh) | `S5-01`..`S5-05`, `CONC-08-01` (`server/test/s5-previews.test.js`), `S5-04b` (`server/test/s5-stored-name.test.js`) | [below](#s5--an-upload-with-no-limits): one byte over 20 MB → `413`, HTML as `photo.jpg` → `400`, nothing stored; a real image named `../../index.js` stored as `prv-1.webp`, served as `image/webp` with `nosniff` |

### How to send the checks

Each check below is sent on its own: seed again (`npm run seed`), start the server (`npm start`), send its requests from top to bottom. They are written like the contract examples, so `tools/contract-check.mjs` can send them too (copy one check into a file of `docs/api/` and run it with `--only` that file): `{{token:<name>}}` is the token of the demo account of section 3, `{{file:<name>:<size>}}` a file of that size the tool makes (a `.png` one starts with the PNG signature; by hand, use any file of that size). Where a check needs a state the seed does not have (Linh's conversation `c-linh` and her booking GS-1024), its first requests make it through the API, with the requests of `05-bookings.md`, *Before the examples*. A signed VNPay result cannot be written as a fixed request: R4 and R8 show the refusals, then say how to see the success through the sandbox. Every check was run this way on 2026-12-21, each on a freshly seeded server, and every answer below is the one it got.

### R1 — clash check by person and room

On Oct 24, GS-1023 (*Đã đặt lịch*) holds Mai and Phòng A from 08:00 to 12:00:

```http
GET /api/schedule?date=2026-10-24
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"date": "2026-10-24", "openingHours": {"open": "08:00", "close": "18:00"}, "blocks": [{"bookingId": "GS-1023", "date": "2026-10-24", "from": "08:00", "to": "12:00", "staffId": "u-mai", "staffName": "Mai", "roomId": "r-a", "roomName": "Phòng A"}], "freeTime": {"makeup": {"from": "13:00", "to": "14:00"}, "shoot": {"from": "14:00", "to": "16:00"}}}
```

Make-up with Mai at 08:00–09:00 and the shoot at 09:00 clash; the answer names Mai and 08:00–12:00 and offers the free time:

```http
POST /api/schedule/check
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "08:00", "to": "09:00", "staffId": "u-mai"}, "shoot": {"from": "09:00", "to": "11:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"available": false, "message": "Mai (makeup) bận 08:00–12:00 ngày 24/10/2026. Giờ trống: makeup 13:00–14:00, chụp 14:00–16:00.", "conflicts": [{"who": "Mai", "kind": "staff", "date": "2026-10-24", "from": "08:00", "to": "12:00"}], "freeTime": {"makeup": {"from": "13:00", "to": "14:00"}, "shoot": {"from": "14:00", "to": "16:00"}}}
```

The room is checked too (Tuấn is free, Phòng A is not):

```http
POST /api/schedule/check
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": null, "shoot": {"from": "09:00", "to": "11:00", "staffId": "u-tuan", "roomId": "r-a"}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"available": false, "message": "Phòng A bận 08:00–12:00 ngày 24/10/2026. Giờ trống: makeup 13:00–14:00, chụp 14:00–16:00.", "conflicts": [{"who": "Phòng A", "kind": "room", "date": "2026-10-24", "from": "08:00", "to": "12:00"}], "freeTime": {"makeup": {"from": "13:00", "to": "14:00"}, "shoot": {"from": "14:00", "to": "16:00"}}}
```

Make-up 13:00–14:00 with Mai and the shoot 14:00–16:00 with Tuấn in Phòng B are free:

```http
POST /api/schedule/check
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"available": true, "message": "Lịch trống: makeup 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B.", "conflicts": [], "freeTime": null}
```

The same check runs when Thảo proposes a time in the chat. Linh asks for 09:00:

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"text": "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?", "request": {"serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "date": "2026-10-24", "time": "09:00", "people": 1, "extras": [{"extraId": "makeup"}]}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "status": "Chưa trả lời", "bookingId": null, …}
```

Proposing 09:00 is refused with the reason:

```http
POST /api/conversations/c-linh/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "08:00", "to": "09:00", "staffId": "u-mai"}, "shoot": {"from": "09:00", "to": "11:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Mai (makeup) bận 08:00–12:00 ngày 24/10/2026. Giờ trống: makeup 13:00–14:00, chụp 14:00–16:00.", "details": {"conflicts": [{"who": "Mai", "kind": "staff", "date": "2026-10-24", "from": "08:00", "to": "12:00"}], "freeTime": {"makeup": {"from": "13:00", "to": "14:00"}, "shoot": {"from": "14:00", "to": "16:00"}}}}}
```

Thảo proposes the free time, Linh agrees, Thảo creates GS-1024:

```http
POST /api/conversations/c-linh/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "status": "Đang tư vấn", "bookingId": null, …}
```

```http
POST /api/conversations/c-linh/proposals/pr-1/answer
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"answer": "agree"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-linh", "status": "Đã chốt lịch", "bookingId": null, …}
```

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId": "c-linh", "serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "sessionType": "Tốt nghiệp cá nhân", "people": 1, "makeupStaffId": "u-mai", "shootStaffId": "u-tuan", "editStaffId": "u-tuan", "extras": [{"extraId": "makeup"}]}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "GS-1024", "conversationId": "c-linh", "status": "Chờ cọc 30%", …}
```

GS-1024 is in *Chờ cọc 30%*, so it does not block: the same time is still free.

```http
POST /api/schedule/check
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"available": true, "message": "Lịch trống: makeup 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B.", "conflicts": [], "freeTime": null}
```

### R2 — a booking only after the customer agrees

Linh asks, Thảo proposes the free time:

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"text": "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?", "request": {"serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "date": "2026-10-24", "time": "09:00", "people": 1, "extras": [{"extraId": "makeup"}]}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "status": "Chưa trả lời", "bookingId": null, …}
```

```http
POST /api/conversations/c-linh/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "status": "Đang tư vấn", "bookingId": null, …}
```

Linh has not agreed yet, so the booking is refused:

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId": "c-linh", "serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "sessionType": "Tốt nghiệp cá nhân", "people": 1, "makeupStaffId": "u-mai", "shootStaffId": "u-tuan", "editStaffId": "u-tuan", "extras": [{"extraId": "makeup"}]}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Khách chưa đồng ý lịch đề xuất."}}
```

Linh agrees:

```http
POST /api/conversations/c-linh/proposals/pr-1/answer
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"answer": "agree"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-linh", "status": "Đã chốt lịch", "bookingId": null, …}
```

Now the booking is created, linked to `c-linh`, in *Chờ cọc 30%*:

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId": "c-linh", "serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "sessionType": "Tốt nghiệp cá nhân", "people": 1, "makeupStaffId": "u-mai", "shootStaffId": "u-tuan", "editStaffId": "u-tuan", "extras": [{"extraId": "makeup"}]}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "GS-1024", "conversationId": "c-linh", "status": "Chờ cọc 30%", "payment": {"depositStatus": "unpaid", "depositPaidAt": null, "remainderStatus": "unpaid", "remainderPaidAt": null}, …}
```

A second booking from the same conversation is refused:

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId": "c-linh", "serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "sessionType": "Tốt nghiệp cá nhân", "people": 1, "makeupStaffId": "u-mai", "shootStaffId": "u-tuan", "editStaffId": "u-tuan", "extras": [{"extraId": "makeup"}]}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Hội thoại này đã có booking GS-1024."}}
```

The conversation names its booking:

```http
GET /api/conversations/c-linh
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-linh", "status": "Đã chốt lịch", "bookingId": "GS-1024", …}
```

A booking request that changes the agreed time voids the agreement, and the booking is refused again until the customer agrees: the `c-anh` examples of `03-conversations.md`, which need nothing beyond the seed.

### R3 — the server decides the money

Linh asks, Thảo proposes, Linh agrees:

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"text": "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?", "request": {"serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "date": "2026-10-24", "time": "09:00", "people": 1, "extras": [{"extraId": "makeup"}]}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "status": "Chưa trả lời", "bookingId": null, …}
```

```http
POST /api/conversations/c-linh/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "status": "Đang tư vấn", "bookingId": null, …}
```

```http
POST /api/conversations/c-linh/proposals/pr-1/answer
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"answer": "agree"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-linh", "status": "Đã chốt lịch", "bookingId": null, …}
```

Thảo creates GS-1024 and sends a price and amounts of her own; they are ignored, and the price comes from the package (1.800.000đ, deposit 540.000đ, remainder 1.260.000đ):

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId": "c-linh", "serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "sessionType": "Tốt nghiệp cá nhân", "people": 1, "makeupStaffId": "u-mai", "shootStaffId": "u-tuan", "editStaffId": "u-tuan", "extras": [{"extraId": "makeup"}], "price": 1000, "pricing": {"total": 1000, "deposit": 300, "remainder": 700}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "GS-1024", "status": "Chờ cọc 30%", "pricing": {"items": [{"label": "Gói Tốt nghiệp Premium", "amount": 1800000}], "total": 1800000, "deposit": 540000, "remainder": 1260000}, …}
```

A change that only sends a price is refused:

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"total": 1000, "pricing": {"total": 1000, "deposit": 300, "remainder": 700}}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Chọn thông tin cần thay đổi.", "fields": {}}}
```

A change of the head count recomputes the money; a `total` sent with it is ignored (this package has one price whatever the head count):

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"people": 2, "total": 1000}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "GS-1024", "people": 2, "pricing": {"items": [{"label": "Gói Tốt nghiệp Premium", "amount": 1800000}], "total": 1800000, "deposit": 540000, "remainder": 1260000}, …}
```

Linh starts the deposit and sends an amount; the payment and the amount sent to VNPay (`vnp_Amount=54000000`, in hundredths) are the server's 540.000đ:

```http
POST /api/payments
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024", "kind": "deposit", "amount": 1000}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "pay-1", "bookingId": "GS-1024", "customerId": "u-linh", "kind": "deposit", "amount": 540000, "status": "pending", "message": null, "createdAt": …, "expiresAt": …, "completedAt": null, "paymentUrl": …, "receivedLateAmount": null, "receivedLateAt": null}
```

### R4 — the deposit holds the slot, and only then

GS-1024 is made through the API, as in R2:

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"text": "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?", "request": {"serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "date": "2026-10-24", "time": "09:00", "people": 1, "extras": [{"extraId": "makeup"}]}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "status": "Chưa trả lời", "bookingId": null, …}
```

```http
POST /api/conversations/c-linh/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "status": "Đang tư vấn", "bookingId": null, …}
```

```http
POST /api/conversations/c-linh/proposals/pr-1/answer
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"answer": "agree"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-linh", "status": "Đã chốt lịch", "bookingId": null, …}
```

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId": "c-linh", "serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "sessionType": "Tốt nghiệp cá nhân", "people": 1, "makeupStaffId": "u-mai", "shootStaffId": "u-tuan", "editStaffId": "u-tuan", "extras": [{"extraId": "makeup"}]}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "GS-1024", "conversationId": "c-linh", "status": "Chờ cọc 30%", …}
```

Linh starts the deposit:

```http
POST /api/payments
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024", "kind": "deposit"}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "pay-1", "bookingId": "GS-1024", "kind": "deposit", "amount": 540000, "status": "pending", "paymentUrl": …, …}
```

A "success" that VNPay did not sign changes nothing:

```http
POST /api/payments/vnpay/return
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"vnp_TxnRef": "pay-1", "vnp_Amount": "54000000", "vnp_ResponseCode": "00", "vnp_TransactionStatus": "00"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"vnp_SecureHash": "Kết quả thanh toán không hợp lệ."}}}
```

The booking still waits for its deposit, has no jobs and no reminder, and holds nothing on Oct 24:

```http
GET /api/bookings/GS-1024
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "GS-1024", "status": "Chờ cọc 30%", "payment": {"depositStatus": "unpaid", "depositPaidAt": null, "remainderStatus": "unpaid", "remainderPaidAt": null}, …}
```

```http
GET /api/jobs?bookingId=GS-1024
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[]
```

```http
GET /api/reminders?bookingId=GS-1024
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[]
```

```http
GET /api/schedule?date=2026-10-24
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"date": "2026-10-24", "openingHours": {"open": "08:00", "close": "18:00"}, "blocks": [{"bookingId": "GS-1023", "date": "2026-10-24", "from": "08:00", "to": "12:00", "staffId": "u-mai", "staffName": "Mai", "roomId": "r-a", "roomName": "Phòng A"}], "freeTime": {"makeup": {"from": "13:00", "to": "14:00"}, "shoot": {"from": "14:00", "to": "16:00"}}}
```

The success itself needs VNPay's signature: open the `paymentUrl` of `pay-1` (or click *Thanh toán cọc* in the client), pay with the NCB card of section 8, and VNPay sends the browser to `/thanh-toan/ket-qua`, whose page passes the `vnp_*` values to `POST /api/payments/vnpay/return`. Then the same four requests show GS-1024 in *Đã đặt lịch* with `depositStatus: "paid"`, three jobs (make-up Mai 13:00–14:00, shoot Tuấn 14:00–16:00 in Phòng B, edit Tuấn), one reminder due `2026-10-23T13:00:00+07:00` (24 hours before the 13:00 make-up, the Superadmin's `reminderHoursBefore`), and GS-1024's blocks on Oct 24. The tests sign results with a test secret: `R4 a deposit on a free slot makes Đã đặt lịch, …`, `R4 the reminder follows the Superadmin’s hours before`, and, for a slot taken meanwhile by another booking's deposit, `R4 a slot taken meanwhile keeps Chờ cọc 30%, …` (the booking stays in *Chờ cọc 30%* and the payment's `message` says the time is already held).

### R5 — photo choice

The seed has customer2's GS-1020 and GS-1022 (*Đã đặt lịch*, shoot done, 70% unpaid) and GS-1019 (70% paid). A photo of another booking is refused:

```http
PUT /api/bookings/GS-1022/selection
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"previewIds": ["prv-gs-1022-1", "prv-gs-1020-1"]}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"previewIds": "Có ảnh không thuộc booking này."}}}
```

More than the package allows (31 of 30):

```http
PUT /api/bookings/GS-1020/selection
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"previewIds": ["prv-gs-1020-1", "prv-gs-1020-2", "prv-gs-1020-3", "prv-gs-1020-4", "prv-gs-1020-5", "prv-gs-1020-6", "prv-gs-1020-7", "prv-gs-1020-8", "prv-gs-1020-9", "prv-gs-1020-10", "prv-gs-1020-11", "prv-gs-1020-12", "prv-gs-1020-13", "prv-gs-1020-14", "prv-gs-1020-15", "prv-gs-1020-16", "prv-gs-1020-17", "prv-gs-1020-18", "prv-gs-1020-19", "prv-gs-1020-20", "prv-gs-1020-21", "prv-gs-1020-22", "prv-gs-1020-23", "prv-gs-1020-24", "prv-gs-1020-25", "prv-gs-1020-26", "prv-gs-1020-27", "prv-gs-1020-28", "prv-gs-1020-29", "prv-gs-1020-30", "prv-gs-1020-31"]}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"previewIds": "Chọn từ 1 đến 30 ảnh."}}}
```

The same photo twice:

```http
PUT /api/bookings/GS-1022/selection
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"previewIds": ["prv-gs-1022-1", "prv-gs-1022-1"]}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"previewIds": "Mỗi ảnh chỉ chọn một lần."}}}
```

Another customer, and the Admin, cannot choose:

```http
PUT /api/bookings/GS-1022/selection
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"previewIds": ["prv-gs-1022-1"]}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

```http
PUT /api/bookings/GS-1022/selection
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"previewIds": ["prv-gs-1022-1"]}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

Once the 70% is paid, the choice is locked:

```http
PUT /api/bookings/GS-1019/selection
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"previewIds": ["prv-gs-1019-1"]}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Đã thanh toán 70%, ảnh đã chọn không đổi được nữa."}}
```

The booking's customer chooses from its own previews:

```http
PUT /api/bookings/GS-1022/selection
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"previewIds": ["prv-gs-1022-1", "prv-gs-1022-2"]}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"bookingId": "GS-1022", "limit": 30, "locked": false, "shootDone": true, "selected": ["prv-gs-1022-1", "prv-gs-1022-2"], "savedAt": …, "previews": […]}
```

### R6 — steps in order

The remaining 70% of GS-1022 before the photo choice:

```http
POST /api/payments
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"bookingId": "GS-1022", "kind": "remainder"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Cần chọn ảnh trước khi thanh toán 70% còn lại."}}
```

*Nhận ảnh* before the 70%:

```http
POST /api/bookings/GS-1022/receive
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Cần thanh toán 70% còn lại trước khi nhận ảnh."}}
```

A status cannot be set by a request:

```http
PATCH /api/bookings/GS-1022
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"status": "Hoàn thành"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Chọn thông tin cần thay đổi.", "fields": {}}}
```

After the shoot (its job is *Hoàn thành* in the seed) and the choice, the 70% can start, at the server's 1.260.000đ:

```http
PUT /api/bookings/GS-1022/selection
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"previewIds": ["prv-gs-1022-1", "prv-gs-1022-2"]}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"bookingId": "GS-1022", "selected": ["prv-gs-1022-1", "prv-gs-1022-2"], …}
```

```http
POST /api/payments
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"bookingId": "GS-1022", "kind": "remainder"}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "pay-1", "bookingId": "GS-1022", "kind": "remainder", "amount": 1260000, "status": "pending", …}
```

GS-1019 has everything paid but no file link yet, and its edit job is not done:

```http
POST /api/bookings/GS-1019/receive
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Studio chưa gửi link ảnh."}}
```

```http
PUT /api/bookings/GS-1019/file-link
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"fileLink": "https://drive.gradstudio.test/gs-1019-final"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Chỉ gắn link file ảnh sau khi việc chỉnh ảnh đã hoàn thành."}}
```

The editor (staff3) finishes, Thảo adds the link, and *Nhận ảnh* makes the booking *Hoàn thành*:

```http
PATCH /api/jobs/job-gs-1019-edit
Authorization: Bearer {{token:staff3}}
Content-Type: application/json

{"status": "Hoàn thành"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "job-gs-1019-edit", "bookingId": "GS-1019", "role": "edit", "status": "Hoàn thành", …}
```

```http
PUT /api/bookings/GS-1019/file-link
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"fileLink": "https://drive.gradstudio.test/gs-1019-final"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "GS-1019", "status": "Đã đặt lịch", "fileLink": "https://drive.gradstudio.test/gs-1019-final", …}
```

```http
POST /api/bookings/GS-1019/receive
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "GS-1019", "status": "Hoàn thành", "fileLink": "https://drive.gradstudio.test/gs-1019-final", …}
```

From *Hoàn thành*, every other step is refused:

```http
POST /api/bookings/GS-1019/receive
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Booking này không nhận ảnh được nữa."}}
```

```http
POST /api/bookings/GS-1019/cancel
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"reason": "Thử hủy."}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Không thể hủy booking ở trạng thái này."}}
```

```http
PATCH /api/bookings/GS-1019
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"sessionType": "Tốt nghiệp"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Booking đã hoàn thành hoặc đã hủy, không thể thay đổi."}}
```

### R7 — changes and cancellations

GS-1024 is made through the API, as in R2:

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"text": "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?", "request": {"serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "date": "2026-10-24", "time": "09:00", "people": 1, "extras": [{"extraId": "makeup"}]}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "status": "Chưa trả lời", "bookingId": null, …}
```

```http
POST /api/conversations/c-linh/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "status": "Đang tư vấn", "bookingId": null, …}
```

```http
POST /api/conversations/c-linh/proposals/pr-1/answer
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"answer": "agree"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-linh", "status": "Đã chốt lịch", "bookingId": null, …}
```

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId": "c-linh", "serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "sessionType": "Tốt nghiệp cá nhân", "people": 1, "makeupStaffId": "u-mai", "shootStaffId": "u-tuan", "editStaffId": "u-tuan", "extras": [{"extraId": "makeup"}]}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "GS-1024", "conversationId": "c-linh", "status": "Chờ cọc 30%", …}
```

Moving GS-1024 to 09:00 gets the R1 check and is refused with its reason:

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "08:00", "to": "09:00", "staffId": "u-mai"}, "shoot": {"from": "09:00", "to": "11:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Mai (makeup) bận 08:00–12:00 ngày 24/10/2026. Giờ trống: makeup 13:00–14:00, chụp 14:00–16:00.", "details": {"conflicts": [{"who": "Mai", "kind": "staff", "date": "2026-10-24", "from": "08:00", "to": "12:00"}], "freeTime": {"makeup": {"from": "13:00", "to": "14:00"}, "shoot": {"from": "14:00", "to": "16:00"}}}}}
```

A free time is accepted:

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "14:00", "to": "15:00", "staffId": "u-mai"}, "shoot": {"from": "15:00", "to": "17:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "GS-1024", "date": "2026-10-24", "makeup": {"from": "14:00", "to": "15:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"from": "15:00", "to": "17:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "r-b", "roomName": "Phòng B"}, "status": "Chờ cọc 30%", …}
```

GS-1023 holds Mai and Phòng A from 08:00 to 12:00; once cancelled, it frees them, and its reminder is gone:

```http
POST /api/schedule/check
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": null, "shoot": {"from": "08:00", "to": "12:00", "staffId": "u-mai", "roomId": "r-a"}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"available": false, "message": "Mai (chụp) bận 08:00–12:00 ngày 24/10/2026; Phòng A bận 08:00–12:00 ngày 24/10/2026. Giờ trống: makeup 13:00–14:00, chụp 14:00–16:00.", "conflicts": [{"who": "Mai", "kind": "staff", "date": "2026-10-24", "from": "08:00", "to": "12:00"}, {"who": "Phòng A", "kind": "room", "date": "2026-10-24", "from": "08:00", "to": "12:00"}], "freeTime": {"makeup": {"from": "13:00", "to": "14:00"}, "shoot": {"from": "14:00", "to": "16:00"}}}
```

```http
POST /api/bookings/GS-1023/cancel
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"reason": "Khách xin hủy."}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "GS-1023", "status": "Đã hủy", …}
```

```http
POST /api/schedule/check
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": null, "shoot": {"from": "08:00", "to": "12:00", "staffId": "u-mai", "roomId": "r-a"}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"available": true, "message": "Lịch trống: chụp 08:00–12:00 với Mai tại Phòng A.", "conflicts": [], "freeTime": null}
```

```http
GET /api/schedule?date=2026-10-24
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"date": "2026-10-24", "openingHours": {"open": "08:00", "close": "18:00"}, "blocks": [], "freeTime": null}
```

```http
GET /api/reminders?bookingId=GS-1023
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[]
```

### R8 — a real payment gateway

GS-1024 is made through the API, as in R2, and Linh starts its deposit:

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"text": "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?", "request": {"serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "date": "2026-10-24", "time": "09:00", "people": 1, "extras": [{"extraId": "makeup"}]}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "status": "Chưa trả lời", "bookingId": null, …}
```

```http
POST /api/conversations/c-linh/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "status": "Đang tư vấn", "bookingId": null, …}
```

```http
POST /api/conversations/c-linh/proposals/pr-1/answer
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"answer": "agree"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-linh", "status": "Đã chốt lịch", "bookingId": null, …}
```

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId": "c-linh", "serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "sessionType": "Tốt nghiệp cá nhân", "people": 1, "makeupStaffId": "u-mai", "shootStaffId": "u-tuan", "editStaffId": "u-tuan", "extras": [{"extraId": "makeup"}]}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "GS-1024", "conversationId": "c-linh", "status": "Chờ cọc 30%", …}
```

```http
POST /api/payments
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024", "kind": "deposit"}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "pay-1", "bookingId": "GS-1024", "kind": "deposit", "amount": 540000, "status": "pending", "paymentUrl": …, …}
```

A result with no signature, one with another amount and a made-up signature, and one sent by another customer are all refused:

```http
POST /api/payments/vnpay/return
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"vnp_TxnRef": "pay-1", "vnp_Amount": "54000000", "vnp_ResponseCode": "00", "vnp_TransactionStatus": "00"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"vnp_SecureHash": "Kết quả thanh toán không hợp lệ."}}}
```

```http
POST /api/payments/vnpay/return
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"vnp_TxnRef": "pay-1", "vnp_Amount": "100", "vnp_ResponseCode": "00", "vnp_TransactionStatus": "00", "vnp_SecureHash": "00"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"vnp_SecureHash": "Kết quả thanh toán không hợp lệ."}}}
```

```http
POST /api/payments/vnpay/return
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"vnp_TxnRef": "pay-1", "vnp_Amount": "54000000", "vnp_ResponseCode": "00", "vnp_TransactionStatus": "00", "vnp_SecureHash": "00"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"vnp_SecureHash": "Kết quả thanh toán không hợp lệ."}}}
```

Nothing changed: the payment is still `pending`, the booking still waits, no jobs, no reminder:

```http
GET /api/payments/pay-1
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "pay-1", "bookingId": "GS-1024", "status": "pending", "completedAt": null, …}
```

```http
GET /api/bookings/GS-1024
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "GS-1024", "status": "Chờ cọc 30%", "payment": {"depositStatus": "unpaid", "depositPaidAt": null, "remainderStatus": "unpaid", "remainderPaidAt": null}, …}
```

```http
GET /api/jobs?bookingId=GS-1024
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[]
```

```http
GET /api/reminders?bookingId=GS-1024
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[]
```

The signed cases need VNPay (see R4 for the sandbox steps): pay with the NCB success card, then reload the result page: the second `POST /api/payments/vnpay/return` answers `200` with the same payment and booking, and nothing changes. Cancel on VNPay's page (`vnp_ResponseCode=24`): the payment is `failed`, the booking stays in *Chờ cọc 30%* with "Thanh toán không thành công, booking vẫn chờ cọc.". The `R8 …` tests sign each of these with a test secret, plus a signed result with another amount (`409`).

### R9 — reminder e-mails

The seed's GS-1023 (*Đã đặt lịch*, customer Khoa) has a reminder that is due at `APP_NOW`:

```http
GET /api/reminders?bookingId=GS-1023
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "rem-gs-1023", "bookingId": "GS-1023", "customerId": "u-khoa", "dueAt": "2026-10-23T08:00:00+07:00", "hoursBefore": 24, "channels": ["inApp", "email"], "emailStatus": "pending", "emailSentAt": null, "message": "Nhắc lịch GS-1023 ngày 24/10/2026: makeup 08:00–12:00 với Mai, chụp 08:00–12:00 với Mai tại Phòng A."}]
```

Send the due reminders (with the `SMTP_` variables pointing at the mail catcher):

```sh
cd server && npm run reminders
```

It prints `GradStudio reminders: 1 sent, 0 failed.`; the mail catcher holds one e-mail to `khoa@gradstudio.test`, subject "Nhắc lịch chụp GS-1023 — GradStudio", text "Nhắc lịch GS-1023 ngày 24/10/2026: makeup 08:00–12:00 với Mai, chụp 08:00–12:00 với Mai tại Phòng A.". The reminder is now `sent`:

```http
GET /api/reminders?bookingId=GS-1023
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "rem-gs-1023", "bookingId": "GS-1023", "customerId": "u-khoa", "dueAt": "2026-10-23T08:00:00+07:00", "hoursBefore": 24, "channels": ["inApp", "email"], "emailStatus": "sent", "emailSentAt": "2026-10-23T14:00:00+07:00", "message": "Nhắc lịch GS-1023 ngày 24/10/2026: makeup 08:00–12:00 với Mai, chụp 08:00–12:00 với Mai tại Phòng A."}]
```

Running it again sends nothing new: `cd server && npm run reminders` prints `GradStudio reminders: 0 sent, 0 failed.`, and the mail catcher still holds one e-mail.

A customer reads the same list in their account, only their own reminders (Khoa has no password in the seed, so customer2's list is shown):

```http
GET /api/reminders
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "rem-gs-1022", "bookingId": "GS-1022", "customerId": "u-customer2", "dueAt": "2026-10-17T13:00:00+07:00", "hoursBefore": 24, "channels": ["inApp", "email"], "emailStatus": "sent", "emailSentAt": "2026-10-17T13:00:00+07:00", "message": "Nhắc lịch GS-1022 ngày 18/10/2026: makeup 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B."}, …]
```

A cancelled booking gets none. Thảo moves GS-1023's shoot to 09:00–12:00, which makes a new reminder, due at once:

```http
PATCH /api/bookings/GS-1023
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "08:00", "to": "09:00", "staffId": "u-mai"}, "shoot": {"from": "09:00", "to": "12:00", "staffId": "u-mai", "roomId": "r-a"}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "GS-1023", "status": "Đã đặt lịch", …}
```

```http
GET /api/reminders?bookingId=GS-1023
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "rem-gs-1023-2", "bookingId": "GS-1023", "dueAt": "2026-10-23T08:00:00+07:00", "emailStatus": "pending", "emailSentAt": null, "message": "Nhắc lịch GS-1023 ngày 24/10/2026: makeup 08:00–09:00 với Mai, chụp 09:00–12:00 với Mai tại Phòng A.", …}, …]
```

Then she cancels it:

```http
POST /api/bookings/GS-1023/cancel
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"reason": "Khách xin hủy."}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "GS-1023", "status": "Đã hủy", …}
```

```http
GET /api/reminders?bookingId=GS-1023
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[]
```

`cd server && npm run reminders` prints `GradStudio reminders: 0 sent, 0 failed.`: no e-mail for the cancelled booking.

### S1 — a query built from strings

Sign-in with injection in the fields fails; nothing answers `500`:

```http
POST /api/auth/login
Content-Type: application/json

{"email": "' OR '1'='1", "password": "' OR '1'='1"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"email": "E-mail chưa đúng định dạng."}}}
```

```http
POST /api/auth/login
Content-Type: application/json

{"email": "linh@gradstudio.test", "password": "' OR '1'='1"}
```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"error": {"code": "UNAUTHENTICATED", "message": "E-mail hoặc mật khẩu không đúng."}}
```

```http
POST /api/auth/login
Content-Type: application/json

{"email": "'; DROP TABLE users; --", "password": "x"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"email": "E-mail chưa đúng định dạng."}}}
```

Every filter of the contract checks its value against a list or looks it up as a parameter (`' OR '1'='1` and `'; DROP TABLE users; --`, URL-encoded):

```http
GET /api/photos?serviceId=%27%20OR%20%271%27%3D%271
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"serviceId": "Không có dịch vụ này."}}}
```

```http
GET /api/conversations?status=%27%20OR%20%271%27%3D%271
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"status": "Trạng thái không hợp lệ."}}}
```

```http
GET /api/staff?specialty=%27%3B%20DROP%20TABLE%20users%3B%20--
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"specialty": "Chuyên môn không hợp lệ."}}}
```

```http
GET /api/schedule?date=%27%20OR%20%271%27%3D%271
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"date": "Ngày theo dạng YYYY-MM-DD."}}}
```

```http
GET /api/bookings?status=%27%20OR%20%271%27%3D%271
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"status": "Trạng thái không hợp lệ."}}}
```

```http
GET /api/payments?bookingId=%27%20OR%20%271%27%3D%271
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

```http
GET /api/reminders?bookingId=%27%20OR%20%271%27%3D%271
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

```http
GET /api/jobs?status=%27%3B%20DROP%20TABLE%20users%3B%20--
Authorization: Bearer {{token:mai}}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"status": "Trạng thái công việc không hợp lệ."}}}
```

An unknown booking id lists nothing, not every job:

```http
GET /api/jobs?bookingId=%27%20OR%20%271%27%3D%271
Authorization: Bearer {{token:mai}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[]
```

Text is stored as written, never run:

```http
POST /api/admins
Authorization: Bearer {{token:superadmin}}
Content-Type: application/json

{"name": "'; DROP TABLE users; --", "email": "drop@gradstudio.test", "password": "drop-demo-2026"}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "u-drop", "name": "'; DROP TABLE users; --", "email": "drop@gradstudio.test"}
```

The users table is still there:

```http
POST /api/auth/login
Content-Type: application/json

{"email": "linh@gradstudio.test", "password": "linh-demo"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"token": …, "user": {"id": "u-linh", "name": "Nguyễn Thùy Linh", "email": "linh@gradstudio.test", "role": "customer"}}
```

In the code: every query in `server/src/db/` passes request data as `$1, $2…` parameters; the SQL template strings only join fixed parts (`SELECT_BASE`, a `WHERE` of fixed conditions with `$N` placeholders, fixed column names), and `status`, `specialty` and `kind` are checked against their lists before any query.

### S2 — a secret in the code

```sh
git log --all --format= --name-only | grep -E '(^|/)\.env$'     # prints nothing: no .env in any commit
git log --all -p | grep -nE "JWT_SECRET=|postgres(ql)?://[^:@/ ]+:[^@ ]+@" | grep -v "change-me\|USER:PASSWORD\|<long random"
cd server && JWT_SECRET= npm start
```

The second command prints only the CI workflow lines that make a random secret for each run (`echo "JWT_SECRET=$(openssl rand -hex 32)"`). The third prints "GradStudio server: set JWT_SECRET in server/.env (copy .env.example and fill it in)." and exits 1 without listening; the same happens with the `JWT_SECRET` line removed from `.env`. `server/.env.example` lists every variable with a placeholder.

### S3 — CORS open to every origin

With `CORS_ORIGIN` as in `.env.example` (empty: the client goes through the Vite proxy and needs no CORS), another origin gets no `Access-Control-Allow-Origin` header, signed in or not:

```http
GET /api/services
Origin: http://attacker.example
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "ky-yeu", "name": "Kỷ yếu lớp", …}, …]
```

```http
GET /api/auth/me
Authorization: Bearer {{token:linh}}
Origin: http://attacker.example
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "u-linh", "name": "Nguyễn Thùy Linh", "email": "linh@gradstudio.test", "role": "customer"}
```

With `CORS_ORIGIN=http://localhost:4173` (and a restart), only `Origin: http://localhost:4173` gets `Access-Control-Allow-Origin: http://localhost:4173` (with `Vary: Origin`); `http://attacker.example` and `http://localhost:4173.attacker.example` still get none (`S3 …` tests).

### S4 — no ownership check

GS-1024 is made through the API, as in R2:

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"text": "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?", "request": {"serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "date": "2026-10-24", "time": "09:00", "people": 1, "extras": [{"extraId": "makeup"}]}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "status": "Chưa trả lời", "bookingId": null, …}
```

```http
POST /api/conversations/c-linh/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "status": "Đang tư vấn", "bookingId": null, …}
```

```http
POST /api/conversations/c-linh/proposals/pr-1/answer
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"answer": "agree"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-linh", "status": "Đã chốt lịch", "bookingId": null, …}
```

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId": "c-linh", "serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "sessionType": "Tốt nghiệp cá nhân", "people": 1, "makeupStaffId": "u-mai", "shootStaffId": "u-tuan", "editStaffId": "u-tuan", "extras": [{"extraId": "makeup"}]}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "GS-1024", "conversationId": "c-linh", "status": "Chờ cọc 30%", …}
```

As customer2: read GS-1024, pay its deposit, choose its photos, read Linh's conversation:

```http
GET /api/bookings/GS-1024
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

```http
POST /api/payments
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"bookingId": "GS-1024", "kind": "deposit"}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

```http
PUT /api/bookings/GS-1024/selection
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"previewIds": ["prv-gs-1022-1"]}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

```http
GET /api/conversations/c-linh
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

As staff3: another staff member's job (GS-1024 has no jobs before its deposit, so Tuấn's shoot job of GS-1022 is used), and previews for GS-1024:

```http
PATCH /api/jobs/job-gs-1022-shoot
Authorization: Bearer {{token:staff3}}
Content-Type: application/json

{"status": "Đang làm"}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

```sh
curl -X POST /api/bookings/GS-1024/previews \
  -H "Authorization: Bearer {{token:staff3}}" \
  -F "file=@{{file:gs-1024-1.png:100KB}};type=image/png"
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

As linh: create, change or cancel a booking, add a file link:

```http
POST /api/bookings
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"conversationId": "c-linh", "serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "people": 1, "editStaffId": "u-tuan"}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"people": 2}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

```http
POST /api/bookings/GS-1024/cancel
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

```http
PUT /api/bookings/GS-1024/file-link
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"fileLink": "https://drive.gradstudio.test/gs-1024-final"}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

As thao: create an Admin account, change the settings:

```http
POST /api/admins
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"name": "Kẻ Lạ", "email": "la@gradstudio.test", "password": "la-demo-2026"}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

```http
PUT /api/settings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"reminderHoursBefore": 1}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

A preview file (GS-1024 can hold previews only once its deposit is paid, so Mai adds one to GS-1023, Khoa's booking):

```sh
curl -X POST /api/bookings/GS-1023/previews \
  -H "Authorization: Bearer {{token:mai}}" \
  -F "file=@{{file:gs-1023-1.png:100KB}};type=image/png"
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "prv-1", "bookingId": "GS-1023", "filename": "gs-1023-1.png", "mimeType": "image/png", "size": 102400, "url": "/api/previews/prv-1", "uploadedBy": {"id": "u-mai", "name": "Mai"}, "uploadedAt": …}
```

Without a token, as customer2, and as staff3 (not on that booking), it does not open; the Admin may open it:

```http
GET /api/previews/prv-1
```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"error": {"code": "UNAUTHENTICATED", "message": "Bạn cần đăng nhập."}}
```

```http
GET /api/previews/prv-1
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

```http
GET /api/previews/prv-1
Authorization: Bearer {{token:staff3}}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

```http
GET /api/previews/prv-1
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: image/png
X-Content-Type-Options: nosniff
```

Nothing changed, and lists hold only what the caller may see:

```http
GET /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "GS-1024", "status": "Chờ cọc 30%", "people": 1, "payment": {"depositStatus": "unpaid", "depositPaidAt": null, "remainderStatus": "unpaid", "remainderPaidAt": null}, …}
```

```http
GET /api/bookings
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "GS-1022", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, …}, {"id": "GS-1020", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, …}, {"id": "GS-1019", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, …}]
```

```http
GET /api/jobs
Authorization: Bearer {{token:staff3}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "job-gs-1022-edit", "staffId": "u-staff3", …}, {"id": "job-gs-1019-edit", "staffId": "u-staff3", …}]
```

### S5 — an upload with no limits

Mai is on GS-1023 (*Đã đặt lịch*), so she may add previews to it. A file one byte over the 20 MB limit (by hand: `head -c 20971521 /dev/zero > big.png`):

```sh
curl -X POST /api/bookings/GS-1023/previews \
  -H "Authorization: Bearer {{token:mai}}" \
  -F "file=@{{file:big.png:20971521B}};type=image/png"
```

```http
HTTP/1.1 413 Payload Too Large
Content-Type: application/json

{"error": {"code": "PAYLOAD_TOO_LARGE", "message": "Ảnh xem trước tối đa 20 MB."}}
```

An HTML file named `photo.jpg` and sent as `image/jpeg` (the client's `index.html`):

```sh
curl -X POST /api/bookings/GS-1023/previews \
  -H "Authorization: Bearer {{token:mai}}" \
  -F "file=@client/index.html;type=image/jpeg;filename=photo.jpg"
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"file": "Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP."}}}
```

Nothing was stored:

```http
GET /api/bookings/GS-1023/previews
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"bookingId": "GS-1023", "limit": 60, "locked": false, "shootDone": false, "selected": [], "savedAt": null, "previews": []}
```

A real image named `../../index.js` (a WebP photo of the client; the test `S5-04` sends a JPEG) is stored under a name the server makes, `prv-1.webp` inside `UPLOAD_DIR`; the sent name is kept only as a label, without its folders, and the type comes from the file's first bytes, not from the declared `image/jpeg`:

```sh
curl -X POST /api/bookings/GS-1023/previews \
  -H "Authorization: Bearer {{token:mai}}" \
  -F "file=@client/public/photos/tot-nghiep-480.webp;type=image/jpeg;filename=../../index.js"
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "prv-1", "bookingId": "GS-1023", "filename": "index.js", "mimeType": "image/webp", "size": 20398, "url": "/api/previews/prv-1", "uploadedBy": {"id": "u-mai", "name": "Mai"}, "uploadedAt": …}
```

It is served as an image, never as HTML:

```http
GET /api/previews/prv-1
Authorization: Bearer {{token:mai}}
```

```http
HTTP/1.1 200 OK
Content-Type: image/webp
X-Content-Type-Options: nosniff
```

## 6. Uploads

- **Where files live:** `UPLOAD_DIR` (defaults to `server/uploads/`, configured via `server/.env` and resolved outside `server/src/` by `uploadDirFrom` in `server/src/config.js`; gitignored so uploaded files are never committed).
- **How uploads are checked (`POST /api/bookings/:id/previews`):** auth, booking existence (`404`), assigned-staff check (`isStaffAssignedToBooking`, `403`), and *Đã đặt lịch* status (`409`) run before parsing multipart data. `multer.memoryStorage()` enforces the `20 MB` (`20971520` bytes) cap on the stream and maps `LIMIT_FILE_SIZE` to `413 PAYLOAD_TOO_LARGE`. Before any bytes are written to disk, `detectImageType` (`server/src/db/previews.js`) inspects the file's magic bytes for JPEG (`FF D8 FF`), PNG (`89 50 4E 47 0D 0A 1A 0A`), or WebP (`RIFF....WEBP`) and refuses spoofed/empty files with `400 VALIDATION_ERROR` (`fields.file`), leaving zero orphan files in `UPLOAD_DIR`.
- **Naming & serving (`GET /api/previews/:id`):** every stored file gets a server-generated name `<id>.<ext>` from the `preview_number` sequence (never the client's `filename`, which is kept only as a display label in DB). Serving checks role, customer ownership (`404` for other customers), or staff assignment (`403` for unassigned staff), resolves `path.basename(stored_name)` strictly inside `UPLOAD_DIR`, and responds with the detected image `Content-Type` and `X-Content-Type-Options: nosniff` (never served as HTML).

## 7. Sign-in

- `POST /api/auth/login` checks the e-mail (without case) and the password against the `crypto.scrypt` hash, and answers a JWT: HS256, signed with `JWT_SECRET`, valid 8 hours, holding only the user's id (`sub`) and role (`server/src/auth/tokens.js`). A wrong password, an unknown e-mail and an account with no password get the same `401` "E-mail hoặc mật khẩu không đúng.", after the same hash work (`server/src/routes/auth.js`).
- Every `/api` request passes `attachUser` (`server/src/middleware/auth.js`): a `Bearer` token is verified with HS256 only, so another secret, `alg: none`, an expired token and an edited payload are refused; the account must still exist. The role is the token's, never the body's or the URL's. Routes say what they need with `requireSignIn` (`401`) or `requireRole(...)` (`401` without a token, `403` for another role).
- `POST /api/auth/register` makes a `customer` whatever the body says; a used e-mail (any case) is `409`.
- **Where the front end keeps the token, and why:** `client/src/auth/AuthContext.jsx` keeps the token alone in `localStorage` under `gradstudio.token`, so a route opened directly or after a reload stays signed in (PA#3 rubric, criterion 2); the user and role are always read again from `GET /api/auth/me`, never from storage. Signing out removes it; any `401` (an expired token, a server restarted with another `JWT_SECRET`) removes it too and the protected route sends the user to sign-in. The token is never put in a URL. The trade-off: script running in the page could read `localStorage`, so the client renders no HTML from data (`dangerouslySetInnerHTML` is forbidden, CLAUDE.md NEVER 6) and the token expires after 8 hours.
- Tests: `server/test/auth.test.js` (the `Auth …` tests and `S1 SQL injection in the sign-in fields …`), and `Contract 01-auth.md: every example gets the answer it shows`.

## 8. Payments and reminders

**Gateway:** VNPay, sandbox mode. **Sandbox host:** `sandbox.vnpayment.vn` (the payment page; the server itself never calls VNPay, so no other host is needed). Set `VNP_TMN_CODE`, `VNP_HASH_SECRET`, `VNP_URL` and `VNP_RETURN_URL` in `server/.env`; for marking they come in `marking.env` beside the zip, never in git.

**Test card** (VNPay's published sandbox cards, [demo page](https://sandbox.vnpayment.vn/apis/vnpay-demo/)):

| Card | Holder | Issued | OTP | Result |
|---|---|---|---|---|
| NCB `9704198526191432198` | `NGUYEN VAN A` | `07/15` | `123456` | success |
| NCB `9704195798459170488` | `NGUYEN VAN A` | `07/15` | — | not enough money (a failed payment) |

**How a payment is confirmed:** `POST /api/payments` answers `paymentUrl`, the signed VNPay page with the server's own amount. VNPay sends the browser back to `VNP_RETURN_URL` with its `vnp_*` parameters; the client passes them to `POST /api/payments/vnpay/return`, and the server checks the HMAC-SHA512 signature (`vnp_SecureHash`), the merchant code, the amount and the payment's 15 minutes before anything changes. No callback from VNPay is needed, so it works with the marking machine offline to the outside. An unsigned field such as `status=success` is never read. The same result twice is applied once. A successful result after expiry changes no booking and records the amount for the Admin to refund (`receivedLateAmount`).

The 15 minutes and the dates sent to VNPay use the real clock, not `APP_NOW`: the sandbox refuses a request dated in the past (`code=15`).

**Reminders:** `npm run reminders` (`server/src/reminders.js`, R9) delivers due `pending` reminders for *Đã đặt lịch* bookings through SMTP (`nodemailer`) using `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `MAIL_FROM` in `server/.env` (the HTTP server `npm start` does not require SMTP; `npm run reminders` exits 1 if `SMTP_HOST` is missing). Each reminder runs in its own transaction with `FOR UPDATE OF r SKIP LOCKED LIMIT 1` so concurrent runs send every reminder at most once. `APP_NOW` is used for both due checks and `emailSentAt`; failed deliveries stay `failed` and are not auto-retried.

## 9. Product owner decisions

Questions posted under *GradStudio — questions for the product owners* in the course Facebook group (#WAD2431); `FRONTEND.md` section 5 holds the questions as asked. Each answer below is cited in the contract where it applies.

| Post | What it decided | Where the server applies it |
|---|---|---|
| [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798) (2026-11-22) | A failed payment keeps the booking's status, says so clearly, and the customer may try again. A cancelled booking is *Đã hủy*; only the Admin cancels, from *Chờ cọc 30%* or *Đã đặt lịch* (*Hoàn thành* cannot be), which frees its people and room; refunds happen outside the system. A second customer's deposit for a time already held is recorded, but that booking stays in *Chờ cọc 30%* with the reason. Costume stock is not checked. The Superadmin views and creates Admin accounts, with no editing or deleting. | R4, R7, R8: `applyResult` (`server/src/db/payments.js`), `cancelBooking` (`server/src/db/bookings.js`); `server/src/routes/admin.js` |
| [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622) (2026-11-27) | After a declined proposal the conversation stays *Đang tư vấn* and the Admin may propose again, with no limit. Only Gói Tốt nghiệp Premium has the brief's numbers (120 minutes, 30 edited photos, 1.800.000đ). The 70% follows the jobs, not the clock: it is paid once the shoot job is *Hoàn thành* and a photo choice is saved. A cancelled booking's conversation stays *Đã chốt lịch*. | R2, R6, R7: `server/src/routes/conversations.js`, the seed's packages, `checkRemainder` (`server/src/db/payments.js`), `cancelBooking` |
| [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28854602184238579) (2026-11-27) | Class yearbook (350.000đ/người): the customer gives the head count in the request, the Admin confirms it (1 to 200) when creating the booking, and the server computes the total; the count is locked once the deposit is paid. | R3: `pricingOf`, `updateBooking` (`server/src/db/bookings.js`) |
| [part I](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858446627187468) (2026-11-28) | A booking whose deposit was paid while its time was taken meanwhile may be moved by the Admin to a free time, which makes it *Đã đặt lịch*. | R4, R7: `updateBooking`, `syncHeldBooking` |
| [part II](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108) (2026-11-28) | Every slot of a proposal, a booking and a reschedule sits inside the Superadmin's opening hours for its day; a deposit re-checks people and rooms only. A message or booking request sent without choosing a conversation goes to the customer's conversation that has no booking and is not *Hoàn thành*; with none, a request opens a new one. The Admin may propose another time after the customer agreed; the agreement then no longer counts. Package and unit price are fixed when the booking is created; a reschedule is refused once the shoot has started. | R1, R2, R7: `checkSchedule` (`server/src/db/schedule.js`), `server/src/routes/conversations.js`, `updateBooking` |
| [parts III–IV](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858454523853345) (2026-11-28) | A job moves freely between *Chưa bắt đầu*, *Đang làm* and *Hoàn thành*, within its locks. The Admin assigns staff per job; *Đã đặt lịch* creates the make-up (if any), shoot and edit jobs. The file link needs the 70% paid and the edit job *Hoàn thành*. A reminder may end `failed`; a reschedule updates a `pending` reminder. | R4, R6, R7, R9: `holdSlot`, `setBookingFileLink`, `syncHeldBooking` (`server/src/db/bookings.js`), `server/src/db/jobs.js` |
| [time-limit reply](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28865135763185221&reply_comment_id=28865342853164512) (2026-11-28) | A payment has 15 minutes, the same limit as sent to the gateway; one pending payment of a kind at a time; a change or a cancellation waits while one is pending. | R3, R7, R8: `startPayment` (`server/src/db/payments.js`), `updateBooking`, `cancelBooking` |
| [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28887378394294291&reply_comment_id=28887730134259117) (2026-11-29, to another team) | A booking with no make-up gets only the shoot and edit jobs, and its reminder counts from its earliest step. The customer's appointment need not repeat why the wished time clashed. | R4, R9: `holdSlot`, the reminder's `dueAt` |
| [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28889064580792339&reply_comment_id=28891001313931999) (2026-11-29) | Every package may record Makeup and Thuê trang phục at no price; costumes are recorded without a stock check. A cancelled booking gets no reminder, a rescheduled one is recomputed, and the reminder's text (booking, date, times, staff, room) may be the e-mail's. | R3, R9: `pricingOf`; `server/src/db/reminders.js`, `server/src/reminders.js` |
| [round 2](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28912925911739539&reply_comment_id=28932811376417659) (2026-12-10) | Answer 2: a result that arrives after the 15 minutes changes no booking (`409`), and money taken is recorded for a refund (`receivedLateAmount`). Answer 3: a booking request that changes the time voids the proposal in force. | R2, R8: `applyResult`, `changesTime` (`server/src/routes/conversations.js`) |
| [round 1, answer 3](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28996119823420147&reply_comment_id=28996873053344824) | A late result is judged by when the server receives the verified result. | R8: `applyResult` |
| [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=29072477725784356&reply_comment_id=29073701312328664) (2026-12-17) | Make-up and shoot jobs are locked while an unexpired 70% payment is pending; once it expires, they can change again. | R6: `PATCH /api/jobs/:id` (`server/src/db/jobs.js`) |

Where the posts say nothing, the team decided, and the contract marks it as the team's: the reminder rules of `npm run reminders` (R9 row above), the opening hours shown to customers and costumes counted per size (`FRONTEND.md` section 5), `APP_NOW` as "now" except for the payment's 15 minutes (section 8).

## 10. Not done

Built: the foundation (schema, seed, error shape, S2), `01-auth.md` (sign-in, sign-up, the signed-in user), `02-catalogue.md` (services, extras, photos, reviews, opening hours), `03-conversations.md` (conversations, messages, proposed times and the customer’s answer), `04-schedule.md` (staff, rooms, day schedule, clash check, R1, S1, S4), `05-bookings.md` (all six routes across Waves 0–5: read, create, pricing/people/extras, reschedule, cancel, file-link, R2, R3, R7, Q4, S1, S4), `06-payments.md` (payments through VNPay, R4, R8), `07-reminders.md` (reminders list + SMTP CLI `npm run reminders`, R9, S1, S4), `09-gallery.md` (gallery, photo choice, *Nhận ảnh*, R5, R6, S1, S4), `08-jobs.md` (staff jobs list/status updates with 5 locks incl. active pending 70% payment lock `R6-08-01`/`R6-08-02` + `CONC-08-02`/`CONC-08-03`, preview photo uploads and binary serving, S5, S1, S4, `CONC-08-01`), and `10-admin.md` (Admin accounts, settings with `outsideHours`, S1, S3, S4, `CONC-10-01`..`04`). Every endpoint of the contract is built. Known gaps:

- A signed VNPay result cannot be written as a fixed request, so the checks of R4 and R8 show the refusals and describe the sandbox steps; the signed cases are proved by the tests, which sign with a test secret.
- The seed's customer Khoa (GS-1023, the one reminder due at `APP_NOW`) has no password, so the R9 check reads his reminder as the Admin and shows the customer's view with customer2's list.

- `GET /api/bookings` (Wave 1) calls `bookingOut` per row, which issues 2 extra queries per booking (`extras` lookup and paid-deposit lookup in `payments`); fine for the small studio dataset, noted for batching if list size grows.
- When rescheduling a *Đã đặt lịch* booking whose `makeup` job is already *Đang làm* while `shoot` is still *Chưa bắt đầu*, `syncHeldBooking` preserves existing job statuses (`ON CONFLICT … DO UPDATE` does not reset `status` to *Chưa bắt đầu*); `08-jobs.md` does not specify resetting job status on reschedule.
- When the test card has too little money, VNPay shows the error on its own page and does not send the browser back, so the payment stays `pending` until its 15 minutes end.
- A signed successful result refused with `409` because something changed meanwhile (the photo choice removed, the shoot no longer *Hoàn thành*, the deposit paid by another payment) does not record the money taken; only a late result does.
- A password with a NUL byte at its end signs in like the same password without it (`linh-demo\u0000` as `linh-demo`): scrypt keys its HMAC with the password, and a short key is padded with zero bytes. It needs the real password, so it opens nothing; left as it is.
- On Windows (Node 24), a test file sometimes ends with the libuv assertion `UV_HANDLE_CLOSING` under `--test-force-exit` after all its tests passed, so `npm test` exits 1 there; on Linux (`node:22-slim`, as marked) the whole suite passes.
