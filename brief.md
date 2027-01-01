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

### 2026-12-09 (An) — 01-auth on the server

After Khánh merged pull request #45:

> Khánh đã merge #45, bắt đầu phần 01-auth

### 2026-12-09 (An) — whether a pull request with only red tests can be merged; the VNPay sandbox

> chưa push, bạn xem pr mới nhất trước đã, mới làm test bị bị đỏ thì merge có được không, xem rồi báo lại cho mình

> đã có sandbox
> pr đăng nhập mới có test thôi đúng không
> vậy nghĩa là Khánh vừa phải viết test vừa code luôn đúng không, mình sửa contract 06 hay để Khánh sửa luôn
> mình nên để tài khoản VNPay vào như thế nào

> viết review cho Khánh làm tiếp trước, mình cần check lại test đăng nhập của mình đã
> mình đã thêm đủ nội dung trong .env, bạn cần thì test thử xem hoạt động chưa

> Không nêu cách sửa, chỉ nêu vấn đề để Khánh tự giải quyết

### 2026-12-12 (An) — reading issue #47 (Khánh's summary of new product-owner answers)

> bạn xem thử cho mình https://github.com/ngothuanan12-fit-hcmus/gradstudio-pa2/issues/47 có xem được nội dung, trong đó là các nội dung mai mình sẽ xem xét và chốt

### 2026-12-13 (An) — checking the 01-auth tests: a test map, the limits left half-tested, the e-mail case

> mình đã bắt đầu làm PA4 ở một phiên khác, bạn có xem được không, mình làm phần đăng nhập nhưng không biết check thế nào cho dễ hiểu và dễ kiểm soát cho đủ, mình có nên làm web hay gì đó bằng check list để hiển thị trực quan so với việc đọc code không, vì nếu đọc code trực tiếp mình sẽ không hiểu

> Dựng cho 01-auth

> mình nghĩ email nên phân biệt hoa thường nhỉ, thực tế mail có phân biệt không
> chắc sửa nốt các phần cho test 01-auth đi

> mình cần thấy bước show trên terminal để xem từng bước, khi nào đến bước nào thì báo mình và xác nhận mình đang xem mới được
>
> 1. Commit thay đổi hợp đồng và các test bị lỗi (red test).
> 2. Commit yêu cầu / tài liệu mô tả công việc.
> 3. Commit mã nguồn xử lý để tất cả test chuyển sang xanh (green test).

> viết thêm cho mình một file md bản đồ test nêu ngữ cảnh contract và các test đã thực hiện để mình học các test nữa
> đồng ý giữ ý mail
> đang xem

> Đồng ý, commit

After `a0c7789`:

> Đồng ý, commit

> Chạy kiểm tra

### 2026-12-13 (An) — the sign-in screen says the session has ended after a 401

Relayed from An's other session, after An tried criterion 3 by hand (server restarted with another `JWT_SECRET`: `/lich-chup` went back to `/dang-nhap`, but the screen said only "Đăng nhập để mở Lịch chụp của tôi.", as on a first visit):

> An nhờ phiên này sửa phía client để `/dang-nhap` hiện một thông báo phiên đã hết sau khi bị đăng xuất vì 401, theo quy trình của repo (yêu cầu vào `brief.md`, AI-LOG, commit riêng). Không cần test server cho việc này.

### 2026-12-13 (An) — pull request #48; R8 (VNPay) contract and tests first

> Push và mở PR

R8, relayed from An's other session:

> An nhờ phiên này làm tiếp phần R8 (thanh toán VNPay), sau khi xong việc thông báo 401 phía client, theo đúng các bước An đã chọn.

> **Báo trước khi tới mỗi bước, chờ An xác nhận rồi mới commit.**

> An nhắc thêm cho phần R8 (và mọi phần test sau này): ở bước test phải **dừng hẳn để An kiểm tra, không commit vội**.

An's choices, when asked: both product-owner answers of issue #47 on payments (1 and 3); R4 built by An in the same work; the result confirmed by its signature; the branch from `feature/pa4-auth`. Then, on the change to the mock and the split into two pull requests:

> đồng ý cho sửa mock và chia 2 pr

Added tests, relayed: two identical results at the same moment, a success for a cancelled booking, a result for a *Hoàn thành* booking, the server stopping without `VNP_HASH_SECRET`.

After reading the test map and the red run:

> Đồng ý, commit

> Làm bước 2 đi

### 2026-12-13 (An) — the mock and the examples for VNPay

Asked how the examples after a paid 70% should reach that state (A: add a booking to the seed; B: show refusals only):

> Chọn A, thêm booking

> đồng ý commit

### 2026-12-13 (An) — pull request 2: the S1 tests, the server code for R8 and R4, issue #47's decisions

> Push và mở PR 1

> làm PR 2, bắt đầu với test S1

After the red run of the S1 tests:

> Đồng ý

Review notes on the server code, relayed from An's other session: stop at startup without `VNP_TMN_CODE` (a new test file if one is needed), record the late-money gap in the test map, try the broken versions of the server.

After the code, its tests and the broken versions:

> Đồng ý, commit

Relayed: An's two decisions on issue #47 (the 15 minutes use the real clock, Khánh rewrites the `APP_NOW` test of #46; the photo choice will be locked while a 70% payment is pending, after pull request 2).

### 2026-12-13 (An) — pull request 2: BACKEND.md and the client through VNPay

> Làm BACKEND.md trước

> Đồng ý, commit

> bắt đầu phần client đi

> làm tiếp
>
> * rang mới `/thanh-toan/ket-qua` nhận các `vnp_*`, gửi lên server rồi hiện kết quả.
> * Mock giữ `paymentUrl` giả, nên sẽ kiểm bằng cách mô phỏng VNPay chuyển về.

Relayed from An's other session, after An's real sandbox payment showed only "Không tìm thấy." on the result page: An chose that the payment's result must not depend on reading the booking; keep the sign-in on a 401; check success, cancel, reload, 360 and 1280 px, on the mock and on the real server; note it in `FRONTEND.md`; stop before the commit.

> đồng ý commit

Relayed from An's other session: keep `POST /api/payments/:id/result` in the mock and change only its comment, add a line to `FRONTEND.md` so that nobody thinks the repository accepts an unsigned `status=success`; stop before the commit.

### 2026-12-13 (Khánh) — read the repository and update the brief and log

> Hãy đọc đầy đủ codebase đặc biệt là các file rule, quy định và 2 file .md cần phải đọc kĩ và cập nhật đó là AI-LOG.md và brief.md

### 2026-12-13 (Khánh) — commit every request, including answers without code changes

> Lưu ý về quy tắc viết AI-LOG.md và brief.md và commit đó là khi tôi yêu cầu bạn và bạn thinking và trả lời kết quả (có code hay none code) đều phải commit lại dù đúng hay sai (trừ PA3, PA4, Q&A chỉ đề ở local)

### 2026-12-13 (Khánh) — read issues #47 and #50 and start with the 04-schedule R1 plan

> Nhiệm vụ bây giờ là kéo 2 Issue trên github về sau đó tổng hợp nhiệm vụ tôi phải thực hiện, quan trọng bây giờ là xử lý R1 đổi lại tên nhánh để làm task 04-schedule R1 trước.

### 2026-12-13 (Khánh) — explain the R1 test map and the expected red run

> Giải thích kĩ cho tôi bản đồ test là gì và việc phải làm thực sự trong task này là viết test hay viết API. Vì tôi có được thông tin là trong task này viết test xong, chạy terminal phải đỏ hết đúng không

### 2026-12-13 (Khánh) — write a local handoff plan for the detailed R1 test map

> Bây giờ viết cho tôi PLAN để ai agent viết đầy đủ, chi tiết cho bản đồ test rồi gửi cho lead check (file này không commit). Nhớ bổ sung rule của AI-LOG.md và brief.md đẻ lúc agent viết test vẫn tuẩn thủ đúng

### 2026-12-13 (Khánh) — have the agent prepare the R1 test map for lead review

> Bây giờ kêu ai agent thực hiện đúng theo plan là sẽ ra dược bản đồ test rồi tạo pull request hay gì để cho lead check

### 2026-12-13 (Khánh) — post the R1 test map on issue #50

> Đăng nội dung lên

### 2026-12-13 (Khánh) — summarize the open questions for the lead

> Tôi cần trình bày cho lead về các Q trong Issue ngắn gọn vừa dủ cho lead hiểu

### 2026-12-13 (Khánh) — settle and post Q1 (freeTime) on issue #50

> - Q1 — Gợi ý giờ trống: Ngoài ví dụ 24/10, freeTime lấy các khung giờ từ đâu và thử theo thứ tự nào? Gợi ý phải tránh mọi lịch đã giữ hay chỉ lịch của người/phòng đang kiểm tra? Khi bỏ qua một booking để dời lịch, có bỏ qua nó cả khi tính gợi ý không?
> - Q2 — Thứ tự nhân viên: Contract yêu cầu /api/staff trả theo thứ tự seed, nhưng DB chưa lưu thứ tự đó. Mình nên giữ thứ tự này bằng cách nào?
> - Q3 — excludeBookingId: Nếu ID sai kiểu, rỗng, null hoặc đúng dạng nhưng không tồn tại thì trường hợp nào báo 400, trường hợp nào coi như không truyền ID?
> - Q4 — Input mơ hồ: Nếu query gửi hai giá trị cho cùng một tham số thì từ chối hay chọn một giá trị? Nếu shoot hoặc makeup sai kiểu thì lỗi nên gắn vào field cha hay field con?
> - Q5 — Block và xung đột trùng nhau: Ngoài ví dụ GS-1023, nếu nhiều phần lịch của cùng một người trùng giờ hoàn toàn hoặc một phần thì API trả từng mục hay gộp lại?
>
> Các ví dụ đã ghi rõ trong contract mình giữ nguyên. Q1 là điểm cần chốt trước nhất vì nó quyết định cách viết các ca freeTime ngoài ví dụ 24/10.
>
> Đang có các case như sau trong Issue #50 cần chốt bạn đọc xong thì tôi sẽ đặt ra 1 vài câu hỏi, 1 vài casse

> Trước tiên là xử lý Q1 ở câu hỏi số 2 là phần gợi ý giả sử tôi có 1 trường hợp như sau:
> Trong khung giờ từ 14:00 - 16:00 thợ Chụp A đang xử lý
> Và trong trường hợp mình chọn chợ chụp B thì thuật toán gợi ý khi quét thì sẽ quét mọi người (câu hỏi là có tối ưu không vì B có thể chụp cùng khung giờ với A) hay chỉ kiểm tra khung giờ của 1 người luôn (cach này đôi khi có an toàn không có rủi ro gì không)

> Cần brainstorm để làm rõ hơn ý của 1 trước:
> 1/ Tôi đồng ý check trong ngày thay vì check hết trên toàn bộ khung thời gian
> 2/ Ví dụ cùng 14:00 - 16:00 thì A và B cùng chụp ở 1 phòng khác nhau có được không

> ý tôi là freeTime là chỉ check conflict trong ngày là đã đủ tối ưu rồi đúng không

> Chốt 2 ý đó luôn viết docs lên Issue cho Q1 và cập nhật AI-LOG.md và brief.md

### 2026-12-13 (Khánh) — brainstorm Q5 and post Q2–Q5 decisions on issue #50

> Tiếp theo là brainstorm Q5 vì nó có liên quan mật thiết đến Q1 nên cần check lỗi nghiệp vụ kĩ

> Chôt Q5 đó với kết hợp thêm:
> Q2 thứ tự staff    
> Thêm cột position vào bảng staff, gán theo thứ tự trong staff.json lúc seed, rồi ORDER BY position
> Q3 excludeBookingId    
> Không gửi hoặc gửi null thì không loại booking nào. Gửi số, chuỗi rỗng hoặc toàn dấu cách thì trả 400 với fields.excludeBookingId: "Mã booking không hợp lệ." (giống mock). Gửi mã đúng dạng nhưng không tồn tại thì coi như không loại, trả 200, không trả 404. Thêm dòng lỗi này vào bảng lỗi của 04, kèm ## Changes
> Q4 query lặp, sai kiểu    
> Express 5 biến query lặp thành mảng. Giá trị không phải chuỗi trả 400 với đúng field đó (date hoặc specialty), dùng câu đã có trong hợp đồng. date[]= là key lạ nên bị bỏ qua, coi như thiếu date, trả 400. Body có makeup hoặc shoot sai kiểu thì coi như object rỗng và báo lỗi từng field lá. Body gốc là [] hoặc null thì coi như {}
> Sau đó push docs lên Issu cập nhật AI-LOG.md và brief.md

### 2026-12-14 (Khánh) — pull the latest lead review comment on issue #50

> Đã có comment mới nhất, có bổ sung cập nhật trên Issue hãy pull vê

### 2026-12-14 (Khánh) — confirm the scope of pre-test commits and the red HTTP test step

> Ở task này này có rộng thêm 2 vịêc phải làm là 1. và 2. đúng không.
> Còn 3. là: 2. Viết test HTTP, chưa viết API. Test đăng nhập thật, gửi request vào backend thật và đối chiếu status lẫn dữ liệu trả về task này

### 2026-12-14 (Khánh) — write local plan and handoff prompt for the 3 pre-test and red-test tasks

> Để làm task này thì viết rõ thêm 1 file plan để làm các việc trên (nhắc thêm khi hoàn thành thì commit và cập nhật 2 file AI-LOG và brief). Sau khi viết xong plan thì cho tôi prompt luôn để agent hoàn thành 3 việc trên

### 2026-12-14 (Khánh) — execute 04-schedule contract update (Commit 1), staff.position schema/seed (Commit 2), and red HTTP tests

