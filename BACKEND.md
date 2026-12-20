# BACKEND — GradStudio (PA#4)

The Express server in `server/`, implementing the contract in `docs/api/` on PostgreSQL. Sections follow the PA#4 rubric. Rows marked *to do* are filled by the pull request that builds that part.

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
cp .env.example .env   # then set DATABASE_URL, a long random JWT_SECRET and the VNPay sandbox values
npm run seed           # makes the tables and loads the story; same state every time
npm start              # http://localhost:3001/api
npm test               # offline, on the database in DATABASE_URL (each test file seeds it first)
```

| Variable | What it is |
|---|---|
| `PORT` | Port the API listens on, every interface (3001; the client's Vite proxy forwards `/api` here) |
| `DATABASE_URL` | PostgreSQL connection string, the only way the server finds its database |
| `JWT_SECRET` | Signs the JWTs; the server stops with a message without it |
| `APP_NOW` | "Now" for every date comparison, so the brief's October 2026 story still works (`2026-10-23T14:00:00+07:00`) |
| `CORS_ORIGIN` | An origin allowed to call the API from a browser; empty means no CORS header at all |
| `UPLOAD_DIR` | Folder of uploaded preview photos, relative to `server/`, outside `src/`, never committed |
| `VNP_TMN_CODE` | The merchant (terminal) code of the VNPay sandbox account; the server stops without it |
| `VNP_HASH_SECRET` | Signs payment requests and checks results; no fallback, the server stops without it |
| `VNP_URL` | VNPay's sandbox payment page (`https://sandbox.vnpayment.vn/paymentv2/vpcpay.html`) |
| `VNP_RETURN_URL` | Where VNPay sends the browser back (`http://localhost:4173/thanh-toan/ket-qua`, the port of `vite preview`) |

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

Each row: where the server enforces it, the test that proves it (named with its id first, in `server/test/`), and the requests that show it. Owner in brackets until the row is filled.

