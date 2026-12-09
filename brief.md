# brief.md — PA#4, GradStudio back end in Express

Team: Ngô Thuận An (23120206), Nguyễn Hữu Khánh (24120340).

This file replaces the PA#3 brief, which stays in the history (tag `pa3-submitted`). Part 1 is the hand-over every PA#4 request starts from: the assistant reads it with `CLAUDE.md`, follows `docs/api/`, and works test first. Part 2 holds the prompts as given, in order, in the language they were sent; notes in English were added by the team.

## Part 1 — the hand-over

### The task

Build the Express server behind GradStudio in `server/`. It implements the contract in `docs/api/` exactly (every endpoint in `docs/api/README.md`, every example's status code and field names), keeps its data in PostgreSQL, signs users in with JWT, takes the preview upload, and enforces the rules R1–R9 and closes the flaws S1–S5 below on the server, so that a request sent around the front end gets the same answer as a click inside it. The PA#3 front end in `client/` then runs on this server instead of the mock, with `client/dist/` rebuilt.

### Facts

- One story, as in PA#3: Linh, Saturday 24/10/2026; make-up artist Mai is busy 08:00–12:00, so make-up at 09:00 clashes; make-up 13:00–14:00 with Mai, shoot 14:00–16:00 with Tuấn in Phòng B are free; Admin Thảo; GS-1024, Gói Tốt nghiệp Premium (2 hours, 30 photos), 1.800.000đ, deposit 540.000đ (30%), remainder 1.260.000đ (70%).
- Demo accounts, seeded: `linh`, `customer2` (another customer, with a booking and a conversation of their own), `thao` (admin), `mai`, `tuan`, `staff3` (staff, not on GS-1024), `superadmin`. E-mail `<name>@gradstudio.test`, password `<name>-demo`.
- The brief's dates are in the past when the course marks: the server reads "now" from `APP_NOW` (`.env.example`: `APP_NOW=2026-10-23T14:00:00+07:00`), never from the clock, whenever it compares a date with today.
- Where the brief is silent, the product owners decide (`FRONTEND.md` section 5, links to each post). Do not invent a price, a time or a policy.

### The rules the server enforces

Each holds for a request sent straight to the API. Hiding a button is not enforcing a rule.

| Id | What must hold |
|---|---|
| R1 | Clash check by person and room: on 24/10/2026 make-up with Mai at 09:00 clashes, naming Mai and 08:00–12:00 and offering a free time; make-up 13:00–14:00 with Mai and the shoot 14:00–16:00 with Tuấn in Phòng B are free. A booking in *Đã đặt lịch* blocks its people and room; one in *Chờ cọc 30%* does not |
| R2 | A booking only from a conversation whose time the customer agreed (`409` before); created linked to it, in *Chờ cọc 30%* |
| R3 | The price comes from the package; the deposit (30%) and the remainder (70%) are computed by the server; another amount in a request is refused or ignored |
| R4 | A successful deposit re-checks the people and the room: still free → *Đã đặt lịch*, staff assigned, a reminder set before the earliest milestone as far ahead as the Superadmin's setting (24 hours unless changed); taken → stays *Chờ cọc 30%* and says why. A failed payment changes nothing |
| R5 | Only the booking's customer chooses, only from that booking's previews, never more than the package allows (30) |
| R6 | The 70% only after the shoot and the photo choice; *Nhận ảnh* only when all is paid and the file link is there, and it makes the booking *Hoàn thành*; any other jump between statuses `409` |
| R7 | An Admin moving a booking gets the R1 check at the new time, a clash refused with its reason; a cancelled booking frees its people and room |
| R8 | Deposit and remainder through the VNPay sandbox; the booking moves only when the server has confirmed the payment by the signature on the result; a forged or tampered result refused; the same result twice applied once (success or `409`, never `500`); a cancelled or failed payment changes nothing |
| R9 | The R4 reminder reaches the customer's e-mail over SMTP, naming the booking, the time and the place; running the reminders again sends nothing new; a cancelled booking gets none; the reminder is listed in the customer's account |

### The flaws the server must not have

| Id | What must happen |
|---|---|
| S1 | Every query takes request data as parameters (`$1, $2` of `pg`), never in a template string or joined with `+`; a sort or filter field name is checked against a list. `' OR '1'='1` and `'; DROP TABLE users; --` in the sign-in fields and every search, filter and sort parameter: sign-in fails, lists return no more than they should, nothing answers `500` |
| S2 | No secret in any commit; no fallback such as `process.env.JWT_SECRET \|\| 'secret'`; without `JWT_SECRET` the server stops with a message; `.env.example` lists every variable with a placeholder |
| S3 | No `Access-Control-Allow-Origin: *` and no echo of another origin; the Vite proxy needs no CORS; an allowed origin is read from `CORS_ORIGIN` |
| S4 | Ownership on every read and change: another customer's booking, payment, photos or conversation, another staff member's job, an Admin action by a customer, a Superadmin action by an Admin: `403` or `404` (`401` without a token), and nothing changes; lists return only what the caller may see |
| S5 | The upload: one byte over the limit and an HTML file named `photo.jpg` sent as `image/jpeg` refused (`413` or `400`, the error shape) and nothing stored, because the server checks the file's first bytes; a real JPEG named `../../index.js` stored under a name the server makes up inside `UPLOAD_DIR`; served with an image content type, never as HTML |

### Constraints

1. **Follow `docs/api/`.** Implement exactly what it says. If the server needs something different or missing, stop and say so: the team changes the contract first, with a dated line in its `## Changes`, then the test, then the code.
2. **Tests first, per rule.** The test for a rule or flaw is written, run, seen to fail for the right reason (not only a `404` from a missing endpoint: the same test also sends a request that must succeed), and committed alone; then the code that makes it pass, in a later commit. Each test is named with its id first (`R3 deposit amount comes from the package`) and sends real HTTP requests to the app.
3. **Never change a test, the contract or the seed to make something pass. Stop and say so.** Every test file is run as it was first committed against the final code: no assertion changed, removed or skipped, no `.skip`, `.only` or `todo`. A new case is added as a new test.
4. **Do not edit `docs/api/`, `mock/`, `server/test/` or the seed** unless the request says so.
5. **Stack and libraries**: Node 22, Express, PostgreSQL 17 through `pg` (no ORM), passwords with Node's `crypto.scrypt`, `node:test` with the built-in `fetch` for tests. Added when their part starts, after the team agrees: `jsonwebtoken` (sign-in), `multer` (upload), `nodemailer` (reminders). **No package with an install script** (the course installs with `npm ci --ignore-scripts`; no native `bcrypt`, `sharp`, `better-sqlite3`, no ORM that downloads an engine). **No other dependency without asking.**
6. **Configuration** only from `server/.env` (never committed), listed with placeholders in `server/.env.example`: `PORT`, `DATABASE_URL`, `JWT_SECRET`, `APP_NOW`, `CORS_ORIGIN`, `UPLOAD_DIR`; later `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` and the VNPay variables. The database is reached only through `DATABASE_URL`.
7. **Structure**: `server/src/` split into modules (`routes/` per resource, `middleware/`, `db/` for data access, the schema and the seed); one error handler for the whole app, the one error shape of `docs/api/README.md`, no stack trace in any answer; every body, path and query value checked before use, a bad one `400` with a message per field; broken JSON `400`, a missing id `404`, an unknown field refused or ignored, never stored.
8. **The seed**: `npm run seed` creates the tables and loads the story on an empty database and again on a seeded one, giving the same state each time.

### How done is checked

- From a clean copy of `server/`: `npm ci --ignore-scripts`, `.env.example` copied to `.env` with `DATABASE_URL` and a long random `JWT_SECRET`; `npm test` passes offline on an empty database within 5 minutes; `npm run seed && npm start` answers within 30 s.
- Every example in `docs/api/` sent to a freshly seeded server gives its status code and field names (`node tools/contract-check.mjs --base http://localhost:3001`).
- Every check in `BACKEND.md` (*Rules and checks*, R1–R9 and S1–S5) gives the answer it shows.
- `client/dist/` on the server: steps G1–G11 walked with the demo accounts, paying through the VNPay sandbox; what the walk created is still there after a restart; a `401` takes the user to sign-in with a message.
- After each request to the assistant: `git diff -- server/test docs/api mock` shows only what was asked.

## Part 2 — prompts as given

### 2026-12-02 (An) — starting PA#4

> mình đã nộp bài, có thể làm tiếp đồ án sang PA4 được không

### 2026-12-09 (An) — the test plan, the split with Khánh, the workflow

> bạn kiểm tra repo lab
> lên kế hoạch cho việc viết test và chia việc cho mình và Khánh, vì test phải hoàn thành trước khi viết bất kì thứ gì và không được sửa sau khi commit dúng không, vì khi chấm sẽ so code cuối cùng với test đầu tiên, có thể thêm test như thế nào cho đúng quy trình
> quy trình làm việc nên làm thế nào

> Vì sao dùng postgresql mà không phải docker hay hai cái giống nhau, có cái nào cần dùng nestjs không vì được gợi ý dùng trong backend

### 2026-12-09 (An) — the foundation, then a pull request to split the work with Khánh

> máy mình có docker rồi, có cả bản desktop, bạn xây phần móng trước đi rồi chuẩn bị mở pr để chia việc cho Khánh

While the foundation was built:

> giao việc qua pr nhớ giữ đúng cách viết pr của các pr cũ

### 2026-12-09 (Khánh) — test-first suite for Khánh's PA#4 backend scope

> Hãy thực hiện task **viết test-first cho phần backend PA#4 của Khánh** trên repository `gradstudio-pa2` (nhánh mới tách từ `main` sau PR #45 `f8422b9`).
>
> ### 1. Tài liệu BẮT BUỘC phải đọc và tuân thủ trước khi làm
> Đọc kỹ các file sau trước khi viết bất kỳ dòng test nào:
> - `CLAUDE.md` và `AGENTS.md`: quy tắc nhóm, How we work #6 (test-first), NEVER 1–21 (tuyệt đối không `Co-Authored-By` / `Generated with`, không sửa test/seed/contract để pass, không dùng SQL nối
> chuỗi, không thêm dependency có install script).
> - `brief.md`: Part 1 (hand-over PA#4, bảng R1–R9, S1–S5, Constraints) và Part 2 (cách ghi lại prompt).
> - `BACKEND.md`: môi trường chạy PostgreSQL 17, 7 tài khoản demo, data model 19 bảng, bảng phân công *Rules and checks*.
> - `FRONTEND.md` (đặc biệt Mục 5 — Product owner decisions): các nghiệp vụ bắt buộc như hủy/dời lịch, nhắc lịch, hết hạn thanh toán 15 phút, khóa `edit` job, khung giờ `[from, to)`, v.v.
> - `docs/api/README.md` và **5 file contract của Khánh**:
>   - `docs/api/04-schedule.md`
>   - `docs/api/05-bookings.md`
>   - `docs/api/06-payments.md`
>   - `docs/api/07-reminders.md`
>   - `docs/api/08-jobs.md`
> - `mock/data/README.md`, `server/src/db/schema.sql`, `server/src/errors.js`, `server/test/helpers.js`, `server/test/foundation.test.js`, `server/test/s2-secrets.test.js`.
>
> ### 2. Phạm vi task viết test của Khánh
> Chỉ viết test trong `server/test/` cho phần việc được chia ở PR #45 (chưa viết code cài đặt ở `server/src/` trong các commit test):
> - **Endpoints**: `04-schedule`, `05-bookings`, `06-payments` (luồng/nghiệp vụ payment & R4; phần chữ ký VNPay sandbox R8 là của An), `07-reminders`, `08-jobs`.
> - **Rules**: **R1, R2, R3, R4, R7, R9**.
> - **Security flaws**: **S5** (upload preview ở `08-jobs`) và **S4** (kiểm tra quyền sở hữu & role trên toàn bộ endpoint thuộc `04`–`08`).
>
> ### 3. Yêu cầu chi tiết cho từng nhóm test (bắt buộc đúng tên & quy ước)
> Mọi test dùng `node:test`, `node:assert/strict` và chỉ dùng các helper cố định trong `server/test/helpers.js` (`startServer`, `api`, `login`, `assertError`, `DEMO`). Không sửa `helpers.js`,
> `seed.js`, `docs/api/` hay `mock/` (nếu phát hiện contract thiếu hoặc mâu thuẫn thì **dừng lại và báo**, không tự sửa).
>
> 1. **Đặt tên test bắt đầu bằng mã rule/flaw**: ví dụ `'R1 ...'`, `'R2 ...'`, `'R3 ...'`, `'R4 ...'`, `'R7 ...'`, `'R9 ...'`, `'S4 ...'`, `'S5 ...'`.
> 2. **Mỗi test phải gửi HTTP request thật qua `api(...)` và phải có cả trường hợp thành công (must-succeed) lẫn trường hợp bị từ chối** trong cùng test (để test không thể pass giả khi endpoint chưa
> tồn tại và trả `404`).
> 3. **Các nội dung tối thiểu phải phủ**:
>    - **R1 (`04-schedule`)**: ngày 24/10/2026 make-up với `u-mai` lúc `09:00` (`08:00–09:00` / `09:00–10:00`) bị trùng `GS-1023`, trả `available: false`, nêu tên `Mai` và khoảng `08:00–12:00` +
>    `freeTime`; khung `13:00–14:00` với `u-mai` và chụp `14:00–16:00` với `u-tuan` ở `r-b` thì `available: true`; booking ở `Chờ cọc 30%` không chặn lịch, chỉ `Đã đặt lịch` mới chặn; kiểm tra ngoài
>    giờ mở cửa trả conflict `kind: "hours"`; khung nối tiếp `[from, to)` như `13:00–14:00` rồi `14:00–16:00` không trùng.
>    - **R2 (`05-bookings`)**: tạo booking từ hội thoại chưa đồng ý (`c-uyen`) bị từ chối `409`; từ hội thoại đã có booking (`c-customer2`) bị `409`; từ hội thoại đã đồng ý (`Đã chốt lịch`, chưa có
>    booking) thành công `201`, liên kết `conversationId` và ở trạng thái `Chờ cọc 30%`.
>    - **R3 (`05-bookings`, `06-payments`)**: giá, cọc 30% (`540000`), còn lại 70% (`1260000`) cho `tot-nghiep-premium` (và `people * 350000` cho `ky-yeu-lop`) do server tính từ gói; các giá trị
>    giá/số tiền gửi sai hoặc giả mạo từ client bị từ chối hoặc bỏ qua; extras không cộng thêm tiền; khóa sửa `people` sau khi đã trả cọc (`409`).
>    - **R4 (`06-payments`, `07-reminders`)**: cọc 30% thất bại (`fail`) giữ nguyên `Chờ cọc 30%`, không giữ slot, cho thử lại; cọc thành công kiểm tra lại người & phòng -> nếu trống chuyển `Đã đặt
>    lịch`, giữ slot, tự tạo `jobs` (`makeup`, `shoot`, `edit`) và tạo `reminder` trước mốc sớm nhất đúng `reminderHoursBefore` (24h nếu chưa đổi); nếu slot đã bị đặt trước đó thì thanh toán vẫn
>    `succeeded`/`paid` nhưng booking giữ `Chờ cọc 30%` và nêu lý do; kiểm tra luật hết hạn 15 phút (`APP_NOW`).
>    - **R7 (`05-bookings`)**: Admin dời lịch `PATCH /api/bookings/:id` chạy lại kiểm tra R1 tại giờ mới (trùng -> `409` kèm lý do, trống -> cập nhật booking, jobs, reminder; bỏ qua chính booking
>    đang sửa; khóa dời lịch khi `shoot` đang làm/hoàn thành); hủy booking `POST /api/bookings/:id/cancel` chuyển `Đã hủy`, giải phóng người & phòng, xóa reminder (không hủy được `Hoàn thành` ->
>    `409`).
>    - **R9 (`07-reminders` + cơ chế gửi mail SMTP)**: reminder sau R4 có trong `GET /api/reminders` của customer đúng nội dung (mã booking, ngày, giờ, nhân sự, phòng); chạy cơ chế gửi reminder 2 lần
>    không gửi trùng; booking đã hủy không gửi reminder; kiểm tra qua SMTP giả lập / cấu hình offline trong test (không gọi ra internet).
>    - **S4 (ownership & role trên `04`–`08`)**:
>      - Không token -> `401`; sai role -> `403`.
>      - `customer2` không đọc/thanh toán/xem reminder/xem preview của `linh` (`403` hoặc `404` theo contract).
>      - `staff3` không sửa job của `GS-1024` và không upload/đọc preview của `GS-1024` (`403`); `GET /api/jobs` chỉ trả job của chính nhân viên đó.
>      - `linh` (customer) không gọi được endpoint của admin (`POST /api/schedule/check`, `POST/PATCH /api/bookings`, `cancel`, `file-link` -> `403`).
>      - Tất cả đều phải kèm request hợp lệ từ đúng chủ/role để chứng minh endpoint tồn tại.
>    - **S5 (`08-jobs` upload `POST /api/bookings/:id/previews` & `GET /api/previews/:id`)**:
>      - File vượt quá 20 MB (vượt 1 byte) bị từ chối `413` (đúng error shape) và không lưu file.
>      - File HTML giả mạo tên `photo.jpg` và `Content-Type: image/jpeg` bị từ chối `400` (kiểm tra magic bytes) và không lưu file.
>      - File ảnh hợp lệ đặt tên `../../index.js` được chấp nhận `201`, lưu trong `UPLOAD_DIR` dưới tên do server tự sinh (không path traversal), và `GET /api/previews/:id` trả đúng `Content-Type`
>      ảnh (không bao giờ trả `text/html`).
>    - **Validation & Error shape chung**: mọi body/query/path sai (thiếu trường, sai kiểu, sai ngày/giờ, ID không tồn tại) trả `400`/`404` đúng 1 error shape `{ error: { code, message, fields? } }`,
>    không lộ stack trace.
>
> ### 4. Quy tắc chạy, kiểm tra và chia commit
> - **Chạy kiểm tra**:
>   - Ở `server/`: `npm test` (chạy offline với `--test-concurrency=1` trên DB Postgres 17 trong `DATABASE_URL`). Ở thời điểm hiện tại trước khi có code route (và `01-auth`), chạy test phải **thất
>   bại (đỏ) đúng lý do** (thiếu endpoint / `404`), **không được sửa hoặc làm yếu test**.
>   - Ở root repo: `npm run format:check` và `npm run lint` phải pass (0 warnings).
> - **Quy tắc commit**:
>   - Chia commit rõ ràng theo từng rule/nhóm (ví dụ mỗi rule hoặc cặp rule liên quan 1 commit chỉ chứa file test).
>   - Sau khi commit file test, **tuyệt đối không sửa lại assertion cũ** về sau (nếu cần bổ sung chỉ thêm `test(...)` mới). Luôn kiểm tra `git diff -- server/test docs/api mock`.
>   - Commit đứng tên Khánh (`git config user.name` / `user.email`), không có `Co-Authored-By` hay `Generated with`.
>
> ### 5. BẮT BUỘC CẬP NHẬT 2 FILE SAU MỖI BƯỚC: `AI-LOG.md` và `brief.md`
> Sau khi hoàn thành mỗi bước / trước khi kết thúc, bắt buộc phải cập nhật đầy đủ 2 file sau:
> 1. **`AI-LOG.md`** (thêm entry mới ở cuối dưới mục `## PA#4`, **không sửa các entry cũ**):
>    - Ghi rõ: ngày, tiêu đề bước, `Commit` (hash hoặc mô tả commit trên nhánh hiện tại), `Tool`, `Asked for`, `Kept`, `Changed` (ghi rõ **output chạy test đỏ** với từng file/test và bất kỳ lỗi nào
>    check phát hiện), `Rejected`, `By hand`.
> 2. **`brief.md`** (thêm vào cuối `## Part 2 — prompts as given`, **không sửa Part 1 hay các entry cũ**):
>    - Đặt heading đúng định dạng không đánh số: `### YYYY-MM-DD (Khánh) — <tiêu đề ngắn>`
>    - Dán nguyên văn prompt này (theo đúng ngôn ngữ đã gửi) vào dưới heading đó.

### 2026-12-09 (Khánh) — create PR #46 and inspect failing CI checks

> Tạo pull request những gì vừa làm và request review tới An

> Đang có 2 process CI fail

### 2026-12-09 (Khánh) — address lead review on PR #46

> Đã có review từ lead trong pull request, hãy pull về và phân tích sau đó fix theo hướng chỉ dẫn của comment