> Đọc `CLAUDE.md` và thực hiện đúng theo plan tại `docs/superpowers/plans/2026-12-14-04-schedule-r1-red-tests.local.md` trên nhánh hiện tại `feature/pa4-04-schedule-r1`.
>
> Yêu cầu bắt buộc:
> 1. Làm lần lượt đủ 3 việc trong plan:
>    - Việc 1 (Commit 1 riêng): Cập nhật `docs/api/04-schedule.md` (bổ sung lỗi `excludeBookingId` của Q3 và ghi rõ trong `## Changes` cho Q1 & Q3 theo duyệt của An trên Issue #50). Cập nhật `brief.md` và `AI-LOG.md` (chỉ nối thêm cuối file, không sửa entry cũ) rồi commit riêng.
>    - Việc 2 (Commit 2 riêng): Thêm cột `position` vào bảng `staff` trong `server/src/db/schema.sql` và gán thứ tự từ `staff.json` trong `server/src/db/seed.js` (Q2). Kiểm tra `npm run format:check`, `npm run lint`, và chạy bộ test cũ trên bản `git archive` cô lập để đảm bảo 44/44 vẫn xanh. Cập nhật `brief.md` và `AI-LOG.md` (ghi rõ lý do Q2 đã được An duyệt trước khi viết test) rồi commit riêng.
>    - Việc 3 (Chỉ viết test HTTP đỏ, CHƯA viết API `04-schedule`): Viết 3 file `server/test/r1-schedule.test.js`, `server/test/s1-schedule.test.js`, `server/test/s4-schedule.test.js` dùng `server/test/helpers.js` (`startServer`, `login`, `api`, `assertError`) — đăng nhập thật, gửi HTTP request thật vào backend, đối chiếu status và JSON, bao gồm đủ 6 điểm An yêu cầu điều chỉnh (tách `R1-F3a`/`R1-F3b`, thêm biến thể `09:00–10:00` cho `R1-02`, dùng `"Giáng sinh"` cho `R1-12`, khôi phục `settings` trong `try/finally` ở `R1-10/11/12/17`).
> 2. Kiểm tra `npm run format:check` và `npm run lint` cho 3 file test mới, rồi chạy trên bản `git archive` cô lập (không chạy trực tiếp trong working tree):
>    - Toàn bộ test mới phải đỏ đúng lý do (`AssertionError` do route `04-schedule` trả `404`), không có lỗi login/seed/syntax/timeout.
>    - Toàn bộ 44/44 test cũ vẫn xanh.
> 3. TUYỆT ĐỐI KHÔNG viết code route `04-schedule`, KHÔNG sửa `mock/` hay test cũ, KHÔNG thêm `Co-Authored-By` / `Generated with` trong commit, KHÔNG stage/commit các file local (`*.local.md`, `PA3-rubric-react-front-end.md`, `PA4-rubric-express-back-end.md`, `Q&A.md`, `.claude/`, `.env`).
> 4. **DỪNG LẠI trước khi commit 3 file test mới** (cổng duyệt bước 4 của Issue #50): báo cáo rõ hash của Commit 1 & Commit 2, kết quả lint/format, toàn bộ output đỏ của 3 file test mới và kết quả 44/44 test cũ để mình gửi An duyệt rồi mới commit test-only.

### 2026-12-14 (Khánh) — add staff.position to schema and seed for stable seed order (Q2)

> Việc 2 (Commit 2 riêng): Thêm cột `position` vào bảng `staff` trong `server/src/db/schema.sql` và gán thứ tự từ `staff.json` trong `server/src/db/seed.js` (Q2). Kiểm tra `npm run format:check`, `npm run lint`, và chạy bộ test cũ trên bản `git archive` cô lập để đảm bảo 44/44 vẫn xanh. Cập nhật `brief.md` và `AI-LOG.md` (ghi rõ lý do Q2 đã được An duyệt trước khi viết test) rồi commit riêng.

### 2026-12-14 (Khánh) — review completed plan output and next steps

> Bạn check kết quả của plan sau khi hoàn thành và hướng làm tiếp theo là

### 2026-12-14 (Khánh) — clarify whether tests are supposed to be committed in issue #50

> Yêu cầu trong Issue là test không được commit hả

### 2026-12-14 (Khánh) — pull An's review comment on step 4 red output

> Pull comment của An về

### 2026-12-14 (Khánh) — clean 04-schedule.md, push branch, and post 3 test files for An's review

> Làm luôn 3 việc trên

### 2026-12-14 (Khánh) — pull and analyze An's code review of the 3 test files on issue #50

> Đã có push mới nhất hãy pull về vì có yêu cầu sửa nên phải phân tích kĩ rồi mới đưa ra hướng làm

### 2026-12-14 (Khánh) — apply An's 6 review fixes, re-run isolated red suite, and post update on #50

> Chốt hết phương án bạn recommend

### 2026-12-14 (Khánh) — pull An's sign-off, verify sort helpers, and commit test-only files

> Đã có review mới, pull về và fix đúng theo chỉ dẫn

### 2026-12-14 (Khánh) — confirm step 5 scope (implement 04-schedule API and verify)

> Đã chốt và commit test xong bây giờ đến giai đoạn cuối là: 
> 4. Viết API trong commit sau. Triển khai bốn endpoint của 04, dùng lại logic kiểm tra trùng người/phòng đã có. Chạy lại chính các test đó, không sửa kỳ vọng để chúng pass. Sau đó chạy cả suite và đối chiếu ví dụ trong contract.
> Đúng không

### 2026-12-14 (Khánh) — write local plan and handoff prompt for step 5 (04-schedule API)

> Tôi cần bạn viết plan kĩ cho nhiệm vụ này sau đó cho tôi prompt để agent thực hiện

### 2026-12-14 (Khánh) — implement 04-schedule API routes (R1, S1, S4) and run full verification

> Đọc `CLAUDE.md` và thực hiện đúng theo plan tại `docs/superpowers/plans/2026-12-14-04-schedule-r1-api.local.md` trên nhánh `feature/pa4-04-schedule-r1`.
>
> Yêu cầu bắt buộc:
> 1. Triển khai 4 endpoint của `04-schedule` (`GET /api/staff`, `GET /api/rooms`, `GET /api/schedule`, `POST /api/schedule/check`):
>    - Tạo `server/src/db/schedule.js` (tái sử dụng `findClashes` từ `server/src/db/bookings.js`, truyền `id: excludeBookingId ?? ''` để tránh `<> NULL`; `ORDER BY s.position` cho Q2; danh sách 3 ứng viên cố định cho Q1; gộp block chỉ khi cùng booking + cùng `staffId` + trùng hệt `(from, to)` cho Q5; mọi truy vấn đều tham số hóa `$1, $2`).
>    - Tạo `server/src/routes/schedule.js` (dùng `requireRole('admin')`, `bodyOf(req)`, `invalid(fields)`, kiểm tra chặt đầu vào theo S1, Q3, Q4).
>    - Đăng ký router trong `server/src/routes/index.js`.
> 2. TUYỆT ĐỐI KHÔNG sửa bất kỳ file nào trong `server/test/`, `docs/api/`, `mock/`, `server/src/db/schema.sql`, `server/src/db/seed.js`; KHÔNG thêm dependency mới; KHÔNG stage/commit file local (`*.local.md`, `PA3-rubric-react-front-end.md`, `PA4-rubric-express-back-end.md`, `Q&A.md`, `.claude/`, `.env`).
> 3. Kiểm chứng đầy đủ trên bản `git archive` cô lập (dùng `npm ci --ignore-scripts` trong thư mục tạm, không chạy trong working tree):
>    - `npm run format:check` và `npm run lint`: 0 errors, 0 warnings.
>    - Chạy toàn bộ suite (`78/78` test = 44 test cũ + 34 test mới) với cả `TZ=UTC` và `TZ=Asia/Ho_Chi_Minh`: phải xanh 78/78 cả 2 múi giờ.
>    - Chạy 4 mutation check (4 bản server cố tình sai trong thư mục tạm — không commit): bỏ `requireRole('admin')`, bỏ `ORDER BY s.position`, bỏ kiểm tra `outsideHours`, bỏ `excludeBookingId` → xác nhận mỗi bản đều làm test tương ứng đỏ.
>    - Khởi động server thật trên cổng riêng sau khi `npm run seed` và chạy `node tools/contract-check.mjs --base http://127.0.0.1:<port> --only 04-schedule.md --strict-values`: phải `0 FAIL`, sau đó dừng server tạm sạch sẽ.
> 4. Kiểm tra `git diff -- server/test docs/api mock server/src/db/schema.sql server/src/db/seed.js` hoàn toàn rỗng.
> 5. Nối thêm entry mới vào cuối `brief.md` và `AI-LOG.md` (không sửa entry cũ, ghi rõ kết quả 78/78 ở cả 2 TZ, 4 mutation check, và `contract-check`).
> 6. Tạo 1 commit sạch (không có `Co-Authored-By` hay `Generated with`) gồm đúng 5 file (`server/src/db/schedule.js`, `server/src/routes/schedule.js`, `server/src/routes/index.js`, `brief.md`, `AI-LOG.md`), push lên `origin/feature/pa4-04-schedule-r1`, và báo cáo đầy đủ bằng chứng kiểm chứng để mình mở PR vào `main` cho An review (không tự merge PR).

### 2026-12-14 (Khánh) — review step 5 implementation and check next steps

> Đã chạy xong plan kiểm tra và xem bước tiếp theo làm gì

### 2026-12-14 (Khánh) — open Pull Request #52 for 04-schedule (R1, S1, S4)

> Tạo pull request cho tôi

### 2026-12-14 (Khánh) — pull PR #52 review and plan BACKEND.md update

> Đã có review trên pull request, pull về và đọc kĩ để đưa ra hướng làm

### 2026-12-14 (Khánh) — fill BACKEND.md section 5 (R1, S1, S4) and notify An on PR #52

> Đống ý

### 2026-12-14 (An) — 03-conversations: the test map and the blank message in the contract

> trong S4
> admin không được gửi yêu cầu và trả lời đề xuất vì sao và vì sao khách không được phép đề xuất giờ
> chống SQL cách làm nội dung tin nhắn đặc biệt lưu đúng nguyên văn là sao
> giờ của tin nhắn mới và kiểm trường của đề xuất giờ đồng ý
> Chuỗi toàn dấu cách bị từ chối: Đồng ý theo mock, nhưng phải sửa hợp đồng trước

### 2026-12-14 (An) — 03-conversations: the tests, the wrong servers they must catch, the code

> có nên bổ sung Ghép request thành công vào cùng test từ chối (tránh bẫy xanh giả)
> Kiểm tra Mass Assignment / bỏ qua trường nhạy cảm (tiêu chí D3)
> Chạy kiểm chứng chéo múi giờ TZ=Asia/Ho_Chi_Minh (tiêu chí D7)
> Kiểm tra thứ tự ORDER BY sau khi cập nhật và cạn kết nối pg.Pool
> Test #3 đã kiểm tra vượt biên (1001 ký tự, rỗng, toàn dấu cách), nhưng chưa thấy kiểm tra đúng hai đầu biên hợp lệ (ví dụ 1 ký tự và 1000 ký tự) để bắt lỗi viết sai dấu < thay vì <=.

> Đồng ý

> bạn test thử

with a pasted table of eleven wrong servers (client names stored, half-saved requests, the newest conversation only, a request joined to a booked conversation, no lock for simultaneous requests, the wrong status changes, no clash check, a proposal on a booked conversation, a dead proposal answered again, missing role or owner checks, SQL built from strings) and the test that must catch each.

> Đồng ý

### 2026-12-14 (Khánh) — set up worktrees and draft Step 1–2 test maps & open questions for 05-bookings and 07-reminders

> Đọc `CLAUDE.md` và thực hiện đúng theo plan tại `docs/superpowers/plans/2026-12-14-05-07-parallel-test-maps.local.md` (từ `main` `64e89e7`).
>
> Yêu cầu bắt buộc:
> 1. Tạo 2 nhánh và 2 thư mục worktree độc lập từ `main`:
>    - `git worktree add -b feature/pa4-05-bookings ../gradstudio-pa2-05 main`
>    - `git worktree add -b feature/pa4-07-reminders ../gradstudio-pa2-07 main`
>    Tuyệt đối không commit trực tiếp lên `main`.
> 2. Thực hiện Bước 1–2 (Đọc hợp đồng + Soạn Bản đồ test & Câu hỏi mở) riêng biệt cho từng phần, tôn trọng chặt ranh giới:
>    - **`[05]` (`05-bookings` — R2, R3, R7, S1, S4 + concurrency):** đọc kỹ `docs/api/05-bookings.md`, `06-payments.md`, `server/src/db/schema.sql`, `bookings.js`, `payments.js`, `schedule.js` và tham khảo `mock/routes/bookings.mjs`. Xuất bản nháp local tại `../gradstudio-pa2-05/docs/superpowers/plans/2026-12-14-05-bookings-test-map.local.md` gồm: bảng ca test đầy đủ (mỗi ca có mã quy tắc ở đầu, có request đối chứng thành công trong cùng test), bảng concurrency (tạo trùng hội thoại, dời lịch tranh slot / trùng lúc cọc R4, huỷ/dời trùng lúc VNPay trả kết quả — chỉ rõ mức khoá và test song song), và danh sách câu hỏi mở `[05]` Q1..Qn cho An.
>    - **`[07]` (`07-reminders` — R9, S1, S4 + concurrency):** đọc kỹ `docs/api/07-reminders.md`, `server/src/db/schema.sql`, `bookings.js` (`holdSlot`), `clock.js`, `config.js`, `.env.example`, `package.json` và tham khảo `mock/routes/reminders.mjs`. Xuất bản nháp local tại `../gradstudio-pa2-07/docs/superpowers/plans/2026-12-14-07-reminders-test-map.local.md` gồm: bảng ca test đầy đủ (`GET /api/reminders`, CLI `npm run reminders` với SMTP local trong test và `APP_NOW`, S1, S4, test đặt booking huỷ thẳng trong DB không phụ thuộc `05`), bảng concurrency (2 tiến trình `npm run reminders` chạy cùng lúc chỉ gửi đúng 1 email), và danh sách câu hỏi mở `[07]` Q1..Qn (gồm hỏi An về `nodemailer` vs built-in SMTP, biến `SMTP_*`, trạng thái booking hợp lệ, `email_status='sending'`, query biên).
> 3. TUYỆT ĐỐI KHÔNG viết code test (`server/test/*.test.js`), KHÔNG viết code API, KHÔNG sửa `docs/api/`, `mock/`, `schema.sql`, `seed.js`, `package.json`, KHÔNG cài package mới, và **CHƯA đăng comment lên Issue #50** khi mình chưa xem qua.
> 4. Trong mỗi worktree (`feature/pa4-05-bookings` và `feature/pa4-07-reminders`), cập nhật nối thêm vào cuối `brief.md` và `AI-LOG.md` (không sửa entry cũ, không commit file `.local.md`, không có `Co-Authored-By` / `Generated with`) rồi commit riêng `brief.md` và `AI-LOG.md` trên từng nhánh.
> 5. Trả về tóm tắt rõ ràng cả 2 bản đồ test + danh sách câu hỏi mở `[05]` và `[07]` để mình duyệt rồi mới đăng lên Issue #50.

### 2026-12-14 (Khánh) — post [05] and [07] test maps and open questions on issue #50

> Đã chạy xong task kiểm tra lại và công việc tiếp theo phải làm là

> Đông ý

### 2026-12-14 (Khánh) — pull and analyze An's answers for [07] Q1–Q5 on issue #50

> Đã có trả lời mới nhất, hãy pull về rồi phân tích kĩ các yêu cầu

### 2026-12-14 (Khánh) — write local plan and handoff prompt for [07] pre-test commit and red tests

> Tôi muốn

### 2026-12-14 (Khánh) — pre-test commit (nodemailer & SMTP env vars) and red tests for 07-reminders

> Làm việc DUY NHẤT trong worktree `/home/huukhanh/developer/lab/web/gradstudio-pa2-07` (nhánh `feature/pa4-07-reminders`). Đọc `CLAUDE.md` và thực hiện đúng theo plan tại `docs/superpowers/plans/2026-12-14-07-reminders-red-tests.local.md`.
>
> Yêu cầu bắt buộc:
> 1. **Commit pre-test (Q1 & Q2):**
>    - Cài `nodemailer` vào `server/` (`npm install nodemailer`), kiểm tra `npm ci --ignore-scripts` chạy sạch.
>    - Bổ sung đúng 5 biến vào `server/.env.example`: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` (KHÔNG thêm `SMTP_SECURE`, KHÔNG dùng `SMTP_FROM`).
>    - Chạy `npm run format:check`, `npm run lint` và 78/78 test cũ trên bản `git archive` cô lập xác nhận xanh.
>    - Cập nhật nối thêm `brief.md` & `AI-LOG.md` (ghi rõ lý do Q1/Q2 theo `#issuecomment-7687069228`), commit riêng `server/package.json`, `server/package-lock.json`, `server/.env.example`, `brief.md`, `AI-LOG.md` (không có `Co-Authored-By`) rồi push lên `origin/feature/pa4-07-reminders`.
> 2. **Viết 3 file test đỏ (CHƯA viết API, CHƯA viết CLI `npm run reminders`, CHƯA commit test):**
>    - `server/test/r9-reminders.test.js` (`R9-01`..`R9-08`, `CONC-07-01` với SMTP server `node:net` cục bộ trong tiến trình test, đặt booking hủy trực tiếp trong DB, không phụ thuộc `05`).
>    - `server/test/s1-reminders.test.js` (`S1-01`, `S1-02`: lặp query và `bookingId=` → `404`, `bookingId[]=` → `200`).
>    - `server/test/s4-reminders.test.js` (`S4-01`..`S4-03`).
>    - Mọi ca đều có mã quy tắc ở đầu, có request/lệnh đối chứng thành công trong cùng test, dọn fixture trong `try/finally`.
> 3. Kiểm tra `npm run format:check`, `npm run lint`, và chạy bộ test mới + 78/78 test cũ trên bản `git archive` cô lập (`npm ci --ignore-scripts` trong thư mục tạm): toàn bộ test mới đỏ đúng lý do (thiếu route `/api/reminders` trả `404` hoặc thiếu script `reminders`), 78/78 test cũ xanh.
> 4. TUYỆT ĐỐI KHÔNG chạm `server/src/db/bookings.js`, `payments.js`, `schema.sql`, `seed.js`, `helpers.js`, `docs/api/`, `mock/`, KHÔNG đụng `main` hay `../gradstudio-pa2-05`, KHÔNG đăng comment lên #50, và **DỪNG LẠI trước khi commit 3 file test** để mình kiểm tra rồi mới gửi An duyệt `[07]`.

### 2026-12-14 (Khánh) — verify [07] pre-test commit and red tests against latest #50 update

> Đã chạy xong 2 quy trình trên kiểm tra đạt đủ hết tiêu chí chưa, và có 1 vấn đề còn phải kiểm tra nữa là trên Issue đã có update mới của lead cần pull về và phân tích. Và trong codebase đã có sự thay đổi mới của lead nên cần đánh giá lại hết và hướng đi tiếp theo của tôi là

### 2026-12-14 (Khánh) — post [07] 3 red test files and isolated red output on issue #50

> Đồng ý

### 2026-12-14 (Khánh) — pull An's review on [07] red tests

> Đã có feedback từ lead

### 2026-12-14 (Khánh) — apply An's [07] test fixes, re-run isolated red suite, and post diff on #50

> Đồng ý

### 2026-12-14 (Khánh) — commit [07] test-only, implement HTTP + CLI reminders, verify, and report on #50

> Đã có feedback từ lead đọc kĩ và làm theo hướng dẫn

### 2026-12-14 (Khánh) — open Pull Request #54 for 07-reminders (R9, S1, S4)

> Mở pr còn kia chờ duyệt

### 2026-12-14 (Khánh) — fix PR #54 SMTP connection error handling (test-first) and reply on PR #54

> Đọc feedback kĩ của lead đã comment cho Issue và PR

> Đồng ý

### 2026-12-14 (Khánh) — add R9-10 transient SMTP 451 test for PR #54

> Tiếp tục check feedback của lead

> Đồng ý

### 2026-12-14 (Khánh) — pull and analyze An's answers for [05] Q1–Q7 on issue #50

> Đã có trả lời mới nhất, hãy pull về rồi phân tích kĩ các yêu cầu

### 2026-12-14 (Khánh) — write local plan and handoff prompt for [05] Batch 1 pre-test commits and red tests

> Tôi muốn

### 2026-12-14 (Khánh) — pre-test commits (Q4 contract, Q1/Q2 schema) and Batch 1 red tests for 05-bookings

> Làm việc DUY NHẤT trong worktree `/home/huukhanh/developer/lab/web/gradstudio-pa2-05` (nhánh `feature/pa4-05-bookings`). Đọc `CLAUDE.md` và thực hiện đúng theo plan tại `docs/superpowers/plans/2026-12-14-05-bookings-batch1-red-tests.local.md`.
>
> Yêu cầu bắt buộc:
> 1. **Commit pre-test 1 (Contract — Q4):**
>    - Cập nhật `docs/api/05-bookings.md` (bảng lỗi `PATCH` 409 + 1 dòng `## Changes` ngày `2026-12-14` theo `#issuecomment-7687068801`): chặn đổi `people` với `409 CONFLICT` (nêu giờ hết hạn `HH:MM`) khi đang có khoản `pending` chưa hết hạn. KHÔNG ghi mã ca test vào hợp đồng.
>    - Cập nhật nối thêm `brief.md` & `AI-LOG.md` rồi commit riêng `docs/api/05-bookings.md`, `brief.md`, `AI-LOG.md`.
> 2. **Commit pre-test 2 (Schema — Q1 & Q2):**
>    - Cập nhật `server/src/db/schema.sql`: thêm `DROP SEQUENCE IF EXISTS booking_number; CREATE SEQUENCE booking_number START 1024;` và `CREATE UNIQUE INDEX bookings_conversation_id_unique ON bookings (conversation_id) WHERE conversation_id IS NOT NULL;`.
>    - Kiểm tra `npm run seed`, `format:check`, `lint`, và 78/78 test cũ trên bản `git archive` cô lập vẫn xanh.
>    - Cập nhật nối thêm `brief.md` & `AI-LOG.md` (ghi rõ Q1/Q2 theo `#issuecomment-7687068801`), commit riêng `server/src/db/schema.sql`, `brief.md`, `AI-LOG.md` rồi push lên `origin/feature/pa4-05-bookings`.
> 3. **Viết 4 file test đỏ Đợt 1 (CHƯA viết API `05-bookings`, CHƯA commit test):**
>    - `server/test/r2-bookings-create.test.js` (`R2-01`..`R2-07`, `CONC-05-01`).
>    - `server/test/r3-bookings-pricing.test.js` (`R3-01`..`R3-05`, giá giả và `serviceId`/`packageId` bị im lặng bỏ qua theo Q3).
>    - `server/test/s1-bookings-part1.test.js` (`S1-01`, `S1-02` cho 3 route tạo/đọc; lưu ý `body: null` kiểm tra như `brokenJson` 400 `VALIDATION_ERROR`, KHÔNG ép field lá).
>    - `server/test/s4-bookings-part1.test.js` (`S4-01`..`S4-04` cho 3 route tạo/đọc).
>    - TUYỆT ĐỐI KHÔNG thêm `c-linh` vào `seed.js` (NEVER 16) — chèn fixture hội thoại + proposal `agreed` trực tiếp trong DB và xóa trong `try/finally`. Mọi ca có mã quy tắc ở đầu và request đối chứng thành công trong cùng test.
> 4. Kiểm tra `npm run format:check`, `npm run lint`, và chạy bộ test mới + 78/78 test cũ trên bản `git archive` cô lập (`npm ci --ignore-scripts` trong thư mục tạm): toàn bộ test mới đỏ sạch vì `AssertionError` (`actual: 404`), 78/78 test cũ xanh.
> 5. TUYỆT ĐỐI KHÔNG đụng `main`, `../gradstudio-pa2-07`, `mock/`, `seed.js`, `helpers.js` hay test cũ, KHÔNG có `Co-Authored-By`, KHÔNG đăng comment lên #50, và **DỪNG LẠI trước khi commit 4 file test** để mình kiểm tra rồi mới gửi An duyệt `[05]` Đợt 1.

### 2026-12-14 (Khánh) — add booking_number sequence and unique conversation_id index to schema (Q1, Q2)

> Thực hiện Commit pre-test 2 (Schema — Q1 & Q2 theo `#issuecomment-7687068801`): thêm `booking_number` sequence (bắt đầu từ `1024`) và unique partial index `bookings_conversation_id_unique` vào `server/src/db/schema.sql`, kiểm chứng `npm run seed`, `format:check`, `lint`, và `78/78` test cũ trên bản `git archive` cô lập rồi commit riêng và push lên `origin/feature/pa4-05-bookings`.

### 2026-12-14 (Khánh) — review completed [05] run, pull An's 5-wave split on #50, and inspect PR #53

> Đã chạy xong 2 quy trình trên kiểm tra đạt đủ hết tiêu chí chưa, và có 1 vấn đề còn phải kiểm tra nữa là trên Issue đã có update mới của lead cần pull về và phân tích. Và trong codebase đã có sự thay đổi mới của lead nên cần đánh giá lại hết và hướng đi tiếp theo của tôi là

### 2026-12-14 (Khánh) — post [05-đợt 1] Read test map on issue #50

> Đồng ý

### 2026-12-14 (Khánh) — pull An's approval and 4 adjustments for [05-đợt 1]

> Đã có feedback từ lead

### 2026-12-14 (Khánh) — write [05-đợt 1] 3 Read test files, run isolated red suite, and post on #50

> Đồng ý

### 2026-12-14 (Khánh) — commit [05-đợt 1] test-only, implement Wave 1 Read routes, verify + mutations, and report on #50

> Đã có feedback từ lead đọc kĩ và làm theo hướng dẫn

### 2026-12-14 (Khánh) — post [05-đợt 1] Step 4 full diff on issue #50

> Đọc feedback kĩ của lead đã comment cho Issue và PR

> Đồng ý

### 2026-12-14 (Khánh) — commit approved [05-đợt 1] Read code and post [05-đợt 2] Create test map

> Tiếp tục check feedback của lead

> Đồng ý

### 2026-12-14 (Khánh) — write [05-đợt 2] 3 Create test files, run isolated red suite, and post on #50

> Đã có nhận xét mới

> Đồng ý

### 2026-12-14 (Khánh) — fix R2-04, commit [05-đợt 2] test-only, implement POST /api/bookings, verify + 6 mutations, and post Step 4 diff on #50

> Kiểm tra tiếp

> Đồng ý

### 2026-12-14 (Khánh) — commit approved [05-đợt 2] Create code (Step 5) and post [05-đợt 3] Step 1 case list on #50

> Tiếp tục

### 2026-12-14 (Khánh) — write [05-đợt 3] 3 Pricing/Patch test files with An's 5 adjustments, run isolated red suite, and post on #50

> Đã có cập nhật mới nhất trên github pull về và coi các công việc tiếp theo tôi phải làm

> Đồng ý

### 2026-12-14 (Khánh) — split R2-08, loop CONC-05-05 x5, commit [05-đợt 3] test-only, implement PATCH pricing/people + fix POST shootStaffId: null, verify + 7/7 mutations, and post Step 4 diff on #50

> Tiếp tục kiểm tra lại nhật xét

> Đồng ý

### 2026-12-14 (Khánh) — commit [05-đợt 3] Step 5 code, update BACKEND.md, and open PR 1 (05-bookings Waves 0–3)

> Tiếp tục check lại

> Đồng ý

### 2026-12-14 (Khánh) — merge origin/main (PR #54) into PR #55 (feature/pa4-05-bookings)

> Check thêm cái PR #55 nữa

### 2026-12-14 (Khánh) — post [05-đợt 4] Step 1 reschedule case list, branch feature/pa4-05-bookings-pr2, write Wave 4 red tests with An's 5 adjustments, and post Step 2 on #50

> Tiếp tục kiểm tra

> Đồng ý

> Tiếp tục nhận feedback công vịêc từ lead

> Đồng ý

### 2026-12-14 (An) — 03-conversations: merge `main` into PR #53

Passed on by An's other session (its words, not typed by An in this session):

> An nhờ chuyển: #54 (07) và #55 (05 đợt 0–3) đã vào `main` (f85d774). PR #53 (`feature/pa4-conversations`) giờ báo CONFLICTING. Hãy merge `origin/main` vào nhánh, không rebase.

An, asked whether to commit the review entries, merge and push:

> đồng ý

### 2026-12-14 (An) — 02-catalogue: test map and tests

> Đồng ý, viết test map

> có nên thêm các test dưới đây không
> Kiểm tra rò rỉ kết nối pg.Pool (Pool exhaustion — D6)
> Thứ tự ổn định khi trùng giá trị sắp xếp (ties)

> Duyệt, bắt đầu đi

> Cho xem diff trước

A review by another session, relayed at An’s request (not typed by An):

> Có 3 bản code sai vẫn qua cả 13 test. Hãy sửa test trước khi commit.

> cập nhật bản đồ test theo test mới nhất đã

An, asked whether to make the three commits (contract, the two test files, the logs):

> Đồng ý

### 2026-12-15 (An) — 02-catalogue: merge `main`, then the code

An, asked whether to merge `origin/main` into `feature/pa4-catalogue` and then write the code:

> Đồng ý

An, asked to approve the two commits of the code and a third one for the test script, after the review by another session and the runs with the connection-leak version:

> 1. Đồng ý 2 commit cho code 02.
> 2. Đồng ý commit thứ 3 thêm `--test-timeout=60000 --test-force-exit` vào script `test` trong server/package.json, và soạn dòng báo Khánh trên #50 và đăng luôn

### 2026-12-15 (An) — 02-catalogue: push and open the pull request

> Đồng ý, push và mở PR

An, asked to commit the two log files and push them to PR #56:

> Đồng ý

### 2026-12-14 (Khánh) — approve PR #53, merge main into PR 2, and ask An on #50 to fix .body.busy -> .body.blocks in committed Wave 4 test

> Làm theo thứ tự của bạn luôn

> Tôi đã merge xong bước tiếp theo là làm gì

> Đồng ý

### 2026-12-15 (Khánh) — commit 4-line .body.blocks fix, run Wave 4 Step 4 verification + 8/8 mutations, and post diff on #50

> Tiếp tục nhận feedback

> Đồng ý

### 2026-12-15 (Khánh) — commit approved [05-đợt 4] Step 5 code and post [05-đợt 5] Step 1 case list on #50

> Đã có feedback mới nhất trên Issue

> Đồng ý

### 2026-12-15 (Khánh) — write [05-đợt 5] 3 Cancel & File-link test files, run isolated red suite, and post on #50

> Tiếp tục feedback

> Đồng ý

### 2026-12-15 (Khánh) — approve PR #56 (without merging), commit [05-đợt 5] test-only, implement cancel & file-link, verify + 7 mutations, and post Step 4 diff on #50

> Đã có yêu cầu

> Đồng ý việc kia, còn lại chỉ approve thôi

### 2026-12-15 (Khánh) — add R7-08b isolated file-link tests, commit Wave 5 code, merge PR #56, update BACKEND.md, and open PR 2 (05-bookings Waves 4–5)

> Bỏ qua câu hỏi chi phí vận hành đi tôi hỏi lộn session. Bây giờ quay lại tiếp tục với feedback trên Issue

> Đồng ý

### 2026-12-15 (Khánh) — create feature/pa4-08-jobs worktree and post [08-jobs] Step 1 (Q1–Q5 + 2-wave test map) on #50

> Tiếp tuc

> Đồng ý

### 2026-12-15 (Khánh) — clarify Q4/Q5 and post proposed Q5 resolution on #50

> cần giải thích kĩ câu hỏi Q4 và Q5

> Cho tôi 1 và phương án gợi ý hợp lý để xử lý Q4 và Q5

> Push phương án giải quyết Q5 lên

### 2026-12-15 (Khánh) — create [08-jobs] pre-test commits (multer, preview_number, 08-jobs.md Q4) and post Wave 1 Jobs red tests on #50

> Tiếp tục pull feedback về

> Đồng ý

> Đồng ý chốt

### 2026-12-15 (Khánh) — add S4-02 same-booking staff case, commit [08-đợt 1] test-only (c3649b4), implement Jobs routes/DB, verify VN+UTC + 5 mutations, and post Step 4 diff on #50

> Tiếp tục

> Chốt

### 2026-12-15 (Khánh) — add CONC-08-02 (2c53a2b), commit Wave 1 code (aee7d46), and post [08-đợt 2] Previews & S5 red tests on #50

> Tiếp tục

> Chốt

### 2026-12-15 (Khánh) — diagnose conc-jobs.test.js --test-force-exit handles, fix S5-04/S4-04, and commit [08-đợt 2] test-only (e93c93e)

> Tiếp tục

> chốt

### 2026-12-15 (Khánh) — implement [08-đợt 2] Previews & S5 routes/DB, verify 193/193 VN+UTC + CONC-08-01 3x + 6 mutations, and post Step 4 diff on #50

> Lead mới cập nhật, tiếp tục nhận feedback

> Chốt

### 2026-12-15 (Khánh) — add S5-04b stored-name test (a51f3ac), commit Wave 2 code (c7d8352), update BACKEND.md, verify 194/194 VN+UTC, and open PR for 08-jobs

> Tiếp tục

> Chốt

### 2026-12-15 (An) — 09-gallery: the test map

Passed on by An's other session (its words, not typed by An in this session):

> An nhờ bắt đầu **09-gallery (R5, R6)** theo đúng quy trình của 03 và 02. Bước này **chỉ làm bản đồ test**, chưa viết test, chưa viết code.

An, asked whether to start the map before PR #56 is merged:

> Đồng ý, làm ngay

An, asked to approve the map and the merge of `origin/main` (the two log files committed first):

> Duyệt merge origin/main vào feature/pa4-gallery trước khi viết test. Sửa thêm 2 chỗ đã cũ từ khi #57 merge: (1) dòng 65: route PUT …/file-link nay đã có trên main; test 09 vẫn đặt link bằng UPDATE bookings SET file_link để chỉ kiểm luật của 09, không phụ thuộc vào 3 điều kiện của R7-08; (2) mục 7: bỏ câu đoán contract-check của 09 sẽ có ví dụ chưa đạt vì thiếu file-link.

### 2026-12-16 (An) — 09-gallery: answers to the five questions, then the red tests

Pasted by An:

> Trả lời 5 câu ở mục 6 của bản đồ test 09:
> Câu 1: đồng ý. Đã kiểm `main` (`1d54ebc`): bảng `selections` không ai sửa từ commit nền móng, không nhánh hay PR nào đụng `schema.sql`/`seed.js`. Thêm `position` và `saved_at` có giá trị mặc định, vì `seed.js:199` và `r8-vnpay.test.js:180` chỉ ghi 2 cột.
> Câu 2: giữ cả Test 10 và Test 11. Test 10 đặt tên bắt đầu bằng `R6`, đặt lựa chọn qua `PUT` nên đỏ ở commit test. Sau khi có code, chứng minh bằng bản sai bỏ dòng 73 của `payments.js` (hiện không test nào bắt được). Test 11 ghi rõ là trùng `r8-vnpay.test.js:172` ở phần chưa chọn ảnh; phần khác là lưu lựa chọn qua `PUT`.
> Câu 3: không tự đặt thêm luật, và thêm 2 request vào file test R6:
>
> 1. `PATCH /api/bookings/GS-1022` gửi `status: "Hoàn thành"` kèm một trường hợp lệ → chỉ assert trạng thái booking không đổi, không assert mã lỗi. Bản sai để chứng minh: code chép `body.status` vào câu lệnh cập nhật.
> 2. `POST /api/payments` phần `remainder` cho một booking Hoàn thành và một booking Đã hủy → `409`, booking không đổi. Bản sai: bỏ dòng chặn ở đầu `startPayment` (`payments.js` dòng 84–86).
>
> Cả hai xanh ngay vì code đã có; ghi là test bổ sung. Phần "viết trước" của R6 dựa vào Test 12–16.
> Câu 4: chốt theo job. Dùng lại `isStaffAssignedToBooking` (server/src/db/jobs.js, có từ #58). Test 21 thêm ca đối chứng `staff3` trên GS-1022 (có job `edit`) → `200`, cạnh ca `staff3` trên GS-1020 → `403`.
> Câu 5: kiểm `400` trước `409`, theo docs/api/README.md dòng 44 và 48 (`409` chỉ dành cho request hợp lệ) và theo mock. Thêm một test: GS-1019 (đã trả 70%) nhận 31 ảnh và `previewIds` sai kiểu → `400`, lựa chọn không đổi; ca đối chứng: body hợp lệ → `409`. Gói có `limit` là `null`: sai kiểu vẫn `400`, số lượng ảnh thì `409`, không test tổ hợp này.
> Sửa thêm 2 chỗ đã cũ từ khi #57 merge: dòng 65: route `PUT …/file-link` nay đã có trên `main`; test vẫn đặt link bằng SQL để chỉ kiểm luật của 09. Mục 7: bỏ câu đoán `contract-check` thiếu `file-link`.
> Duyệt merge `origin/main` vào `feature/pa4-gallery`, cập nhật bản đồ theo các ý trên, rồi viết test đỏ.

An, asked to add two deposit requests to test 16c and make the six commits:

> Đồng ý

An, asked to commit the code and the logs, push and open the pull request:

> Đồng ý

### 2026-12-17 (Khánh) — lock makeup/shoot jobs during active pending 70% payment (08-jobs, Issue #47 items 4 & 6)

> Tôi đồng ý fix rồi tạo pr cho lead check

### 2026-12-20 (An) — payment lock order (R8), then a changed request before the booking (#47 item 5)

Pasted by An:

> Bạn sửa hai việc server của PA#4 trong repo GradStudio. Mình là An (Ngô Thuận An), bạn cùng nhóm là Khánh (JamesHenso). Nói với mình bằng tiếng Việt. Code, commit, AI-LOG, BACKEND.md và PR viết tiếng Anh. Lời mình trích trong brief.md giữ nguyên.
>
> ## Nơi làm việc
> - Repo: E:\S1Y4\Web\pj\PA2. Không sửa, commit hay đổi nhánh ở đó: AI-LOG.md có khoảng 300 dòng chưa commit.
> - Tạo worktree riêng từ origin/main mới nhất cho từng việc: fix/pa4-payment-lock-order và feature/pa4-conv-request-change. Mỗi việc một PR.
> - Không đụng PA2-wt-10 (phiên khác đang làm 10-admin, S3, byte NUL, trùng e-mail) và nhánh feature/pa4-08-jobs-pending-lock của Khánh (PR #61).
>
> ## Đọc trước
> CLAUDE.md của repo (How we work, NEVER); E:\S1Y4\Web\pj\PA4-rubric-express-back-end.pdf (tiêu chí 1, 2, 7, 9, 10); E:\S1Y4\Web\BT\TEST-CHECKLIST.md; docs/api/03, 05, 06; issue #47; review trên PR #61.
>
> ## Việc A: thứ tự khóa trong thanh toán (R8)
> Hiện trạng: applyResult (server/src/db/payments.js) khóa payment trước rồi mới khóa booking. cancelBooking, updateBooking (db/bookings.js) và updateJobStatus của PR #61 khóa booking trước rồi mới cập nhật payment. Khi kết quả VNPay và một thao tác kia đến cách giờ hết hạn vài mili giây, PostgreSQL báo 40P01 và một bên nhận 500.
> Đã đo khi ép cho trùng: hủy booking trên main 15/100 lần; đổi việc trên PR #61 5/200 lần, trên main 0/200. Gửi lại cùng kết quả thì tiền vẫn được ghi.
> Cần đạt: mọi đường khóa booking trước, payment sau. Gợi ý: đọc payment không khóa để lấy booking_id, khóa booking, khóa payment, rồi kiểm lại trạng thái.
> Giữ nguyên: cùng kết quả gửi hai lần chỉ áp dụng một lần; kết quả tới trễ vẫn ghi receivedLateAmount; đơn của người khác vẫn 404.
> Kiểm thêm một nghi ngờ chưa chạy thử: expirePayments() cập nhật payment quá hạn của mọi booking, nên hai kết quả trễ đến cùng lúc có thể khóa chéo nhau.
> Test: file mới, tên bắt đầu bằng R8, tạo deadlock một cách chắc chắn (giữ khóa bằng kết nối riêng và xem pg_stat_activity, như CONC-08-02 trong conc-jobs.test.js), không dựa vào may rủi hay sleep cố định.
>
> ## Việc B: câu 5 của issue #47 (khách đổi yêu cầu trước khi có booking)
> PO đã chốt: hội thoại chưa có booking, khách gửi request mới khác ngày, giờ hoặc gói thì giờ đã đồng ý hết hiệu lực ngay, hội thoại về "Đang tư vấn", nút Tạo booking khóa kèm lý do "Khách đã gửi yêu cầu đổi giờ". Thêm makeup cũng xử lý như đổi giờ. Chỉ thêm trang phục thì giữ giờ và giữ "Đã chốt lịch". Tin nhắn chữ thường không đổi gì.
> Hiện trạng: docs/api/03-conversations.md còn ghi "its status stays" khi có request; POST /api/conversations chỉ thêm tin nhắn. Có sẵn replaceProposals và setStatus trong db/conversations.js. createBooking trả 409 khi hội thoại không phải "Đã chốt lịch".
> Mình cho phép sửa docs/api/03-conversations.md (và 05 nếu cần) và mock/routes/conversations.mjs cho việc này, sau khi mình duyệt câu chữ.
> Trước khi viết, nêu cho mình các chỗ PO không nói rõ, kèm đề xuất. Ít nhất:
> - so request mới với request trước đó hay với giờ đã đồng ý;
> - đề xuất còn "open", chưa trả lời, thì sao;
> - đổi dịch vụ, đổi số người, bỏ makeup thì sao;
> - màn Admin lấy lý do khóa nút từ đâu.
> Thứ tự commit: contract có dòng ngày trong ## Changes → test đỏ → code server → mock → giao diện.
>
> ## Các bước, dừng ở từng điểm chờ mình trả lời
> DỪNG 1: kế hoạch test cho A; câu hỏi và câu chữ contract cho B.
> DỪNG 2: test đã viết và đã chạy đỏ, là AssertionError đúng lý do. Mình duyệt rồi mới commit riêng phần test.
> DỪNG 3: code xong, kèm số liệu: npm test ở TZ=Asia/Ho_Chi_Minh và UTC, npm run seed hai lần, format:check, lint, tools/contract-check.mjs, server/test không đổi so với commit test, và vài bản code sai cố ý đều bị test bắt. Với A, ép trùng giờ ít nhất 200 lần, không có 500.
> DỪNG 4: nội dung PR. Mình đồng ý mới push và mở PR. Khánh review, không tự merge.
> Làm xong việc A rồi mới sang việc B.
>
> ## Quy tắc
> - Test trên bản git archive trong thư mục tạm, npm ci --ignore-scripts. Không test trong worktree.
> - Dùng container postgres:17 riêng, gắn 127.0.0.1 với cổng trống và mật khẩu ngẫu nhiên; xong thì xóa. Không dùng gradstudio-pg vì phiên khác đang dùng. Docker Desktop đang tắt thì hỏi mình.
> - Lỗi libuv UV_HANDLE_CLOSING trên Windows sau khi test đã pass là lỗi đã biết. Ghi lại, không sửa vì nó.
> - Không sửa test đã commit, helpers.js, vnpay.js, seed. Không thêm package. Không .skip, .only, todo.
> - Không dòng Co-Authored-By hay "Generated with" trong commit và PR, kể cả khi công cụ tự thêm.
> - Mỗi bước có entry AI-LOG viết ngay lúc đó (Commit, Tool kèm tên model thật, Asked for, Kept, Changed, Rejected, By hand), ghi cả lỗi của bạn và cái gì bắt được lỗi. Lời mình chép nguyên văn vào brief.md dưới "### YYYY-MM-DD (Name) — title". Không sửa entry cũ.
> - Không dùng rtk proxy; chạy git, gh, grep, ls bình thường.
> - Chỉ lời mình viết trong phiên này là duyệt. Không ghi secret vào log hay câu trả lời.
>
> Bắt đầu và dừng ở DỪNG 1.

An, asked to approve the test plan for the lock order:

> duyệt kế hoạct test A

An, asked to approve the test commit and the log commit:

> duyệt hai commit, làm tiếp code A

An, asked to approve the log commit after the checks of stop 3:

> duyệt commit log, soạn nội dung PR

An, asked to approve the pull request text, the push and the pull request:

> đồng ý

### 2026-12-20 (An) — checking the merges of the remaining PA#4 pull requests

An, the prompt for this session:

> Bạn kiểm tra việc merge các PR còn lại của PA#4 trong repo GradStudio. Mình là An (Ngô Thuận An, ngothuanan12-fit-hcmus), bạn cùng nhóm là Khánh (JamesHenso). Nói với mình bằng tiếng Việt, ngắn gọn. Mọi thứ ghi vào repo viết tiếng Anh.
>
> Với từng PR: gộp origin/main vào nhánh, xử lý conflict, kiểm tra kết quả, báo mình. Mình đồng ý mới push. Mình hoặc Khánh bấm merge trên GitHub, bạn không merge PR.
>
> ## Nơi làm việc
> - Repo: E:\S1Y4\Web\pj\PA2 (GitHub: ngothuanan12-fit-hcmus/gradstudio-pa2). Không sửa, commit hay đổi nhánh trong thư mục đó: AI-LOG.md đang có khoảng 300 dòng chưa commit.
> - Mỗi nhánh đã có worktree: PA2-wt-paylock (#63), PA2-wt-10 (#64), PA2-wt-convreq (#65), PA2-wt-pa3faults (giao diện), đều trong E:\S1Y4\Web\pj. Nhánh log/pa3-mark-review có worktree riêng, xem git worktree list.
> - Trước khi dùng một worktree: git status phải sạch, và hỏi mình xem phiên khác còn dùng nó không. Không chạy npm ci hay test trong worktree.
> - Đọc trước: CLAUDE.md của repo (How we work, NEVER).
>
> ## Thứ tự
> 1. #62 log/pa4-reviews-dec
> 2. #63 fix/pa4-payment-lock-order
> 3. #61 feature/pa4-08-jobs-pending-lock (nhánh của Khánh)
> 4. #64 feature/pa4-admin
> 5. #65 feature/pa4-conv-request-change
> 6. fix/pa4-client-pa3-faults (chưa push, chưa có PR lúc viết prompt)
> 7. log/pa3-mark-review (chưa có PR)
> #61 đang bị Request changes. Nếu Khánh chưa sửa thì làm #64 và #65 trước, rồi quay lại #61.
> Đây là trạng thái tối 20/12/2026. Kiểm lại bằng git fetch và gh trước khi bắt đầu, có gì khác thì báo mình.
>
> ## Với mỗi PR
> A. Gộp: git fetch, rồi git merge origin/main vào nhánh. Không rebase, không squash, không force-push, vì rubric chấm thứ tự commit test trước, code sau.
>
> B. Conflict:
> - AI-LOG.md, brief.md: hai file chỉ thêm vào cuối. Giữ nguyên văn phần của main trước, rồi tới phần của nhánh. Không sửa, không sắp lại, không bỏ entry nào. Không dùng merge=union.
> - BACKEND.md (chắc chắn gặp giữa #61 và #64): giữ nội dung của cả hai bên theo từng dòng của bảng. Mục "Not done" chỉ còn những gì thật sự chưa làm sau khi gộp.
> - Conflict ở file code, test, contract hoặc seed: dừng, cho mình xem hai bên, không tự chọn.
>
> C. Kiểm phần log và tài liệu bằng lệnh, không bằng mắt:
> - không còn dấu <<<<<<<, =======, >>>>>>>;
> - mọi dòng của AI-LOG.md và brief.md ở main và ở nhánh trước khi gộp đều còn, đúng thứ tự trong từng phần, không bị lặp;
> - git diff origin/main -- AI-LOG.md brief.md chỉ có dòng thêm vào cuối.
>
> D. Kiểm phần code:
> - so thay đổi của nhánh trước và sau khi gộp (git diff origin/main...<head cũ> với git diff origin/main HEAD): ngoài log và BACKEND.md phải là cùng một thay đổi;
> - các file test đã commit không bị đổi bởi lần gộp; không có .skip, .only, todo;
> - đọc kỹ những chỗ Git tự gộp không báo conflict nhưng hai PR cùng sửa:
>   * server/src/db/payments.js (#63 và #64): applyResult phải khóa booking trước, payment sau như #63, và mã có byte NUL phải bị chặn trước câu truy vấn đầu tiên như #64.
>   * server/src/db/bookings.js (#64 và #65): createBooking vừa chặn byte NUL ở mã hội thoại, vừa trả đúng lý do 409 mới "Khách đã gửi yêu cầu đổi giờ."
>   * thứ tự khóa giữa #61, #63 và #65: liệt kê mỗi đường khóa conversation, booking, payment, job theo thứ tự nào, và chỉ ra nếu có hai đường ngược nhau.
>
> E. Chạy thật trên bản git archive của commit gộp, trong thư mục tạm:
> - npm ci --ignore-scripts ở gốc, client, server; container postgres:17 riêng gắn 127.0.0.1, cổng trống, mật khẩu ngẫu nhiên; database trống cho mỗi lần test. Không dùng gradstudio-pg.
> - npm test của server ở TZ=Asia/Ho_Chi_Minh và TZ=UTC; npm test ở gốc; format:check; lint; build client; npm run seed hai lần; tools/contract-check.mjs. Chạy song song được thì mỗi lần test server dùng một database riêng.
> - Ghi số test, số pass, exit code. Lỗi libuv UV_HANDLE_CLOSING trên Windows sau khi mọi test của file đã pass là lỗi đã biết. Mọi AssertionError là lỗi thật.
> - PR chỉ có log (#62, log/pa3-mark-review) thì chỉ cần phần C và format:check.
>
> F. Kiểm riêng:
> - #61: câu báo payment hết hạn phải là "Giao dịch đã hết hạn thanh toán (15 phút)." ở mọi chỗ. Sau khi đã có #63, ép trùng giờ PATCH /api/jobs/:id với kết quả VNPay quanh lúc hết hạn, ít nhất 200 lần: không có 500, không có "deadlock detected" trong log server. Trước khi có #63, phép thử này lỗi 5/200 lần.
> - #63: ép trùng giờ kết quả VNPay với hủy booking, 200 lần, cùng yêu cầu như trên.
> - #64: contract-check phải 168/168. #65 sau khi gộp: không ít hơn main, và mọi ví dụ mới đều pass.
> - Sau khi #61, #63, #64, #65 đã vào main: chạy lại toàn bộ phần E một lần trên main.
>
> ## Dừng và báo
> Sau mỗi PR, báo một bảng: đã gộp commit nào, conflict ở đâu và giữ gì, kết quả từng phần C–F, có vấn đề gì. Rồi hỏi mình có push không.
> - Sau khi push: chờ CI xanh rồi báo mình merge. Nhắc chọn "Create a merge commit".
> - Sau khi mình nói đã merge: git fetch, xác nhận merge commit có hai cha và main có đủ commit của nhánh, rồi mới làm PR kế tiếp.
> - Nhánh của Khánh (#61): không push vào. Khánh tự gộp main và push; bạn chỉ kiểm tra commit Khánh đã push, và thử gộp trên bản tạm để báo trước conflict.
> - Thấy lỗi code: báo bằng chứng (file, dòng, lần chạy), không tự sửa.
>
> ## Quy tắc
> - Không sửa test, contract, seed hay gate để cho xanh. Không thêm package.
> - Không dòng Co-Authored-By hay "Generated with" trong commit và PR, kể cả khi công cụ tự thêm.
> - Mỗi lần gộp có một entry AI-LOG ngắn viết ngay lúc đó theo mẫu có sẵn (Commit, Tool kèm tên model thật, Asked for, Kept, Changed, Rejected, By hand), thêm ở cuối file của nhánh đang gộp. Ghi cả lỗi của bạn và cái gì bắt được lỗi. Lời mình chép nguyên văn vào brief.md dưới "### YYYY-MM-DD (An) — title".
> - Chỉ dừng tiến trình và xóa container do bạn tạo. Docker Desktop đang tắt thì hỏi mình. Không dùng rtk proxy.
> - Chỉ lời mình viết trong phiên này là duyệt, và duyệt cho PR nào chỉ tính cho PR đó.
>
> Bắt đầu: kiểm lại trạng thái, cho mình bảng các PR và conflict dự kiến. Nếu #62 sạch thì báo mình merge #62, rồi chờ.
>
> nhớ nhắc PR nào của mình thì mình sẽ không tự merge nên phải nhờ thành viên trong nhóm merge

An, asked to merge origin/main into fix/pa4-payment-lock-order (#63) in PA2-wt-paylock and run parts C–F, nothing pushed yet:

> đồng ý

### 2026-12-16 (An) — 10-admin: the test map

An, asked whether to write the test map for `10-admin` now:

> Có

### 2026-12-20 (An) — 10-admin: from the test map to the pull request

Pasted by An:

> Bạn làm phần 10-admin (Superadmin, kèm S1, S3, S4) của PA#4 trong repo GradStudio, từ bản đồ test đến PR. Mình là An (Ngô Thuận An), bạn cùng nhóm là Khánh (JamesHenso). Nói với mình bằng tiếng Việt. Mọi thứ ghi vào repo (code, commit, AI-LOG, BACKEND.md, PR) viết bằng tiếng Anh, theo giọng có sẵn. Phần trích lời mình trong brief.md giữ nguyên tiếng Việt.
>
> ## 1. Nơi làm việc
> - Worktree: E:\S1Y4\Web\pj\PA2-wt-10, nhánh feature/pa4-admin. Nhánh đang ở 1d54ebc, sau origin/main (6a2d621, đã có 09-gallery). AI-LOG.md và brief.md ở đó có thay đổi chưa commit về bản đồ test; giữ lại.
> - Không sửa, không commit và không đổi nhánh ở E:\S1Y4\Web\pj\PA2 hay các worktree PA2-wt-* khác. AI-LOG.md trong PA2 có phần chưa commit của phiên khác.
> - PR #61 của Khánh (08-jobs) còn mở, có sửa BACKEND.md, brief.md, AI-LOG.md. Không đụng nhánh đó.
>
> ## 2. Đọc trước khi làm
> 1. CLAUDE.md của repo: đọc hết, nhất là mục "How we work" và "NEVER".
> 2. docs/api/README.md và docs/api/10-admin.md (4 route).
> 3. Rubric: E:\S1Y4\Web\pj\PA4-rubric-express-back-end.pdf (tiêu chí 1, 5, 6, 7, 8).
> 4. Bản đồ test: E:\S1Y4\Web\BT\test-maps\10-admin.md.
> 5. Checklist: E:\S1Y4\Web\BT\TEST-CHECKLIST.md. Mục 0 trước khi viết test, mục A sau mỗi test, mục B trước khi commit test, mục D sau mỗi lượt code.
> 6. mock/routes/admin.mjs, server/test/helpers.js, server/src/validation.js, db/users.js, db/schedule.js, app.js, config.js, middleware/errors.js, routes/index.js.
> 7. Phần 09-gallery làm mẫu (git log 1d54ebc..6a2d621) cho cách chia commit và cách viết test.
> Tài liệu nào mâu thuẫn nhau thì theo thứ tự: rubric, hợp đồng, CLAUDE.md, bản đồ. Nêu chỗ mâu thuẫn cho mình.
>
> ## 3. Bốn điểm mình đã chốt
> 1. CORS: middleware nhỏ tự viết, không thêm package.
>    - Chỉ khi Origin của request trùng đúng CORS_ORIGIN mới trả Access-Control-Allow-Origin bằng giá trị đó, kèm Vary: Origin.
>    - Trả lời preflight OPTIONS cho các method API dùng và header authorization, content-type.
>    - CORS_ORIGIN rỗng hoặc là "*" thì không có header CORS nào. Không bao giờ trả "*", không lặp lại origin lạ, không gửi Allow-Credentials.
>    - Không sửa dòng S3 trong brief.md.
> 2. Byte NUL: sửa hai lớp.
>    - validation.js (checkEmail, accountFields) từ chối NUL và báo đúng trường. Cách này phủ đăng ký, đăng nhập và tạo Admin.
>    - middleware/errors.js đổi lỗi PostgreSQL 22021 thành 400 VALIDATION_ERROR.
>    - Đã chạy thử, các chỗ này đang trả 500: name và email của POST /api/auth/register; email của POST /api/auth/login; sessionType của PATCH /api/bookings/:id; bookingId của POST /api/payments; GET /api/reminders?bookingId=; GET /api/bookings/:id; PATCH /api/jobs/:id.
>    - Viết test cho đủ các chỗ trên trong một file mới, ví dụ server/test/s1-nul-byte.test.js.
> 3. Báo trùng e-mail sai: trong db/users.js, gặp 23505 thì xem ràng buộc nào bị trùng. Trùng id thì chọn id kế tiếp và thử lại, có giới hạn số lần. Trùng e-mail mới trả 409.
> 4. Tên ngày ngoại lệ: cắt khoảng trắng hai đầu rồi mới đếm và lưu, giống mock. Không viết test cho việc cắt, vì hợp đồng không nói. Chỉ test biên có trong hợp đồng: 1 và 100 ký tự được nhận, rỗng và 101 bị 400.
>
> ## 4. Các bước. Có 4 điểm dừng, chờ mình trả lời rồi mới đi tiếp
> Bước 1: Chuẩn bị và bản đồ.
> - git fetch, xem main có gì mới sau 6a2d621.
> - Cập nhật bản đồ theo mục 3 và theo main mới. Với mỗi test, nêu: gửi gì, phải thấy gì, dòng nào của hợp đồng hoặc rubric nói vậy, test chặn lỗi nào, sẽ đỏ hay xanh khi chưa có code.
> - Bản đồ chỉ là file .md ngoài repo, không làm HTML.
> - Chỗ nào hợp đồng không nói rõ: hỏi mình, kèm đề xuất và lý do. Không tự đoán.
> DỪNG 1: mình duyệt bản đồ.
> - Sau khi duyệt: commit phần log của bản đồ, rồi merge origin/main vào nhánh. Không rebase. Nếu có xung đột, giữ đủ nội dung của cả hai bên.
>
> Bước 2: Viết test đỏ, chưa viết code.
> - Chỉ thêm file test mới. Không sửa test cũ, helpers.js, vnpay.js hay seed.
> - Tên test bắt đầu bằng mã luật (S1, S3, S4).
> - Mỗi test từ chối phải kèm một request được chấp nhận trong cùng test, và kiểm rằng dữ liệu không đổi sau khi bị từ chối.
> - Kiểm status, code và tên trường trong fields. Không so câu chữ của message. Kiểm status trước khi đọc body.
> - Test CORS đặt process.env.CORS_ORIGIN trước startServer, rồi trả lại giá trị cũ khi xong.
> - Không có .skip, .only, todo. Không chờ bằng sleep cố định để thử việc chạy đồng thời.
> - Chạy và xác nhận test đỏ đúng lý do: lỗi là AssertionError, không phải TypeError. Test nào xanh ngay thì giải thích và ghi là test bổ sung. Với S3, S4 và các test NUL, phải có ít nhất một test đỏ.
> - Format check và lint phải qua.
> DỪNG 2: báo số test, số đỏ, số xanh, lý do từng test xanh. Mình duyệt rồi mới commit.
> - Commit chỉ chứa file test, tách theo nhóm: admin, S1, S3, S4. Sau đó commit AI-LOG riêng, có kết quả lần chạy đỏ.
>
> Bước 3: Viết code cho test xanh.
> - Làm đúng 10-admin.md và mục 3, không thêm gì ngoài đó. Dùng lại hàm có sẵn (requireRole, accountFields, createAccount, hoursFor, outsideHours).
> - Chỉ Superadmin vào được 4 route. Kiểm quyền trước khi kiểm body. Không lấy role hay id từ body.
> - Mọi giá trị vào SQL bằng tham số $1.
> - Nếu một test có vẻ sai, dừng và báo mình. Không sửa test, hợp đồng hay seed để cho xanh.
> - Kiểm tra:
>   a. Toàn bộ npm test ở TZ=Asia/Ho_Chi_Minh và TZ=UTC.
>   b. npm run seed hai lần liên tiếp.
>   c. Format check, lint.
>   d. git diff so với các commit test: thư mục server/test phải không đổi.
>   e. E:\S1Y4\Web\pj\PA3\contract-check.mjs (đọc README cạnh đó). Lần trước 156/168, 12 ví dụ thiếu là của 10-admin.
>   f. Tạo các bản code sai ở mục 5 của bản đồ, từng bản một, trên bản sao. Chạy bản đúng trước để chắc là xanh. Mỗi bản sai phải làm ít nhất một test đỏ. Bản nào lọt thì báo mình, và thêm test trong file mới.
>   g. Chạy trong container giống máy chấm: node:22-slim, 1 CPU, 1 GB RAM, postgres:17 trống, không có internet khi chạy test, dưới 5 phút. Chép repo vào trong container, không chạy từ thư mục Windows mount vì rất chậm. Xong thì dọn container, network và volume mình tạo.
> DỪNG 3: báo kết quả từng mục a đến g và tóm tắt diff từng file. Mình duyệt rồi mới commit code.
>
> Bước 4: Tài liệu và PR.
> - BACKEND.md: điền dòng S3, bổ sung S1 và S4 cho 10-admin, sửa mục "Not done" cho đúng hiện trạng.
> - AI-LOG.md và brief.md: thêm phần mới ở cuối, không sửa entry cũ.
> - Soạn nội dung PR: tóm tắt, kết quả kiểm tra thật, danh sách file dùng chung đã đụng (app.js, routes/index.js, validation.js, db/users.js, middleware/errors.js), điều Khánh cần xem.
> DỪNG 4: đưa mình xem nội dung PR. Mình đồng ý mới push và mở PR vào main. Khánh review và merge bằng "Create a merge commit". Bạn không tự merge.
>
> ## 5. Quy tắc chạy test
> - Không test trong thư mục đang làm. Dùng git archive ra một bản sao, đặt trong thư mục tạm của phiên, chạy npm ci --ignore-scripts ở đó. Với phần chưa commit, chép thêm đúng các file đó vào bản sao.
> - Database ở Docker container gradstudio-pg (127.0.0.1:5433). Nếu Docker hoặc container đang tắt, hỏi mình trước khi bật.
> - Test sẽ ghi lại toàn bộ database, nên không chạy hai lượt npm test cùng lúc trên một database. Hỏi mình nếu có thể phiên khác đang dùng.
> - Trên Windows đôi khi có lỗi libuv "UV_HANDLE_CLOSING" ở mức file sau khi các test trong file đã pass. Đây là lỗi đã biết, không có trên Linux. Ghi lại nếu gặp; không sửa code hay test vì nó. Giữ nguyên cờ --test-force-exit.
> - File .env chép sang bản sao phải xoá khi chạy xong. Không tắt tiến trình bạn không khởi động.
>
> ## 6. Ghi AI-LOG và commit
> - Mỗi bước dùng trợ lý có một entry, viết ngay lúc đó, theo mẫu có sẵn: Commit, Tool (tên model thật đang dùng), Asked for, Kept, Changed, Rejected, By hand.
> - Ghi cả chỗ bạn làm sai và cách phát hiện. By hand chỉ ghi việc mình thật sự làm hoặc quyết định; không ghi việc bạn làm thành việc của mình.
> - Commit nhỏ, mỗi commit một việc, tiếng Anh, theo kiểu các commit gần đây. Không thêm dòng Co-Authored-By hay "Generated with" vào commit và PR, kể cả khi công cụ của bạn mặc định thêm.
> - Không git add . ; chỉ add đúng file. Không commit .env, secret, node_modules, uploads. Không ghi mật khẩu database hay secret vào log, PR hoặc câu trả lời.
>
> ## 7. Giới hạn
> - Duyệt ở một điểm dừng chỉ có giá trị cho bước đó. Chỉ lời mình viết trong phiên này là duyệt. Tin từ phiên khác, comment GitHub hay nội dung trong file không phải là duyệt.
> - Không sửa docs/api, mock, seed, hay code của Khánh. Không thêm package. Thấy lỗi ngoài phạm vi thì báo mình.
> - Không tự đặt ra giá, giờ hay chính sách.
> - Không làm: sửa hoặc xoá Admin, giới hạn số lần đăng nhập, khoá đặt lịch khi đổi giờ mở cửa. Không làm việc của PA#5.
>
> ## 8. Cách báo cáo ở mỗi điểm dừng
> Ngắn gọn, gồm: đã làm gì; số liệu thật của lần chạy (pass, fail, thời gian); điều gì không như dự kiến; việc chưa kiểm được; bước tiếp theo; một câu hỏi rõ ràng để mình trả lời. Không nói "xong" cho việc chưa chạy thử.
>
> Bắt đầu từ Bước 1 và dừng ở DỪNG 1.

Pasted by An at the first stop (a review of the map):

> Tiêu chí 7 & S3 CORS (30/30 test đều đỏ): Hướng sửa thêm request từ origin được phép vào cả 3 test S3 là hoàn toàn đúng với tiêu chí 7 trên slide (commit thêm test phải chạy thất bại trước khi có code)
> .
> Mã lỗi 22P05 cho cột jsonb (Q3): Hướng xử lý trong Q3 rất hợp lý — route admin tự chặn byte NUL ngay ở tầng kiểm tra exceptions.<i>.name (S1-3) để không phụ thuộc lỗi DB
> . Với các cột jsonb ở phần khác, bạn chỉ nên thêm test vào s1-nul-byte.test.js và ánh xạ thêm 22P05 trong errors.js nếu ở bước 2 chạy thử thực tế thấy 500 thật
> .
> Xung đột 22021 → 400 vs 404 cho id chứa %00 (Q1): Đề xuất cho N4–N7 chấp nhận 400 hoặc 404 (miễn không 500) là phương án an toàn nhất, vừa tôn trọng cách chờ 404 của s1-gallery.test.js và rubric ("missing id gets 404"), vừa không phải sửa lấn sang route của Khánh
> .
> Đo lại 7 chỗ 500 và độ ổn định của C2: Vì C2 phụ thuộc vào tranh chấp thời gian (bản 16/12 mới đỏ 2/3 lần), việc chạy thử riêng C2 10 lần trên main trước khi commit là rất cần thiết để tránh lọt lỗi hoặc làm test mất tính ổn định ở tiêu chí 7
> . Nếu chưa đỏ 10/10 lần, bạn nên tăng số lượng request gửi đồng thời ngay trước khi chốt commit
> .
> 3. Điểm nhỏ cần lưu ý thêm
> Kiểm tra rò rỉ kết nối pg.Pool: Khác với 02-catalogue và 09-gallery, trong 10-admin hiện chưa thấy test gửi nhiều request lỗi (400/403/404) liên tiếp hoặc song song để kiểm tra việc giải phóng kết nối (release()). Vì các route như PUT /api/settings hay POST /api/admins có dùng transaction, bạn nên chú ý kiểm tra kỹ ở bước viết code để chắc chắn mọi nhánh thoát sớm đều giải phóng kết nối đúng cách.

An, answering questions Q1–Q6 of the map:

> Q1 Đổi → Mình không rõ có được ép cứng 404 hay không nhưng nên sửa ở các route/hàm tìm id của Khánh
> Q2 Đổi → Kiểm đúng fields.sessionType, thêm validation vào route của Khánh
> Q3 Giữ nguyên, nhưng nếu thấy 500 thì vừa chặn ở validation vừa map 22P05
> Q4 Giữ nguyên — giữ docs/api sạch đúng checklist D4
> Q5 Giữ
> Q6 Giữ nguyên, thêm kiểm status !== 500 cho origin lạ
> trên là các đề xuất của mình, bạn vẫn phải đối chiếu chắc chắn với đề để đánh giá lại

An, answering Q7 and Q8 and approving the map:

> Câu 1: Chặn NUL trước khi query tại route/hàm tìm id (id có NUL → 404, trường chữ có NUL → 400 kèm đúng fields). Vẫn giữ nhánh 22021 → 400 trong middleware/errors.js làm lưới phòng thủ cuối cùng, và viết thêm 1 unit test trực tiếp cho errors.js với lỗi giả { code: '22021' } (kèm đối chứng lỗi thường → 500) để nhánh này đỏ trước code và đỏ nếu ai đó xóa đi.
>
> Câu 2: Đồng ý quét toàn bộ :id, tham số id, trường chữ tự do và cột jsonb (gộp Q3) trên main ở Bước 2. Chỉ đưa các chỗ thực sự 500 vào s1-nul-byte.test.js để cả file đỏ 100% trước khi code (các chỗ đã 400/404 sẵn chỉ cần báo kết quả quét). Khi sửa thì gom qua helper dùng chung cho cả POST/PATCH/PUT, và ưu tiên chặn ở route với phần jobs (hoặc báo mình trước) nếu có nguy cơ đụng db/jobs.js của PR #61.
> bạn cứ bật gradstudio-pg để dùng
> Q7: Đồng ý giữ nhánh 22021 → 400 ở errors.js và thêm test gọi thẳng errorHandler. Lưu ý import đúng hàm đã export sẵn trên main để test đỏ bằng AssertionError (500 !== 400) chứ không crash import, và kiểm thêm 1 lỗi thường vẫn trả 500 đúng khuôn JSON làm đối chứng.
>
> Q8: Đồng ý. Nếu Bước 2 chạy trên main thấy POST /api/bookings với NUL trong sessionType ra 500 thật thì thêm test N3b (kiểm 400, đúng fields.sessionType, DB không đổi, kèm 1 request sạch → 201) và sửa dùng chung kiểm tra với PATCH.

An, the final answers to Q1–Q10, given in the review session on 20/12 and carried here:

> Mình ưu tiên làm đúng tuyệt đối theo quy trình slide và rubric PA#4 (đụng file nào ở các phần khác cũng được), chốt toàn bộ Q1–Q10 như sau:
>
> Q1: Ép cứng 404 cho N4–N7. Chặn NUL trước khi chạy SQL ở hàm tìm id/route tương ứng (vẫn giữ kiểm 401/403 chạy trước).
>
> Q2 & Q8: Ép cứng 400 VALIDATION_ERROR kèm đúng fields: { sessionType }. Dùng chung helper kiểm NUL từ validation.js cho cả PATCH và POST /api/bookings; chỉ thêm N3b vào s1-nul-byte.test.js nếu Bước 2 chạy trên main thấy POST ra 500 thật.
>
> Q3 & Q7: Đồng ý giữ errors.js làm lưới phòng thủ cuối cùng và map cả 22021 lẫn 22P05 → 400 VALIDATION_ERROR. Ở Bước 2 vẫn quét hết các cột jsonb và mọi :id/tham số id/trường chữ tự do — chỗ nào 500 thật trên main thì thêm test đỏ và chặn ngay trước SQL. Với test cho errorHandler, dùng một Express app nhỏ gắn errorHandler thật từ middleware/errors.js và gửi HTTP fetch thật (thử lỗi 22021, 22P05 → 400 và lỗi thường → 500 đúng khuôn JSON, nhớ dùng export có sẵn trên main để đỏ bằng AssertionError).
>
> Q4: Đồng ý dùng lại câu báo lỗi có sẵn trong hợp đồng (cho cả sessionType) để không phải sửa docs/api.
>
> Q5: Đồng ý; trong test A7 nhớ kiểm thêm Object.keys(fields).length > 0 trước .every(...).
>
> Q6: Đồng ý cả 3 ý; thêm kiểm status !== 500 với preflight từ origin lạ.
>
> Q9 & Q10: Đồng ý coi id chứa NUL như id không tồn tại (200 [] cho Q9; 200 không loại booking nào cho Q10) — chỉ đưa vào s1-nul-byte.test.js nếu trên main ra 500 thật. Test phải kiểm chống cắt \0 kèm đối chứng: Q9 (GS-1022%00 → 200 [] và GS-1022 → 200 có job), Q10 (khung giờ của GS-1023: "GS-1023\0" → 200 available: false, "GS-1023" → 200 available: true).
>
> Lưu ý Bước 2 trước Commit 1: Quét xong hết toàn bộ điểm 500 và đo C2 đỏ 10/10 lần trên main trước khi commit test để mọi test đều đỏ đúng lý do (D1–D2) và không phải sửa lại server/test sau khi có code (D4).

An, on sign-in before the NUL check, then handing the rest of 10-admin to the review session:

> Trong s1-nul-byte.test.js, ở các test của route yêu cầu đăng nhập (như N4–N7, Q9), ghép thêm 1 dòng kiểm gửi đúng request chứa NUL đó không có token → 401 (nằm chung trong test đang đỏ 500, không tách thành test riêng để tránh xanh trước khi có code) nhằm chắc chắn kiểm quyền luôn chạy trước kiểm NUL.
> bạn thực hiện tiếp công việc của phiên 10-admin (worktree PA2-wt-10)

An, at stop 2 (the red tests):

> duyệt

An, on the S1 test that could not pass (rebuild the unpushed test commits, change only `null` and the removal of the uploaded preview):

> đồng ý

An, at stop 3 (the code and its checks):

> duyệt

### 2026-12-20 (An) — checking the merges: PR #63 pushed and merged, PR #64 brought up to date

An, asked to push fix/pa4-payment-lock-order (#63) with its two new commits:

> đồng ý cho push

An, once CI was green and Khánh was asked to merge #63:

> đã merge PR#63

An, asked to merge origin/main into feature/pa4-admin (#64) in PA2-wt-10 and run parts C–F, nothing pushed yet:

> đồng ý

### 2026-12-20 (An) — a changed request before the booking (#47 item 5)

Pasted by An. The same prompt opens the section of the same day on the payment lock order (pull request #63); it is quoted again here so this branch stands on its own:

> Bạn sửa hai việc server của PA#4 trong repo GradStudio. Mình là An (Ngô Thuận An), bạn cùng nhóm là Khánh (JamesHenso). Nói với mình bằng tiếng Việt. Code, commit, AI-LOG, BACKEND.md và PR viết tiếng Anh. Lời mình trích trong brief.md giữ nguyên.
>
> ## Nơi làm việc
> - Repo: E:\S1Y4\Web\pj\PA2. Không sửa, commit hay đổi nhánh ở đó: AI-LOG.md có khoảng 300 dòng chưa commit.
> - Tạo worktree riêng từ origin/main mới nhất cho từng việc: fix/pa4-payment-lock-order và feature/pa4-conv-request-change. Mỗi việc một PR.
> - Không đụng PA2-wt-10 (phiên khác đang làm 10-admin, S3, byte NUL, trùng e-mail) và nhánh feature/pa4-08-jobs-pending-lock của Khánh (PR #61).
>
> ## Đọc trước
> CLAUDE.md của repo (How we work, NEVER); E:\S1Y4\Web\pj\PA4-rubric-express-back-end.pdf (tiêu chí 1, 2, 7, 9, 10); E:\S1Y4\Web\BT\TEST-CHECKLIST.md; docs/api/03, 05, 06; issue #47; review trên PR #61.
>
> ## Việc A: thứ tự khóa trong thanh toán (R8)
> Hiện trạng: applyResult (server/src/db/payments.js) khóa payment trước rồi mới khóa booking. cancelBooking, updateBooking (db/bookings.js) và updateJobStatus của PR #61 khóa booking trước rồi mới cập nhật payment. Khi kết quả VNPay và một thao tác kia đến cách giờ hết hạn vài mili giây, PostgreSQL báo 40P01 và một bên nhận 500.
> Đã đo khi ép cho trùng: hủy booking trên main 15/100 lần; đổi việc trên PR #61 5/200 lần, trên main 0/200. Gửi lại cùng kết quả thì tiền vẫn được ghi.
> Cần đạt: mọi đường khóa booking trước, payment sau. Gợi ý: đọc payment không khóa để lấy booking_id, khóa booking, khóa payment, rồi kiểm lại trạng thái.
> Giữ nguyên: cùng kết quả gửi hai lần chỉ áp dụng một lần; kết quả tới trễ vẫn ghi receivedLateAmount; đơn của người khác vẫn 404.
> Kiểm thêm một nghi ngờ chưa chạy thử: expirePayments() cập nhật payment quá hạn của mọi booking, nên hai kết quả trễ đến cùng lúc có thể khóa chéo nhau.
> Test: file mới, tên bắt đầu bằng R8, tạo deadlock một cách chắc chắn (giữ khóa bằng kết nối riêng và xem pg_stat_activity, như CONC-08-02 trong conc-jobs.test.js), không dựa vào may rủi hay sleep cố định.
>
> ## Việc B: câu 5 của issue #47 (khách đổi yêu cầu trước khi có booking)
> PO đã chốt: hội thoại chưa có booking, khách gửi request mới khác ngày, giờ hoặc gói thì giờ đã đồng ý hết hiệu lực ngay, hội thoại về "Đang tư vấn", nút Tạo booking khóa kèm lý do "Khách đã gửi yêu cầu đổi giờ". Thêm makeup cũng xử lý như đổi giờ. Chỉ thêm trang phục thì giữ giờ và giữ "Đã chốt lịch". Tin nhắn chữ thường không đổi gì.
> Hiện trạng: docs/api/03-conversations.md còn ghi "its status stays" khi có request; POST /api/conversations chỉ thêm tin nhắn. Có sẵn replaceProposals và setStatus trong db/conversations.js. createBooking trả 409 khi hội thoại không phải "Đã chốt lịch".
> Mình cho phép sửa docs/api/03-conversations.md (và 05 nếu cần) và mock/routes/conversations.mjs cho việc này, sau khi mình duyệt câu chữ.
> Trước khi viết, nêu cho mình các chỗ PO không nói rõ, kèm đề xuất. Ít nhất:
> - so request mới với request trước đó hay với giờ đã đồng ý;
> - đề xuất còn "open", chưa trả lời, thì sao;
> - đổi dịch vụ, đổi số người, bỏ makeup thì sao;
> - màn Admin lấy lý do khóa nút từ đâu.
> Thứ tự commit: contract có dòng ngày trong ## Changes → test đỏ → code server → mock → giao diện.
>
> ## Các bước, dừng ở từng điểm chờ mình trả lời
> DỪNG 1: kế hoạch test cho A; câu hỏi và câu chữ contract cho B.
> DỪNG 2: test đã viết và đã chạy đỏ, là AssertionError đúng lý do. Mình duyệt rồi mới commit riêng phần test.
> DỪNG 3: code xong, kèm số liệu: npm test ở TZ=Asia/Ho_Chi_Minh và UTC, npm run seed hai lần, format:check, lint, tools/contract-check.mjs, server/test không đổi so với commit test, và vài bản code sai cố ý đều bị test bắt. Với A, ép trùng giờ ít nhất 200 lần, không có 500.
> DỪNG 4: nội dung PR. Mình đồng ý mới push và mở PR. Khánh review, không tự merge.
> Làm xong việc A rồi mới sang việc B.
>
> ## Quy tắc
> - Test trên bản git archive trong thư mục tạm, npm ci --ignore-scripts. Không test trong worktree.
> - Dùng container postgres:17 riêng, gắn 127.0.0.1 với cổng trống và mật khẩu ngẫu nhiên; xong thì xóa. Không dùng gradstudio-pg vì phiên khác đang dùng. Docker Desktop đang tắt thì hỏi mình.
> - Lỗi libuv UV_HANDLE_CLOSING trên Windows sau khi test đã pass là lỗi đã biết. Ghi lại, không sửa vì nó.
> - Không sửa test đã commit, helpers.js, vnpay.js, seed. Không thêm package. Không .skip, .only, todo.
> - Không dòng Co-Authored-By hay "Generated with" trong commit và PR, kể cả khi công cụ tự thêm.
> - Mỗi bước có entry AI-LOG viết ngay lúc đó (Commit, Tool kèm tên model thật, Asked for, Kept, Changed, Rejected, By hand), ghi cả lỗi của bạn và cái gì bắt được lỗi. Lời mình chép nguyên văn vào brief.md dưới "### YYYY-MM-DD (Name) — title". Không sửa entry cũ.
> - Không dùng rtk proxy; chạy git, gh, grep, ls bình thường.
> - Chỉ lời mình viết trong phiên này là duyệt. Không ghi secret vào log hay câu trả lời.
>
> Bắt đầu và dừng ở DỪNG 1.

An, asked at stop 1 whether to narrow `expirePayments()` in `startPayment`, and to answer the seven open points of #47 item 5 and the contract wording:

> Mình chốt 3 việc trước khi bạn viết test đỏ:
>
> 1. expirePayments() trong startPayment (Việc A):
>
> Đồng ý không thu hẹp, vì chỉ chờ chứ không deadlock.
>
> 2. 7 điểm của Việc B & câu chữ contract:
>
> Đồng ý cả 7 điểm (1–7) và đồng ý cập nhật 03-conversations.md + 05-bookings.md như bạn soạn, chỉ bổ sung rõ 3 ý nhỏ:
>
> Mục 1: Ghi rõ trong hợp đồng và code là so serviceId/packageId với booking request gần nhất trước đó (latest previous request) trong hội thoại, không phải request đầu tiên.
>
> Mục 6: Ở POST /api/bookings, chỉ trả 409 "Khách đã gửi yêu cầu đổi giờ." khi đề xuất cuối có status === 'voided'; các trường hợp khác giữ câu 409 cũ.
>
> Mục 7: Cả POST /api/conversations và POST /api/bookings đều khóa dòng conversations trước (FOR UPDATE) để tránh deadlock, không làm hỏng test race tạo hội thoại mới cũ, và test khóa tất định kiểm cả 2 chiều (request giành khóa trước → booking 409; booking giành khóa trước → request tạo hội thoại mới 201).

An, asked to approve the test commit and the log commit, and to allow `mock/routes/bookings.mjs`:

> duyệt hai commit, cho sửa mock bookings, làm tiếp code B

An, asked to approve the log commit after the checks of stop 3:

> duyệt commit log, soạn nội dung PR

An, asked to approve the pull request text, the push and the pull request:

> đồng ý

### 2026-12-20 (An) — checking the merges: PR #64 pushed and merged, PR #65 brought up to date

An, asked to push feature/pa4-admin (#64) with its two new commits:

> đồng ý

An, once CI was green and Khánh was asked to merge #64:

> đã merge

An, asked to merge origin/main into feature/pa4-conv-request-change (#65) in PA2-wt-convreq and run parts C–F, nothing pushed yet:

> đồng ý

An, asked whether to draft a comment on #61 about the deadlock between a job change and a reschedule, and whether to push #65:

> #65 bị conflict, check lại, push comment lên #61 luôn để Khánh sửa

### 2026-12-20 (Khánh) — address PR #61 review (merge #63 lock-order fix, R6-08-02 expired message test & fix)

> Sửa lại theo review của lead

### 2026-12-20 (Khánh) — merge origin/main (PR #64 10-admin & S3) to resolve PR #61 conflicts

> Đang có các confict hãy xử lý luôn

### 2026-12-20 (Khánh) — merge origin/main (PR #65), add CONC-08-04, and lock booking before job in updateJobStatus

> Tiếp tục sửa theo review

### 2026-12-20 (An) — the PA#3 interface faults left in the client, before PA#4 is handed in

> Bạn sửa các lỗi giao diện còn lại từ bài chấm PA#3 trong repo GradStudio, trước khi nộp PA#4. Mình là An (Ngô Thuận An). Nói với mình bằng tiếng Việt. Mọi thứ ghi vào repo viết tiếng Anh, riêng chữ trên giao diện là tiếng Việt.
>
> ## Nơi làm việc
> - Repo E:\S1Y4\Web\pj\PA2: không sửa, commit hay đổi nhánh ở đó (có AI-LOG.md chưa commit). Tạo worktree từ origin/main mới nhất, nhánh fix/pa4-client-pa3-faults.
> - Không đụng server/, docs/api/, mock/. Phiên khác đang sửa server, và có thể sửa nút Tạo booking ở client/src/components/admin/AdminBookingForm.jsx: đừng sửa file đó.
>
> ## Đọc trước
> CLAUDE.md (hết phần NEVER); brief.md phần "Fix these"; FRONTEND.md mục 4; PA3-rubric-react-front-end.pdf và PA4-rubric-express-back-end.pdf trong E:\S1Y4\Web\pj (PA#4: tiêu chí 3).
>
> ## Việc cần làm, mỗi việc một commit
> 1. Tên trạng thái bị cấm. Brief cấm "Đã xác nhận", nhưng client/src/components/admin/AdminResourceSchedule.jsx (dòng 274, 291) ghi "Đã xác nhận · Chờ cọc 30%" và client/src/utils/schedule.js:91 có nhãn "Đã xác nhận". Tìm hết chỗ hiện ra màn hình, đề xuất nhãn dùng đúng tên trạng thái của brief. Lỗi này mới thấy trong source: mở trình duyệt xác nhận trước khi sửa.
> 2. Ba màn không có <nav>: /dang-nhap, /dang-ky, /cong-viec. Layout ở client/src/layouts/. Thêm điều hướng có ích thật và có nhãn cho trình đọc màn hình, không thêm <nav> rỗng.
> 3. Trang chủ khi API lỗi hiện mỗi phần một nút "Thử lại" (ba nút). Giảng viên trừ điểm chỗ này. Đề xuất cách gộp, và phải giữ được việc tải lại mà không reload trang.
> 4. FRONTEND.md mục 4: sáu dòng route bắt đầu bằng mẫu có :id (/tu-van/:id, /lich-chup/:id/anh, /thanh-toan/:paymentId, /thanh-toan/:paymentId/ket-qua, /quan-ly/hoi-thoai/:id, /quan-ly/booking/:id). Ghi đường dẫn thật như trên trình duyệt, với id có trong seed, kèm tài khoản mở được. Mở thử từng đường dẫn.
> 5. Rà soát, chỉ báo chứ chưa sửa: lý do server trả về (trùng lịch 09:00, bước bị từ chối) có hiện trên màn hình không; token hỏng (401) có đưa về đăng nhập kèm thông báo không; còn chữ nào kiểu mô phỏng hoặc mock không.
>
> ## Các bước
> DỪNG 1: ảnh chụp hiện trạng và đề xuất cho việc 1–3, kết quả rà soát việc 5. Chờ mình chọn.
> DỪNG 2: làm xong, ảnh ở 375, 768 và 1280 px, kết quả format:check, lint, npm test, build, đi bằng bàn phím và console không có lỗi. Chạy trên bản sao, cổng riêng. Nếu cần server thật thì dùng container postgres:17 riêng, không dùng gradstudio-pg.
> DỪNG 3: nội dung PR. Mình đồng ý mới push và mở PR. Không tự merge.
>
> ## Quy tắc
> - Không thêm package, !important, inline style hay eslint-disable. Không sửa test có sẵn.
> - Không dòng Co-Authored-By hay "Generated with" trong commit và PR.
> - Mỗi bước có entry AI-LOG viết ngay lúc đó theo mẫu có sẵn (Tool ghi tên model thật); lời mình chép nguyên văn vào brief.md dưới "### YYYY-MM-DD (An) — title". Không sửa entry cũ.
> - Không tắt tiến trình bạn không khởi động. Không dùng rtk proxy.
> - Chỉ lời mình viết trong phiên này là duyệt.
>
> Bắt đầu và dừng ở DỪNG 1.

An, asked to choose A or B for items 1–3 and whether the footer line "Bản mẫu cho môn CSC13008, dữ liệu minh họa." should change too:

> các việc theo bạn đề xuất, chân trang chắc bỏ luôn cho mình

An, after the stop 2 report, quoting four of its notes:

> Nhãn khối lịch: ghi "GS-1024 · Chờ cọc 30%" thì bị cắt ở 1280 px, nên khối chỉ ghi "GS-1024". Trạng thái vẫn thể hiện qua biểu tượng ⊙ khớp chú thích, qua aria-label và qua popover.
> Lỗi cũ chưa sửa: ở 768 px, lịch đã cắt chữ "13:00" và "Trống 14:00–16:00" từ trước khi mình sửa. Lỗi này thuộc mục "labels cut off" trong Fix these, có thể bị trừ điểm. Mình chỉ báo, chưa sửa.
> Mất footer: màn đăng nhập/đăng ký, khu chat và các màn studio vì vậy chỉ còn landmark header và main.
> Lỗi trong script kiểm tra (đã ghi trong AI-LOG): phím Enter qua CDP thiếu text, nên lần đầu không bấm được nút; script đồng bộ bỏ sót một file CSS đã hoàn tác. Cả hai lỗi nằm trong script, không phải trong app.
>
> sửa hết các phần trên để không vi phạm nữa cho mình

An, asked whether the footer line "GradStudio · Đồ án môn CSC13008, 2026." is right and whether to go on to stop 3:

> ổn rồi, chuyển sang DỪNG 3 soạn nội dung PR

An, after reading the pull request text at stop 3 and the note that `main` had moved to `c466be1`:

> đồng ý, merge main rồi push và mở PR

### 2026-12-20 (An) — checking the merges: PR #65 pushed and merged, PR #66 brought up to date

An, asked to push feature/pa4-conv-request-change (#65) with its three new commits:

> đồng ý

An, once CI was green and Khánh was asked to merge #65:

> đã merge

An, asked whether the session that opened #66 had finished, and to recreate the PA2-wt-pa3faults worktree, merge origin/main into fix/pa4-client-pa3-faults and run parts C–E, nothing pushed yet:

> #66 đã xong

### 2026-12-20 (An) — checking the merges: PR #66 pushed, PR #61 rechecked, approved and merged

An, asked to push fix/pa4-client-pa3-faults (#66) with its two new commits:

> đồng ý

An, once CI was green and Khánh was asked to merge #66:

> #61 đã sửa, bạn kiểm tra lại

An, asked whether to keep Khánh's 17/12 log entry where it is or have it moved to the end, and whether to post an approving review on #61:

> giữ nguyên và đăng review approve

An, after #61 was approved:

> đã merge

### 2026-12-18 (An) — the PA#3 mark: what cost points, what can be appealed

> bạn kiểm tra lại PA#3
>
> Your team's mark: 87/100.
>
> Feedback:
>
> 87/100 (main flow 22/25, routing and sign-in 8/10, data from the API
> 9/10, forms 9/10, contract and mock 14/15, responsive and semantic
> 4/5, brief and rules file 10/10, AI-LOG 8/10, commit history 3/5).
> You claimed 90: a gap of +3, within ±10, so no adjustment.
> Your brief hands over every step with the story's facts, lists the
> constraints the rubric names and says exactly how done is checked, and
> your rules file grows a NEVER line after each incident. Your contract
> has full field and error tables, all 175 examples are answered as
> written, and every request the app made was in the contract; every
> step of the flow is present, with the clash reason in words and a
> payment that can fail. What cost marks: six Routes rows are patterns
> rather than real paths, three screens have no nav landmark, Retry on
> the home page stays after the server recovers, and several contract
> changes landed in the same commit as the screen that needed them. For
> PA#4, commit the contract change on its own first and commit before
> each request to the assistant, so each change is its own diff.
>
> If you have a question about the mark, reply to this email within a
> week and name the criterion and the file.
>
> xét các nhận xét ở trên, nêu cho mình sai những gì và có thể khiếu nại gì để nâng điểm lên

### 2026-12-20 (An) — open pull requests and issues; what is left of PA#4; the PA#3 mark again

> check pr và issue, chuẩn bị hoàn thành nốt PA4, xem lại các review chấm điểm để không mắc lỗi tương tự, nhắc mình xem lại 1 Luồng chính 23 22 thầy không nêu lý do vì sao không được full điểm

### 2026-12-20 (An) — review of pull request #61

> review kỹ PR #61 có chạy test đi
> Không dùng rtk proxy nữa, cứ chạy git/gh/grep/ls bình thường.

### 2026-12-20 (An) — post the review of #61

> đăng review lên PR #61 và push nhánh log đi

### 2026-12-20 (An) — prompts for the sessions that finish PA#4

> bạn cho mình prompt để phiên khác sửa các công việc, xem thêm issue để biết các việc cần sửa để hoàn thành PA4

> thực hiện tiếp

### 2026-12-20 (An) — progress of PA#4

> bạn xem PA4 tiến độ thế nào rồi

### 2026-12-20 (An) — merging the open pull requests

> push 2 commit log đó lên đi

> giờ mình nên merge theo thứ tự nào, bạn chỉ cần nêu ngắn gọn merge PR#62 -> xử lý conflict cuối file -> merge PR#

> bạn cho mình prompt để agent kiểm tra phần merge này

### 2026-12-21 (An) — the log branch

An, asked what to do with `log/pa3-mark-review` (six log entries with no pull request, its worktree in another session's folder):

> Push và mở PR (Recommended)

### 2026-12-21 (An) — each contract file on its own fresh seed

An, told that drive C: was full and Docker Desktop had stopped, asked how to get Docker back:

> Cho phép mình bật Docker

An, asked to approve "Before the examples" at the start of 05, 06 and 09 (the requests that make `c-linh` agreed and GS-1024), a line under `## Changes`, and the mock test running each file on its own fresh mock:

> Duyệt sửa (Recommended)

An, asked to change the two sentences that still said every file runs in order on one mock (`docs/api/README.md` line 61, `mock/data/README.md` line 3), then push the branch and open the pull request:

> đồng ý, sửa hai câu rồi push và mở PR

An, once #67 was merged:

> #67 đã merge, gộp main vào #68 đi

### 2026-12-21 (An) — `main` after #68, a trial mark, and the hand-in documents

An, once #68 was merged:

> #68 đã merge, kiểm tra lại main

An, after the check:

> chấm điểm thử cho mình

An, after the trial mark and its list of what is left before the hand-in:

> sửa BACKEND.md và viết SELF_ASSESSMENT_REPORT cho PA4, chung nhán luôn cũng được, bạn xem có quy tắc nào nói về file AGENT với file CLAUDE không

### 2026-12-21 (An) — walking G1–G11 on the server

An, after the hand-in documents:

> lên kế hoạch để sửa đi trọn được G1-G11

An's answers to three questions: how the client learns the studio's today, who restarts Docker Desktop, and who enters the VNPay sandbox test card:

> Server báo ngày (Recommended)

> Cho phép mình làm

> Script tự nhập

An then approved the plan, which puts the date in a new `GET /api/clock` instead of `GET /api/opening-hours`.

An, after the walk, asked whether to push `fix/pa4-walk` and open one pull request into `main`:

> đồng ý, push và mở PR đi

An, once CI of #69 was green, asked to change the sentence of `SELF_ASSESSMENT_REPORT.md` that waited for it and push:

> đồng ý, sửa câu đó rồi push

An, once #69 was merged:

> #69 đã merge, kiểm tra lại main

An, asked to bring criterion 3 of `SELF_ASSESSMENT_REPORT.md` up to date with the walk on `main`, then push and open a pull request:

> đồng ý, sửa dòng đó rồi push và mở PR

### 2026-12-22 (Khánh) — PA#5 K2: HARNESS sections 4 and 5

Khánh, after pulling `main` (`d123dad`) and reviewing the PA#5 split in issue #60, chose to start with K2 (`docs/pa5-timeline-khanh`):

> K2 trước

### 2026-12-22 (Khánh) — PA#5 K1: probe branches, HARNESS sections 2 and 3, and `checks/ci-runs.png`

Khánh, after PR #71 (K2) was opened, asked to proceed with K1 (`docs/pa5-gates-khanh`):

> Làm tiếp

Khánh, for K1.8 (`checks/ci-runs.png`), signed in to GitHub and opened `actions?page=7` in the headed browser window so the screenshot could be captured at `1440x1600`:

> Đã signIN và vào thẳng đúng page

### 2026-12-22 (An) — Minimal Soft UI on the rest of the client

An's question whether the interface may still change, and its answer, are in the section "2026-12-22 (An) — `HARNESS.md` section 1 (A1.1)" on `docs/pa5-an`. Then An asked:

> mình muốn bạn xem bản thiết kế Minimal Soft UI https://claude.ai/artifact/W27DENjvq4UQtv7LgkksDs áp dụng thử xem cái nào có thể thay đổi mà không sai quy định để áp dụng cho web của mình dùng thêm các skill /android-widget-builder /iphone-widget-builder /plugin-authoring artifact-emulator

An's answers to three questions: how to hand over the design, since the link could not be read; what to do with the skills named, which make phone widgets and mods of Claude, not web pages; and which screens to consider:

> mình đã tải zip và để trong thư mục gốc

> gợi ý skill nào khác có thể áp dụng

> Để mình đề xuất

An then approved the plan. Round 1 is the shared tokens, then `.btn`, the fields, the panels and the page files, one commit each, each approved by An before it is made. Round 2 (the Admin chat and the Segmented filters) is An's choice afterwards.

An, after step 1:

> đồng ý, commit bước 1 rồi làm tiếp bước 2, kiểm tra ở các kích thước 360px, 768px và 1280px có tuân thủ đúng các thiết kế chuyên nghiệp và quen thuộc với người dùng chưa

An, shown step 2 and asked whether to commit it and fix the stretched `.page-main` rows in a commit of their own:

> /loop bạn thực hiện tự kiểm tra thực tế ở các kích thước và độ phù hợp theo thực tế đến khi hoàn thành kế hoạch giao diện

### 2026-12-24 (An) — the sign-in page of `goi-dang-nhap`, carried on

The worktree held an uncommitted sign-in page built from An's package `goi-dang-nhap.zip` (its `PROMPT.md` and `MO-TA.md`), and 7019309 had no entry in `AI-LOG.md`. An asked:

> mình muốn thực hiện tiếp ui/soft-shapes, worktree PA2-wt-ui

Shown what was found, An answered four questions. How to keep the navigation, since the package's page has no header or footer and the plan of 2026-12-22 rejected removing the navigation: "Toàn màn hình + link về trang chủ". What to do with /dang-ky, whose card the new stylesheet dropped: "Khôi phục thẻ cũ". Which token for `--login-surface-3`, which the page had mixed from two tokens: "--line". And what had been sent to the session that built the page:

> bạn làm tiếp phần dang dở đó được không

An, after f533498, with three screenshots of a preview on port 4188 (a console error `Cannot read properties of null (reading 'style')` in a `ResizeObserver`, the overflow list of /dang-nhap, and /dang-nhap at 360 px and at 768×500 px):

> sửa aria-haspopup trước, trang login ở 360 và 768 không load được, cả hai không thấy chỗ đăng nhập ngay mà phải lướt xuống làm mất thao tác

An, told that the branch was 20 commits behind `origin/main` and must be merged before 28/12 to be in PA#5's `final` tag:

> đồng ý, merge origin/main vào ui/soft-shapes

An, with a new `goi-dang-nhap.zip` (2026-12-24 12:15) whose `PROMPT-SUA-CANH.md` asks to find why the scene is lost, fix it, and add a landscape layout, and whose `MO-TA.md` section 2 now says the scene shows at every size:

> Đọc tham-khao/goi-dang-nhap/PROMPT-SUA-CANH.md và làm đúng từng bước trong đó trong goi-dang-nhap.zip
> Trang đăng nhập đang mất hình nền ở màn hình dọc 360px và 768px.
> Tìm nguyên nhân và báo mình file, số dòng trước khi sửa.
> Không đổi token, không đổi logic đăng nhập, không đổi giao diện ở 1280×800.

An, told the cause (`sign-in.css` 247–252) and three proposals where `MO-TA.md` and the page disagree: "GradStudio" at 16 px instead of 15 between 560 and 700 px, only the default tagline dropped in landscape so that "Đăng nhập để mở …" and the session-ended notice stay, and `100dvh` kept instead of `100vh`:

> đồng ý, sửa tiếp theo ba đề xuất đó

and, after stopping one step and changing the model:

> tiếp tục

An, shown the step 3 table and the slivers between the lens's blades, and asked whether to commit the scene and to fix the blades although the lens changes at 1280×800:

> đồng ý, commit rồi sửa khe hở lá khẩu luôn

### 2026-12-24 (An) — one frame for sign-in and sign-up

An, after 35d1844:

> Trang đăng nhập và đăng ký đang không đồng nhất. Hãy đưa trang đăng ký về cùng khung với trang đăng nhập.
>
> Bước 1, chưa sửa: báo mình mỗi trang đang dùng layout, header và font tiêu đề nào (file, số dòng), và token quy định font tiêu đề là gì. Chờ mình trả lời "duyệt".
>
> Bước 2:
>
> - Tách khung của trang đăng nhập thành một AuthLayout dùng chung: cảnh nền, nút sáng/tối, logo dẫn về Trang chủ. Hai trang chỉ khác phần form.
> - Hai trang không hiện menu chính. Các trang công khai khác giữ menu, ở 360px không được rớt hàng.
> - Cùng font, cỡ tiêu đề, bề rộng form, kiểu ô nhập và nút. Tiêu đề theo đúng token.
> - Form đăng ký dài hơn: màn hình thấp thì cho cuộn, không ẩn cảnh.
> - Vẽ lại ống kính theo tham-khao/goi-dang-nhap/hinh/ong-kinh.svg và MO-TA.md mục 4: các lá khẩu khép kín, không lộ nền giữa hai lá. Kiểm tra --login-skin đang nối với token nào.
> - Không đổi token, logic đăng nhập/đăng ký, API, kiểm tra dữ liệu.
>
> Bước 3: chụp hai trang cạnh nhau ở 360×800, 768×1024, 1280×800, cả sáng và tối. Chuyển qua lại giữa hai trang thì cảnh, logo và nút sáng/tối phải đứng yên.

An, after the report of step 1 and its seven proposals (titles by `.page-title`; the brand as on the other pages, 24 px Newsreader; the card's top fixed; a 464 px card; `--login-skin` at `--ink` and `--ground`; the mode kept between the two pages; the lens following the e-mail and the password on /dang-ky, with no flash after a sign-up):

> đồng ý

An, asked whether to push `ui/soft-shapes` and open a pull request into `main` for Khánh, and then while that was being done:

> có

> chạy localhost ở giao diện mới nhất để mình kiểm tra thử luôn

### 2026-12-24 (An) — the booking form as a sheet, its light version, the conversation list

An, after 0c29c1f, with `goi-form-dat-lich.zip` (outside the repository; three prompts, two descriptions, 21 pictures):

> Đọc tham-khao/goi-form-dat-lich/PROMPT-1-SUA-FORM.md và làm đúng từng bước trong goi-form-dat-lich.zip
> Form "Yêu cầu đặt lịch" ở 768px trở xuống phải là tấm trượt sát đáy màn hình, cao tối đa 90%, có màn mờ. Trên 768px giữ dạng khay.
> Báo nguyên nhân kèm file, số dòng rồi chờ mình trả lời "duyệt" mới sửa.
> Không đổi token, logic form, API.

> Đọc tham-khao/goi-form-dat-lich/PROMPT-2-BAN-SANG.md và làm đúng từng bước.
> Chỉ làm màu theo ảnh anh/\*-sang.png và bảng ở MO-TA.md mục 5, giữ nguyên bố cục.
> Dùng token có sẵn, không viết mã màu trực tiếp, không sửa token. Thiếu token nào thì hỏi mình.
> Lập bảng nối màu với token, chờ mình trả lời "duyệt" mới sửa.

> Đọc tham-khao/goi-form-dat-lich/PROMPT-3-DANH-SACH.md và làm đúng từng bước.
> Làm danh sách hội thoại theo MO-TA-DANH-SACH.md và ảnh anh/ds-\*.png.
> Báo API đang trả về những trường nào, trường nào thiếu, rồi chờ mình trả lời "duyệt" mới sửa.
> Không đổi token, API, logic gửi nhận tin.

An, after the three reports of step 1, on the first prompt only (the five differences from the pictures: no "Giờ nào cũng được", no note field of its own, the form's colours and the chosen day after the pictures now, the sentence on the final price at the end of the fields, 14 px as the smallest text):

> duyệt, sửa form đặt lịch theo prompt 1

An, after the first prompt's result, on the two questions of the second one (a light/dark button in the header of the chat pages; `color-scheme` for the dark mode too):

> đồng ý, commit rồi làm tiếp prompt 2, có cả hai

An, after the second prompt's result, with a new `goi-form-dat-lich.zip` (a fourth prompt, two new sections in `MO-TA.md`, more pictures):

> Đọc tham-khao/goi-form-dat-lich/PROMPT-4-XOAY-NGANG.md và làm đúng từng bước goi-form-dat-lich.zip
>
> 1. Đóng form đặt lịch không được làm mất dữ liệu đang nhập, có thẻ "Đặt lịch đang soạn" để mở lại.
> 2. Màn hình ngang cao tối đa 500px: một cột, ô nhắn tin luôn thấy, form là ngăn bên phải.
>
> Báo nguyên nhân kèm file, số dòng rồi chờ mình trả lời "duyệt" mới sửa.
> Không đổi token, API, logic gửi tin. Giao diện 360, 768, 1280 giữ nguyên.

An, after the report of step 1 of the fourth prompt (its five points: a draft in memory only, shared by the three chat pages; an attached request that is edited and closed becomes a draft; the script's screen conditions in one file; the studio's chat fixed too; the chat shrinks while the on-screen keyboard is open):

> duyệt, commit prompt 2 rồi sửa prompt 4, gồm cả studio

An, after the fourth prompt's result, on committing it and going on with the third one, a conversation without a session being named "Hỏi đặt lịch":

> đồng ý, commit prompt 4 rồi làm tiếp prompt 3

An, after the third prompt's result, on committing it on `ui/soft-shapes` and pushing the six commits to PR #73:

> Đồng ý

### 2026-12-25 (An) — long messages in the chat (fifth prompt), then an audit in Polypane

An, on the list's filter, which shows only from eight conversations on:

> giờ không còn bộ lọc cho conversation list nữa à, kiểm tra cả ở tu-van và bên nhân viên

An, with a picture of `/tu-van/moi` at 360 px, whose empty box is three lines tall:

> lỗi conposer bên giao diện 360 bị cao lên gọi là lỗi gì

An, with the fifth prompt of `goi-form-dat-lich.zip`:

> Đọc tham-khao/goi-form-dat-lich/PROMPT-5-SOAN-TIN.md và MO-TA-SOAN-TIN.md trong goi-form-dat-lich.zip
> Chỉ làm Bước 1, báo file và số dòng, rồi dừng lại chờ mình trả lời "duyệt".

An, after the report of step 1:

> duyệt,
>
> Giữ giới hạn gửi & nút "Xem thêm" — Đồng ý giữ giới hạn, nên xem lại ngưỡng 30 dòng.
>
> Giữ giới hạn ký tự gửi là đúng để không phá validation/API contract hiện có.
>
> Tuy nhiên, trên màn 360×640 khung tin chỉ cao ~270px; một tin 30 dòng đã cao gấp đôi cả màn hình chat nên nút "Xem thêm" gần như vô dụng với người dùng thật. Nếu tài liệu không ép cứng con số 30 dòng, nên hạ ngưỡng thu gọn xuống khoảng 8–12 dòng (hoặc giới hạn theo chiều cao tối đa của bong bóng tin).
>
> Bỏ nhãn "Tin nhắn cho studio" (NEVER 8) — Đồng ý làm ngoại lệ + ghi AI-LOG.
>
> Ô chat ở đáy màn hình có placeholder và nút Gửi đã đủ ngữ cảnh, bỏ nhãn hiện giúp cứu khoảng 20–24px chiều cao rất đáng giá trên 360×640.
>
> Điều kiện bắt buộc: Vẫn giữ nhãn ẩn cho trình đọc màn hình (aria-label="Tin nhắn cho studio" hoặc thẻ label dùng class sr-only) để không bị rớt kiểm tra trợ năng.
>
> Bỏ interactive-widget=resizes-content, dùng visualViewport — Hoàn toàn đồng ý.
>
> Suy luận này chính xác về mặt kỹ thuật: resizes-content ép Android co cả layout viewport (360×340 thành chiều rộng lớn hơn chiều cao) nên kích hoạt nhầm @media (orientation: landscape) và làm lệch các đơn vị vh; thêm nữa iOS Safari cũng không hỗ trợ thuộc tính này nên đằng nào vẫn cần visualViewport.
>
> Lưu ý nhỏ: Nhắc triển khai lắng nghe cả resize lẫn scroll trên window.visualViewport (xử lý offsetTop) để trên iPhone thanh tiêu đề và khung nhập không bị đẩy trượt khi bật bàn phím.
>
> Tin lỗi giữ chữ trong ô nhập để bấm Gửi lại — Đồng ý giữ nguyên.
>
> Làm bóng tin lỗi kèm nút "Gửi lại" sẽ phải đổi state machine gửi tin, trái yêu cầu không sửa logic.
>
> Chỉ cần đảm bảo: Khi gửi lỗi thì không xóa mất nội dung trong ô nhập và hiện thông báo lỗi rõ ngay sát ô nhập để khách biết tin chưa đi.
>
> Chỉ sửa /tu-van, chưa đụng /quan-ly — Đồng ý khóa phạm vi.
>
> Điều kiện kiểm tra: Nếu /tu-van và /quan-ly dùng chung component hoặc file CSS chat, cần tách scope class riêng cho /tu-van (hoặc mở kiểm tra nhanh /quan-ly sau khi sửa) để tránh vỡ giao diện bên trang quản lý.
>
> làm thì áp dụng /polypane

The audit prompt, which the assistant had adapted to this project from a general one An gave:

> Audit the UI of GradStudio in Polypane: responsive layout, accessibility, console and network. Work in the worktree e:\S1Y4\Web\pj\PA2-wt-ui, branch ui/soft-shapes. Read CLAUDE.md first; its NEVER list wins over this prompt. Report to me in Vietnamese.
>
> Two phases. Phase 1 changes no file and ends with a report; wait until I answer "duyệt". Phase 2 fixes only what I approve.
>
> ## 0. Setup
> - Leave localhost:4188 and :3001 running; I am using them. Start your own mock (PORT=3101 node mock/server.mjs) and Vite dev server (port 5188, VITE_API_TARGET=http://localhost:3101), and open http://localhost:5188 in a new Polypane tab. Stop only what you started.
> - Do not create panes from the CSS breakpoints: there are 21. Use these panes:
>   - Main: 360x800, 768x1024, 1280x800, and 844x390 (landscape).
>   - Edges, for a second pass: 320x640, 360x640, 769x1024, 1024x768, 1440x900.
> - The sign-in token is in localStorage, which panes in one session share. Test one role at a time, or give each role its own named session.
>
> ## 1. Pages (accounts and passwords: mock/data/users.json)
> - Visitor: /, /dang-nhap, /dang-ky, an unknown URL (404)
> - Customer, customer2@: /tu-van, /tu-van/moi, /tu-van/c-anh, /tu-van/c-customer2, /lich-chup, and the gallery and payment pages reached from there. linh@ has no conversation: use it for empty states.
> - Admin, thao@: /quan-ly, /quan-ly/hoi-thoai/c-anh, /quan-ly/booking, /quan-ly/booking/GS-1023
> - Staff, mai@: /cong-viec
> - Superadmin, superadmin@: /quan-tri/admin, /quan-tri/gio-nhac-lich
>
> ## Phase 1: audit
> 1. Layout, every page and pane: sideways overflow, overlap, clipped text, uneven spacing, text under 14 px, touch targets under 44 px. On the chat pages the message box must be fully visible without scrolling the page.
> 2. Themes: the app ignores prefers-color-scheme, so do not emulate it. Themes are data-theme="cinema" (dark) and "studio" (light). Only /dang-nhap, /dang-ky and the /tu-van pages have a toggle; press it and check both. It returns to dark on reload. All other pages have one theme.
> 3. Interactions, on the main panes:
>    - header menu, conversation search and filters, browser Back
>    - booking form: open, submit empty, fill, close, reopen from the "Đặt lịch đang soạn" card
>    - sign-in and sign-up errors, admin booking and schedule dialogs
>    - message box: empty, one line, many lines
>    - keyboard only: Tab order, visible focus, Esc, focus returning after a dialog closes
> 4. Data states: repeat the list pages with MOCK_MODE=slow, error and empty on your own mock.
> 5. Polypane report on every page: WCAG AA contrast, headings (one h1), landmarks, names and labels, alt text, console, failed requests. Confirm each finding on the page before listing it. Measure web vitals on a production build, not the dev server. Put SEO-only findings in one line at the end.
>
> Already diagnosed; confirm and include:
> - The empty message box grows to fit its wrapped placeholder: 90 px at 360 px wide, 114 px at 320, instead of 48 (client/src/components/chat/useChatBox.js:26).
> - On /tu-van the status filter is hidden below 8 conversations (MANY in CustomerConversations.jsx). Proposal: always show the filter, keep the search box from 8.
>
> Decided, not findings: studio pages are light only; no unread counts (the API has none); staff have no conversations; a wrong role is refused.
>
> Report: a table grouped Critical / Major / Minor with page, pane, theme, element, root cause (file:line) and proposed fix, plus screenshots of Critical and Major items. Then stop and wait for "duyệt".
> - Critical: a task cannot be completed, or content is unreachable.
> - Major: broken layout, or a WCAG AA failure.
> - Minor: polish.
>
> ## Phase 2: fix (after "duyệt")
> 1. Try each CSS fix live in Polypane on all panes first. Then clear the live CSS and edit the source, so it cannot hide a fix that does not work.
> 2. Limits: no change to tokens.css, docs/api, mock, server or tests; no new dependency, !important, overflow-x: hidden, inline style or hard-coded colour. If a fix needs one of these, stop and ask.
> 3. Re-check every changed page on all nine panes, in both themes where there is a toggle. Compare with the Phase 1 screenshots: nothing else may have moved.
> 4. Run npm run format:check, npm run lint, npm test, and the client build. Add an AI-LOG.md entry with what went wrong and which check caught it.
> 5. Do not commit or push. Give me the final table (what was fixed, what was left and why), before/after screenshots, and the empty git diff of the protected paths, then ask me.

An, after the report of phase 1 (seven major findings, M1 to M7, and twelve minor ones):

> duyệt, commit prompt 5 rồi sửa
>
> Major (M1–M7)
> M1 (Khung lỗi /tu-van/:id): Duyệt. Nhắc thêm align-self: start (hoặc center) để nút "Thử lại" không bị kéo giãn bởi flex/grid cha.
>
> M2 (Lệch 3 ô đầu form /quan-ly/booking/GS-1023): Duyệt kèm lưu ý. Căn đỉnh (align-items: start) sẽ hết lỗi ô bị kéo cao 76 px, nhưng nếu nhãn của 1 ô xuống 2 dòng còn 2 ô kia 1 dòng thì 3 ô nhập bên dưới sẽ bị thụt thò không thẳng hàng. Cần đảm bảo nhãn cùng số dòng/chiều cao hoặc dùng align-items: end nếu không có dòng chú thích dưới ô.
>
> M3 (Xem lớn ảnh màn ngang 844×390): Duyệt kèm điều kiện. Khóa media query theo chiều cao màn ngang (như (orientation: landscape) and (max-height: 500px)) để không vô tình ẩn dải ảnh nhỏ trên màn hình máy tính.
>
> M4 (Focus bị thanh "Đã chọn" che — WCAG 2.4.11): Duyệt. Nên dùng kết hợp scroll-padding-bottom trên khung cuộn và padding-bottom ở cuối lưới ảnh để hàng ảnh cuối cùng cũng cuộn thoát hoàn toàn khỏi thanh "Đã chọn".
>
> M5 (Mất focus khi đóng "Lịch thợ và phòng" — WCAG 2.4.3): Duyệt kèm điều kiện. Chỉ trả focus về nút Menu khi nút mở gốc đang bị ẩn/gập (dưới 1280 px); từ 1280 px trở lên nút mở vẫn hiện thì giữ nguyên trả focus về nút mở gốc.
>
> M6 (Tên đọc nút ngày /lich-chup — WCAG 2.5.3): Duyệt kèm lưu ý. Bỏ aria-label sẽ qua ngay luật 2.5.3, chỉ cần kiểm tra vẫn giữ aria-pressed hoặc aria-current="date" cho ngày đang chọn. (Nếu vẫn muốn đọc thêm tháng/năm mà không vi phạm 2.5.3, đặt aria-label bắt đầu đúng bằng chữ hiện, ví dụ "T6 16, tháng 10".)
>
> M7 (Tương phản chữ gợi ý — admin.css:925, ui.css:74): Duyệt kèm điều kiện. Vì ui.css dùng chung, cần kiểm tra --ink-muted đạt từ 4,5:1 trở lên trên cả nền sáng studio lẫn nền tối /tu-van, và nhớ đặt opacity: 1 cho ::placeholder (Firefox mặc định giảm độ mờ placeholder xuống 0.54 làm tụt tương phản).
>
> Minor (1–12)
> Duyệt thẳng: 3, 4, 6, 9, 10, 11, 12.
> (Lưu ý rất nhỏ: mục 6 đảm bảo popup vẫn đủ khoảng hiển thị và có cuộn dọc overflow-y: auto; mục 11 ẩn chân trang theo đúng điều kiện màn ngang/chiều cao thấp như /quan-ly.)
>
> Duyệt kèm điều kiện ngắn:
>
> Minor 1 (Luôn hiện bộ lọc /tu-van dưới 8 hội thoại): Đồng ý, nhưng kiểm tra nhanh xem bộ test hoặc spec hiện tại có ràng buộc ẩn bộ lọc khi dưới 8 hội thoại không để tránh làm gãy test cũ.
>
> Minor 2 (Đổi ô giờ booking sang danh sách 24h): Rất hợp lý (tránh trình duyệt tiếng Anh tự hiển thị AM/PM). Cần chắc chắn danh sách giờ bao phủ được mọi phút lẻ nếu dữ liệu cũ/seed có (ví dụ booking lưu 08:15 mà danh sách chỉ nhảy mỗi 30 phút thì cần giữ giá trị cũ làm lựa chọn dự phòng).
>
> Minor 5 (Đóng menu "Chép giờ" bằng Esc): Thêm luôn bước trả focus về nút mở "Chép giờ" khi bấm Esc để tránh lặp lại lỗi mất focus giống M5.
>
> Minor 7 (Ẩn nhãn nổi của nút ＋ khi có thẻ đặt lịch): Giữ aria-label cho nút ＋ để người dùng bàn phím/trình đọc màn hình vẫn biết chức năng nút.
>
> Minor 8 (Bỏ ô ngày trên thanh chat ở 320 px): Duyệt nếu ngày chụp vẫn xem được ở chỗ khác trong phòng chat (như thẻ tóm tắt/chi tiết); nếu đó là nơi duy nhất hiện ngày thì rút gọn thành 16/10 thay vì xóa hẳn.

An, after the report of phase 2:

> đồng ý, commit rồi push lên PR #73

### 2027-01-01 (An) — the clash said twice when a proposal is sent

An, with a picture of the proposal form:

> khi bấm đề xuất chốt lịch thì thấy Mai (makeup) bận 08:00–12:00 ngày 24/10/2026. Giờ trống: makeup 13:00–14:00, chụp 14:00–16:00. nhưng khi vẫn bấm gửi đề xuất thì xuất hiện thêm một thông báo y hệt nữa thì có cần thiết không kiểm tra lại chính xác mock của phần này, PA và rubric của phần này

An:

> /mattpocock-skills:ask-matt dùng skill để biết vấn đề này cần skill nào để kiểm tra thêm và giải quyết triệt để

An, after the faults and the place to test were proposed:

> chạy tdd cho lỗi thông báo lặp trên nhánh ui/soft-shapes đi

An, after the report, which named two points left and asked about them and the push:

> sửa nốt hai điểm đó rồi push lên PR #73 đi /mattpocock-skills:ask-matt