| Id | Enforced in | Test | Requests that show it |
|---|---|---|---|
| R1 | `server/src/db/schedule.js` (`heldBlocksForDate`, `freeTimeFor`, `checkSchedule`, `hoursFor`), `server/src/routes/schedule.js`, `server/src/db/bookings.js` (`findClashes`): only *Đã đặt lịch* bookings block people and rooms on half-open `[from, to)` windows; `POST /api/schedule/check` enforces weekly opening hours and dated exceptions (`kind: "hours"`), supports `excludeBookingId`, and computes `freeTime` from the fixed 3-candidate list avoiding all held blocks on `date` (done by Khánh); a time proposed in the chat (`server/src/routes/conversations.js`) runs the same `checkSchedule` (done by An) | the `R1-…` tests of `server/test/r1-schedule.test.js` (`R1-01`..`R1-17`, `R1-F1`, `R1-F2`, `R1-F3a`, `R1-F3b`, `R1-Q5`), `R1 a proposal is checked against held slots and opening hours …` (`server/test/conversations.test.js`) | as `thao`, the `GET /api/schedule?date=2026-10-24` and `POST /api/schedule/check` examples of `04-schedule.md` (Mai morning clash → `available: false` + `freeTime`, afternoon suggestion → `available: true`, `excludeBookingId: "GS-1023"` → `available: true`, Sunday `17:00–19:00` → `kind: "hours"`, `freeTime: null`) |
| R2 | `server/src/db/bookings.js` (`listBookings`, `findBooking`, `createBooking` with `FOR UPDATE` on `conversations`, `booking_number` sequence, and `bookings_conversation_id_unique` index), `server/src/routes/bookings.js` (`GET /api/bookings`, `GET /api/bookings/:id`, `POST /api/bookings`): creates a booking only from an agreed (*Đã chốt lịch*) conversation with no existing booking, starts in *Chờ cọc 30%* without holding a slot or creating jobs/reminders, checks clashes on assigned staff/room and opening hours via `checkSchedule`, and serializes duplicate creation (`CONC-05-01`) (done by Khánh) | `R2-06` (`server/test/r2-bookings-read.test.js`), `R2-01`..`R2-05`, `R2-07`, `CONC-05-01` (`server/test/r2-bookings-create.test.js`), `R2-08` (`server/test/r3-bookings-pricing.test.js`) | as `thao`, `POST /api/bookings` on an agreed conversation → `201` (`Chờ cọc 30%`, `GS-1024`), repeat → `409`; `GET /api/bookings` and `GET /api/bookings/:id` examples of `05-bookings.md` |
| R3 | `server/src/db/bookings.js` (`pricingOf`, `totalOf`, `updateBooking` with `FOR UPDATE OF b` before checking active `pending` payments), `server/src/routes/bookings.js` (`PATCH /api/bookings/:id` for `people`, `sessionType`, `extras`): server always computes `pricing` from the package's unit price and `people` (extras add no price; locked/fake price fields are ignored), refuses `people` edits once deposit is `paid` or status is not *Chờ cọc 30%*, refuses `people` edits while an active `pending` payment exists (Q4, stating `HH:MM` expiry), and serializes concurrent `PATCH people` vs deposit creation (`CONC-05-05`) (done by Khánh) | `R3-01`..`R3-05`, `R3-Q4`, `CONC-05-05` (`server/test/r3-bookings-pricing.test.js`) | as `thao`, `PATCH /api/bookings/:id` with `{ "people": 25 }` on `ky-yeu-lop` → `200` with recomputed `total`/`deposit`/`remainder`; `PATCH /api/bookings/GS-1023` with `{ "people": 22 }` → `409`; `PATCH /api/bookings/GS-1021` → `409` |
| R4 | `server/src/db/payments.js` (`applySuccess`), `server/src/db/bookings.js` (`findClashes`, `holdSlot`): the signed successful deposit re-checks people and rooms under a lock for that day; free → *Đã đặt lịch*, three jobs and the reminder; taken → *Chờ cọc 30%* with the reason (done by An) | `R4 a deposit on a free slot makes Đã đặt lịch, …`, `R4 the reminder follows the Superadmin’s hours before`, `R4 a slot taken meanwhile keeps Chờ cọc 30%, …`, `R4 a slot already held refuses the deposit before VNPay, …` (`server/test/r4-deposit-vnpay.test.js`) | a sandbox deposit for a booking in *Chờ cọc 30%* (section 8), then `GET /api/payments?bookingId=…`; the result needs VNPay's signature, so it cannot be written as a fixed request |
| R5 | `server/src/routes/gallery.js` (`requireRole('customer')`), `server/src/db/gallery.js` (`saveSelection`): the booking’s row is locked, another customer’s is `404`; `previewIds` is 1 to the package’s `editedPhotos` ids of this booking’s previews, none twice; refused with `409` outside *Đã đặt lịch*, once the 70% is paid, or when the package gives no number. A wrong body is `400` before the state is looked at | the `R5 …` tests of `server/test/r5-gallery.test.js` | as `customer2`, `PUT /api/bookings/GS-1022/selection` with a photo of GS-1020 → `400`; `PUT /api/bookings/GS-1019/selection` with `{"previewIds": ["prv-gs-1019-3"]}` → `409` |
| R6 | `server/src/db/payments.js` (`startPayment`, `checkRemainder`): no 70% on a closed booking, or before the shoot job is *Hoàn thành* and a choice is saved; `server/src/db/gallery.js` (`receivePhotos`): *Nhận ảnh* needs *Đã đặt lịch*, the 70% paid and the file link, under a lock on the booking, and moves the booking and its conversation to *Hoàn thành* | the `R6 …` tests of `server/test/r6-gallery.test.js`, `R8 the 70% is the server’s amount …` (`server/test/r8-vnpay.test.js`) | as `customer2`, `POST /api/bookings/GS-1022/receive` → `409` while the 70% is unpaid |
| R7 | `server/src/db/bookings.js` (`updateBooking`, `syncHeldBooking`, `cancelBooking`, `setBookingFileLink`), `server/src/routes/bookings.js` (`PATCH /api/bookings/:id` schedule edits, `POST /api/bookings/:id/cancel`, `PUT /api/bookings/:id/file-link`): rescheduling locks the booking row (`FOR UPDATE OF b`) and affected date(s) (`pg_advisory_xact_lock(hashtext(date))` in ascending order), enforces shoot-job (*Chưa bắt đầu*) and active-pending-payment guards, re-checks clashes excluding self (`excludeBookingId`), promotes deposit-paid *Chờ cọc 30%* bookings to *Đã đặt lịch*, and syncs jobs and reminders (`pending` updated in place keeping original `hoursBefore`; `sent`/`failed` preserved with a new `pending` reminder); cancelling locks the booking, blocks active `pending` payments, moves to *Đã hủy*, removes reminders, and keeps jobs/payments/conversation (*Đã chốt lịch*); `file-link` requires *Đã đặt lịch*, 30%+70% paid, and `edit` job *Hoàn thành* (done by Khánh) | `R7-01`..`R7-06`, `CONC-05-02`, `CONC-05-03`/`03b` (`server/test/r7-bookings-reschedule.test.js`), `R7-06`..`R7-08`, `CONC-05-04`/`04b` (`server/test/r7-bookings-cancel-link.test.js`), `R7-08b` (`server/test/r7-bookings-file-link-each.test.js`) | as `thao`, the `PATCH /api/bookings/:id` reschedule/clash/shoot-lock examples, `PUT /api/bookings/:id/file-link` examples, and `POST /api/bookings/:id/cancel` examples of `05-bookings.md` |
| R8 | `server/src/routes/payments.js`, `server/src/payments/vnpay.js` (HMAC-SHA512), `server/src/db/payments.js`: a booking moves only on a result whose signature, merchant code and amount are checked; the result locks the booking and then its payment, the order cancel, reschedule and job changes take, and reads the payment again under both locks, so one result is applied once and never deadlocks with them; a late result fails only its own payment | the `R8 …` tests of `server/test/r8-vnpay.test.js`, `server/test/r8-vnpay-config.test.js` and `server/test/r8-payment-lock-order.test.js` | a result without a valid signature → `400`, nothing changes (the two examples of `06-payments.md`); a signed one through the sandbox (section 8) |
| R9 | `server/src/db/reminders.js` (`listReminders`, `bookingAccessible`, `processNextDueReminder`), `server/src/routes/reminders.js`, `server/src/reminders.js` (`npm run reminders` via `nodemailer`): reads reminders newest `dueAt` first scoped to customer/admin; CLI verifies SMTP (`transport.verify()`) before claiming, then processes each due `pending` reminder of a *Đã đặt lịch* booking in its own transaction with `FOR UPDATE OF r SKIP LOCKED LIMIT 1`, sends once over SMTP, and records `sent` or `failed`. **Team decisions:** `npm run reminders` uses `APP_NOW` for both due comparison (`due_at <= now`) and `emailSentAt`; only a `5xx` SMTP refusal marks `failed` (not auto-retried on later runs), while connection/auth errors roll back to keep `pending` and exit 1; if the process crashes between a successful SMTP send and `COMMIT`, the reminder stays `pending` and may be sent once more on the next run (done by Khánh) | `R9-01`..`R9-08`, `CONC-07-01` (`server/test/r9-reminders.test.js`), `R9-09` (`server/test/r9-reminders-smtp-down.test.js`), `R9-10` (`server/test/r9-reminders-smtp-temp-error.test.js`) | `GET /api/reminders`, `GET /api/reminders?bookingId=GS-1022` (`07-reminders.md`); `APP_NOW=2026-10-23T14:00:00+07:00 npm run reminders` against an SMTP server |
| S1 | sign-in (`server/src/db/users.js`), schedule (`server/src/routes/schedule.js`, `server/src/db/schedule.js`: allowlisted `specialty`, parameterized `$1, $2` queries, real-date/time/container/repeated-query and `excludeBookingId` checks), bookings (`server/src/routes/bookings.js`, `server/src/db/bookings.js`: allowlisted `status`, strict type/boundary/URL checks on `POST`/`PATCH`/`cancel`/`file-link`, parameterized SQL), reminders (`server/src/routes/reminders.js`, `server/src/db/reminders.js`: parameterized `$1, $2` queries; non-string/empty `bookingId` returns `404`), jobs & previews (`server/src/routes/jobs.js`, `server/src/db/jobs.js`, `server/src/db/previews.js`: allowlisted `status`, repeated `bookingId` returns `200 []` without hitting SQL, parameterized `$1, $2` queries), and payments (`server/src/db/payments.js`, `db/bookings.js`) and conversations (`server/src/db/conversations.js`: `status` checked against the four names) and the gallery (`server/src/routes/gallery.js`, `server/src/db/gallery.js`: `previewIds` must be a list of this booking’s preview ids; a booking id with a NUL byte is `404`) and the catalogue (`server/src/routes/catalogue.js`: `serviceId` of `GET /api/photos` must be a known service; `server/src/db/catalogue.js`): parameters only; the remaining routes' search, filter and sort parameters *to do (An)* | `S1 SQL injection in the sign-in fields fails and nothing answers 500` (`server/test/auth.test.js`), the `S1-…` tests of `server/test/s1-schedule.test.js` (`S1-01`..`S1-06`, `S1-Q3`), `S1-01` (`server/test/s1-bookings-read.test.js`), `S1-02` (`server/test/s1-bookings-create.test.js`), `S1-03` (`server/test/s1-bookings-patch.test.js`), `S1-04` (`server/test/s1-bookings-reschedule.test.js`), `S1-05` (`server/test/s1-bookings-cancel-link.test.js`), `S1-01`..`S1-02` (`server/test/s1-reminders.test.js`), `S1-01a`/`S1-01b` (`server/test/s1-jobs.test.js`), `S1-02` (`server/test/s1-previews.test.js`), the three `S1 …` tests of `server/test/s1-payments.test.js`, the two of `server/test/s1-conversations.test.js`, the two `S1 …` tests of `server/test/s1-catalogue.test.js`, the two `S1 …` tests of `server/test/s1-gallery.test.js` | `POST /api/auth/login` with `{"email": "' OR '1'='1", "password": "' OR '1'='1"}` → `400`; `GET /api/staff?specialty=editor` or SQL payload → `400`; `GET /api/bookings?status=Moi` → `400`; `PATCH /api/bookings/:id` with `{}` or `[]` → `400` (`fields: {}`); `PUT /api/bookings/:id/file-link` with `ftp://…` → `400`; `GET /api/reminders?bookingId=' OR 1=1 --` → `404`; `GET /api/jobs?status=Xong` → `400`; `GET /api/jobs?bookingId=a&bookingId=b` → `200 []`; `GET /api/previews/prv-1' OR '1'='1` → `404`; `GET /api/photos?serviceId=' OR 1=1 --` → `400`; `PUT /api/bookings/GS-1022/selection` with `{"previewIds": "x"}` → `400` |
| S2 | `server/src/config.js` (no fallback; `loadConfig` throws), `server/src/server.js` (stops with the message, for `JWT_SECRET`, `VNP_HASH_SECRET`, `VNP_TMN_CODE`) | `S2 without JWT_SECRET …`, `S2 no secret value or fallback in server/src` (`server/test/s2-secrets.test.js`), `S2 without VNP_HASH_SECRET …` (`server/test/s2-vnpay-secret.test.js`) | the history search and the start without the secret, below |
| S3 | *to do (An)* | | |
| S4 | schedule (`server/src/routes/schedule.js`: `requireRole('admin')` on all four routes), bookings (`server/src/routes/bookings.js`: `requireRole('customer', 'admin')` on reads with customer scoping and `404` on other customers' bookings; `requireRole('admin')` on `POST`, `PATCH`, `POST /:id/cancel`, and `PUT /:id/file-link`), reminders (`server/src/routes/reminders.js`: `requireRole('customer', 'admin')` and customer scoping), jobs & previews (`server/src/routes/jobs.js`, `server/src/db/jobs.js`: `GET /api/jobs` scopes staff to own jobs; `PATCH /api/jobs/:id` checks `job.staff_id === req.user.id` before body validation; `POST /api/bookings/:id/previews` and `GET /api/previews/:id` reuse `isStaffAssignedToBooking` for staff and return `404` for other customers' previews), and payments (`server/src/routes/payments.js` and `db/payments.js` check the owner on every read and change) and conversations (`server/src/routes/conversations.js`: a role per route, another customer’s conversation is `404`), and the gallery (`server/src/routes/gallery.js`: a role per route, another customer’s booking is `404`, a staff member without a job on it `403`); the remaining routes *to do (An)* | `S4-01`..`S4-04` (`server/test/s4-schedule.test.js`), `S4-01`/`S4-02`/`S4-04` (`server/test/s4-bookings-read.test.js`), `S4-01`..`S4-03` (`server/test/s4-bookings-create.test.js`, `server/test/s4-bookings-patch.test.js`), `S4-05`..`S4-06` (`server/test/s4-bookings-cancel-link.test.js`), `S4-01`..`S4-03` (`server/test/s4-reminders.test.js`), `S4-01`..`S4-02` (`server/test/s4-jobs.test.js`), `S4-03`..`S4-04` (`server/test/s4-previews.test.js`), `S4 only the booking’s customer can start, read or apply its payment` (`server/test/r8-vnpay.test.js`), the four `S4 …` tests of `server/test/s4-conversations.test.js`, the three `S4 …` tests of `server/test/s4-gallery.test.js` | without a token on `/api/bookings`, `/api/bookings/:id/cancel`, `/api/bookings/:id/file-link`, `/api/reminders`, `/api/jobs`, or `/api/previews/:id` → `401`; as `mai`/`superadmin` on `/api/bookings` or `/api/reminders` → `403`; as `customer2`, `GET /api/bookings/GS-1023` → `404`; as `linh`, `POST /api/bookings`, `PATCH /api/bookings/:id`, `POST /:id/cancel`, or `PUT /:id/file-link` → `403`, `GET /api/reminders?bookingId=GS-1022` → `404`, `GET /api/previews/prv-gs-1020-1` → `404`; as `tuan`, `PATCH /api/jobs/job-gs-1022-makeup` or `POST /api/bookings/GS-1023/previews` → `403`; as `staff3`, `GET /api/previews/prv-gs-1020-1` → `403`; as `linh`, `POST /api/payments` for `GS-1022` → `404`; as `linh`, `GET /api/conversations/c-anh` → `404`; as `mai`, `GET /api/conversations` → `403`; as `linh`, `GET /api/bookings/GS-1022/previews` → `404`; as `staff3`, `GET /api/bookings/GS-1020/previews` → `403` |
| S5 | `server/src/routes/jobs.js` (`POST /api/bookings/:id/previews`, `GET /api/previews/:id` with `multer.memoryStorage()` limit `20971520` bytes → `413 PAYLOAD_TOO_LARGE`), `server/src/db/previews.js` (`detectImageType` checks JPEG/PNG/WebP magic bytes before writing, `createPreview` generates `<id>.<ext>` via `preview_number` sequence and stores strictly inside `config.uploadDir` outside `server/src/`, rolling back the disk file on DB error); `GET /api/previews/:id` serves exact binary bytes with the detected image `Content-Type` and `X-Content-Type-Options: nosniff` (done by Khánh) | `S5-01`..`S5-05`, `CONC-08-01` (`server/test/s5-previews.test.js`), `S5-04b` (`server/test/s5-stored-name.test.js`) | as `mai`, `POST /api/bookings/GS-1023/previews` with an HTML file named `photo.jpg` sent as `image/jpeg` → `400`, with a `20971521`-byte file → `413`, with a valid JPEG named `../../index.js` → `201` stored under `prv-N.jpg` inside `UPLOAD_DIR`, then `GET /api/previews/prv-N` → `200` with `Content-Type: image/jpeg` and `X-Content-Type-Options: nosniff` |

