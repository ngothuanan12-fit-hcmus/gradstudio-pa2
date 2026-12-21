# FRONTEND — GradStudio (PA#3)

The React front end of GradStudio, in `client/`, on the contract in `docs/api/`, run on the mock in `mock/server.mjs` or on the Express server in `server/` (PA#4). Sections follow the PA#3 rubric. Rows are added as each step is built; *Not done* lists what does not work yet.

## 1. Team

- Ngô Thuận An, 23120206
- Nguyễn Hữu Khánh, 24120340

## 2. How to run it

Node 22. From the repository root:

```sh
# terminal 1: the mock API on port 3001 (MOCK_MODE: normal, slow, error, empty)
node mock/server.mjs

# terminal 2: the client
cd client
npm ci
npm run dev
```

Preview the build: in `client/`, `npm run build`, then `npx vite preview` (port 4173). Both forward `/api` to port 3001, or to `VITE_API_TARGET` when it is set.

On the real server (PA#4): stop the mock, then in `server/` copy `.env.example` to `.env` and fill it in (`BACKEND.md`, section 2), `npm ci --ignore-scripts`, `npm run seed`, `npm start` (port 3001). Build the client and run `npx vite preview` as above. VNPay sends the browser back to `VNP_RETURN_URL`, `http://localhost:4173/thanh-toan/ket-qua`, so the preview stays on port 4173.

Payments on the mock: VNPay cannot be reached from it, so the *Sang VNPay* link cannot be paid. To give a payment a result, send `{"result":"success"}` or `{"result":"fail"}` to the mock's `POST /api/payments/:id/result` with the customer's token. That route is the PA#3 test gateway and exists only in the mock: it is not in the contract, and the real server changes a payment only from a VNPay return with a valid signature.

The gates, from the root after `npm ci`: `npm run format:check`, `npm run lint`, `npm test`, `npm run build`.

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

Linh is the customer of the brief's example. `customer2` has a booking and a conversation of their own; `staff3` is not assigned to GS-1024. Display names are in `docs/api/01-auth.md`.

## 4. Routes

One row per route, as the browser shows it (`BrowserRouter`). A route with an id starts with a path that opens on a fresh seed (the mock's `mock/data/` and the server's `npm run seed` hold the same ids), with the account that opens it; the route's pattern follows in brackets. A route that exists only after a step of the flow says so (`after G6`); opened earlier, it shows a message, not a blank screen.

| Path | Role | Steps | Endpoints |
|---|---|---|---|
| `/` | visitor (anyone) | G1 | `GET /api/services`, `GET /api/extras`, `GET /api/photos`, `GET /api/reviews` |
| `/dang-nhap` | anyone; a signed-in user is sent to their home | G2 | `POST /api/auth/login` |
| `/dang-ky` (a customer signs up, then is signed in) | anyone; a signed-in user is sent to their home | G2 | `POST /api/auth/register` |
| `/tu-van` | customer (protected) | G3 | `GET /api/conversations`, `GET /api/services`, `GET /api/extras`, `GET /api/opening-hours`, `POST /api/conversations` |
| `/tu-van/moi` (a new message, with the booking form) | customer (protected) | G3 | `GET /api/conversations`, `GET /api/services`, `GET /api/extras`, `GET /api/opening-hours`, `POST /api/conversations` |
| `/tu-van/c-anh` as `customer2` (route `/tu-van/:id`; also `/tu-van/c-customer2` as `customer2`; `/tu-van/c-linh` as `linh` after G3) | customer (protected) | G3, G6 | `GET /api/conversations/:id`, `POST /api/conversations/:id/messages`, `POST /api/conversations/:id/proposals/:proposalId/answer` |
| `/lich-chup` | customer (protected) | G7 | `GET /api/bookings`, `GET /api/reminders`, `GET /api/payments`, `POST /api/payments` |
| `/lich-chup/GS-1022/anh` as `customer2` (route `/lich-chup/:id/anh`; `/lich-chup/GS-1024/anh` as `linh` after G7) | customer (protected) | G9 | `GET /api/bookings/:id`, `GET /api/bookings/:id/previews`, `GET /api/previews/:id` (each photo), `PUT /api/bookings/:id/selection`, `POST /api/payments`, `POST /api/bookings/:id/receive` |
| `/thanh-toan/pay-gs-1022-deposit` as `customer2`, a deposit already paid (route `/thanh-toan/:paymentId`; `/thanh-toan/pay-1` as `linh` after G7) | customer (protected) | G7, G9 | `GET /api/payments/:id`, `GET /api/bookings/:id`, `POST /api/payments` (the page links to VNPay's `paymentUrl`) |
| `/thanh-toan/ket-qua` (where VNPay sends the browser back) | customer (protected) | G7, G9 | `POST /api/payments/vnpay/return` |
| `/thanh-toan/pay-gs-1022-deposit/ket-qua` as `customer2` (route `/thanh-toan/:paymentId/ket-qua`; `/thanh-toan/pay-1/ket-qua` as `linh` after G7) | customer (protected) | G7, G9 | `GET /api/payments/:id`, `GET /api/bookings/:id`, `POST /api/payments` |
| `/quan-ly` | admin (protected) | G4–G6 | `GET /api/conversations`, `GET /api/conversations/:id`, `GET /api/services`, `GET /api/extras`, `GET /api/staff`, `GET /api/rooms`, `GET /api/schedule`, `POST /api/schedule/check`, `GET /api/bookings`, `GET /api/bookings/:id`, `GET /api/payments`, `POST /api/conversations/:id/messages`, `POST /api/conversations/:id/proposals`, `POST /api/bookings` |
| `/quan-ly/hoi-thoai/c-anh` as `thao` (route `/quan-ly/hoi-thoai/:id`; `/quan-ly/hoi-thoai/c-linh` after G3) | admin (protected) | G4–G6 | `GET /api/conversations`, `GET /api/conversations/:id`, `GET /api/services`, `GET /api/extras`, `GET /api/staff`, `GET /api/rooms`, `GET /api/schedule`, `POST /api/schedule/check`, `GET /api/bookings`, `GET /api/bookings/:id`, `GET /api/payments`, `POST /api/conversations/:id/messages`, `POST /api/conversations/:id/proposals`, `POST /api/bookings` |
| `/quan-ly/booking` | admin (protected) | G10 | `GET /api/bookings` |
| `/quan-ly/booking/GS-1022` as `thao` (route `/quan-ly/booking/:id`; `/quan-ly/booking/GS-1024` after G6) | admin (protected) | G10 | `GET /api/bookings/:id`, `GET /api/jobs`, `GET /api/staff`, `GET /api/rooms`, `GET /api/extras`, `GET /api/payments`, `POST /api/schedule/check`, `PATCH /api/bookings/:id`, `PUT /api/bookings/:id/file-link`, `POST /api/bookings/:id/cancel` |
| `/cong-viec` | staff (protected) | G8 | `GET /api/jobs`, `PATCH /api/jobs/:id`, `GET /api/bookings/:id/previews`, `GET /api/previews/:id` (each photo), `POST /api/bookings/:id/previews` |
| `/quan-tri` (opens `/quan-tri/admin`) | Superadmin (protected) | G11 | — |
| `/quan-tri/admin` (tab *Tài khoản Admin*) | Superadmin (protected) | G11 | `GET /api/admins`, `POST /api/admins` |
| `/quan-tri/gio-nhac-lich` (tab *Giờ mở cửa & nhắc lịch*) | Superadmin (protected) | G11 | `GET /api/settings`, `PUT /api/settings` |
| any other path | anyone | not-found screen | — |

G11 follows the Minimal Soft UI design (AdminAccess, InviteAdminDialog, BusinessHours) within the contract, and leaves out what the contract or the product owners do not have: roles, editing or deleting an Admin, "Hồ sơ của tôi", a time-zone picker, several windows a day, a second reminder and a choice of channels (the product owners set the account and e-mail). Times are native 24-hour `<select>`s and the unsaved hours are kept across the two tabs, in place of the design's own listbox and its leave-the-tab guard.

Every route also reads `GET /api/clock` once, when the app starts (`client/src/clock/`): the studio's today, from `APP_NOW` on the server, which the booking form (G3), the Admin's date picker and the hours tab of G11 start from.

A protected route opened while signed out goes to `/dang-nhap` (step G2) and back after sign-in; opened with another role it is turned away with a link to that role's home. Homes: customer `/lich-chup`, admin `/quan-ly`, staff `/cong-viec`, Superadmin `/quan-tri`. Booking and payment ids sit in the path, never in the query (CLAUDE.md, NEVER 4).

## 5. Product owner decisions

Questions posted under *GradStudio — questions for the product owners* (course Facebook group, #WAD2431). The product owners answered on 2026-11-22 ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798)); what they left open stays an assumption, marked as such in the contract.

| Question | Post | Decision |
|---|---|---|
| What a customer sees when a payment fails, and whether they can try again | [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798) | The booking keeps its status (*Chờ cọc 30%*, or still waiting for the 70%); a clear message such as "Thanh toán không thành công, booking vẫn chờ cọc", with a retry button; no limit on tries. An amount already paid cannot be paid again (`409`) |
| The status name of a cancelled booking | [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798) | *Đã hủy*, seen by the Admin and the customer |
| Who may cancel or change a booking, and whether the deposit is refunded | [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798) | Only the Admin cancels, from *Chờ cọc 30%* or *Đã đặt lịch*; *Hoàn thành* cannot be cancelled (`409`). The customer asks in the chat. Cancelling frees the people and the room and sends no reminder. No refund tracking: the booking still shows what was paid, and the studio refunds outside the system. Rescheduling: the Admin changes the time with the clash check at the new time, without the customer agreeing again; the status stays, the reminder is recomputed from the new earliest milestone, the jobs follow |
| What a reminder says and where it shows in the customer's account | [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798) (in part), [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28889064580792339&reply_comment_id=28891001313931999) (2026-11-29) | A cancelled booking gets no reminder; a rescheduled one is recomputed. Where it shows comes from the brief (G7: *Lịch chụp của tôi*, with its time, channels and e-mail status). The current reminder text (booking code, date, make-up and shoot times, staff and room) is enough, requiring the earliest milestone and its time; the e-mail may use the same text (`07-reminders.md`) |
| What happens after the customer declines a proposed time | [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622) (2026-11-27) | The conversation stays *Đang tư vấn*; the Admin may propose another time in the same conversation, with no limit; *Tạo booking* stays disabled until the customer agrees. A new proposal replaces the previous one, which can no longer be answered (`409` `"Đề xuất này đã được thay bằng đề xuất mới."`; screen shows `"Đã có đề xuất mới"`) ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28854602184238579)) |
| Which conversation receives a customer's new message or booking request (`POST /api/conversations`) | [part II, answer 6](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108) (2026-11-28; replaces the 2026-11-27 reading) | Sent without choosing a conversation, a message or a booking request goes to the customer's conversation that has no booking and is not *Hoàn thành* (at most one). When there is none, a request opens a new conversation and plain text joins the newest conversation that is not *Hoàn thành*. A message inside a chosen conversation stays there; a booking request never joins a booked conversation |
| May the Admin propose another time after the customer agreed, before the booking exists? | [part II, answer 5](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108) (2026-11-28) | Yes: the agreed proposal is void, the conversation goes back to *Đang tư vấn*, and *Tạo booking* is refused until the customer agrees to the new proposal |
| Do opening hours limit a proposal, a booking and a reschedule? Buffers, past dates, minimum notice? | [part II, answer 4](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108) (2026-11-28) | Yes: every slot sits inside the Superadmin's hours for its day (weekdays Monday–Friday, weekends Saturday–Sunday); the refusal names the day's hours in words. A customer's wished time is not blocked. Slots are `[from, to)`, so 14:00 may follow 14:00 with no buffer. Past dates are allowed and there is no minimum notice. Changing the hours leaves existing bookings as they are. Sample hours (the team's): `08:00`–`18:00` both |
| The prices of the extras (make-up, costume rental); how a costume is chosen and whether its stock is checked | [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798), [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28889064580792339&reply_comment_id=28891001313931999) (2026-11-29) | Extras have no price of their own: a booking costs its package's price, computed by the server (GS-1024: 1.800.000đ, make-up included). The Admin may not change or discount a price. Extras are recorded only so the Admin can plan people and costumes. The clash check covers people and rooms only; costume stock is not checked. Every package may record Makeup and Thuê trang phục at no price; costumes are recorded only (`05-bookings.md`) |
| Class yearbook: who gives the number of people (350.000đ/người)? | [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28854602184238579) (2026-11-27) | The team chooses: the customer enters the head count in the booking request, and the Admin confirms it when creating the booking; the server checks a whole number from 1 to 200 and computes price and deposit. Changing `people` is allowed only while the booking is *Chờ cọc 30%* with `depositStatus === "unpaid"`; after the deposit it is locked in both `05-bookings.md` (`409`) and G10 |
| Numbers for packages other than Gói Tốt nghiệp Premium, "từ …đ" service prices, and class yearbook per-person total | [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622) (2026-11-27) | The brief fixes only Gói Tốt nghiệp Premium (`tot-nghiep-premium`: 120 minutes, 30 edited photos, 1.800.000đ); teams set the other packages so every service has at least one package with name, duration, edited-photo count (R5) and price, and "từ …đ" (`priceFrom`) is the service's lowest package price. Team choice (approved by An): `ky-yeu-lop` is 240 minutes, 60 edited photos, 350.000đ/người (booking total = unit price × `people`, with total and 30% deposit computed by the server, R3); `chan-dung-cv` is 60 minutes, 10 edited photos, 690.000đ |
| When the customer may pay the remaining 70% ("after the shoot") | [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622) (2026-11-27) | Determined by job status, not the clock: the customer pays the remaining 70% only when the booking's `shoot` job (`08-jobs.md`) has status *Hoàn thành* and a photo choice is saved. `09-gallery.md` exposes `Gallery.shootDone` so G9 disables *Thanh toán 70%* with a visible reason until `shootDone` is `true` and a photo choice is saved (selecting photos remains allowed beforehand), and `06-payments.md` enforces the same `shoot` job check on `POST /api/payments` and `POST /api/payments/:id/result` |
| What happens to the conversation when its booking is cancelled | [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622) (2026-11-27) | The conversation keeps status *Đã chốt lịch* (never reverts to *Đang tư vấn* or becomes *Hoàn thành*; `05-bookings.md`) |
| Concurrent second deposit when slot is taken, and deposit re-check against opening hours | [part I](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858446627187468), [part II, answer 4](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108) (2026-11-28) | Moving a deposit-paid unheld booking to a free slot via `PATCH /api/bookings/:id` transitions it to *Đã đặt lịch* (`05-bookings.md`). Deposit resource checks look at people and rooms only (`checkHours: false`), without re-checking opening hours (`06-payments.md`) |
| Locking package/price at booking creation and locking reschedules once the shoot starts | [part II](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108) (2026-11-28) | `serviceId`, `packageId`, and unit price are locked from booking creation; rescheduling (`date`, `makeup`, `shoot`) is refused with `409` once the `shoot` job is *Đang làm* or *Hoàn thành* (`05-bookings.md`, G10) |
| Staff job status transitions, locks, and cancelled bookings' jobs | [parts III–IV](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858454523853345) (2026-11-28) | Free transitions (including backwards) between *Chưa bắt đầu*, *Đang làm*, and *Hoàn thành* subject to three locks: booking *Đã hủy*, `makeup`/`shoot` locked after 70% paid, and `edit` locked before 70% paid or after `fileLink` is set; cancelled bookings keep their jobs visible and locked (`08-jobs.md`, G8) |
| Reminder failed status and reminders on a reschedule | [parts III–IV](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858454523853345) (2026-11-28) | Reminders add `emailStatus: "failed"` (*Gửi lỗi*, G7); rescheduling updates a `pending` reminder in place (team reading: keeping its original `hoursBefore`) and keeps `sent`/`failed` history while adding a new `pending` reminder with current `reminderHoursBefore` (`07-reminders.md`) |
| A booking with no make-up (the package has none and the customer adds none): which jobs, and from when is the reminder counted? | [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28887378394294291&reply_comment_id=28887730134259117) (2026-11-29, to another team's question) | Only the shoot and edit jobs are created when the booking becomes *Đã đặt lịch*; no make-up staff is assigned or clash-checked; the reminder counts from the booking's earliest real milestone, here the shoot (`08-jobs.md`, `07-reminders.md`). The mock already leaves the make-up job out and counts from the shoot; creating the edit job automatically is still to do (`08-jobs.md`, see *Not done*) |
| Must the customer's appointment repeat why the wished time clashed (Linh's 09:00, Mai busy 08:00–12:00)? | [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28887378394294291&reply_comment_id=28887730134259117) (2026-11-29, to another team's question) | No. The reason is given in words at the schedule check and consultation step, with other times (G5, `04-schedule.md`); after the customer agrees, *Lịch chụp của tôi* (G7) shows the agreed make-up and shoot times, status, package, price, 30% deposit and remainder. Striking the 09:00 slot on a timeline is optional; the consultation stays in the conversation |
| Per-job staff assignment, auto-created jobs, and final file-link gating | [parts III–IV](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858454523853345) (2026-11-28) | Admin assigns staff per job (`makeupStaffId`, `shootStaffId`, `editStaffId`); moving a booking to *Đã đặt lịch* creates `makeup` (only when `makeup` is present), `shoot`, and `edit` (team choice for slot: `shoot` end + 2 hours) (`05-bookings.md`, `08-jobs.md`). Setting `fileLink` requires *Đã đặt lịch*, 70% paid, and `edit` job *Hoàn thành* (`05-bookings.md`, `09-gallery.md`) |
| 15-minute payment time limit, active-pending locks, and late success on cancelled bookings | [time-limit reply](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28865135763185221&reply_comment_id=28865342853164512) (2026-11-28), [part I](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858446627187468) (2026-11-28) | Every payment expires 15 minutes after creation (`expiresAt`). While `pending` and unexpired, duplicate `POST /api/payments`, schedule-changing `PATCH /api/bookings/:id`, and `POST /api/bookings/:id/cancel` are refused with `409` stating `HH:MM`. After expiry, `pending` payments fail automatically and late `POST /api/payments/:id/result` returns `409`. A valid `success` arriving on a *Đã hủy* booking records `succeeded` and `paid` while keeping *Đã hủy* (`05-bookings.md`, `06-payments.md`) |

Team decisions, not product-owner answers (An, 2026-12-01), each marked so in the contract:

- **The opening hours to the customer.** `GET /api/opening-hours` (`02-catalogue.md`) shows visitors the hours the Superadmin sets, so the booking form (G3) offers wished start times inside the chosen day's hours, a whole hour apart and at least 30 minutes before closing, as the Admin's proposal form does. The API still does not block a customer's wished time (the product owners' answer above).
- **Costumes counted per size in a booking request.** A request's costume carries a `quantity` per size (1 to 200), one model for all its sizes, the counts adding up to at most the number of people; fewer costumes than people is fine (`03-conversations.md`). The Admin's booking form starts from these counts and may change them; the booking holds one extra per size with its quantity (`05-bookings.md`).

Also answered in the same post: the Superadmin views and creates Admin accounts (locking is optional, no editing or deleting); a job's statuses are *Chưa bắt đầu*, *Đang làm*, *Hoàn thành*, and a job never changes its booking; a conversation becomes *Hoàn thành* by itself when its booking does (after *Nhận ảnh*); when a second customer's deposit arrives for a time already held, the amount is recorded as received, the booking stays *Chờ cọc 30%* with the reason, and the Admin refunds outside the system or cancels it; the photo choice may be changed, within the package's count, until the 70% is paid, then it is locked (`409`). That post did not say whether opening hours limit a proposed time; the product owners settled it on 2026-11-28 (row "Do opening hours limit a proposal, a booking and a reschedule?", part II, answer 4).

## 6. Libraries

| Library | Where | Why |
|---|---|---|
| React, React DOM | `client/` | The course's front-end stack |
| Vite | `client/` | Build and dev server, with the `/api` proxy |
| React Router 8 | `client/` | One route per screen (`BrowserRouter`), router links, protected routes. Needs React 19.2.7 or newer; the lock file has 19.3.1 |
| three | `client/` | The home page's 3D story only, loaded with a dynamic `import()` at 768 px and wider |
| ESLint and its React plugins | `client/` | The lint gate |
| Prettier | root | The format gate |

No CSS framework (plain CSS with the tokens in `client/src/styles/tokens.css`) and no form library (forms by hand with one shared helper).

## 7. Not done

Built on the API: G1–G11 (every screen in the main flow). Not built yet: none.

The product owners' 2026-11-28 and 2026-11-29 decisions (section 5) are built, contract first: the Admin choosing a person for each job when creating a booking, and the edit job created with the others when the booking becomes *Đã đặt lịch* (`05-bookings.md`, `08-jobs.md`); the final link only after the 70% and a finished edit job (`05-bookings.md`, `09-gallery.md`); the 15-minute payment limit (`06-payments.md`).

No live update between two browsers: each screen loads once and then shows the API's answer to its own actions (`brief.md` rule 5, one request per thing loaded); a message sent from another browser shows after a reload. The contract has no push or polling endpoint.

Known issue, left on purpose: below 1280 px on `/quan-ly/hoi-thoai/:id`, **Quay lại hội thoại** links to the same path, so React Router replaces the booking entry with a second chat entry. After using it, the first press of the browser's Back changes nothing on screen, and the second goes to the list. A clean fix steps back in history from the button (`navigate(-1)` in an `onClick`), which `CLAUDE.md` NEVER 5 does not allow (review of PR #16, 2026-11-30).