S2, by hand:

```sh
git log --all -p | grep -nE "JWT_SECRET=|postgres(ql)?://[^:@/ ]+:[^@ ]+@" | grep -v "change-me\|USER:PASSWORD\|<long random"
cd server && env -u JWT_SECRET node src/server.js   # prints "GradStudio server: set JWT_SECRET in server/.env …" and exits 1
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

The decisions the server relies on are those of `FRONTEND.md` section 5, with a link to each post. *Rows added as each rule is built.*

## 10. Not done

Built: the foundation (schema, seed, error shape, S2), `01-auth.md` (sign-in, sign-up, the signed-in user), `02-catalogue.md` (services, extras, photos, reviews, opening hours), `03-conversations.md` (conversations, messages, proposed times and the customer’s answer), `04-schedule.md` (staff, rooms, day schedule, clash check, R1, S1, S4), `05-bookings.md` (all six routes across Waves 0–5: read, create, pricing/people/extras, reschedule, cancel, file-link, R2, R3, R7, Q4, S1, S4), `06-payments.md` (payments through VNPay, R4, R8), `07-reminders.md` (reminders list + SMTP CLI `npm run reminders`, R9, S1, S4), `09-gallery.md` (gallery, photo choice, *Nhận ảnh*, R5, R6, S1, S4), and `08-jobs.md` (staff jobs list/status updates with 5 locks incl. active pending 70% payment lock `R6-08-01` + `CONC-08-02`/`CONC-08-03`, preview photo uploads and binary serving, S5, S1, S4, `CONC-08-01`). Everything else (`10-admin.md`, S3) is still to build, in the split of pull request #45. Known gaps:

- `GET /api/bookings` (Wave 1) calls `bookingOut` per row, which issues 2 extra queries per booking (`extras` lookup and paid-deposit lookup in `payments`); fine for the small studio dataset, noted for batching if list size grows.
- When rescheduling a *Đã đặt lịch* booking whose `makeup` job is already *Đang làm* while `shoot` is still *Chưa bắt đầu*, `syncHeldBooking` preserves existing job statuses (`ON CONFLICT … DO UPDATE` does not reset `status` to *Chưa bắt đầu*); `08-jobs.md` does not specify resetting job status on reschedule.
- When the test card has too little money, VNPay shows the error on its own page and does not send the browser back, so the payment stays `pending` until its 15 minutes end.
- A signed successful result refused with `409` because something changed meanwhile (the photo choice removed, the shoot no longer *Hoàn thành*, the deposit paid by another payment) does not record the money taken; only a late result does.
