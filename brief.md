# brief.md — PA#3, GradStudio front end on a contract and a mock

Team: Ngô Thuận An (23120206), Nguyễn Hữu Khánh (24120340).

This file replaces the PA#2 brief, which stays in the history (tag `pa2-submitted`). Part 1 is the hand-over every PA#3 request starts from: the assistant reads it with `CLAUDE.md` and follows `docs/api/`. Part 2 holds the prompts as given, in order, in the language they were sent; notes in English were added by the team.

## Part 1 — the hand-over

### The task

Build the whole main flow of GradStudio as a React app in `client/`, for the four roles, against our own contract in `docs/api/` and our mock in `mock/server.mjs`. The PA#2 pages are the starting point for the look; the PA#3 rubric gives 0–7 for re-rendering them, so every screen must work on API data.

| Step | Who | What must work |
|---|---|---|
| G1 | Visitor | Home and catalogue: services, packages and prices, extras, sample photos, reviews. No sign-in |
| G2 | Everyone | Sign in with a demo account, land on that role's home, sign out |
| G3 | Customer | Chat, or send a booking request (shoot type, preferred date and time, extras such as make-up or costume rental); what was sent appears in the conversation |
| G4 | Admin | Conversation list with *Chưa trả lời, Đang tư vấn, Đã chốt lịch, Hoàn thành*; open one and reply |
| G5 | Admin | Clash check for a time, the people and the room: clash or not, why (Mai busy 08:00–12:00, so 09:00 clashes), which time is free, in words; propose a time in the chat |
| G6 | Customer, then Admin | The customer agrees or declines in the chat; until then *Tạo booking* is disabled and says why; after agreement the booking is created, linked to the conversation, in *Chờ cọc 30%* |
| G7 | Customer | *Lịch chụp của tôi*: bookings, status, package, agreed times, price, deposit, remainder; the deposit through the test gateway route: success → *Đã đặt lịch*, failure → still *Chờ cọc 30%* with a message; reminders with their time, channels and e-mail status |
| G8 | Staff | Assigned work: when, where, what; update a job's status; add preview photos to the booking |
| G9 | Customer | Gallery: choose photos, no more than 30; pay the remaining 70%; once the file link is there, *Nhận ảnh* → *Hoàn thành* |
| G10 | Admin | Bookings with payment status; change or cancel with the clash check at the new time; add the final file link |
| G11 | Superadmin | Admin accounts (list, create); settings: opening hours, how long before a shoot reminders go out |

### Facts

- One story: Linh, Saturday 24/10/2026; 09:00 clashes because make-up artist Mai is busy 08:00–12:00; make-up 13:00–14:00 with Mai, shoot 14:00–16:00 with Tuấn in Phòng B; Admin Thảo; GS-1024, Gói Tốt nghiệp Premium (2 hours, 30 photos), Tốt nghiệp cá nhân, 1.800.000đ, deposit 540.000đ, remainder 1.260.000đ. Services: Kỷ yếu lớp từ 350.000đ/người, Tốt nghiệp từ 1.800.000đ, Chân dung/CV từ 690.000đ.
- Status names exactly as above; bookings *Chờ cọc 30%* (may read *Đã thống nhất lịch · Chờ cọc 30%*), *Đã đặt lịch*, *Hoàn thành*.
- The slot is held only after the deposit succeeds and the resources are checked again.
- Demo accounts: `linh`, `customer2` (another customer), `thao`, `mai`, `tuan`, `staff3` (not on GS-1024), `superadmin`.
- The test payment is a route of the app, labelled plainly as a test, offering success and failure; it returns to `/thanh-toan/ket-qua`, as a real gateway will in PA#4.
- Money is an integer number of đồng, computed by the API, shown as `value.toLocaleString('vi-VN') + 'đ'`.
- Where the brief is silent, the product owners decide. Do not invent a price, a time or a policy; until they answer, mark the behaviour as an assumption.

### Constraints

1. **Follow `docs/api/`.** Call only the endpoints in the contract. If a screen needs one that is missing, stop and say so; the team adds it to the contract first.
2. **Do not edit `docs/api/` or `mock/`** unless the request says so.
3. **Relative `/api` paths only**, through `client/src/api/`; never `http://localhost:3001`. `client/vite.config.js` forwards `/api` to port 3001 in `server.proxy` and `preview.proxy`.
4. **No data written into components**: packages, conversations, bookings, staff and photos come from the API.
5. **Every screen that loads data** shows loading, an error with *Retry* that reloads without a page reload, and an empty message. One request per thing loaded.
6. **Routing and sign-in**: React Router with `BrowserRouter`; every route opens directly and after a reload; unknown paths show a not-found screen; signed out → sign-in → back to the route; another role's route is turned away. The user and token live in one auth context read with a hook; the token alone is kept under one storage key; sign-out clears it; every request after sign-in sends `Authorization: Bearer`. After an action the screen updates from the API's answer, without a page reload.
7. **Forms**, written by hand with one shared helper: a visible `<label>` on every input; checked against the contract before sending; after the first try one message per field next to it, linked with `aria-describedby`; a `400`'s field messages shown on their fields; typed values kept after an error; the submit cannot send twice; the preview upload refuses a wrong type or size before sending.
8. **Choices made**: React Router; plain CSS with the tokens; forms by hand; `three` only for the home page's 3D story (dynamic `import()`, 768 px and wider, plain fallback); Prettier as the formatter. **No other dependency without asking.**
9. **From PA#2**: usable at 360, 768 and 1280 px with no sideways scroll; tap targets 44 px at 360 px; landmarks, one `<h1>` per screen, no skipped heading level; `<button>` for actions, links for moving; a visible label on every input; body text 16 px or more, contrast 4.5:1; spacing from the tokens; no fixed widths that overflow, no `overflow-x: hidden`, no `!important`, no inline style for appearance; no `dangerouslySetInnerHTML`, no index as `key`, no `useState` for what can be computed, `useEffect` only to sync with the outside, with a cleanup that aborts.
10. **Fix these, as read in PA#3**: no demo controls (changing role is signing out and in); every main-flow action works, and a button is disabled only where the flow disables it, with the reason on screen; each screen shows the current state from the API; nothing covers the page at 360 px; no cut-off labels; a clash never shown by colour alone; no early promise of the slot; nothing that leads nowhere; photos licensed with their source named.

### How done is checked

- Each step G1–G11 walked through the app's own links and buttons with the demo accounts, in order, with the brief's data; a payment that succeeds and one that fails.
- The mock restarted in `normal`, `slow`, `error` and `empty`: every data screen shows loading, the error with *Retry*, and the empty message; the mock's log shows no repeated requests.
- Every route in `FRONTEND.md` opened directly, signed in as its role, at 360, 768 and 1280 px; the two Console lines of PA#2; 0 W3C errors on the rendered HTML.
- Every example in `docs/api/` sent to a freshly started mock gives the answer it shows (`contract-check.mjs`).
- `npm run format:check`, `npm run lint`, `npm test`, `npm run build` pass; `git diff -- docs/api mock` shows only what was asked.

## Part 2 — prompts as given

Sections 2.9b to 2.15b were first numbered 2.9 to 2.15, the same numbers as Khánh's sections written on the same days; they were renamed on 2026-11-30, headings only. AI-LOG entries before that date that cite 2.9 to 2.15 for An's reviews mean 2.9b to 2.15b.

### 2.1 Preparing before the rubric (2026-11-17)

These went to Claude Code before the PA#3 rubric was out. The work they produced lives in a separate lab folder, outside this repository; nothing from it is copied here.

> phần tiếp theo của project là làm toàn bộ frontend, mình chưa có yêu cầu cụ thể của phần đó nhưng mình muốn làm trước để có nhiều thời gian tỉnh chỉnh từng component, lựa chọn ux/ui cho phù hợp thì mình nên làm gì vì khi có yêu cầu đề cụ thể ở phần tiếp theo thì mình cần phải vừa làm vừa ghi AI LOG như những lần trước và lần tiếp theo là làm bằng web thật nên việc scroll có lẻ cũng sẽ khác nhưng mình vẫn muốn chuẩn bị trước

> phần chuẩn bị có thể làm cả ở ngoài repo luôn không, để khi cần thì có thể chụp hoặc lấy từ phần chuẩn bị đó nhưng vẫn nêu các để làm ra phần giao diện đó chứ không copy code theo quy định

> về mặt stack hay luồng thì nó vẫn sẽ bám đúng các chức năng như mô tả của gradstudio có thể trên repo sẽ đầy đủ chức năng

> duyệt

> mình muốn làn trước các trang đã có sẵn ở PA#2 được không

> làm vùng cuộn riêng cho chat khi làm phần này, mình cần sửa quan ly và lich chup, bạn chỉ cần lấy mã nguồn, không cần dựng lại, push lên không có co author hay generate with để  khánh pull về và làm luôn hai trang đã sửa đó

> ý mình là bạn không sửa hai trang đó, chỉ lấy mã nguồn thôi nha

### 2.2 The rubrics arrive; constraints and decisions (2026-11-18)

An pasted the lecturer's announcement of the six milestones (PA#1–PA#6, dates and weights); the overview and the PA#3–PA#6 rubrics were read from their PDFs.

> đã có các PA
> bạn xem để chuẩn bị sẵn các ràng buộc thật kỹ và đúng theo đề để project các điểm tối đa theo các yêu cầu
> chuẩn bị để chia các trang cần làm cho Khánh

> 1 tạm theo cách chia trên nhưng mình sẽ gửi tin nhắn cho Khánh
> từ 2 đến 5 mình cần hiểu nên bạn giải thích và để mình xem xét và quyết định từng câu

> 2 thêm prettier, 3 viết tay, 4 giữ nguyên,phần hỏi nhớ hỏi lại để nhắc mình gửi câu trả lời khi có đáp án
> […] mình sẽ nhắn riêng cho Khánh các công việc nên soạn cho mình một đoạn tin nhắn

The part left out (`[…]`) is about how An manages the team's planning, not about the product.

### 2.3 Tag and rules file (2026-11-18)

> bắt đầu gắn tag và viết lại CLAUDE.md

> đọc trong 2 phút là sao, phần này là nêu của cái gì

> rút gọn, tách thành commit riêng

> push rồi viết brief.md cho PA#3

### 2.4 The app into `client/`, then Prettier (2026-11-19)

> thêm Prettier trong một commit riêng.

Asked whether Prettier should come before or after the move into `client/`, An chose: move into `client/` first.

> push rồi làm CI

### 2.5 HARNESS.md and the contract README (2026-11-19)

> tạo HARNESS.md rồi viết docs/api/README.md

> push rồi viết 01-auth.md
> hiện tại có làm theo trình tự front end trước không

### 2.6 The PA#3 assignment and contract-check (2026-11-20)

An pasted the PA#3 assignment text from Classroom (the whole main flow G1–G11 for four roles; the contract in `docs/api/` and `mock/server.mjs` with four modes before the screens; `contract-check.mjs` and its README attached; hand-in by 2 December 22:00).

> hãy xem và có cần phân việc lại không
> mình để trong PA3

> chuyển  G8 sang Khánh
> đồng ý 4 việc chung
> push commit

> push rồi làm dữ liệu khởi đầu

> mình chưa hiểu hai câu hỏi

> push rồi làm khung mock

> 1 sửa thông báo, nếu mở rộng sang mock thì có ảnh hưởng gì không, xem kỹ lại quy định
> push
> với hai câu hỏi 6, 7 thì tạm thời làm theo ý dưới đây, vẫn giữ lại trong bộ danh sách câu hỏi
> Gói có danh sách “đã gồm” (makeup, trang phục). Mục nào đã gồm thì hiện 0đ trong booking, mục ngoài gói cộng thêm vào tổng.
> Makeup tính theo người và theo suất của thợ. Trang phục kiểm tra tồn kho theo (mẫu, size, ngày).
> Kỷ yếu lớp: đại diện nhập sĩ số ước lượng, admin xác nhận và điều chỉnh giá. Bản đầu chỉ cần một tài khoản đại diện kèm link thư viện ảnh chung. Tài khoản riêng từng bạn để làm sau.

> 1 đồng ý thêm, 2 nếu để đổ do chưa đủ thì có ảnh hưởng gì, được ghi vào HARNESS không

> bổ sung lưu ý ảnh hưởng tới phần Khánh vào đoạn tin nhắn gửi Khánh

> push rồi dùng danh sách Planned

> viết 02-catalogue.md

> làm cách 1, viết mock catalogue rồi push
> Trong 02-catalogue.md, các ví dụ có Áo cử nhân, Áo dài trắng, size S–XL và review của Lê Gia Bảo nhưng không ghi gì là mẫu
> mô tả ngắn nên tự viết kiểu Đặt lịch cho cả lớp ngay để lưu lại những khoảnh khắc đáng nhớ cùng nhau

> viết 03-conversations.md hội thoại quay về đang tư vấn

> viết 10-admin.md

> làm phần nền front end trước

> làm G2 màn đăng nhập

> chờ phiên kia xong rồi chạy lại đủ A–I

> mình thử test tay nên lỡ mở thêm cổng mà quên tắt, chạy lại A–I

Prompts of a review session that ran beside the ones above on 2026-11-20, in the order sent. The first was sent after `viết 02-catalogue.md`; the third and later ones were sent after `làm phần nền front end trước`.

> xem cho mình
> Giá trị brief không có thì để null, không tự đặt số: giá dịch vụ thêm, thời lượng và số ảnh của gói Kỷ yếu và gói Chân dung.
> Mô tả ngắn của từng dịch vụ là câu nhóm tự viết, không chép chữ từ prototype của nhóm tác giả.
> Các mẫu áo (Áo cử nhân, Áo dài trắng) và nội dung đánh giá là dữ liệu mẫu, đã đánh dấu sample.

> 1. Viết module mock cho catalogue trước, rồi push cả hai commit cùng lúc. CI xanh.
> 2. Push contract ngay, rồi mới viết mock. CI sẽ đỏ một lượt, sau đó xanh lại khi có mock. Lượt đỏ này là thật và đúng thứ tự rubric (contract trước, mock sau), nhưng là đỏ mà mình biết trước.
> cách nào đúng quy định hơn trong hai cách trên

> các trạng thái hiện tại của đoạn chat là gì

> cho mình hướng dẫn để test các trang với 3 commit d3dca41, a49b9ea, 7ae3f89

> chạy thử các bước test này giúp mình

> kiểm tra G2 đăng nhập trên nhiều tiêu chí và đúng quy định

> commit cho đúng quy định ghi ai log, không sửa gì

> xem file nào cần ghi đúng file lúc commit nữa thì chuẩn bị ghi

> push
> sửa lại
> Đăng nhập sai xong, focus rơi về <body> vì nút bị khóa trong lúc chờ. Người dùng bàn phím phải Tab lại từ đầu trang
> Mai, Tuấn, staff3 và superadmin đăng nhập xong rơi vào not-found chung "Địa chỉ này không có trong GradStudio". FRONTEND.md mục 4 lại yêu cầu route chưa làm phải hiện một thông báo riêng
> Form co theo nội dung: chỉ rộng khoảng 220 px ở màn 360 px, và rộng ra khi hiện lỗi 401, làm layout nhảy. Nguyên nhân là margin-inline: auto trong grid .page-main

> push, chuẩn bị các list công việc để mai làm tiếp, giờ nghỉ ngơi

### 2.7 G1, after checking the repository (2026-11-21)

> thực hiện tiếp G1, kiểm tra repo

In the question dialog An chose: fix the three remaining issues of the G2 review (4–6) before G1, and add both rules the review proposed (HARNESS incidents 8 and 9) to `CLAUDE.md`.

> làm G3 và G6 phía khách

### 2.8 G11, the Superadmin's screen (2026-11-21)

> làm G11

> mình cần tự kiểm các trang như thế nào

> commit luôn cho đúng quy định

> push

### 2.9 Contract 04-schedule (Khánh, 2026-11-21)

> Tạo nhánh mới để bắt đầu làm các task lead giao, cần nhắc lại về file brief.md và AI-LOG.md. Đó là brief.md bạn sẽ ghi vào những câu prompt khi bắt đầu làm (có thể sau khi tạo nhánh là bắt đầu làm nè), còn file AI-LOG.md bạn có thể tham khảo các viết của An - tức là khi tôi prompt và bạn chỉnh hết file theo yêu cầu đó và kết thúc phiên của câu hỏi đó thì bạn sẽ commit hết + ghi vào AI-LOG.md. Bạn hãy tạo nhánh đi + response lại tôi đã hiểu ý làm của 2 file đó chưa. Ngoài ra các rule khác vẫn cứ đọc codebase coi các yêu cầu của lead (An) để thực hiện không thiếu hành động nào

> Viêt docs/api/04-schedule.md (có thể tham khảo cách viết của lead), lần này có thể commit .gitignore + AGENTS.md.

### 2.10 Log rules from An and HARNESS update (Khánh, 2026-11-21)

> Trước khi viết tiếp các thì có thêm các rule từ lead như sau:
> Changed thì ghi sai chỗ nào và lần chạy nào bắt được (contract-check, lint, format…). Nếu không sai gì thì ghi "nothing". Kết quả các lần chạy kiểm tra thì tách thành một câu riêng.
> Rejected: chỉ ghi những gì đề xuất mà không đồng ý, kèm lý do. Nếu không đề xuất gì thì ghi "nothing".
> By hand: chỉ ghi phần chữ hoặc code tự viết hay tự sửa. 
> Việc tách .gitignore và AGENTS.md ra commit riêng là một quyết định, nên chuyển sang Kept.
> Ngoài AGENTS.md, nếu còn file quy tắc hay workflow nào thì commit luôn và ghi vào HARNESS. File cài đặt riêng trên máy (đường dẫn, token) thì cho vào .gitignore, không commit nha.
> Lỡ commit .gitignore lần này thì cứ để yên đó, lần sau thì không cần.

### 2.11 Contract 05-bookings (Khánh, 2026-11-21)

> Viết tiếp

### 2.12 Contract 06-payments (Khánh, 2026-11-21)

> Tiếp tục với contract 06

### 2.13 Contract 07-reminders (Khánh, 2026-11-21)

> Viết tiếp cho tôi

### 2.14 Contract 08-jobs (Khánh, 2026-11-21)

> Oke tiếp tục

### 2.15 Mock for 04-schedule (Khánh, 2026-11-21)

> Viết mock cho 04 cho tôi (nhớ phải tham khảo cách viết của lead)

### 2.16 Mock for 05-bookings (Khánh, 2026-11-21)

> Tiếp tục

### 2.17 Mocks for 06-payments, 07-reminders, and 08-jobs (Khánh, 2026-11-21)

> Oke tiếp tục viết mock 06-07-08 luôn (nhưng vẫn mỗi commit là 1 phần nha). Làm và kiểm tra kỹ

### 2.18 Merge main and PR for contracts 04–08 and mocks (Khánh, 2026-11-21)

> Tạo pull request vào main, và viết comment những gì đã thực hiện được sau đó request cho lead An review

### 2.9b Review of Khánh's PR #5, contracts and mocks 04–08 (2026-11-21)

> kiểm tra pr của repo

> đăng review lên PR #5

### 2.10b The two fixes to the proposal endpoint, found by Khánh (2026-11-22)

> hai vấn đề
> Đề xuất bị trùng lịch phải dùng chung checkSchedule của Khánh, để giờ trống được kiểm tra thật, và để tính cả giờ mở cửa lẫn tồn kho trang phục.
> Chặn tạo đề xuất mới khi hội thoại đã có booking. Việc này cần thêm một dòng có ngày vào ## Changes của 03-conversations.md.
> nên xử lý thế nào

> nếu ghi hội thoại này đã có booking  kèm mã thì có bấm vào thông báo hiện lên được không để dẫn tới nơi xảy ra xung đột
> việc 1 mình chưa hình dung được a và b cái nào trực quan và tiện lợi hơn, bạn nếu giống như vậy mình không nhớ rõ để review

> mình muốn cách b để đảm bảo chức năng chỉ không phải nhanh hay khi gặp trường hợp ngoại lệ lại xử lý phức tạp, ghi AI LOG cho phiên này có thay đổi
> kiểm tra các câu hỏi dưới đây do Khánh hỏi

Followed by Khánh's three questions, items 5 to 7 of the PR #5 review (when the remaining 70% may be paid; preview `url` as a base64 data URL; the route names of G4–G10).

> đồng ý cả ba, soạn tin nhắn trả lời Khánh

### 2.11b Refuse a proposal once the conversation has a booking (2026-11-22)

> làm việc chặn đề xuất khi đã có booking
> mình có sửa luôn 03-conversations không

### 2.19 Review fixes for PR #5 and agreed items (Khánh, 2026-11-22)

> Chốt mục 2 như sau:
> Câu 5: Trả 70% còn lại
> Chỉ được trả sau khi khách đã lưu lựa chọn ảnh, đúng thứ tự G9 của đề: chọn ảnh → trả 70% → Nhận ảnh.
> Trong 06-payments.md:
> Thêm luật này kèm lỗi 409, ghi rõ là cách nhóm đọc G9.
> Bỏ ví dụ trả 70% thành công cho GS-1022, thay bằng ví dụ bị từ chối vì chưa chọn ảnh.
> Mock 06 đọc lựa chọn ảnh từ db.selections (mock 09 của mình sẽ tạo). Chưa có thì coi như chưa chọn.
> Ví dụ gắn link file cho GS-1022 ở 05 giữ nguyên. Chuỗi chọn ảnh → trả 70% → Nhận ảnh của GS-1022 làm ở 09-gallery.md.
> Câu 6: Ảnh xem trước
> url không trả base64 nữa, mà trỏ tới một endpoint trong 08 trả về chính file ảnh, để trình duyệt tải qua `<img>`.
> Contract-check chỉ đọc được câu trả lời JSON, nên ví dụ của endpoint này chỉ viết các ca lỗi JSON (401, 404). Ca 200 thì mô tả bằng lời.
> Ảnh xem trước trong seed có thể dùng ảnh mẫu có sẵn trong client/public/photos.
> Câu 7: Route
> đã ghi danh sách route vào FRONTEND.md mục 4 (bảng "Agreed for the screens not built yet"). em xem có chỗ nào cần đổi thì nhắn mình trước khi dựng màn. Mã booking và mã thanh toán để trong đường dẫn, không để trong query.
> Sửa lại 06-payments.md cho khớp tên route /thanh-toan/:paymentId và /thanh-toan/:paymentId/ket-qua.
> Rồi tiến hành luôn các bước 1. 2. 3.

### 2.12b Second review of PR #5 (2026-11-22)

> push từng commit

> kiểm tra lại việc Khánh mới pr

> Đồng ý

### 2.13b The proposal uses the clash check of 04 (2026-11-22)

> đã merge PR #5, pull về rồi push

> làm việc 1 luôn

> push từng commit

> Có

### 2.14b The product-owner questions again, and a message to Khánh (2026-11-22)

> gửi lại cho mình 7 câu hỏi
> soạn đoạn tin nhắn cho Khánh

### 2.15b The product owners' answers (2026-11-22)

> (An's summary of the answers to the seven questions, then the post of ten questions and the product owners' answers, pasted)
> bạn xem có cần sửa gì trong các việc làm tiếp theo không

> đồng ý, làm bước 1 và soạn tin nhắn cho Khánh
> link bài trả lời https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798

> push

> giờ mình thiết lại những gì theo các thay đổi thì làm trước, cái nào cần chờ thì làm sau

> tiếp tục

### 2.20 PO decisions sync and review fixes on contracts & mocks 04, 05, 06, 08 (Khánh, 2026-11-22)

Applied Lead An's review fixes and the 2026-11-22 product owners' answers onto a fresh branch from `origin/main` (`5038348`), one commit per contract then mock:

> + pull main rồi làm trên nhánh mới. Mỗi file: contract trước, mock sau, mỗi thay đổi thêm một dòng có ngày vào ## Changes
> - 04-schedule.md + schedule.mjs + freeTimes.json: bỏ kiểm tra tồn kho trang phục (`costumes`, `costumeAvailability`, `kind: "costume"`); mỗi ngày trong `freeTimes.json` có vài khung giờ và `checkSchedule` chọn khung đầu tiên còn trống thật.
> - 05-bookings.md + bookings.mjs: dịch vụ thêm không tính tiền và Admin không sửa/giảm tổng tiền (`total` bỏ khỏi `PATCH /api/bookings/:id`, giá booking luôn là giá gói tính từ `people`), *Đã hủy* và không hoàn tiền trong hệ thống theo quyết định của khách hàng (kèm link), và thông báo `"Chọn thông tin cần thay đổi."` khi body rỗng của `PATCH` là lỗi chung cả form (`fields: {}`), không gắn vào `date`.
> - 06-payments.md + payments.mjs: thông báo thanh toán thất bại đúng mẫu `"Thanh toán không thành công, booking vẫn chờ cọc"` (và giữ chờ 70%); khi hai người đặt trùng giờ đều tới bước thanh toán và người sau trả tiền thành công thì ghi nhận đã nhận tiền (`succeeded`), booking vẫn giữ `Chờ cọc 30%` kèm lý do, không cho trả cọc lại (`409`), không hoàn tiền tự động.
> - 08-jobs.md + jobs.mjs + jobs.json: đổi `*Đang thực hiện*` thành `Đang làm`, làm rõ trạng thái việc không đổi trạng thái booking, và sửa câu `GET /api/previews/:id` đòi token nên client tải ảnh bằng token rồi đưa object URL vào `<img>`.

### 2.21 G4–G6 Admin conversations, clash check, and booking UI (Khánh, 2026-11-22)

Carried over from `feature/pa3-ui` (`4cf690d`) and synced with `main` (`5038348`) plus the PO-updated contracts (`04`, `05`, `06`, `08`).

> Tạo nhánh mới để chuẩn bị làm UI

> ## 0. Nguyên tắc bắt buộc (đọc trước khi làm)
> Trước khi viết bất kỳ dòng code nào, bắt buộc đọc: `CLAUDE.md`, `AGENTS.md`, `FRONTEND.md`, `brief.md`, `docs/api/{README,02-catalogue,03-conversations,04-schedule,05-bookings,06-payments}.md`, `client/src/{App.jsx,layouts/AdminLayout.jsx,styles/{tokens,base,ui}.css,api/client.js,hooks/useApi.js,forms/{useForm,useAction}.js}`. Không sửa `docs/api/`, `mock/`, `tools/contract-check.mjs`; giữ `<AccountBar />`, `<RequireRole roles={['admin']}>`, toàn bộ danh sách `NEVER`, 3 trạng thái dữ liệu (Loading, Error + Retry, Empty), và an toàn tiến trình/cổng test.
>
> ## 1. Đặc tả giao diện (theo ảnh mẫu) & toàn bộ chức năng ẩn
> Dựng giao diện `/quan-ly` và `/quan-ly/hoi-thoai/:id` với theme `studio`, bố cục 3 cột responsive `<768px` / `768–1279px` / `>=1280px`, thu/mở panel phải `[|]`, cột trái `Hội thoại` (`#conv-search`, 5 pill lọc trạng thái cuộn ngang nội bộ, `.conv-status-dot`), cột giữa chat Messenger gom nhóm `<4 phút`, mốc thời gian, `RequestCard`/`ProposalCard`/thẻ `Báo giá`, chip thao tác nhanh theo trạng thái, form nhập tin nhắn có validation; cột phải 4 màn hình theo trạng thái (`Tư vấn nhanh`, `Tư vấn & Báo giá` trượt ngang sang Form đề xuất giờ có kiểm tra trùng live & khóa `Tạo booking`, `BookingForm` với Custom `DatePicker` & Custom `Select` bàn phím + tạo `GS-1024` không reload, `InvoicePanel` xem & gửi hóa đơn); modal `ScheduleSheet` & `ResourceSchedule` 3 chế độ `Ngày`/`Tuần`/`Tháng`, 5 loại block, `EventPopover`, bẫy focus và trả focus khi nhấn `Escape`.
>
> ## 2. Điều phối 2 Worker & Vòng lặp đồng thuận (Consensus Loop)
> Worker 1 (Implementer & Gate Tester) + Worker 2 (Visual & E2E Verifier bằng Playwright + `web_tools` ở `1280×800`, `768×1024`, `360×800`, 4 `MOCK_MODE`, luồng Linh -> `GS-1024`, đối chiếu 4 ảnh mẫu); chỉ kết thúc khi cả 2 worker `ĐỒNG THUẬN KẾT THÚC`.

> Khi xong 1 câu hỏi và hoàn thành task dù tốt hay không vẫn phải commit hết + ghi AI-LOG.md và brief.md

> Khi hội thoại có bookingId thì ẩn form đề xuất, hiện link tới `/quan-ly/booking/:id`; bỏ tồn kho trang phục và bỏ giả định giá dịch vụ thêm theo quyết định PO.
> Tiếp tục (nhưng vừa rồi có vấn đề tràn ram nên đã crash chương trình) lần này làm kĩ lại

### 2.22 Single-spawn mock guard, PR #6 submission, and PR #6 review fixes (Khánh, 2026-11-22 – 2026-11-23)

Appended verbatim prompts after resolving the earlier inline-spawn OOM crash through opening PR #6 and addressing Lead An's review feedback (`74e9fba`–`7d5965b`):

> Nguyên nhân 2 lần crash trước KHÔNG phải do `npm test`, mà do lỗi fork bomb trong đoạn `node -e` bạn tự viết:
> - `out += d` giữ nguyên chuỗi `"GradStudio mock on"` mãi mãi, trong khi `mock/server.mjs` log mỗi HTTP request ra `stdout`.
> - Vì không có biến cờ `started`, mỗi chunk `stdout` sau đó đều làm `out.includes("GradStudio mock on")` đúng lại, spawn thêm hàng trăm tiến trình `tools/contract-check.mjs` chạy song song gây tràn RAM (13 GB) và bị OOM kill.
>
> Quy tắc bắt buộc từ giờ khi chạy `contract-check.mjs` với `mock/server.mjs`:
> 1. TUYỆT ĐỐI không gọi `spawn(...)` trực tiếp trong `stdout.on("data")` mà không có guard một lần (`if (started) return; started = true;`).
> 2. Dùng pattern an toàn (chỉ spawn đúng 1 lần, không tích lũy `out` sau khi đã start):
>    - Đặt `let started = false;`, khi `!started && out.includes("GradStudio mock on")` thì set `started = true; out = "";` rồi mới spawn `contract-check.mjs` một lần duy nhất (hoặc bọc bước chờ start trong `new Promise` giống `startMock` ở `test/mock.test.mjs`, rồi `await` xong mới `spawn`).
>
> Bây giờ hãy tiếp tục từ thay đổi đang dở ở `docs/api/06-payments.md`, dùng pattern an toàn ở trên nếu cần chạy `--strict-values`, rồi hoàn tất các bước tiếp theo.

> Push lên github + tạo pull request tới An và comment những gì đã làm được.

> Còn những trang UI nào cần phải làm

> Đã có comment phải hồi lại pull request, pull về và fix theo chỉ dẫn

> Hãy cập nhật vào brief.md, rồi push lên lại

### 2.23 PR #6 follow-ups and steps G7, G8, G10 on `feature/pa3-g7-g8-g10` (Khánh, 2026-11-23)

Merged PR #6 on `main` (`afbb30e`), branched `feature/pa3-g7-g8-g10`, compacted context before building the remaining PA#3 screens, and ran the dual-worker consensus loop across PR #6 follow-ups (`956857d`, `33efc6b`), step G7 (`285bad8`), step G8 (`6d4c05e`), and step G10 + `FRONTEND.md` (`1c60f85`):

> Đã merged vào main, quay lại main và pull hết code về

> Tạo 1 nhánh mới đề làm các màn hình còn lại

> Compact session này lại để chuẩn bị làm các màn hình kia và đặt biệt phải ghi lại các rule quan trọng

> /compact

> ## 0. Quy tắc chung & Những điểm kỹ thuật phải kiểm tra trước
> Trước khi sửa code, đọc kỹ:
> - `CLAUDE.md`, `FRONTEND.md`, `brief.md`, `AI-LOG.md` (dòng `2323–2380`)
> - `docs/api/04-schedule.md`, `05-bookings.md`, `06-payments.md`, `07-reminders.md`, `08-jobs.md`, `09-gallery.md`
> - `client/src/App.jsx`, `client/src/api/client.js`, `client/src/hooks/useApi.js`, `client/src/forms/useForm.js`, `client/src/forms/useAction.js`
> - `client/src/components/DataState.jsx`, `PreviewImage.jsx`, `StatusBadge.jsx`, `useMediaQuery.js`, `client/src/components/ui/*`, `client/src/utils/*`.
>
> Ràng buộc bắt buộc:
> 1. **Không chỉnh sửa `mock/` hay `tools/contract-check.mjs`**, và **chỉ sửa `docs/api/05-bookings.md` đúng điểm follow-up `"..."` -> `…` ở mục 1B**.
> 2. **Không hardcode dữ liệu vào component**, chỉ gọi `/api/...` qua `client/src/api/client.js` (`api`, `apiBlob`). Không lưu bookingId/paymentId vào URL query hay `localStorage`/`sessionStorage`.
> 3. **Tái sử dụng helper/component sẵn có** (`DataState`, `LoadingState`, `ErrorState`, `EmptyState`, `PreviewImage`, `StatusBadge`, `DatePicker`, `Select`, `PriceSummary`, `useApi`, `useForm`, `useAction`, `useMediaQuery`, `utils/date.js`, `utils/moment.js`, `utils/money.js`, `utils/status.js`, `utils/schedule.js`, `utils/pricing.js`).
> 4. **Danh sách `NEVER` của `CLAUDE.md`**:
>    - Không `dangerouslySetInnerHTML`, không index làm `key`, không `location.href` hay `onClick` điều hướng (dùng `<Link>` / `<NavLink>` hoặc `navigate()` trong submit/action), không link `#`.
>    - Không `overflow-x: hidden`, không `!important`, không `style=""` cho phần nhìn (chỉ dùng CSS custom properties mang dữ liệu tọa độ như `--at`, `--len` trong `.day-bar`/timeline).
>    - Mọi trang chỉ có đúng `1` `<h1>`, thứ tự heading không nhảy cóc (`h1 -> h2 -> h3`) và **thứ tự DOM phải khớp thứ tự nhìn thấy / Tab order (WCAG 2.4.3 / 1.3.2)**.
>    - Mọi input có `<label>` hiển thị (hoặc `.sr-only` đúng chỗ như ô search), nút/link ở `360px` cao `>= 44px`, dùng `aria-disabled="true"` (kèm giải thích lý do rõ trên màn hình) cho nút submit đang chờ hoặc bị khóa theo flow để không làm rớt focus bàn phím.
>    - Không `eslint-disable`, không thêm thư viện mới.
> 5. **An toàn tiến trình (NEVER 14 & 15)**: tự quản lý PID mock/preview/dev do mình mở trên port riêng, tuyệt đối không `pkill` tiến trình của người khác. Kiểm tra trên bản build preview (`npm run build` + `npx vite preview`) hoặc bản `git archive` / working tree sạch với mock riêng, dừng sạch tiến trình sau khi kiểm xong.
>
> ---
>
> ## 1. Chi tiết 4 phần việc cần thực hiện (theo đúng thứ tự nhỏ, tách từng phần)
>
> ### Việc 1 — Follow-up từ re-review PR #6 (`AI-LOG.md:2373-2380`)
> 1. **Sửa thứ tự DOM/Tab ở `360px` trên `/quan-ly/hoi-thoai/:id`**:
>    - Vấn đề hiện tại: commit `aadf87d` dùng CSS `order: 1 / 2 / 3` ở `@media (max-width: 767px)` để đẩy `.admin-chat` và `.admin-inspector` lên trên `.admin-convs`, nhưng thứ tự DOM vẫn là `AdminConversationList` -> `AdminChatWindow` -> `AdminInspector`. Khi nhấn Tab ở `360px`, focus nhảy từ header xuống tận `y≈1700` (danh sách), đi hết 10 điểm dừng rồi mới vòng ngược lên `chat-back-link` ở `y=239` (vi phạm WCAG 2.4.3 / 1.3.2).
>    - Cách sửa chuẩn:
>      - Trong `client/src/pages/QuanLy.jsx`, dùng `useMediaQuery('(max-width: 767px)')`. Khi đang ở mobile (`<= 767px`) **và** có `routeConvId` (`/quan-ly/hoi-thoai/:id`), render các cột theo **đúng thứ tự DOM thật**: `<AdminChatWindow>` → `<AdminInspector>` → `<AdminConversationList>`. Khi ở `/quan-ly` hoặc `>= 768px`, giữ nguyên DOM: `<AdminConversationList>` → `<AdminChatWindow>` → `<AdminInspector>`.
>      - Bỏ CSS `order: 1 / 2 / 3` trong `client/src/styles/admin.css` (giữ `max-height: 75dvh` cho `.admin-chat` khi cần và giữ `.chat-back-link` chỉ hiện `< 768px`).
>      - **Chú ý cực kỳ quan trọng về Heading**: Hiện tại `<h1>` (`Hội thoại`) nằm trong `AdminConversationList.jsx` còn `<h2>` nằm trong `AdminChatWindow.jsx`. Nếu đổi thứ tự DOM đưa `AdminChatWindow` lên trước mà vẫn giữ `<h2>` trước `<h1>` sẽ bị lỗi thứ tự heading (`<h2>` trước `<h1>`)! Do đó hãy truyền prop (ví dụ `isPrimaryHeading`) để khi `chatFirst` ở `360px`, tiêu đề đầu trang trong khối đầu tiên là `<h1>` duy nhất (ví dụ tên khách hàng ở `.chat-window-name` là `<h1>` và tiêu đề `Hội thoại` trong `AdminConversationList` chuyển thành `<h2>`), đảm bảo vừa đúng `1` `<h1>`, vừa không bao giờ có `<h2>` đứng trước `<h1>` ở mọi kích thước!
> 2. **Sửa ký hiệu `"..."` → `…` trong ví dụ `GS-1025` ở `docs/api/05-bookings.md`**:
>    - Tại dòng ~409 trong khối `json` minh họa `GS-1025` (`"depositPaidAt": "..."`), đổi `"..."` thành `…` (hoặc giữ nhất quán với quy ước của các file `docs/api/*.md`, kiểm tra `npm test` + `node tools/contract-check.mjs --strict-values` vẫn đạt `148/148`, `38/38`).
>
> ---
>
> ### Việc 2 — Bước G7 (Customer): `/lich-chup`, `/thanh-toan/:paymentId`, `/thanh-toan/:paymentId/ket-qua`
> Khớp ảnh chụp giao diện mẫu (theme tối `cinema` trong `CustomerLayout`) và nối toàn bộ lên API (`05-bookings.md`, `06-payments.md`, `07-reminders.md`):
>
> 1. **`/lich-chup` (`client/src/pages/LichChup.jsx`, bỏ hẳn `data.js`)**:
>    - Load song song 3 API (`1` request mỗi tài nguyên): `GET /api/bookings`, `GET /api/reminders`, `GET /api/payments`. Hỗ trợ đầy đủ Loading, Error + *Thử lại* không reload trang, và Empty state (khi khách chưa có booking nào như `linh` lúc đầu → hiện `EmptyState` + `<Link to="/tu-van">Hội thoại với studio</Link>`).
>    - **Chọn booking khi khách có nhiều booking** (ví dụ `customer2` có `GS-1022` và `GS-1020`): hiển thị bộ chọn booking (dùng `<button type="button" aria-pressed>` cao `>= 44px`, lưu lựa chọn trong React state, mặc định chọn booking đầu tiên/mới nhất `bookings[0]`). Không đưa `bookingId` lên URL query hay `localStorage`.
>    - **Bố cục 2 cột `.schedule-layout` như ảnh**:
>      - Cột trái `.schedule-main`:
>        - `WeekCalendar` tính **động hoàn toàn** từ `booking.date` (dùng `weekDates`, `vnPeriodTitle`, `vnWeekday`, `vnShortDate` từ `utils/date.js` — không hardcode `24/10` hay `GS-1024`): hiển thị tiêu đề tuần (`Tuần 19–25/10/2026`), dải 7 ngày `T2–CN` với ô ngày chụp highlight viền `--accent` + icon kim cương, dòng `Thứ ... DD/MM · Ngày chụp <id>`, thanh `.day-bar` (`08:00–18:00`) vẽ block makeup (nếu có) và shoot, cùng danh sách `.day-agenda` dễ đọc. (Nếu booking ở trạng thái `Đã hủy`, đánh dấu rõ bằng nhãn/icon, không dựa vào màu đơn thuần).
>        - **Khu vực Nhắc lịch (`ReminderList`)** ngay dưới lịch tuần từ `GET /api/reminders` (lọc theo `booking.id` đang xem): hiển thị thời điểm nhắc (`dueAt` qua `formatMoment`), mốc (`Trước <hoursBefore> giờ`), kênh (`Trong tài khoản`, `E-mail`), trạng thái e-mail (`Chờ gửi` / `Đã gửi` kèm `emailSentAt` nếu có), và nội dung `message`. Nếu booking chưa có nhắc lịch (vd `Chờ cọc 30%`, `Đã hủy`, `MOCK_MODE=empty`), hiển thị ghi chú rõ ràng.
>      - Cột phải `.schedule-side`:
>        - `BookingSummary`: tiêu đề `Buổi chụp <booking.id>`, `StatusBadge` phản ánh đúng 4 trạng thái (`Chờ cọc 30%` → `Đã thống nhất lịch · Chờ cọc 30%`, `Đã đặt lịch`, `Hoàn thành`, `Đã hủy`), đủ các dòng `Mã booking`, `Buổi chụp` (+ số người nếu cần), `Gói` (kèm thời lượng/số ảnh chỉnh nếu API trả non-null), `Dịch vụ thêm` (nếu có), `Ngày`, `Makeup` (ẩn/ghi rõ nếu `null`), `Chụp`, `Tổng gói`.
>        - `DepositCard` / Thẻ thanh toán: hiển thị `Cọc 30%` (chữ lớn `--font-display` `--accent`), `Còn lại sau cọc`, `Tổng gói` từ `booking.pricing`, lịch sử giao dịch của booking (từ `GET /api/payments`), và hành động tương ứng từng trạng thái:
>          - **`Chờ cọc 30%` + `depositStatus === 'unpaid'`**: nếu lần cọc trước bị `failed`, hiển thị nguyên nhân (`payment.message`); nếu có giao dịch `pending`, hiện link tiếp tục tới `/thanh-toan/:paymentId`; nút chính `Thanh toán cọc 30%` (hoặc `Thử thanh toán lại cọc 30%`) gọi `POST /api/payments` `{ bookingId: booking.id, kind: 'deposit' }` qua `useAction` rồi `navigate(\`/thanh-toan/${payment.id}\`)` (hiển thị lỗi inline nếu API trả `409`).
>          - **`Chờ cọc 30%` + `depositStatus === 'paid'`** (trường hợp 2 khách đặt trùng lịch đồng thời theo `06-payments.md` rule 3): khóa thanh toán lại, hiện cảnh báo rõ ràng lý do từ payment `succeeded` + link `<Link to="/tu-van">Nhắn với studio</Link>` để studio đổi lịch hoặc hoàn tiền ngoài hệ thống.
>          - **`Đã đặt lịch`**: hiện xác nhận đã cọc + thời điểm; nút/link chính sang **G9** `<Link className="btn btn-primary" to={/lich-chup/${booking.id}/anh}>` (`Chọn ảnh & thanh toán 70%` hoặc `Nhận ảnh buổi chụp` nếu đã trả 70%).
>          - **`Hoàn thành`**: xác nhận hoàn tất + link mở `booking.fileLink` (nếu có) + link xem lại `/lich-chup/${booking.id}/anh`.
>          - **`Đã hủy`**: thông báo đã hủy và giải phóng lịch.
>
> 2. **`/thanh-toan/:paymentId` (`PaymentGateway.jsx`) & `/thanh-toan/:paymentId/ket-qua` (`PaymentResult.jsx`)**:
>    - Gắn cả 2 route vào `client/src/App.jsx` bên trong `<RequireRole roles={['customer']}>` + `<CustomerLayout>` (thay `ComingSoon` ở `/thanh-toan/:paymentId`). Dùng chung cho **cả cọc 30% (G7) lẫn thanh toán 70% còn lại (G9 từ `Gallery.jsx`)**.
>    - `/thanh-toan/:paymentId`: load `GET /api/payments/${paymentId}` (và `GET /api/bookings/${payment.bookingId}`). Gắn nhãn thật rõ **"Cổng thanh toán thử nghiệm"** (không trừ tiền thật). Hiển thị mã giao dịch, booking, loại (`Cọc 30%` / `70% còn lại`), số tiền (`formatVND`).
>      - Nếu `payment.status === 'pending'`: có 2 nút dùng `useAction` (`aria-disabled` khi bận): **`Thanh toán thành công`** (`POST /api/payments/${paymentId}/result` `{ result: 'success' }`) và **`Mô phỏng thanh toán thất bại`** (`{ result: 'fail' }`) → chuyển hướng sang `/thanh-toan/${paymentId}/ket-qua`.
>      - Nếu `payment.status !== 'pending'` (mở lại link đã xử lý): không cho bấm gây `409`, dẫn sang `/thanh-toan/${paymentId}/ket-qua` và `/lich-chup`.
>    - `/thanh-toan/:paymentId/ket-qua`: **hoạt động độc lập khi mở trực tiếp hoặc F5 reload** (luôn fetch `GET /api/payments/${paymentId}` + `GET /api/bookings/${payment.bookingId}`):
>      - Thành công và giữ lịch (`succeeded` + `Đã đặt lịch` hoặc `remainder`): hộp thành công (`--free`), hiển thị `payment.message`, badge booking, link `<Link to="/lich-chup">Về Lịch chụp của tôi</Link>` (và nếu là `remainder`, nút chính `<Link to={/lich-chup/${payment.bookingId}/anh}>Quay lại để Nhận ảnh</Link>`).
>      - Thành công tiền cọc nhưng trùng lịch (`succeeded` + `deposit` + `booking.status === 'Chờ cọc 30%'`): hộp cảnh báo giữ trạng thái `Chờ cọc 30%`, in rõ `payment.message`, link về `/lich-chup` và `/tu-van`.
>      - Thất bại (`failed`): hộp lỗi (`--danger`), in `payment.message` (`"Thanh toán không thành công, booking vẫn chờ cọc."` hoặc 70%), xác nhận booking giữ nguyên trạng thái, nút **`Thử thanh toán lại`** gọi `POST /api/payments` `{ bookingId: payment.bookingId, kind: payment.kind }` → sang `/thanh-toan/${newPay.id}`, kèm link quay lại `/lich-chup` (hoặc `/lich-chup/${payment.bookingId}/anh` cho `remainder`).
>
> ---
>
> ### Việc 3 — Bước G8 (Staff): `/cong-viec` (`CongViec.jsx`)
> Thay `<ComingSoon title="Việc của tôi" step="G8" />` trong `client/src/App.jsx` bằng màn hình thật cho role `staff`, dùng `<AdminLayout>` (theme sáng `studio`, lưu ý **không** hiển thị link điều hướng của Admin như `/quan-ly` hoặc `/quan-ly/booking` cho role `staff`).
>
> 1. **Danh sách công việc (`GET /api/jobs`)**:
>    - Lưu ý hợp đồng `05-bookings.md` & `08-jobs.md`: **Staff KHÔNG có quyền gọi `GET /api/bookings/:id` (sẽ bị `403`)**! Mọi thông tin công việc lấy từ `GET /api/jobs`, còn ảnh xem trước của booking lấy từ `GET /api/bookings/:bookingId/previews` (endpoint này cho phép staff được gán).
>    - Hiển thị Loading / Error + Retry / Empty state (`"Bạn chưa có công việc nào được phân công."`).
>    - Hỗ trợ lọc nhanh theo trạng thái (`Tất cả`, `Chưa bắt đầu`, `Đang làm`, `Hoàn thành`) tính trực tiếp từ danh sách (không lưu danh sách lọc vào `useState`).
>    - Mỗi công việc hiển thị đủ **Khi nào / Ở đâu / Làm gì**:
>      - Ngày (`vnWeekdayAndDate(job.date)`), giờ (`job.from–job.to`, `tabular-nums`)
>      - Địa điểm (`job.roomName || 'Tại studio (không dùng phòng chụp)'`)
>      - Vai trò & gói (`job.title`, mã `job.bookingId`, khách hàng `job.customerName`, số người `job.people`, dịch vụ thêm `job.extras` kèm mẫu & size trang phục nếu có)
>      - `StatusBadge` trạng thái công việc (`Chưa bắt đầu`, `Đang làm`, `Hoàn thành`).
>
> 2. **Cập nhật trạng thái công việc (`PATCH /api/jobs/:id`)**:
>    - Cho phép chuyển giữa 3 trạng thái chính xác: `Chưa bắt đầu`, `Đang làm`, `Hoàn thành` (chỉ có 1 yêu cầu gửi tại một thời điểm trên mỗi job hoặc hành động, giữ focus bàn phím, cập nhật ngay từ response `200`, hiển thị thông báo `role="status"` và nêu rõ theo quyết định PO rằng đổi trạng thái công việc không tự đổi trạng thái booking).
>
> 3. **Xem trước & Tải ảnh xem trước lên booking (`GET /api/bookings/:id/previews`, `POST /api/bookings/:id/previews`, `GET /api/previews/:id`)**:
>    - Nhóm hoặc cung cấp khu vực "Ảnh xem trước" theo từng `bookingId` duy nhất mà nhân viên được phân công (tránh gọi trùng `GET /api/bookings/:id/previews` nhiều lần nếu nhân viên có > 1 job cùng booking).
>    - **Tải ảnh hiển thị bằng Bearer token**: tái sử dụng **`client/src/components/PreviewImage.jsx`** (đã dùng `apiBlob` + `URL.createObjectURL` + cleanup `revokeObjectURL` tránh `401` khi dùng `<img src>` trần).
>    - **Form upload ảnh (`multipart/form-data`, field name `file`)**:
>      - `<input type="file" accept="image/jpeg,image/png,image/webp">` có `<label>` rõ ràng.
>      - **Kiểm tra trước khi gửi (client-side validation)**:
>        - Chưa chọn file hoặc file rỗng (`size === 0`) → `"Chọn ảnh xem trước."`
>        - Sai MIME type (không thuộc `image/jpeg`, `image/png`, `image/webp`) → `"Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP."`
>        - Quá `5 MB` (`> 5 * 1024 * 1024` bytes) → `"Ảnh xem trước tối đa 5 MB."`
>      - Khi hợp lệ: gửi `FormData` (`formData.append('file', file)`) qua `api(\`/bookings/${bookingId}/previews\`, { method: 'POST', body: formData })`.
>      - Thành công (`201`): chèn ngay preview mới trả về vào danh sách đang hiển thị (không reload trang), reset input file, thông báo `role="status"`.
>      - Xử lý lỗi `400`, `403`, `409` (`Chỉ tải ảnh xem trước cho booking đã đặt lịch.`), `413` từ API hiển thị rõ dưới form.
>
> ---
>
> ### Việc 4 — Bước G10 (Admin): `/quan-ly/booking` và `/quan-ly/booking/:id`
> Thay 2 route `ComingSoon` ở `client/src/App.jsx` bằng 2 màn hình hoàn chỉnh cho role `admin`.
>
> 1. **Cập nhật thanh điều hướng Admin (`AdminLayout.jsx`)**:
>    - Sửa bug `isConvRoute = pathname.startsWith('/quan-ly')` (đang tô active nhầm mục `Hội thoại` khi vào `/quan-ly/booking*`): đổi thành chỉ active `Hội thoại` ở `/quan-ly` và `/quan-ly/hoi-thoai/*`.
>    - Thêm liên kết **`Booking`** (`/quan-ly/booking`) vào header của Admin (chỉ hiển thị cho role `admin`, không hiện trên `/cong-viec` của staff hay `/quan-tri` của superadmin) để chuyển qua lại mượt giữa `Hội thoại` (`/quan-ly`) và `Booking` (`/quan-ly/booking`), đồng thời ăn khớp với các `<Link to={/quan-ly/booking/${booking.id}}>` đã có sẵn trong `AdminBookingForm.jsx` và `InvoicePanel.jsx`!
>
> 2. **Màn hình danh sách `/quan-ly/booking` (`QuanLyBookings.jsx`)**:
>    - Gọi `GET /api/bookings`. Loading / Error + Retry / Empty state đầy đủ.
>    - Bộ lọc kết hợp (tính từ state/data, không lưu list lọc trong `useState`):
>      - Theo **trạng thái booking**: `Tất cả`, `Chờ cọc 30%`, `Đã đặt lịch`, `Hoàn thành`, `Đã hủy`.
>      - Theo **trạng thái thanh toán**: `Tất cả`, `Chưa cọc`, `Đã cọc · Chờ 70%`, `Đã thanh toán đủ`, `Cọc trùng lịch chờ xử lý` (`status === 'Chờ cọc 30%' && payment.depositStatus === 'paid'`).
>      - Ô tìm kiếm nhanh theo mã booking (`GS-...`) hoặc tên khách (có `<label>`).
>    - Mỗi booking hiển thị: mã `GS-...`, tên khách, dịch vụ & gói, ngày & giờ makeup/chụp + phòng, `StatusBadge` trạng thái booking, tóm tắt thanh toán (`formatVND(total)` / cọc 30% / 70% còn lại + badge trạng thái thanh toán), trạng thái `fileLink` (đã gắn / chưa gắn), và link `<Link to={/quan-ly/booking/${b.id}}>Chi tiết & quản lý</Link>`.
>
> 3. **Màn hình chi tiết `/quan-ly/booking/:id` (`QuanLyBookingDetail.jsx`)**:
>    - Load `GET /api/bookings/${id}`, `GET /api/staff`, `GET /api/rooms`, `GET /api/extras`, và `GET /api/payments?bookingId=${id}` (kèm link quay lại `<Link to="/quan-ly/booking">‹ Tất cả booking</Link>` và nếu `booking.conversationId` có giá trị thì thêm `<Link to={/quan-ly/hoi-thoai/${booking.conversationId}}>Mở hội thoại</Link>`).
>    - Hiển thị đầy đủ thông tin booking, bảng chi phí `PriceSummary`, và lịch sử thanh toán (kèm `payment.message` nếu có).
>    - **Banner đặc biệt cho case Recovery (`booking.status === 'Chờ cọc 30%' && booking.payment.depositStatus === 'paid'`)**:
>      - Giải thích rõ: khách đã thanh toán cọc 30%, nhưng slot cũ vừa bị giữ trước nên booking chưa giữ lịch; khi Admin đổi sang khung giờ trống mới và lưu (`PATCH /api/bookings/:id`), hệ thống sẽ tự chuyển booking sang **`Đã đặt lịch`**, giữ tài nguyên và tạo nhắc lịch + công việc nhân viên.
>    - **Form đổi lịch & cập nhật thông tin (`PATCH /api/bookings/:id` + `POST /api/schedule/check` với `excludeBookingId: booking.id`)**:
>      - Cho phép chỉnh: `date` (`DatePicker`), `makeup` (bật/tắt + `from`/`to`/`staffId`), `shoot` (`from`/`to`/`staffId`/`roomId`), `people` (`1–200`, gợi ý rõ với gói tính theo người như `Kỷ yếu lớp`), `sessionType` (`1–100` ký tự), `extras` (kèm mẫu & size nếu thuê trang phục).
>      - Nút **`Kiểm tra lịch trống`** gọi `POST /api/schedule/check` **có gửi `excludeBookingId: booking.id`** (để không tự đụng chính block của booking mình!), hiển thị banner xanh/đỏ + nút chọn nhanh giờ trống `freeTime` nếu API trả về.
>      - Nút **`Lưu thay đổi`** gọi `PATCH /api/bookings/:id`:
>        - Nếu không thay đổi gì hoặc gửi rỗng → hiển thị thông báo rõ (từ validate hoặc API `"Chọn thông tin cần thay đổi."`).
>        - Hiển thị đầy đủ lỗi `400` theo từng trường (`fields`) và lỗi `409` (trùng lịch kèm `freeTime`, `total < deposit`, hoặc đã thanh toán đủ 70% không thể đổi `people`).
>        - Cập nhật toàn bộ UI ngay từ response `200` (thấy ngay chuyển từ `Chờ cọc 30%` → `Đã đặt lịch` trong case recovery!).
>      - Khi booking là `Hoàn thành` hoặc `Đã hủy`: khóa form đổi lịch/cập nhật với thông báo giải thích rõ.
>    - **Form gắn link ảnh cuối (`PUT /api/bookings/:id/file-link`)**:
>      - Input URL có `<label>` rõ ràng, validate `http://` / `https://` (`1–500` ký tự, khớp thông báo `"Nhập đường dẫn file hợp lệ (http:// hoặc https://)."`).
>      - Chỉ hoạt động khi `booking.status === 'Đã đặt lịch'`; ở các trạng thái khác sử dụng `aria-disabled="true"` kèm ghi chú rõ `"Chỉ gắn link file ảnh cho booking đã đặt lịch."`.
>      - Lưu thành công (`200`) cập nhật `booking.fileLink` tại chỗ và báo `role="status"`.
>    - **Hủy booking (`POST /api/bookings/:id/cancel`)**:
>      - Chỉ khả dụng khi `booking.status === 'Chờ cọc 30%'` hoặc `'Đã đặt lịch'` (khóa bằng `aria-disabled` + ghi chú khi `Hoàn thành` hoặc `Đã hủy`).
>      - Có bước xác nhận 2 lần (mở hộp xác nhận nội tuyến, không hủy nhầm 1 click), ô nhập lý do hủy tùy chọn (`0–500` ký tự), và nếu `depositStatus === 'paid'` thì nhắc rõ tiền cọc đã thu vẫn được giữ lại trên hồ sơ để studio hoàn ngoài hệ thống.
>      - Lưu thành công (`200`) cập nhật trạng thái sang `Đã hủy` ngay tại chỗ.
>
> 5. **Cập nhật `FRONTEND.md`**:
>    - Chuyển toàn bộ các route G7 (`/lich-chup`, `/thanh-toan/:paymentId`, `/thanh-toan/:paymentId/ket-qua`), G8 (`/cong-viec`), G10 (`/quan-ly/booking`, `/quan-ly/booking/:id`) lên bảng route đã dựng ở mục 4 kèm đúng danh sách endpoints gọi thực tế, và cập nhật mục 7 (*Not done* — mọi bước G1–G11 đã hoàn thiện trên API).
>
> ---
>
> ## 2. Điều phối 2 Worker & Vòng lặp đồng thuận (Consensus Loop)
>
> Thực hiện theo đúng mô hình 2 worker độc lập phối hợp vòng lặp:
>
> ### Worker 1 — Implementer & Gate Tester
> 1. Làm lần lượt theo 4 phần việc (Việc 1 → Việc 2 → Việc 3 → Việc 4), chia component gọn gàng theo chuẩn codebase (`client/src/pages/`, `client/src/components/`, `client/src/styles/`).
> 2. Tự rà soát toàn bộ `CLAUDE.md` NEVER list, kiểm tra không có `staff` gọi `GET /api/bookings/:id`, không thiếu cleanup `useEffect`/objectURL, không inline style sai quy định.
> 3. Chạy đầy đủ 4 gates từ thư mục gốc `/gradstudio-pa2`:
>    - `npm run format:check`
>    - `npm run lint`
>    - `npm test`
>    - `npm run build`
>    - `node tools/contract-check.mjs --strict-values` (trên mock test riêng nếu cần)
> 4. Chỉ bàn giao cho Worker 2 khi tất cả gates trên đều PASS 100%, 0 warning.
>
> ### Worker 2 — Visual & E2E Verifier (bằng `web_tools` + Playwright)
> Khởi động mock + `npx vite preview` trên port riêng (quản lý PID chặt chẽ, tắt đúng PID tự mở khi xong). Chạy Playwright + `web_tools` kiểm tra ở cả **`1280×800`**, **`768×1024`**, **`360×800`** trên các checklist bắt buộc sau:
>
> 1. **Kiểm tra Việc 1 (Follow-up PR #6)**:
>    - Đăng nhập `thao`, mở `/quan-ly/hoi-thoai/c-uyen` ở **`360×800`**:
>      - Kiểm tra visual `.admin-chat` nằm trên `.admin-convs`.
>      - **Bắt buộc test chuỗi phím `Tab` thực tế**: xác nhận thứ tự tọa độ `y` của các phần tử nhận focus từ Header → `.chat-back-link` / vùng Chat → Inspector → danh sách Hội thoại **tăng dần tự nhiên theo thứ tự hiển thị, KHÔNG nhảy xuống `y≈1700` rồi quay ngược lên `y≈239`!**
>      - Kiểm tra `h1` có đúng 1 thẻ và không có `h2` nào xuất hiện trước `h1` trong DOM ở cả `360px`, `768px`, `1280px`.
>    - Kiểm tra `docs/api/05-bookings.md` chỗ `GS-1025` đã đổi `"..."` → `…`.
>
> 2. **Kiểm tra Việc 2 (G7 + đối chiếu ảnh mẫu + G9)**:
>    - `linh` khi chưa có booking: `/lich-chup` hiện `EmptyState`.
>    - Tạo `GS-1024` qua flow G3→G5→G6 (`linh` hỏi 24/10 `09:00` → `thao` đề xuất `14:00` → `linh` đồng ý → `thao` tạo booking).
>    - `linh` mở `/lich-chup`: **chụp screenshot ở 1280px, 768px, 360px và đối chiếu trực tiếp với ảnh mẫu đính kèm** (theme tối cinema, bố cục 2 cột desktop / 1 cột mobile, `Tuần 19–25/10/2026`, T7 `24` highlight + kim cương, thanh bar + agenda `13:00–14:00` & `14:00–16:00`, `Buổi chụp GS-1024`, `540.000đ` nổi bật, `1.260.000đ`, `1.800.000đ`, nút `Thanh toán cọc 30%` hoạt động).
>    - Bấm `Thanh toán cọc 30%` → `/thanh-toan/:paymentId` → test **Thất bại** → `/thanh-toan/:paymentId/ket-qua` → F5 reload giữ nguyên lỗi `"Thanh toán không thành công, booking vẫn chờ cọc."` → quay lại `/lich-chup` vẫn `Chờ cọc 30%` + hiện lịch sử thất bại.
>    - Bấm **Thử thanh toán lại** → test **Thành công** → `/ket-qua` báo giữ lịch thành công → quay lại `/lich-chup` xác nhận `GS-1024` chuyển `Đã đặt lịch`, có link sang `/lich-chup/GS-1024/anh`, và mục **Nhắc lịch** hiện `rem-gs-1024` (`13:00, 23/10/2026`, `Trong tài khoản` + `E-mail`, `Chờ gửi`, nội dung đầy đủ).
>    - `customer2` mở `/lich-chup`: đổi giữa `GS-1022` và `GS-1020`, xác nhận lịch tuần & thông tin đổi tương ứng; đi tiếp sang `/lich-chup/GS-1022/anh` chọn ảnh → bấm `Thanh toán 70%` → đi qua `/thanh-toan/:paymentId` (`1.260.000đ`) & `/ket-qua` → quay lại `/lich-chup/GS-1022/anh` (luồng G9 nối G7).
>
> 3. **Kiểm tra Việc 3 (G8 — `/cong-viec`)**:
>    - Đăng nhập `mai` (`mai-demo`), `tuan` (`tuan-demo`), `staff3` (`staff3-demo`) kiểm tra `/cong-viec`:
>      - `mai` thấy job `GS-1024` makeup (`13:00–14:00`) & `GS-1023`; `tuan` thấy `GS-1024` chụp (`14:00–16:00`, `Phòng B`) & `GS-1022`; `staff3` thấy `GS-1022` edit (`Đang làm`). Xác nhận không có request nào gọi `GET /api/bookings/:id` bị `403`.
>      - Cập nhật trạng thái job (`Chưa bắt đầu` → `Đang làm` → `Hoàn thành`), F5 reload kiểm tra dữ liệu lưu từ mock.
>      - Test upload preview trên `GS-1024` / `GS-1022`: thử file `.txt` (chặn client báo `"Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP."`), thử file `> 5 MB` (chặn client báo `"Ảnh xem trước tối đa 5 MB."`), thử ảnh PNG/WebP hợp lệ → upload `201`, ảnh hiển thị ngay qua `<PreviewImage>` (tải `/api/previews/:id` với Bearer token -> `blob:` URL, `naturalWidth > 0`, 0 lỗi `401`).
>    - Đăng nhập `linh` kiểm tra `/cong-viec` bị chặn quyền đúng chuẩn.
>
> 4. **Kiểm tra Việc 4 (G10 — `/quan-ly/booking` & `/quan-ly/booking/:id`)**:
>    - Đăng nhập `thao`: điều hướng từ header `Hội thoại` ↔ `Booking` kiểm tra `aria-current="page"` sáng đúng từng trang.
>    - Tại `/quan-ly/booking`: lọc theo trạng thái booking (`Chờ cọc 30%`, `Đã đặt lịch`, `Hoàn thành`, `Đã hủy`), lọc theo thanh toán, tìm theo mã/tên.
>    - Tại `/quan-ly/booking/GS-1024`:
>      - Thử đổi giờ sang `08:00–12:00` ngày `2026-10-24` với `Mai` → `Kiểm tra lịch trống` (có `excludeBookingId: "GS-1024"`) báo trùng `GS-1023`, gợi ý `freeTime`; thử đổi sang khung trống khác (vd `2026-10-25` hoặc giờ trống) → `PATCH` thành công `200`, UI cập nhật ngay.
>      - Thử `PUT /file-link` URL sai `"khong-phai-link"` → báo lỗi validation; nhập `https://drive.gradstudio.test/gs-1024-final` → lưu thành công `200`.
>      - Kiểm tra **recovery booking `Chờ cọc 30%` + `depositStatus: "paid"`** (tạo 2 booking trùng nhau hoặc test qua kịch bản concurrent deposit của `06-payments.md`): mở chi tiết booking thua race, xác nhận hiện banner recovery, đổi sang giờ trống và lưu → booking tự chuyển sang **`Đã đặt lịch`**!
>      - Kiểm tra `POST /cancel` trên một booking có thể hủy (có hộp xác nhận 2 bước, nhập lý do) → chuyển sang **`Đã hủy`**, các form chỉnh sửa & gắn link bị khóa với lý do rõ ràng.
>      - Kiểm tra `GS-1021` (`Hoàn thành`) khóa sửa/hủy/gắn link đúng contract.
>    - Kiểm tra cả **G9 end-to-end sau G10**: với `GS-1022` (đã chọn ảnh + trả 70% + đã gắn `fileLink` ở G10), khách bấm `Nhận ảnh` → booking & hội thoại đều chuyển `Hoàn thành`.
>
> 5. **Kiểm tra 4 `MOCK_MODE` & Accessibility tổng thể**:
>    - Chạy `normal`, `slow`, `error`, `empty` trên `/lich-chup`, `/thanh-toan/:paymentId`, `/thanh-toan/:paymentId/ket-qua`, `/cong-viec`, `/quan-ly/booking`, `/quan-ly/booking/:id` (xác nhận Loading, Error + Retry không reload, Empty state).
>    - Ở cả 3 viewport `1280`, `768`, `360`: `scrollWidth <= clientWidth`, `0` console/page errors, `0` failed requests ở mode `normal`, tap target `>= 44px`, đúng `1` `<h1>`, nhãn đầy đủ, `:focus-visible` rõ ràng.
>
> 6. Trả về báo cáo `PASS / FAIL` chi tiết (kèm screenshot đối chiếu, vị trí DOM/Tab, lỗi console/API nếu có) cho Worker 1.
>
> ### Điều kiện kết thúc vòng lặp (Đồng thuận cả 2 Worker)
> - Mọi mục `FAIL` mà Worker 2 phát hiện (từ Thứ tự Tab 360px, đối chiếu ảnh G7, upload/Bearer preview G8, recovery & guard G10, cho tới slow/error/empty hay responsive 360px) phải được Worker 1 sửa dứt điểm, chạy lại đủ 4 gates (`format:check`, `lint`, `test`, `build`), và chuyển Worker 2 kiểm tra lại (bao gồm regression).
> - Vòng lặp **chỉ kết thúc khi CẢ Worker 1 VÀ Worker 2 cùng tuyên bố `ĐỒNG THUẬN KẾT THÚC`** với 0 lỗi tồn đọng.
>
> Khi đã đồng thuận kết thúc, tắt sạch các tiến trình mock/preview tự mở, **không tự ý `git commit`/`push` hay sửa `AI-LOG.md`/`brief.md`** nếu người dùng chưa yêu cầu, và xuất báo cáo cuối gồm:
> - Danh sách file thay đổi chia rõ theo từng bước (1. Follow-up PR #6, 2. G7, 3. G8, 4. G10, `FRONTEND.md`) để tiện tách từng commit nhỏ
> - Kết quả thực tế của `npm run format:check`, `npm run lint`, `npm test`, `npm run build` và `contract-check.mjs --strict-values`
> - Kết quả đối chiếu Playwright + `web_tools` (Tab order 360px, visual G7 khớp ảnh, E2E G7/G8/G10, recovery case, và 4 `MOCK_MODE`).

> Làm theo đúng flow bạn đề xuất


### 2.24 PR #7 screenshots and review fixes on `feature/pa3-g7-g8-g10` (Khánh, 2026-11-23 – 2026-11-24)

Captured full-page verification screenshots for steps G7, G8, and G10 from an isolated `git archive` copy of `5d362b0`, then addressed Lead An's `CHANGES_REQUESTED` review on PR #7 (`3b3005f`, `24895a2`):

> Sử dụng web_tools + playwright để mở web và screenshots các trang UI của G7, G8, G10 bỏ vào 1 folder cho tôi

> Đã có comment trong pull request trên, fix theo chỉ dẫn rồi comment lên

### 2.25 Reviews of PR #6 and PR #7, then the whole app checked the way the rubric runs it (2026-11-22 – 2026-11-23)

Numbered 2.25 because Khánh's PR #7 adds 2.23 and 2.24.

> check pr cho minfh

> đăng review lên PR #6

> trong review có nhắc việc push nhánh và nên có nhiều commit nhỏ chưa

> kiểm tra lại pr

> nhớ nhắc mình sửa sau, mình sẽ merge luôn

> đã merge PR #6, pull về rồi push

> kiểm tra việc trên repo mới nhất và việc cần làm hôm nay

> check pr #7 cho mình

> đăng review lên PR #7

> nếu chưa hỏi thì làm còn gì khác để làm trước không

> đồng ý, làm việc 1 trước, W3C dùng ngoại tuyến

> đổi user.name

> tiếp tục

### 2.26 Product owners' second round, re-review and merge of PR #7, prompts for another assistant (2026-11-27)

> (four links to the product owners' thread: comment 28852226657809465 and replies 28852825087749622, 28853607607671370, 28854602184238579)
> bạn xem các thông tin trên

> (the questions of team 24120248 - 24120274 - 24120280 and the product owners' two answers, pasted)

> đồng ý, review lại PR #7 trước

> đã merge PR #7, pull về rồi push

> nên chọn cái nào (screenshot of GitHub's merge options)

> đã merge PR #7, pull về rồi push

> cho mình prompt để agent khác với model khác làm, đảm bảo ghi đúng file và trả lời đúng nguyên tắc và rubric, quy định của đề, ghi đúng model commit đúng lượt, ...
> mỗi việc 1 prompt, làm xong mình sẽ báo bạn kiểm tra

### 2.27 Số liệu mọi gói chụp theo product owners (2026-11-27)

Sent to Antigravity (Gemini 4 Carbon (High)).

> Bạn làm việc trong repo nhóm GradStudio tại E:\S1Y4\Web\pj\PA2 (đồ án CSC13008, PA#3: React client trên contract docs/api/ và mock mock/server.mjs). Người giao việc là Ngô Thuận An (23120206), lead. Đây là việc 1 trong 3: số liệu cho mọi gói chụp, theo quyết định của product owners ngày 2026-11-27.
>
> Đọc trước khi làm (bắt buộc)
> CLAUDE.md (luật nhóm, danh sách NEVER), AGENTS.md, brief.md Phần 1, docs/api/README.md, docs/api/02-catalogue.md, FRONTEND.md mục 5.
> Rubric PA#3 chấm: contract commit trước code dùng nó; mock theo đúng contract; mọi thay đổi sau đó của docs/api/ hoặc mock/ có dòng ghi ngày trong ## Changes; AI-LOG.md ghi ngay trong bước, mỗi entry nêu tool và model, yêu cầu, và trong Changed/Rejected nêu lỗi của trợ lý cùng phép kiểm tra đã bắt được nó; lịch sử commit một commit cho mỗi phần, viết commit trước mỗi yêu cầu.
> Quyết định của product owners cần làm theo
> Nguồn (trích dẫn link này): https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622
>
> Brief chỉ cố định Gói Tốt nghiệp Premium (GS-1024: 2 giờ, 30 ảnh chỉnh, 1.800.000đ). Các gói còn lại nhóm tự đặt, miễn mỗi gói có tên, thời lượng, số ảnh chỉnh và giá, và mỗi dịch vụ có ít nhất một gói. Giá "từ …đ" là giá thấp nhất của dịch vụ. Với Kỷ yếu lớp (từ 350.000đ/người) … nhóm có thể tính giá booking bằng đơn giá mỗi người nhân số người … giá và cọc 30% phải do máy chủ tính (R3), và số ảnh khách được chọn là số ảnh chỉnh của gói (R5).
>
> Nhóm đã chọn (An duyệt): Gói Kỷ yếu lớp ky-yeu-lop: 240 phút, 60 ảnh chỉnh, 350.000đ/người, giá booking = đơn giá × số người (máy chủ đã tính như vậy). Gói Chân dung/CV chan-dung-cv: 60 phút, 10 ảnh chỉnh, 690.000đ. Gói Tốt nghiệp Premium giữ nguyên. Không bịa thêm gói, giá hay số liệu nào khác (NEVER 11).
>
> Việc cần làm, đúng thứ tự, mỗi phần một commit
> Bắt đầu: git status phải sạch, đang ở main đã pull. Tạo nhánh feature/po-2711 từ main. Kiểm tra git config user.name in ra Ngô Thuận An; không đổi cấu hình git. Không push, không mở pull request, không amend, không rebase.
>
> Commit 1 — contract. docs/api/02-catalogue.md: đối tượng Package ghi rõ durationMinutes và editedPhotos là số nguyên (không còn null), priceFrom của dịch vụ là giá thấp nhất trong các gói của nó; sửa các ví dụ cho khớp 2 gói mới; thêm dòng - 2026-11-27 — … vào ## Changes (nêu cái gì đổi, vì sao, kèm link product owners). Việc này làm đổi đúng 2 giá trị của booking GS-1023 trong các ví dụ của docs/api/05-bookings.md (file của Khánh): chỉ được sửa "durationMinutes" và "editedPhotos" của GS-1023 trong các ví dụ đó, và thêm một dòng ## Changes ghi rõ là do thay đổi ở 02-catalogue.md. Nếu thấy cần sửa bất kỳ chỗ nào khác trong file của Khánh (docs/api/04–08, mock/routes/schedule|bookings|payments|reminders|jobs.mjs, các màn G4–G8, G10), dừng lại và báo, không tự sửa. Thêm vào FRONTEND.md mục 5 một dòng cho quyết định này kèm link. Cùng commit này: thêm vào cuối brief.md một mục ### 2.<số kế tiếp sau mục cuối cùng> Số liệu mọi gói chụp theo product owners (2026-11-27), một dòng ghi tool và model đã nhận prompt, rồi toàn bộ prompt này nguyên văn trong blockquote; và một entry AI-LOG.md (mẫu bên dưới).
>
> Commit 2 — mock. mock/data/services.json theo đúng contract. Kèm entry AI-LOG.md.
>
> Commit 3 — client (chỉ khi cần). Tìm mọi chỗ trong client/src đọc durationMinutes / editedPhotos (ví dụ trang chủ G1, cảnh 3D, G9). Màn G1 phải hiện thời lượng và số ảnh chỉnh của cả 3 gói, không hiện null, rỗng hay chữ kiểu "chưa có". Câu dự phòng của G9 khi gói không có số ảnh (limit === null) giữ nguyên. Nếu không cần sửa client thì không tạo commit rỗng; ghi rõ điều đó trong entry của commit 2.
>
> Kiểm tra (NEVER 14, NEVER 15)
> Kiểm tra mỗi commit trên một bản git archive <commit> giải nén vào thư mục tạm riêng, không chạy trong thư mục làm việc chung. Trong bản copy: npm ci ở gốc và ở client/; npm run format:check, npm run lint, npm test, npm run build; mock riêng PORT=3110 node mock/server.mjs, rồi node tools/contract-check.mjs --repo . --base http://localhost:3110 --strict-values: phải 0 FAIL. Nếu cần xem giao diện: npx vite preview --port 4210 --strictPort với một file cấu hình chỉ cho bản copy, proxy /api sang 3110; mở / ở 360, 768 và 1280 px và ở 4 chế độ MOCK_MODE (normal, slow, error, empty). Chỉ dừng những tiến trình chính bạn đã khởi động (theo PID của bạn); không dùng pkill/taskkill theo tên. Không sửa tools/contract-check.mjs, không nới lỏng test hay gate, không thêm thư viện (NEVER 9, 10).
>
> Mẫu entry AI-LOG.md (thêm vào cuối file, không sửa entry cũ)
> ### 2026-11-27 — <bước>: <việc gì>
> Commit: the commit that adds this entry with <các file>.
> Tool: <tên sản phẩm> (<tên model chính xác của bạn>); <các lệnh/kiểm tra đã chạy>.
> Asked for: <yêu cầu, ngắn>.
> Kept: awaiting An's review. <cái gì đã làm, con số kiểm tra: số ví dụ, độ rộng, chế độ mock>.
> Changed: <lỗi của chính bạn và phép kiểm tra nào bắt được nó; nếu không có thì "nothing" kèm các kiểm tra đã chạy>.
> Rejected: <điều đã cân nhắc và bỏ, vì sao>.
> By hand: none.
>
> Ghi đúng tên tool và model của chính bạn; không ghi là model khác. Tài liệu trong repo viết tiếng Anh; chữ trên màn hình tiếng Việt. Commit message tiếng Anh, nói rõ đổi gì, không có dòng Co-Authored-By hay "Generated with" (NEVER 13).
>
> Khi xong
> Dừng lại và báo An: danh sách commit (hash, message), file đã đổi, kết quả từng kiểm tra kèm con số, những gì bạn làm sai và đã sửa, và mọi chỗ bạn phải dừng hoặc còn thắc mắc. Không làm sang việc 2.

### 2.28 Tin mới vào hội thoại nào, đề xuất bị thay (2026-11-27)

Sent to Antigravity (Gemini 4 Carbon (High)).

> Bạn làm việc trong repo nhóm GradStudio tại `E:\S1Y4\Web\pj\PA2` (đồ án CSC13008, PA#3: React client trên contract `docs/api/` và mock `mock/server.mjs`). Người giao việc là Ngô Thuận An (23120206), lead. Đây là **việc 2 trong 3**: tin mới của khách vào hội thoại nào, và câu báo khi trả lời một đề xuất đã bị thay. Việc 1 đã nằm trên nhánh `feature/po-2711`; làm tiếp trên nhánh đó.
>
> ## Đọc trước khi làm (bắt buộc)
>
> 1. `CLAUDE.md` (luật nhóm, danh sách NEVER), `AGENTS.md`, `brief.md` Phần 1, `docs/api/README.md`, `docs/api/03-conversations.md`, `FRONTEND.md` mục 4–5, `client/src/pages/Conversations.jsx` và các component chat khách dùng.
> 2. Rubric PA#3 chấm: contract commit **trước** code dùng nó; mock theo đúng contract; mọi thay đổi sau đó của `docs/api/` hoặc `mock/` có dòng ghi ngày trong `## Changes`; mỗi request app gửi phải có trong contract; `AI-LOG.md` ghi ngay trong bước, nêu tool và model, và trong *Changed/Rejected* nêu lỗi của trợ lý cùng phép kiểm tra đã bắt được nó; một commit cho mỗi phần.
>
> ## Quyết định của product owners cần làm theo
>
> Câu trả lời 5 (link A): https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622
>
> > Nối vào hội thoại gần nhất của khách nếu hội thoại đó chưa Hoàn thành và chưa có booking, kể cả khi tin mới là một yêu cầu đặt lịch khác. Nếu hội thoại đó đã có booking (Đã chốt lịch) thì một yêu cầu đặt lịch mới mở hội thoại mới. Một câu hỏi thường … vẫn nối vào hội thoại cũ. Hội thoại đã Hoàn thành thì tin mới luôn mở hội thoại mới. Một hội thoại chỉ gắn một booking.
>
> Câu trả lời thêm 2 và 3 (link B): https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28854602184238579
>
> > "Hội thoại gần nhất" tính theo tin nhắn mới nhất. … Đề xuất mới thay đề xuất cũ. Đề xuất cũ hết hiệu lực: khách không còn đồng ý hoặc từ chối được, màn hình hiện chữ cho biết nó đã được thay bằng đề xuất mới.
>
> Đọc thành quy tắc cho `POST /api/conversations` (khách gửi `text`, `request` hoặc cả hai). Lấy hội thoại của khách có tin nhắn mới nhất:
> - không có hội thoại nào, hoặc hội thoại đó *Hoàn thành* → tạo hội thoại mới, trả `201`;
> - hội thoại đó chưa có booking → thêm tin vào đó (kể cả khi là yêu cầu đặt lịch), trả `200` với hội thoại đó;
> - hội thoại đó đã có booking: có `request` → tạo hội thoại mới (`201`); chỉ có `text` → thêm vào hội thoại đó (`200`).
>
> Trạng thái hội thoại khi được nối thêm tin: giữ nguyên (không bịa trạng thái mới). Phần đề xuất bị thay đã đúng ở mock (`409`) và màn hình ("Đã có đề xuất mới"); chỉ có câu báo `409` cho đề xuất **đã bị thay** phải nói đúng như vậy, ví dụ "Đề xuất này đã được thay bằng đề xuất mới."; đề xuất đã được trả lời thì giữ câu "Đề xuất này đã được trả lời.".
>
> ## Việc cần làm, đúng thứ tự, mỗi phần một commit
>
> **Bắt đầu:** `git status` sạch, đang ở `feature/po-2711`. `git config user.name` phải in `Ngô Thuận An`; không đổi cấu hình. Không push, không mở pull request, không amend, không rebase.
>
> **Commit 1 — contract.** `docs/api/03-conversations.md`: mô tả `POST /api/conversations` theo quy tắc trên (ai gọi, khi nào `201`, khi nào `200`), câu `409` phân biệt "đã trả lời" và "đã bị thay", trích link A và B. Thêm ví dụ `http` cho từng nhánh (nối vào hội thoại chưa có booking → `200`; hội thoại gần nhất *Hoàn thành* → `201`; hội thoại gần nhất có booking + yêu cầu mới → `201`; chỉ `text` → `200`; trả lời đề xuất đã bị thay → `409`). Ví dụ được gửi theo thứ tự README rồi các file theo bảng chữ cái, vào **một** mock vừa khởi động: dùng các khách và hội thoại có sẵn sao cho không làm đổi câu trả lời của bất kỳ ví dụ nào khác, nhất là câu chuyện của Linh (`c-linh`, GS-1024) mà `04`–`10` dựa vào. Nếu không làm được mà không đổi file của Khánh (`docs/api/04`–`08`), **dừng lại và báo**. Dòng `- 2026-11-27 — …` trong `## Changes`. `FRONTEND.md` mục 5: các quyết định này kèm link. Cùng commit này: mục mới cuối `brief.md` `### 2.<số kế tiếp> Tin mới vào hội thoại nào, đề xuất bị thay (2026-11-27)`, một dòng ghi tool và model, rồi **toàn bộ prompt này nguyên văn** trong blockquote; và entry `AI-LOG.md`.
>
> **Commit 2 — mock.** `mock/routes/conversations.mjs` theo đúng contract (sắp theo thời điểm tin nhắn mới nhất). Không sửa route của file khác. Kèm entry `AI-LOG.md`.
>
> **Commit 3 — client G3.** `/tu-van`: sau khi gửi, chuyển tới đúng hội thoại API trả về (cả `200` lẫn `201`), qua submit của form (NEVER 5). Trước khi gửi, khách phải thấy tin của mình sẽ vào đâu: khi đang có hội thoại chưa có booking và chưa *Hoàn thành*, ghi rõ tin và yêu cầu sẽ được thêm vào hội thoại đó (chữ tiếng Việt, ngắn). Không ghi dữ liệu cứng vào component (NEVER 3); trạng thái đang tải / lỗi có *Thử lại* / trống vẫn đủ. Kèm entry `AI-LOG.md`.
>
> ## Kiểm tra (NEVER 14, NEVER 15)
>
> Kiểm tra mỗi commit trên một bản `git archive <commit>` giải nén vào thư mục tạm riêng, không chạy trong thư mục làm việc chung. Trong bản copy: `npm ci` ở gốc và ở `client/`; `npm run format:check`, `npm run lint`, `npm test`, `npm run build`; mock riêng `PORT=3111 node mock/server.mjs`, rồi `node tools/contract-check.mjs --repo . --base http://localhost:3111 --strict-values`: phải **0 FAIL**, và số ví dụ tăng đúng bằng số ví dụ bạn thêm. Giao diện: `npx vite preview --port 4211 --strictPort` với file cấu hình chỉ cho bản copy (proxy `/api` sang 3111); đăng nhập bằng màn đăng nhập như người dùng (tài khoản trong `FRONTEND.md` mục 3); đi qua G3 cho từng nhánh của quy tắc; mở `/tu-van`, `/tu-van/:id` và `/quan-ly` ở 360, 768, 1280 px và 4 chế độ `MOCK_MODE`; xem log của mock: mỗi lần tải chỉ một request cho mỗi thứ. Chỉ dừng tiến trình chính bạn khởi động (theo PID); không `pkill`/`taskkill` theo tên. Không sửa `tools/contract-check.mjs`, không nới lỏng test hay gate, không thêm thư viện.
>
> ## Mẫu entry `AI-LOG.md` (thêm vào cuối, không sửa entry cũ)
>
> ```
> ### 2026-11-27 — <bước>: <việc gì>
> Commit: the commit that adds this entry with <các file>.
> Tool: <tên sản phẩm> (<tên model chính xác của bạn>); <các lệnh/kiểm tra đã chạy>.
> Asked for: <yêu cầu, ngắn>.
> Kept: awaiting An's review. <cái gì đã làm, con số kiểm tra>.
> Changed: <lỗi của chính bạn và phép kiểm tra nào bắt được nó; nếu không có thì "nothing" kèm các kiểm tra đã chạy>.
> Rejected: <điều đã cân nhắc và bỏ, vì sao>.
> By hand: none.
> ```
>
> Ghi đúng tên tool và model của chính bạn. Tài liệu tiếng Anh; chữ trên màn hình tiếng Việt. Commit message tiếng Anh, nói rõ đổi gì, **không** có `Co-Authored-By` hay "Generated with" (NEVER 13).
>
> ## Khi xong
>
> Dừng lại và báo An: danh sách commit (hash, message), file đã đổi, kết quả từng kiểm tra kèm con số, những gì bạn làm sai và đã sửa, mọi chỗ phải dừng hoặc còn thắc mắc. Không làm sang việc 3.

### 2.29 Trả 70% chỉ sau khi việc chụp Hoàn thành (2026-11-27)

Sent to Antigravity (Gemini 4 Neon (High)).

> Bạn làm việc trong repo nhóm GradStudio tại `E:\S1Y4\Web\pj\PA2` (đồ án CSC13008, PA#3: React client trên contract `docs/api/` và mock `mock/server.mjs`). Người giao việc là Ngô Thuận An (23120206), lead. Đây là **việc 3 trong 3**: cho màn G9 biết buổi chụp đã xong chưa, để khóa nút trả 70% kèm lý do. Việc 1 và 2 đã nằm trên nhánh `feature/po-2711`; làm tiếp trên nhánh đó.
>
> ## Đọc trước khi làm (bắt buộc)
>
> 1. `CLAUDE.md` (luật nhóm, danh sách NEVER), `AGENTS.md`, `brief.md` Phần 1, `docs/api/README.md`, `docs/api/09-gallery.md`, `docs/api/08-jobs.md` (chỉ đọc), `docs/api/06-payments.md` (chỉ đọc), `mock/routes/gallery.mjs`, `client/src/pages/Gallery.jsx`, `FRONTEND.md` mục 5.
> 2. Rubric PA#3 chấm: contract commit **trước** code dùng nó; mock theo đúng contract; mọi thay đổi sau đó của `docs/api/` hoặc `mock/` có dòng ghi ngày trong `## Changes`; nút bị khóa chỉ khi luồng tự khóa và có lý do trên màn hình; `AI-LOG.md` ghi ngay trong bước, nêu tool và model, và trong *Changed/Rejected* nêu lỗi của trợ lý cùng phép kiểm tra đã bắt được nó; một commit cho mỗi phần.
>
> ## Quyết định của product owners cần làm theo
>
> Nguồn (link A): https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622
>
> > Điều kiện "sau buổi chụp" xác định bằng trạng thái việc, không bằng đồng hồ. Khách chỉ trả 70% khi nhân viên đã cập nhật việc chụp ảnh của booking là Hoàn thành và khách đã lưu danh sách ảnh chọn. Khi chưa đủ điều kiện, nút trả 70% bị khóa và có chữ nói lý do.
>
> "Việc chụp ảnh" là job có `"role": "shoot"` của booking trong `mock/data/jobs.json` (`08-jobs.md`). Khách không đọc được danh sách việc, nên `09-gallery.md` phải cho G9 biết điều này.
>
> **Ngoài phạm vi việc này:** việc máy chủ từ chối `POST /api/payments` (`kind: "remainder"`) khi việc chụp chưa *Hoàn thành* thuộc `06-payments.md` và `mock/routes/payments.mjs` của Khánh, Khánh sẽ làm. Không sửa hai file đó, và không viết trong `09` rằng `06` đã làm điều đó.
>
> ## Việc cần làm, đúng thứ tự, mỗi phần một commit
>
> **Bắt đầu:** `git status` sạch, đang ở `feature/po-2711`. `git config user.name` phải in `Ngô Thuận An`; không đổi cấu hình. Không push, không mở pull request, không amend, không rebase.
>
> **Commit 1 — contract.** `docs/api/09-gallery.md`: đối tượng **Gallery** thêm trường boolean `shootDone` (`true` khi job `shoot` của booking có `status` *Hoàn thành*; booking chưa có job `shoot` thì `false`), nêu quy tắc của product owners kèm link A, và nói G9 khóa *Thanh toán 70%* với lý do cho tới khi `shootDone` là `true` và ảnh chọn đã được lưu. Mọi ví dụ trả về Gallery phải có `shootDone` (contract-check so tên trường theo cả hai chiều); thêm ít nhất một ví dụ có `shootDone: false` nếu có booking phù hợp trong dữ liệu mẫu mà không làm đổi ví dụ nào khác. Không đổi mã thanh toán (`pay-3`) hay luồng ví dụ hiện có của `09`; nếu bắt buộc phải đổi, **dừng lại và báo**. Dòng `- 2026-11-27 — …` trong `## Changes`. `FRONTEND.md` mục 5: quyết định này kèm link. Cùng commit này: mục mới cuối `brief.md` `### 2.<số kế tiếp> Trả 70% chỉ sau khi việc chụp Hoàn thành (2026-11-27)`, một dòng ghi tool và model, rồi **toàn bộ prompt này nguyên văn** trong blockquote; và entry `AI-LOG.md`.
>
> **Commit 2 — mock.** `mock/routes/gallery.mjs` tính `shootDone` từ `db.jobs`. Không sửa `jobs.json` hay route của file khác. Kèm entry `AI-LOG.md`.
>
> **Commit 3 — client G9.** `client/src/pages/Gallery.jsx`: thêm lý do khóa *Thanh toán 70%* khi `shootDone` là `false`, ví dụ "Studio chưa cập nhật buổi chụp hoàn thành.", theo đúng mẫu nút `aria-disabled` + lý do nối bằng `aria-describedby` đang có. Thứ tự lý do: booking không ở trạng thái thanh toán → đã trả 70% → buổi chụp chưa xong → chưa lưu ảnh → còn thay đổi chưa lưu. Việc chọn ảnh vẫn làm được trước khi buổi chụp xong. Kèm entry `AI-LOG.md`.
>
> ## Kiểm tra (NEVER 14, NEVER 15)
>
> Kiểm tra mỗi commit trên một bản `git archive <commit>` giải nén vào thư mục tạm riêng, không chạy trong thư mục làm việc chung. Trong bản copy: `npm ci` ở gốc và ở `client/`; `npm run format:check`, `npm run lint`, `npm test`, `npm run build`; mock riêng `PORT=3112 node mock/server.mjs`, rồi `node tools/contract-check.mjs --repo . --base http://localhost:3112 --strict-values`: phải **0 FAIL**. Giao diện: `npx vite preview --port 4212 --strictPort` với file cấu hình chỉ cho bản copy (proxy `/api` sang 3112); đăng nhập qua màn đăng nhập (tài khoản trong `FRONTEND.md` mục 3). Trên `/lich-chup/GS-1022/anh` bằng `customer2`: lúc đầu nút trả 70% khóa vì chưa lưu ảnh; sau khi `tuan` đặt job `job-gs-1022-shoot` về *Đang làm* (qua màn `/cong-viec` hoặc `PATCH /api/jobs/:id` với token của `tuan`), lý do phải là buổi chụp chưa xong; đặt lại *Hoàn thành* thì nút mở sau khi lưu ảnh. Mở G9 ở 360, 768, 1280 px và 4 chế độ `MOCK_MODE`. Chỉ dừng tiến trình chính bạn khởi động (theo PID); không `pkill`/`taskkill` theo tên. Không sửa `tools/contract-check.mjs`, không nới lỏng test hay gate, không thêm thư viện.
>
> ## Mẫu entry `AI-LOG.md` (thêm vào cuối, không sửa entry cũ)
>
> ```
> ### 2026-11-27 — <bước>: <việc gì>
> Commit: the commit that adds this entry with <các file>.
> Tool: <tên sản phẩm> (<tên model chính xác của bạn>); <các lệnh/kiểm tra đã chạy>.
> Asked for: <yêu cầu, ngắn>.
> Kept: awaiting An's review. <cái gì đã làm, con số kiểm tra>.
> Changed: <lỗi của chính bạn và phép kiểm tra nào bắt được nó; nếu không có thì "nothing" kèm các kiểm tra đã chạy>.
> Rejected: <điều đã cân nhắc và bỏ, vì sao>.
> By hand: none.
> ```
>
> Ghi đúng tên tool và model của chính bạn. Tài liệu tiếng Anh; chữ trên màn hình tiếng Việt. Commit message tiếng Anh, nói rõ đổi gì, **không** có `Co-Authored-By` hay "Generated with" (NEVER 13).
>
> ## Khi xong
>
> Dừng lại và báo An: danh sách commit (hash, message), file đã đổi, kết quả từng kiểm tra kèm con số, những gì bạn làm sai và đã sửa, mọi chỗ phải dừng hoặc còn thắc mắc.

### 2.30 Reviews of tasks 1–3, PR #8, the message to Khánh, and the PR #8 review notes (2026-11-27 – 2026-11-28)

> đã xong việc 1

> đã xong việc 2

> đã xong việc 3

> đồng ý, push và soạn tin nhắn cho Khánh

> soạn lại câu hỏi cho Khánh

> (answer to the assistant's question about what to redraft: "Tin nhắn cho Khánh")

> đã có comment pr#8, có cần Khánh merge luôn không hay mình merge

> đồng ý, làm bước 1

### 2.31 The product owners' third round; tasks 4–6 done by the assistant itself, and the message to Khánh (2026-11-28)

> (the questions of another team, 13 in four parts, and the product owners' answers in four replies, pasted, with the links: comment 28855460470819417, replies 28855464487485682, 28855467304152067, 28858446627187468, 28858450227187108, 28858454523853345; then a question on the payment time limit, comment 28865135763185221, and its answer, reply 28865342853164512)

> đồng ý, lần này bạn sẽ thực hiện lần lượt các việc và soạn tin nhắn cho Khánh

> Đồng ý

### 2.32 Nâng cấp luồng nghiệp vụ và UI (2026-11-28)

Tool: Antigravity (Gemini 4 Hydrogen (High) / Gemini 4 Neon (Medium)).

> Trước khi gửi prompt tôi nhắc lại 1 xíu về viết AI-LOG.md, brief.md. Đó là khi tôi gửi prompt và yêu cầu làm thì khi hết phiên và trả về ouput đúng hay không cũng phải commit và ghi vào AI-LOG.md, còn brief.md là ghi lại những câu prompt tôi đã gửi cho bạn.

>     Đọc `CLAUDE.md`, `FRONTEND.md`, `brief.md` và các contract liên quan (`docs/api/05-bookings.md`, `06-payments.md`, `07-reminders.md`, `08-jobs.md`, `09-gallery.md`) trước khi sửa code.
>
>     Thực hiện nâng cấp luồng nghiệp vụ và UI theo 9 yêu cầu dưới đây. Tuân thủ nghiêm ngặt quy trình của repo:
>     - **Contract first**: sửa `docs/api/*.md` (kèm `## Changes` ghi ngày và lý do) trước -> sửa `mock/` + `test/mock.test.mjs` -> sửa `client/` -> cập nhật `FRONTEND.md` & `AI-LOG.md` & `brief.md`.
>     - **Không tự ý sửa `docs/api/09-gallery.md`** (file của An); tại bước 5 nếu đổi điều kiện `PUT /api/bookings/:id/file-link` làm ví dụ `GS-1022` ở `05-bookings.md` chạy trước `09-gallery.md` bị
>     `409`, hãy báo rõ để tôi nhắn An dời bước trong `09-gallery.md` cho khớp (hoặc tách phần ví dụ `GS-1022` phối hợp với An).
>     - Tách commit rõ ràng từng phần, chạy đầy đủ `npm run format:check`, `npm run lint`, `npm test`, `npm run build` (trên bản sao `git archive` theo đúng `CLAUDE.md` NEVER 15) trước khi báo hoàn thành.
>
>     ### PHẦN A — Làm trước và hoàn thiện dứt điểm (các mục 1, 2, 3, 4, 5, 6, 7, 9)
>
>     1. **Mục 9 (`05-bookings.md` — quyết định khi hủy booking):**
>        - Ghi rõ quyết định trong `docs/api/05-bookings.md` (phần quy tắc đầu file và `POST /api/bookings/:id/cancel`): *"Khi hủy booking, hội thoại gắn với booking đó vẫn giữ trạng thái `Đã chốt lịch`"*
>        (không lùi về `Đang tư vấn` và không thành `Hoàn thành`).
>        - Đảm bảo `mock/routes/bookings.mjs` giữ nguyên hành vi này và có test xác nhận trong `test/mock.test.mjs`.
>
>     2. **Mục 1 (`06-payments.md`, `mock/routes/payments.mjs`, `FRONTEND.md` — điều kiện trả 70%):**
>        - Trong `06-payments.md` và `mock/routes/payments.mjs`: `POST /api/payments` (khi `kind === 'remainder'`) và `POST /api/payments/:id/result` (khi `result === 'success'` cho `remainder`) chỉ cho
>        phép thanh toán 70% khi:
>          1) Booking ở trạng thái `Đã đặt lịch` và `depositStatus === 'paid'`
>          2) Việc chụp (`role === 'shoot'`) của booking trong `db.jobs` có `status === 'Hoàn thành'`
>          3) Khách đã lưu lựa chọn ảnh (`hasPhotoSelection`) và chưa `remainderStatus === 'paid'`.
>        - Nếu việc chụp chưa `Hoàn thành`, trả về `409 CONFLICT` với thông báo tiếng Việt rõ ràng (ví dụ: `"Buổi chụp chưa hoàn thành, chưa thể thanh toán 70% còn lại."`).
>        - Cập nhật ví dụ và `## Changes` trong `06-payments.md`; xóa ghi chú chờ của mục này ở mục 7 (*Not done*) trong `FRONTEND.md`.
>        - Kiểm tra `client/src/pages/Gallery.jsx` và `PaymentResult.jsx` đảm bảo hiển thị đúng lý do và lỗi `409` nếu có.
>
>     3. **Mục 2 (`05-bookings.md`, `mock/routes/bookings.mjs`, `QuanLyBookingDetail.jsx` G10 — khóa sửa `people`):**
>        - Trong `05-bookings.md` và `mock/routes/bookings.mjs`: `PATCH /api/bookings/:id` chỉ cho phép thay đổi `people` khi `booking.status === 'Chờ cọc 30%'` **và** `booking.payment.depositStatus ===
>        'unpaid'` (tức chưa thanh toán cọc). Nếu đã cọc hoặc ở trạng thái khác, từ chối với `409 CONFLICT` (ví dụ: `"Chỉ sửa được số người khi booking còn Chờ cọc 30%."`).
>        - Cập nhật các ví dụ `GS-1023` trong `05-bookings.md` (vì `GS-1023` đã `Đã đặt lịch` / đã cọc) và cập nhật test tương ứng trong `test/mock.test.mjs` (test trường hợp sửa `people` hợp lệ lúc `Chờ
>        cọc 30%` chưa cọc và trường hợp bị `409` sau khi cọc).
>        - Xóa ghi chú chờ của mục này ở mục 7 (*Not done*) trong `FRONTEND.md`.
>        - Trên màn hình G10 (`client/src/pages/QuanLyBookingDetail.jsx`): khóa ô `Số người` (`disabled`) khi `booking.status !== 'Chờ cọc 30%' || booking.payment?.depositStatus === 'paid'`, hiển thị
>        `hint` giải thích rõ lý do trên giao diện, và không gửi `people` trong `PATCH` khi đang bị khóa.
>
>     4. **Mục 3 (`05-bookings.md`, `08-jobs.md`, `AdminBookingForm.jsx` G6 — chọn người cho cả 3 việc & tạo đủ 3 việc):**
>        - Mở rộng `Booking` trong `05-bookings.md`, `mock/data/bookings.json`, `mock/routes/bookings.mjs`:
>          - Khi Admin tạo booking (`POST /api/bookings`), cho phép/yêu cầu chọn nhân sự phụ trách cho cả 3 việc: `makeup` (`makeupStaffId`, nếu có makeup hoặc theo cấu hình slot), `shoot`
>          (`shootStaffId`), và `edit` (`editStaffId` / `edit: { staffId, staffName }`). Validate `staffId` hợp lệ (`400 VALIDATION_ERROR` nếu không tồn tại), kiểm tra trùng lịch cho `makeup` và `shoot`
>          theo đúng người vừa chọn (`edit` hậu kỳ không chiếm phòng và không bị chặn bởi `checkSchedule` của khung giờ chụp/makeup — nếu khác, nêu rõ trong contract).
>          - Lưu thông tin 3 người trên `Booking` (thêm `edit: { staffId, staffName }`, và cập nhật seed `mock/data/bookings.json` + các ví dụ trong `05-bookings.md`).
>        - Trong `08-jobs.md` và `mock/routes/jobs.mjs` (`syncJobsForBooking`):
>          - Khi booking chuyển sang `Đã đặt lịch` (cọc 30% thành công hoặc đổi sang giờ trống sau race-clash), tự động tạo đủ cả 3 công việc cho booking đó: `makeup` (nếu booking có makeup, hoặc đủ 3
>          việc `makeup`, `shoot`, `edit` với `booking` có đủ 3 người), `shoot`, và `edit` (dùng `edit.staffId`, `date` từ booking hoặc khung giờ mặc định sau shoot như seed `GS-1022`, `roomName: null`).
>        - Trên màn hình G6 (`client/src/components/admin/AdminBookingForm.jsx`):
>          - Cho phép Admin chọn nhân sự cho cả 3 việc (`Thợ makeup`, `Thợ chụp`, `Thợ chỉnh ảnh`) ngay tại form tạo booking và gửi đúng các `staffId` này lên `POST /api/bookings`.
>          - Đảm bảo nếu Admin đổi thợ phụ trách ở G6 so với proposal hay chọn thợ chỉnh ảnh thì vẫn tạo booking bình thường (không bị kẹt vô lý bởi điều kiện phụ), đồng thời vẫn chạy clash check với
>          người makeup/chụp mới chọn.
>        - Cập nhật các test gọi `POST /api/bookings` trong `test/mock.test.mjs` nếu payload thay đổi.
>
>     5. **Mục 4 (`08-jobs.md`, `mock/routes/jobs.mjs`, `CongViec.jsx` G8 — chuyển trạng thái tự do kèm các khóa & booking đã hủy):**
>        - Trong `08-jobs.md` và `mock/routes/jobs.mjs`:
>          - Trên `PATCH /api/jobs/:id`: cho phép chuyển qua lại giữa `Chưa bắt đầu`, `Đang làm`, `Hoàn thành` theo **bất kỳ thứ tự nào** (kể cả chuyển ngược), nhưng kiểm tra các khóa sau (vi phạm trả
>          `409 CONFLICT` với thông báo rõ lý do):
>            1) **Booking bị hủy (`booking.status === 'Đã hủy'`):** không cập nhật được (`409`). Đặc biệt, trong `syncJobsForBooking`, khi booking bị hủy **KHÔNG được xóa** các job của booking đó khỏi
>            `db.jobs`; giữ nguyên job để nhân viên vẫn nhìn thấy, gắn trạng thái/thông tin để biết `"Booking đã hủy"`, không tính là bận (`db.busy` đã bỏ khi hủy). Cập nhật lại test `POST
>            /api/bookings/:id/cancel` trong `test/mock.test.mjs` cho đúng quy tắc mới này.
>            2) **Việc `makeup` và `shoot`:** khóa khi khách đã thanh toán 70% (`booking.payment.remainderStatus === 'paid'`).
>            3) **Việc `edit` (chỉnh ảnh):** chỉ được bắt đầu (tức không được chuyển sang `Đang làm` / `Hoàn thành`) khi khách chưa thanh toán 70% (`booking.payment.remainderStatus !== 'paid'`), và **khóa
>            hoàn toàn** khi booking đã có link ảnh cuối (`Boolean(booking.fileLink)`). (Kiểm tra và sửa seed `job-gs-1022-edit` trong `mock/data/jobs.json` từ `"Đang làm"` thành `"Chưa bắt đầu"` cùng ví
>            dụ tương ứng ở `08-jobs.md` vì `GS-1022` chưa trả 70%).
>          - Bổ sung vào object `Job` trả về từ `GET /api/jobs` và `PATCH /api/jobs/:id` các trường cần thiết (ví dụ: `bookingStatus`, và `canUpdate` / `lockReason` hoặc `remainderPaid` + `hasFileLink`)
>          để màn hình G8 (`CongViec.jsx`) biết trạng thái khóa mà **không** phải gọi `/api/bookings` (role `staff` bị `403`).
>        - Trên màn hình G8 (`client/src/pages/CongViec.jsx`):
>          - Nếu `job.bookingStatus === 'Đã hủy'`: vẫn hiển thị card công việc, hiển thị nhãn/badge `"Booking đã hủy"`, khóa mọi nút chuyển trạng thái (`aria-disabled="true"`) và khóa form tải ảnh xem
>          trước của booking đó kèm lý do rõ ràng.
>          - Nếu `makeup`/`shoot` bị khóa do đã trả 70%, hoặc `edit` bị khóa do chưa trả 70% / đã có link ảnh cuối: disable các nút trạng thái tương ứng (`aria-disabled="true"`) và hiển thị lý do khóa
>          ngay trên card.
>          - Khi không bị khóa: cho phép chọn tự do bất kỳ trạng thái nào (kể cả chuyển ngược).
>
>     6. **Mục 6 (`05-bookings.md`, `mock/routes/bookings.mjs`, `QuanLyBookingDetail.jsx` G10 — điều kiện đổi giờ & khóa gói/giá):**
>        - Trong `05-bookings.md` và `mock/routes/bookings.mjs`:
>          - Ghi rõ trong contract: **gói chụp (`serviceId`, `packageId`) và đơn giá được khóa ngay từ lúc tạo booking** (không thể chỉnh sửa qua `PATCH`).
>          - Trong `PATCH /api/bookings/:id`: chỉ cho phép đổi ngày/giờ (`date`, `makeup`, `shoot`) khi booking ở trạng thái `Chờ cọc 30%` hoặc `Đã đặt lịch` **và** việc chụp (`role === 'shoot'`) chưa ở
>          trạng thái `Đang làm` hay `Hoàn thành` (tức `shootJob.status === 'Chưa bắt đầu'` nếu đã có job). Nếu việc chụp đã `Đang làm` hoặc `Hoàn thành`, từ chối đổi giờ với `409 CONFLICT` (`"Buổi chụp
>          đã bắt đầu hoặc hoàn thành, không thể đổi giờ."`).
>        - Trên màn hình G10 (`client/src/pages/QuanLyBookingDetail.jsx`):
>          - Fetch thêm `GET /api/jobs?bookingId=${id}` (Admin có quyền gọi theo `08-jobs.md`).
>          - Hiển thị ghi chú rõ ràng: gói và giá đã khóa từ lúc tạo booking.
>          - Khóa phần chỉnh ngày/giờ/slot và nút `Kiểm tra lịch trống` khi `isClosed` hoặc khi việc chụp đã `Đang làm` / `Hoàn thành`, hiển thị lý do rõ ràng bên dưới.
>
>     7. **Mục 5 (`05-bookings.md`, `mock/routes/bookings.mjs`, `QuanLyBookingDetail.jsx` G10 — gắn link ảnh cuối & phối hợp `09-gallery.md`):**
>        - Trong `05-bookings.md` và `mock/routes/bookings.mjs` (`PUT /api/bookings/:id/file-link`):
>          - Chỉ cho phép gắn link ảnh cuối khi:
>            1) `booking.status === 'Đã đặt lịch'`
>            2) Khách đã trả đủ 100% (`depositStatus === 'paid' && remainderStatus === 'paid'`)
>            3) Việc chỉnh ảnh (`role === 'edit'`) có `status === 'Hoàn thành'`.
>          - Nếu chưa thỏa mãn 2) hoặc 3), trả về `409 CONFLICT` với thông báo cụ thể (chưa thanh toán 70% / việc chỉnh ảnh chưa hoàn thành).
>        - Trên màn hình G10 (`client/src/pages/QuanLyBookingDetail.jsx`):
>          - Dựa vào `booking.payment` và `editJob` (từ `/api/jobs?bookingId=${id}`), chỉ mở form gắn link ảnh cuối khi đủ cả 3 điều kiện; nếu chưa đủ thì khóa input/nút và hiển thị chính xác lý do còn
>          thiếu.
>        - **Cảnh báo phối hợp:** Trước khi sửa ví dụ `PUT /api/bookings/GS-1022/file-link` trong `05-bookings.md` (hoặc ngay khi `contract-check` chạm ví dụ này vì `GS-1022` trả 70% ở `09-gallery.md`),
>        **dừng lại báo cho tôi biết** để tôi nhắn An dời bước trong `09-gallery.md` cho khớp thứ tự: chọn ảnh -> trả 70% -> hoàn thành việc chỉnh ảnh -> gắn link ảnh cuối -> *Nhận ảnh*.
>
>     8. **Mục 7 (`07-reminders.md`, `mock/routes/reminders.mjs`, `ReminderList.jsx` G7 — nhắc lịch khi đổi giờ & trạng thái `"Gửi lỗi"`):**
>        - Trong `07-reminders.md` và `mock/routes/reminders.mjs`:
>          - Bổ sung trạng thái `emailStatus: "failed"` (`"Gửi lỗi"`) bên cạnh `"pending"` (`"Chờ gửi"`) và `"sent"` (`"Đã gửi"`).
>          - Ghi rõ và cài đặt lại `syncReminderForBooking`:
>            - Đổi `reminderHoursBefore` trong `10-admin.md` chỉ áp dụng cho nhắc **tạo mới sau đó**.
>            - Khi đổi ngày/giờ/nhân sự/phòng chụp của booking `Đã đặt lịch` (chỉ khi thông tin lịch thực sự thay đổi, không chạy nhầm khi chỉ đổi `people`/`sessionType`):
>              - Nếu booking đang có nhắc **chưa gửi** (`emailStatus === 'pending'`): **thay thế/cập nhật** `dueAt` và `message` của nhắc đó theo giờ mới (giữ nguyên `hoursBefore` của nhắc đó).
>              - Nếu nhắc trước đó **đã gửi** (`emailStatus === 'sent'`): **giữ nguyên** bản ghi nhắc đã gửi trong lịch sử, và **tạo thêm một nhắc mới** (`emailStatus: 'pending'`, `emailSentAt: null`,
>              `hoursBefore` lấy từ `db.settings.reminderHoursBefore` hiện tại) theo giờ mới.
>            - (Nếu có nhắc `failed`, quy ước rõ trong `07-reminders.md` là giữ lịch sử lỗi hay thay thế khi đổi giờ, và viết test kiểm chứng).
>        - Trên màn hình G7 (`client/src/components/ReminderList.jsx`):
>          - Hiển thị badge và mô tả rõ 3 trạng thái: `sent` -> `"Đã gửi"`, `pending` -> `"Chờ gửi"`, `failed` -> `"Gửi lỗi"` (dùng tone phù hợp như `conflict` trong `StatusBadge`).
>
>     ---
>
>     ### PHẦN B — Làm SAU CÙNG sau khi Phần A đã chạy ổn và qua mọi gate (Mục 8: Thời hạn thanh toán 15 phút)
>
>     > Chỉ bắt đầu Phần B sau khi Phần A đã test đầy đủ và sạch sẽ. Nếu ước lượng không kịp trước hạn, dừng lại trước khi sửa Phần B và ghi rõ các hạng mục chưa làm của Phần B vào mục 7 (*Not done*) của
>     `FRONTEND.md`.
>
>     9. **Mục 8 (`06-payments.md`, `05-bookings.md`, `G7`, `G10` — hạn thanh toán 15 phút & thanh toán tới sau khi hủy):**
>        - **Thời hạn 15 phút (`06-payments.md`, `mock/routes/payments.mjs`):**
>          - `Payment` có trường `expiresAt` = `createdAt + 15 phút` (ISO 8601 `+07:00`).
>          - Thiết kế kiểm tra quá hạn nhất quán trong mock (kể cả với đồng hồ deterministic trong `contract-check` và test riêng trong `test/mock.test.mjs`). Khi quá `expiresAt`, khoản `pending` tự tính
>          là `failed` với message hết hạn (ví dụ `"Giao dịch đã hết hạn thanh toán (15 phút)."`).
>          - `POST /api/payments/:id/result` nếu nhận kết quả sau khi đã hết hạn (`now >= expiresAt`): đánh dấu payment đó là `failed` (hết hạn) và từ chối kết quả tới sau bằng `409 CONFLICT`.
>          - Khi booking đang có khoản `pending` còn hạn (`expiresAt > now`), `POST /api/payments` không tạo thêm khoản trùng (hoặc báo rõ khoản đang chờ đến mấy giờ).
>        - **Khóa hủy & đổi giờ khi có khoản chờ còn hạn (`05-bookings.md`, `mock/routes/bookings.mjs`, `G10`):**
>          - `POST /api/bookings/:id/cancel` và `PATCH /api/bookings/:id` (khi đổi ngày/giờ/slot): nếu booking đang có payment `pending` còn hạn, từ chối với `409 CONFLICT` và trong `message` **phải báo
>          rõ đang chờ đến mấy giờ** (theo `expiresAt`).
>          - Trên G10 (`QuanLyBookingDetail.jsx`): kiểm tra `paymentsQuery`, nếu có payment `pending` còn hạn thì khóa nút Hủy và khóa đổi ngày/giờ, kèm thông báo rõ `"Đang có giao dịch chờ thanh toán đến
>          HH:MM..."`.
>        - **Thanh toán thành công tới sau khi booking đã hủy (`06-payments.md`, `mock/routes/payments.mjs`, `G7`, `G10`):**
>          - Nếu `POST /api/payments/:id/result` nhận `result: "success"` (còn hiệu lực hoặc callback tới sau) khi `booking.status === 'Đã hủy'`: **không** trả `409` bỏ qua; ghi nhận `payment.status =
>          'succeeded'`, cập nhật `depositStatus`/`remainderStatus` thành `'paid'` (cùng timestamp tương ứng) để ghi nhận đã thu, nhưng **giữ nguyên `booking.status = 'Đã hủy'`** (không giữ lịch, không
>          tạo job/reminder) và ghi rõ trong `payment.message` để studio hoàn ngoài hệ thống.
>          - Trên G7 (`DepositCard.jsx`, `PaymentGateway.jsx`, `PaymentResult.jsx`) và G10 (`QuanLyBookingDetail.jsx`): hiển thị rõ hạn thanh toán đến mấy giờ cho khoản `pending`, trạng thái hết hạn, và
>          hiển thị khoản đã thu trên booking `Đã hủy`.


### 2.33 PR #9 approval, push, and PR for Part A (2026-11-28)

Tool: Antigravity (Gemini 4 Hydrogen (High)).

> Push lên sau đó tạo pull request tới An + comment những gì đã làm

> Đang có pull request #9 đang giữ nên approve nhánh đó trước

### 2.34 Merge origin/main (PR #9) conflict resolution (2026-11-28)

Tool: Antigravity (Gemini 4 Hydrogen (High)).

> pr #9 đã được merge vào main nên hiện tại nhánh này đang bị conflict fix lại và push lên phiên bản đã resolve


### 2.35 PR #10 review fixes (2026-11-28)

Tool: Antigravity (Gemini 4 Hydrogen (High)).

> Đã có review comment từ lead hãy pull về và fix theo chỉ dẫn đã chỉ trong comment. Thêm 1 lứu ý về thứ tự commit là: Vẫn theo thứ tự contract → mock → màn hình, có ## Changes, AI-LOG và prompt vào brief.md. Nhớ kiểm tra ví dụ pay-3 của 09 vẫn chạy đúng.

### 2.36 Remaining PO rules, staff selection per job, file-link gating, and 15-minute payment expiry (2026-11-29)

Tool: Antigravity (Gemini 4 Hydrogen (Medium)).

>     Trước khi sửa bất kỳ file nào, bắt buộc đọc kỹ:
>     - `CLAUDE.md`, `AGENTS.md`, `FRONTEND.md`, `brief.md`, `AI-LOG.md` (đặc biệt các entry gần nhất và quy tắc ghi log/prompt).
>     - Các contract và code liên quan: `docs/api/{03-conversations,04-schedule,05-bookings,06-payments,08-jobs,09-gallery}.md`, `mock/routes/{bookings,payments,jobs,schedule}.mjs`,
>     `mock/data/{bookings,jobs,payments}.json`, `test/mock.test.mjs`, `client/src/components/admin/AdminBookingForm.jsx`, `client/src/pages/QuanLyBookingDetail.jsx`,
>     `client/src/components/DepositCard.jsx`, `client/src/pages/PaymentGateway.jsx`, `client/src/pages/PaymentResult.jsx`.
>
>     ## Quy trình & nguyên tắc bắt buộc
>     1. **Tuân thủ tuyệt đối `AI-LOG.md` + `brief.md` + `CLAUDE.md`**:
>        - Làm đúng thứ tự **Contract first**: sửa `docs/api/*.md` (kèm dòng ghi ngày và lý do trong `## Changes`) -> sửa `mock/` + `test/mock.test.mjs` -> sửa `client/` + `FRONTEND.md`.
>        - Tách commit rõ ràng theo từng phần (`contract` -> `mock` -> `client`), message tiếng Anh, **không** có dòng `Co-Authored-By` hay `Generated with` (`NEVER 13`), giữ nguyên `git config
>        user.name`.
>        - **Bắt buộc ghi `brief.md` và `AI-LOG.md`**:
>          - Thêm toàn bộ câu prompt này nguyên văn vào cuối `brief.md` (mục `### 2.<số kế tiếp>` kèm ngày và tên tool/model).
>          - Sau mỗi commit/bước, thêm entry mới vào cuối `AI-LOG.md` đúng mẫu (`Commit`, `Tool`, `Asked for`, `Kept`, `Changed`, `Rejected`, `By hand`), tuyệt đối không sửa entry cũ.
>     2. **Giữ vững các ràng buộc UI/Code (`CLAUDE.md` NEVER & `brief.md`)**:
>        - Không hardcode dữ liệu vào component, chỉ gọi `/api/...` qua `client/src/api/client.js`, không lưu ID vào query/`localStorage`, không `eslint-disable`, không thêm thư viện, giữ
>        `aria-disabled="true"` + `aria-describedby` nêu rõ lý do khi khóa nút theo luồng.
>
>     ---
>
>     ## Chi tiết 4 phần việc cần thực hiện
>
>     ### 1. Cập nhật Quy tắc 3 trong `docs/api/05-bookings.md`
>     - Quy tắc 3 ở đầu `docs/api/05-bookings.md` hiện vẫn ghi `*Still open:*` về số người gói `Kỷ yếu lớp` (`350.000đ/người`), dù product owners đã trả lời ngày `2026-11-27` (cũng đã ghi trong
>     `FRONTEND.md` mục 5).
>     - Bỏ `*Still open:*`, cập nhật đúng quyết định: khách/đại diện lớp nhập số người ước lượng ở yêu cầu đặt lịch, Admin xác nhận `people` (nguyên từ `1` đến `200`) khi tạo booking, server tự tính giá &
>     cọc theo `people` (không nhập tay), và `people` bị khóa sau khi đã cọc 30% (`Chờ cọc 30%` + `depositStatus === "unpaid"`).
>     - Gắn đúng link bài trả lời ngày 27/11 (`https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28854602184238579`) và thêm dòng vào `##
>     Changes`.
>
>     ### 2. Mục 3 — Chọn người cho từng việc (`makeup`, `chụp`, `chỉnh ảnh`) khi tạo booking & tự tạo đủ việc khi sang `Đã đặt lịch`
>     - **Contract (`05-bookings.md`, `08-jobs.md` & đồng bộ ví dụ `Booking`)**:
>       - Mở rộng object `Booking` thêm trường `edit: { "staffId", "staffName" }`. Cập nhật `mock/data/bookings.json`, `bookingOut()` và toàn bộ các ví dụ trả về đầy đủ `Booking` trong
>       `docs/api/05-bookings.md`, `06-payments.md`, `09-gallery.md` để `contract-check --strict-values` khớp 100% trường.
>       - Trên `POST /api/bookings`: cho phép Admin chọn người phụ trách từng việc ngay khi tạo booking:
>         - `editStaffId` (bắt buộc, phải là nhân viên hợp lệ trong `staff`/`users` role `staff`; không hợp lệ trả `400 VALIDATION_ERROR`).
>         - `shootStaffId` (nhân viên chụp, hợp lệ trong `users` role `staff`; nếu gửi thì dùng người Admin chọn để chạy `checkSchedule` và lưu vào `booking.shoot`, còn giữ ngày/giờ/phòng theo đề xuất đã
>         chốt; nếu không gửi có thể fallback về `proposal.shoot.staffId` để giữ tương thích test nếu cần, nhưng UI G6 phải luôn gửi rõ).
>         - `makeupStaffId` (khi đề xuất đã chốt có `makeup !== null`, dùng `makeupStaffId` Admin chọn để chạy `checkSchedule` và lưu vào `booking.makeup`, validate `400` nếu không phải staff; khi không
>         có makeup thì `booking.makeup = null`).
>       - Lưu ý `08-jobs.md`: khi booking chuyển sang `Đã đặt lịch` (cọc 30% thành công trên khung giờ trống, hoặc booking `depositStatus: "paid"` đổi sang giờ trống qua `PATCH`), hệ thống tự động tạo các
>       việc: `makeup` (nếu có `booking.makeup`), `shoot`, và `edit` (cho `booking.edit.staffId`, `roomName: null`, trạng thái ban đầu `Chưa bắt đầu`). Nếu không có `makeup` thì chỉ tạo `shoot` và `edit`.
>       - **Cảnh báo `contract-check`**: kiểm tra kỹ `editStaffId` trong ví dụ `GS-1024` ở `05-bookings.md` so với ví dụ `GET /api/jobs` của `staff3` (`u-staff3`) trong `08-jobs.md` và seed
>       `mock/data/jobs.json` (`GS-1020`, `GS-1021`, `GS-1023`), tránh làm lệch output của `08-jobs.md`.
>     - **Mock (`mock/data/bookings.json`, `mock/data/jobs.json`, `mock/routes/bookings.mjs`, `mock/routes/jobs.mjs`, `test/mock.test.mjs`)**:
>       - Cập nhật `create` trong `bookings.mjs` và `syncJobsForBooking` trong `jobs.mjs` để luôn tạo/cập nhật đủ `shoot` + `edit` (và `makeup` chỉ khi `booking.makeup !== null`; xóa job `makeup` nếu bỏ
>       makeup khi đổi lịch).
>       - Thêm test trong `test/mock.test.mjs`: tạo booking có chọn người makeup/chụp/chỉnh ảnh (cả trường hợp đổi thợ chụp/makeup so với proposal và kiểm tra clash check theo người mới chọn), và kiểm tra
>       khi sang `Đã đặt lịch` tự tạo đủ `[makeup, shoot, edit]` (khi có makeup) hoặc chỉ `[shoot, edit]` (khi `makeup: null`).
>     - **Client G6 & G10 (`AdminBookingForm.jsx`, `QuanLyBookingDetail.jsx`)**:
>       - Trong `AdminBookingForm.jsx`: thêm `<Select>` chọn **Thợ chỉnh ảnh** (`editStaffId`) trong nhóm *Nhân sự và phòng*; gửi `makeupStaffId` (khi có makeup), `shootStaffId`, `editStaffId` lên `POST
>       /api/bookings`.
>       - Cho phép Admin đổi **Thợ makeup / Thợ chụp / Thợ chỉnh ảnh** ngay lúc tạo booking mà không bị điều kiện `slotMatchesAgreed` khóa nhầm nút `Tạo booking` (chỉ yêu cầu ngày, khung giờ, phòng và
>       có/không makeup khớp đề xuất đã chốt, đồng thời vẫn chạy live `POST /api/schedule/check` với đúng thợ đang chọn).
>       - Hiển thị thêm *Thợ chỉnh ảnh* ở phần xem thông tin booking đã tạo (`BookedSummaryView` trong `AdminBookingForm.jsx` và `QuanLyBookingDetail.jsx`).
>
>     ### 3. Mục 5 — Chỉ được đặt link ảnh cuối khi khách đã trả đủ 70% và việc chỉnh ảnh đã `Hoàn thành`
>     - **Contract (`05-bookings.md` & `09-gallery.md`)**:
>       - Trên `PUT /api/bookings/:id/file-link`: chỉ cho phép khi đủ cả 3 điều kiện:
>         1) `booking.status === "Đã đặt lịch"`
>         2) Khách đã trả đủ 70% còn lại (`booking.payment.depositStatus === "paid" && booking.payment.remainderStatus === "paid"`)
>         3) Việc chỉnh ảnh (`role === "edit"`) của booking có `status === "Hoàn thành"`.
>       - Nếu thiếu điều kiện nào, trả `409 CONFLICT` với thông báo tiếng Việt cụ thể (chưa đặt lịch / chưa thanh toán 70% còn lại / việc chỉnh ảnh chưa hoàn thành).
>       - **Đồng bộ thứ tự ví dụ `GS-1022` cho `contract-check`**: vì `contract-check` chạy `05-bookings.md` trước `09-gallery.md` (nơi `GS-1022` mới trả 70% qua `pay-3`), hãy đổi ví dụ `PUT
>       /api/bookings/GS-1022/file-link` trong `05-bookings.md` thành ví dụ `409` (khi chưa trả 70%), đồng thời đưa bước `staff3` cập nhật `job-gs-1022-edit` sang `Hoàn thành` (`PATCH
>       /api/jobs/job-gs-1022-edit`) và `PUT /api/bookings/GS-1022/file-link` (`200 OK`) sang `09-gallery.md` **ngay sau** khi `pay-3` thanh toán 70% thành công và **ngay trước** `POST
>       /api/bookings/GS-1022/receive` (*Nhận ảnh*). Giữ nguyên thứ tự `pay-1`, `pay-2`, `pay-3` và ghi rõ `## Changes` ở cả `05-bookings.md` và `09-gallery.md`.
>     - **Mock (`mock/routes/bookings.mjs`, `test/mock.test.mjs`)**:
>       - Bổ sung kiểm tra `remainderStatus === 'paid'` và `edit` job `=== 'Hoàn thành'` trong `setFileLink`.
>       - Cập nhật `test/mock.test.mjs` (đảm bảo test cả 2 trường hợp bị `409`: chưa trả 70%, và đã trả 70% nhưng việc `edit` chưa `Hoàn thành`; sau khi `edit` thành `Hoàn thành` mới cho `PUT
>       /api/bookings/:id/file-link` trả `200`).
>     - **Client G10 (`QuanLyBookingDetail.jsx`)**:
>       - Dùng `booking.payment` và `editJob` từ `jobsQuery.data` (`role === 'edit'`): chỉ mở ô nhập và nút `Lưu link file ảnh` khi `booking.status === 'Đã đặt lịch' && booking.payment?.remainderStatus
>       === 'paid' && editJob?.status === 'Hoàn thành'`.
>       - Khi chưa đủ điều kiện, khóa input + nút (`aria-disabled="true"` + `aria-describedby="bd-file-why"`) và hiện chính xác lý do còn thiếu.
>
>     ### 4. Mục 8 — Thời hạn thanh toán 15 phút, khóa hủy/đổi giờ khi còn khoản chờ, quá hạn tính thất bại, và thanh toán thành công sau khi booking đã hủy
>     - **Contract (`06-payments.md`, `05-bookings.md`, `09-gallery.md` nếu cần trường `expiresAt`)**:
>       - Thêm `expiresAt` (`string`, ISO 8601 `+07:00`, bằng `createdAt + 15 phút`) vào object `Payment` (cập nhật `mock/data/payments.json` và các ví dụ `Payment` trong `06-payments.md`,
>       `09-gallery.md`).
>       - **Hạn 15 phút & quá hạn**:
>         - Nếu booking đang có khoản `pending` chưa quá hạn (`now < expiresAt`), không tạo thêm khoản trùng trên `POST /api/payments` (`409 CONFLICT` báo rõ đang có giao dịch chờ thanh toán đến `HH:MM`).
>         - Khoản `pending` quá hạn (`now >= expiresAt`) tự động tính là `failed` (kèm message hết hạn 15 phút và `completedAt`).
>         - `POST /api/payments/:id/result` nếu nhận kết quả sau khi đã quá hạn (`now >= expiresAt`): chuyển payment đó thành `failed` (nếu còn `pending`) và **từ chối** bằng `409 CONFLICT` (dù gửi
>         `success` hay `fail`).
>       - **Khóa hủy & đổi giờ khi còn khoản thanh toán chưa xong (`05-bookings.md`)**:
>         - Trước khi xử lý `POST /api/bookings/:id/cancel` và `PATCH /api/bookings/:id` (khi đổi lịch `date`/`makeup`/`shoot`), kiểm tra (sau khi đã quét các khoản quá hạn) xem booking có khoản `pending`
>         còn hạn hay không. Nếu có, trả `409 CONFLICT` với `message` **nêu rõ đang chờ thanh toán đến mấy giờ (`HH:MM`)**.
>       - **Thanh toán thành công đến sau khi booking đã hủy (`06-payments.md`)**:
>         - Trên `POST /api/payments/:id/result`: nếu nhận `result: "success"` cho một khoản còn hợp lệ (`pending`, chưa quá hạn) mà `booking.status === "Đã hủy"`, **không** trả `409` bỏ qua; vẫn ghi
>         `payment.status = "succeeded"`, cập nhật `depositStatus`/`remainderStatus` thành `"paid"` (kèm `depositPaidAt`/`remainderPaidAt` và `paidDeposit` nếu là cọc), **giữ nguyên `booking.status = "Đã
>         hủy"`** (không giữ lịch `busy`, không tạo job/reminder), và ghi rõ trong `payment.message` để studio xử lý hoàn tiền ngoài hệ thống. (`booking.status === "Hoàn thành"` vẫn trả `409`).
>     - **Mock (`mock/routes/payments.mjs`, `mock/routes/bookings.mjs`, `mock/data/payments.json`, `test/mock.test.mjs`)**:
>       - Dùng cơ chế thời gian nhất quán cho cả `contract-check`, trình duyệt và test (ví dụ lấy thời gian thực `+07:00` khi tạo payment mới và hỗ trợ biến môi trường tùy chọn `MOCK_PAYMENT_TTL_MS` mặc
>       định `15 * 60 * 1000` ms trong `payments.mjs`, tuyệt đối không thêm endpoint ẩn trái `docs/api/`).
>       - Trong `test/mock.test.mjs`, test đầy đủ:
>         1) Tạo payment có `expiresAt = createdAt + 15 phút`; khi còn hạn thì `cancel` và `PATCH` đổi giờ trả `409` kèm `HH:MM`; tạo payment trùng trả `409`.
>         2) Với mock dùng `MOCK_PAYMENT_TTL_MS` ngắn, sau khi quá hạn: `POST /api/payments/:id/result` (`success` và `fail`) bị từ chối `409`, `GET /api/payments/:id` chuyển sang `failed`, và lúc này
>         `cancel`/`PATCH` đổi giờ thực hiện lại được (`200`).
>         3) Kiểm thử nhánh thanh toán thành công tới khi booking đã `Đã hủy` (unit test trực tiếp handler với `db` mẫu hoặc ngữ cảnh tương đương vì luồng tuần tự chặn hủy khi còn `pending`): xác nhận
>         `payment.status === 'succeeded'`, `depositStatus`/`remainderStatus === 'paid'`, `booking.status === 'Đã hủy'`, không thêm `busy`/jobs/reminders.
>     - **Client (`DepositCard.jsx`, `PaymentGateway.jsx`, `PaymentResult.jsx`, `QuanLyBookingDetail.jsx`)**:
>       - Phía khách (`DepositCard`, `PaymentGateway`, `PaymentResult`):
>         - Hiển thị rõ hạn thanh toán đến mấy giờ (`HH:MM`, từ `expiresAt`) cho giao dịch `pending` và trên cổng thanh toán.
>         - Xử lý mượt khi quá hạn (`failed` hoặc `409` lúc bấm xác nhận): hiển thị lý do hết hạn và nút tạo giao dịch mới.
>         - Trong `PaymentResult.jsx`: khi `payment.status === 'succeeded' && booking.status === 'Đã hủy'`, **không** hiện hộp thành công màu xanh giữ lịch; hiển thị cảnh báo rõ rằng tiền đã được ghi nhận
>         nhưng booking vẫn ở trạng thái `Đã hủy` (studio xử lý ngoài hệ thống), kèm link về `/lich-chup` và `/tu-van`.
>       - Phía Admin (`QuanLyBookingDetail.jsx`):
>         - Kiểm tra trong `paymentsQuery.data` nếu có giao dịch `pending` còn hạn (`p.status === 'pending'`): khóa đổi ngày/giờ + `Kiểm tra lịch trống` và khóa nút `Hủy booking` (`aria-disabled="true"` +
>         `aria-describedby`), hiển thị rõ thông báo đang có thanh toán chờ đến `HH:MM`.
>         - Hiển thị `expiresAt` trong lịch sử giao dịch và thông báo rõ nếu booking `Đã hủy` nhưng có khoản đã thu (`depositStatus === 'paid'` hoặc `remainderStatus === 'paid'`).
>
>     ---
>
>     ## Kiểm tra trước khi báo hoàn thành (`NEVER 14 & 15`)
>     - Kiểm tra trên bản sao `git archive` ở thư mục tạm và port riêng (tuyệt đối không dùng `pkill` theo tên tiến trình):
>       1. `npm run format:check`
>       2. `npm run lint`
>       3. `npm test` (tất cả test cũ + mới đều pass)
>       4. `npm run build`
>       5. `node tools/contract-check.mjs --repo . --base http://localhost:<port> --strict-values` (**0 FAIL**)
>       6. Kiểm tra giao diện bằng Playwright trên `vite preview` (màn G6, G7, G8, G10; kiểm tra responsive `360`/`768`/`1280` px và các chế độ `MOCK_MODE`, không lỗi console, không vỡ layout).
>     - Báo cáo rõ danh sách commit (hash, message), file đã đổi, kết quả từng lệnh kiểm tra kèm số liệu, và các điểm lưu ý/lỗi đã tự phát hiện và sửa.

### 2.37 Push and open PR for remaining rules (2026-11-29)

Tool: Antigravity (Gemini 4 Hydrogen (Medium)).

> Push lên với comment những gì đã làm và request review tới An

### 2.38 Address PR #11 review comments (2026-11-29)

Tool: Antigravity (Gemini 4 Hydrogen (Medium)).

>   Dưới đây là bản prompt đã bổ sung yêu cầu không commit file PA3-rubric-react-front-end.md:
>
>     Đã có review comment mới trong pull request #11 của tôi. Hãy pull nhánh mới nhất về, đọc kỹ toàn bộ review comment trên PR #11 (bao gồm các link bài trả lời của product owners và nội dung đính
>     kèm) rồi sửa triệt để theo các yêu cầu sau:
>
>     1. Tuân thủ quy tắc dự án trước khi làm:
>     - Đọc và tuân thủ tuyệt đối `CLAUDE.md`, `AGENTS.md`, `FRONTEND.md`, `AI-LOG.md` và `brief.md`.
>     - Giữ đúng thứ tự commit: **contract/docs (`docs/api/` + `FRONTEND.md`) → client (`PaymentGateway.jsx`)**. Không gộp chung contract và code UI vào cùng một commit; không sửa `mock/` hay các file
>     ngoài phạm vi yêu cầu.
>     - Tuyệt đối không chỉnh sửa hay commit file `PA3-rubric-react-front-end.md` (nếu đang có thay đổi hoặc untracked trong working tree thì bỏ qua, không stage/commit).
>     - Commit message tuyệt đối không có dòng `Co-Auth-By` hay `Generated with`.
>
>     2. Cập nhật tài liệu contract & `FRONTEND.md` (commit phần docs/contract trước):
>     - Trong `docs/api/05-bookings.md`, `docs/api/06-payments.md` (quy tắc 6) và `docs/api/08-jobs.md`: thêm link bài trả lời của product owners (lấy chính xác từ review PR #11) cho các quy tắc mới,
>     đồng thời bổ sung link và nội dung vào các dòng `## Changes` có ghi ngày tương ứng.
>     - Trong `docs/api/05-bookings.md` (quy tắc 2) và `docs/api/07-reminders.md`: cập nhật các dòng `Still open` theo câu trả lời hôm nay của product owners (gói nào cũng được ghi Makeup và Thuê trang
>     phục; nội dung nhắc lịch hiện tại là đủ), kèm link và nội dung chính xác từ review PR #11 và dòng `## Changes`.
>     - Trong `FRONTEND.md` mục 5 (`## 5. Product owner decisions`): thêm các dòng tương ứng cho các quy tắc mới ở trên và cập nhật các dòng `Still open` tương ứng với `05` và `07` cho đồng bộ.
>
>     3. Sửa lỗi điều hướng ở client (commit phần client sau):
>     - Trong `PaymentGateway.jsx`, nút "Tạo giao dịch mới" đang chuyển trang bằng `onClick` + `navigate` (vi phạm quy tắc NEVER #5 trong `CLAUDE.md`, lỗi giống PR #7).
>     - Hãy xem cách triển khai của `PaymentResult.jsx` (và tham khảo thêm PR #7 nếu cần) để sửa lại đúng chuẩn: dùng `<form>` với `onSubmit`.
>
>     4. Cập nhật `brief.md`, `AI-LOG.md` và kiểm tra trước khi hoàn tất:
>     - Ghi nhận prompt vào `brief.md` đúng nguyên văn theo format hiện có (chỉ nối thêm ở cuối, không sửa các mục cũ).
>     - Thêm entry mới vào `AI-LOG.md` (chỉ nối thêm ở cuối, không sửa các mục cũ) ghi rõ commit, những gì đã sửa/giữ/từ chối và các lệnh kiểm tra đã chạy.
>     - Sau lần chỉnh sửa cuối cùng, chạy đầy đủ các check (`npm run format:check`, `npm run lint`, `npm test`, `npm run build` — và test trên bản `git archive` riêng biệt nếu cần chạy server/preview
>     theo `CLAUDE.md`). Chỉ báo hoàn tất khi mọi check đều pass sạch sẽ.

### 2.39 Push PR #11 fixes and comment (2026-11-29)

Tool: Antigravity (Gemini 4 Hydrogen (Medium)).

> Push lên và comment những thay đổi

### 2.40 Review of PR #10 and the message to Khánh (2026-11-28)

Numbered 2.40 because PR #10 and PR #11 use 2.32–2.39.

> đã merge PR #9, pull về rồi push

> check pr #10 cho mình

> đăng review lên PR #10 và soạn tin nhắn cho Khánh

> kiểm tra pr có merge được chưa

> đã merge PR #10, pull về rồi push, nhớ ghi AI LOG và các file song song đầy đủ

> đồng ý, sửa câu giờ mở cửa trong FRONTEND.md
> soạn comment để gửi product owner

> (another team's two questions to the product owners and the answer, pasted, with the links: comment 28887378394294291, reply 28887730134259117) xem các câu hỏi và câu trả lời này trước đã, có thể sẽ phải sửa lại nôi dung câu hỏi và cách viết câu hỏi và có thể thay đổi bài làm

> việc của Khánh còn lại là gì, soạn tin nhắn

> đồng ý, ghi câu trả lời vào FRONTEND.md rồi push

> (three screenshots of the home page: the front photo of the package turntable, the price list under it) Hiện chỉ còn BookingForm.jsx (file cũ chưa dùng ở G1) còn import data.js — nên xóa bỏ
> chọn buổi chụp ảnh bị lệch, hiển thị bị cắt so với ảnh gốc, mình nhớ bản ban đầu ở dạng khác mà
> có cần thêm 3 thẻ ở dưới như vậy để hiển thị đúng gồm đủ dịch vụ và gói chụp theo yêu cầu của G1 không

> nhớ ghi lại AI LOG và BRIEF cho lỗi xóa xót

> (An switched the session's model to Claude Sonnet 5.5 with `/model sonnet`) đồng ý, sửa thẻ theo tỉ lệ ảnh, giữ độ nghiêng

> ghi AI LOG dùng đúng model ở phiên này

> mình nghĩ nên bỏ bỏ đoạn hiển thị photo-credit trong Home.jsx
> có thể chuyển các thông tin từ thẻ dưới sang mô tả cho Carousel hiển thị đầy đủ thông tin được không

> mình cần chỉnh đảm bảo toàn bộ dữ liệu của cả 3 dịch vụ (tên gói, giá, thời lượng, số ảnh chỉnh, Đã gồm) đều có mặt sẵn trong DOM ngay khi trang vừa tải:
>
> Cách làm: Render sẵn cả 3 khối .pkg-detail trong PackageCarousel.jsx, ẩn các khối chưa chọn bằng hidden

> đồng ý, push nhánh lên

> (screenshot of the 3D story's Chân dung/CV close-up) hiệu ứng 3D bị lỗi ở chân dung ở responsive 1280

> sửa luôn viền bảng ở Kỷ yếu rồi push

> đồng ý, mở PR và soạn tin nhắn cho Khánh

> check pr #11 cho mình

> đã có câu trả lời cho hai câu hỏi (the team's two questions and the product owners' answer, pasted, with the links: comment 28889064580792339, reply 28891001313931999)

> đăng review lên PR #11, push và soạn tin nhắn cho Khánh

> check pr#11

> đã merge PR #11, pull về rồi push

### 2.41 G4 Admin conversations audit and fixes (2026-11-29)

Tool: Antigravity (Gemini).

> (G4 audit prompt following PA3-rubric-react-front-end.md and FRONTEND.md) Hãy rà soát lần lượt các bước G4, G5, G6 (phía Admin), G7, G8, G10 trong PA2 theo rubric PA#3 và FRONTEND.md. Bắt đầu từ G4 trước: tóm tắt yêu cầu PA#3 & Product Owners với code hiện tại; kiểm tra theo 6 ràng buộc; chỉ rõ chỗ chưa ổn kèm file và dòng code, chưa tự ý sửa cho đến khi xác nhận.

> Tạo 1 nhánh mới để chuẩn bị sửa các lỗi trong G4

> Trong 7 mục trên làm rõ từng lỗi, và hướng update/fix cho tôi

> Chấp nhận các hướng sửa trên, luôn đọc các file rule đồng thời cập nhật AI-LOG.md + brief.md

### 2.42 G4 conversation list status: compact icon with sr-only and title (2026-11-29)

Tool: Antigravity (Gemini).

> Tạo pull request + comment request cho lead review

> Ở lỗi số 4 là hiện thị 4 status chữ ra ngoài. Vì để 4 layout status đó không đẹp và tối ưu bằng để icon. Thì có cách nào mà khi thầy chấm bằng AI có thể biết được status mà không cần để 4 cục wrap status như vậy có được không

> Nếu chấm bằng DOM, W3C thì có được không

> Tôi muốn dùng phương án B

### 2.43 G4 status dot color and icon refinement (2026-11-29)

Tool: Antigravity (Gemini).

> Lựa lại bộ màu icon phù hợp cho 4 status hơn

### 2.44 G4 status dot: keep 20x20 size and apply custom status colors (2026-11-29)

Tool: Antigravity (Gemini).

> Close pull request lại, làm ở local trước

> Chỉ thay đỏi màu thôi, không có tăng kích thước quay về lại như lúc nãy và thay đổi màu theo lần lượt cho tôi: #F59E0B, #3B82F6, #22C55E, #A855F7

### 2.45 Address PR #13 review notes: status tokens, filter wrap, and PR description (2026-11-30)

Tool: Antigravity (Gemini 4 Hydrogen).

> Quay lại pull hết comment feedback từ pr #13

> Sửa hết theo các feedback trên đồng thời lead chốt bộ màu sau:
> Chưa trả lời: Đỏ hồng #E11D48
> Đang tư vấn: Blue #1D4ED8
> Hoàn thành: Xanh lá #22C55E
> Đã chốt lịch: Hổ phách #B45309

### 2.46 Address PR #13 follow-up review: restore tokens.css and ui.css to main (2026-11-30)

Tool: Antigravity (Gemini 4 Hydrogen).

> Đã có feedback mới từ pr #13 fix đúng theo chỉ dẫn của lead

### 2.47 Home page work and reviews of PR #13 and #15 (2026-11-29 – 2026-11-30)

These prompts follow 2.40 on An's branch `feature/an-handin` (PR #14); they were moved under their own heading when `main` with PR #13 (2.41–2.46) was merged into the branch.

> pull rồi push

> các việc trên nhắc mình làm sau, giờ cần phải sửa vài lỗi còn trên giao diện đã (a pasted request: responsive and motion for the home page's process steps, extras and packages sections, in the current design, W3C HTML5, semantic DOM and WCAG AA; full text kept by An)

> (answers in the question dialog) Extras backdrop: "Không ảnh, nền vẽ bằng CSS". Packages: "1 lớp nền mờ dùng chung (position: absolute; inset: 0; filter: blur(48px) brightness(0.45);) lấy từ chính ảnh đang active (khi bạn bấm đổi sang 1/3, 2/3, 3/3, toàn bộ ánh sáng nền phía sau cả ảnh và chữ sẽ chuyển màu mượt theo bức ảnh đó). Carousel 3D giữ nguyên ở mọi breakpoint (375px, 768px, 1280px), thẻ ảnh dùng object-fit: contain nên ảnh dọc hay ngang đều hiện đủ 100% và phần nền kính mờ phía sau tự hòa vào khung chung. Khối mô tả nằm trong một tấm kính mờ nhẹ (backdrop-filter: blur(24px), background: rgba(12, 13, 16, 0.52)) nổi trên cùng lớp nền đó — vừa giữ trọn thông tin và độ tương phản chữ, vừa gắn kết với Carousel thành 1 khối thống nhất."

> (An switched the session's model to Claude Opus 5.5 with `/model opus`; two screenshots at phone width: the steps, and the package turntable with "Gói sau" on a second line) khi bấm gói trước gói sau do kích thước ảnh khác nhau nên nút bị dịch chuyển lên dịch chuyển xuống chứ không cố định
> các bước trên điện thoại làm dạng hover tự mở luôn chứ bấm sẽ hơi bất tiện
> giao diện điện thoại nút bấm bị lệch, giao diện điện thoại có thể sửa thành > chứ không cần chữ chắc sẽ gọn hơn

> (a pasted request: align the frosted glass, the orange dot and the title of the two "Dịch vụ thêm" cards from 640 px with `grid-template-rows: 160px auto` and `subgrid` "theo cách của Maven Clinic", the main text at the top of the glass, the size list and the secondary line below, one column without subgrid below 640 px)

> (An switched the session's model to Claude Sonnet 5.5 with `/model sonnet`; a pasted request: redesign "Khách đã chụp nói gì" as a horizontal card slider over a section-wide photo, 3/2/1 cards per view at 1024/768/below, the first card in view solid and light with `aria-current`, the others frosted glass, a progress line and square previous/next buttons, stars as "5 trên 5 sao", `<figure>`/`<blockquote>`/`<figcaption>`, reduced motion, checked at 1280, 768 and 375 px)

> (screenshots: the two extras cards at phone width, a green opening-quote icon, and two Pexels photos) thẻ trên điện bị lệch
> có thể thêm icon này ở góc trên bên trái của đánh giá
> các đánh giá chưa thể lướt ngang được
> mình muốn lấy thêm vài ảnh trong trường khác để làm các hình nền
> đổi nền 3D tĩnh thành ảnh dưới đây
> Photo by 🇻🇳🇻🇳Nguyễn Tiến Thịnh 🇻🇳🇻🇳 from Pexels: https://www.pexels.com/photo/university-building-with-vietnamese-flags-displayed-31958052/
> feedback dùng ảnh dưới đây
> Photo by Green odette from Pexels: https://www.pexels.com/photo/group-of-students-in-graduation-robes-at-school-gate-32001519/

> (An switched the session's model to Claude Opus 5.5 with `/model opus`; a third Pexels photo: students in a classroom making heart shapes) Photo by Green odette from Pexels: https://www.pexels.com/photo/group-of-students-in-classroom-making-heart-shapes-32059378/
> hình trên được không, sao lại không được có mặt người
> sửa thêm (a pasted request: hide `.review-controls` when nothing slides; optionally move 1024 px to 1280 px as in `CLAUDE.md`; `aria-current` only when something slides)

> chọn cách 1, làm mờ ảnh nền phần đánh giá

> đồng ý, push và mở PR, soạn tin nhắn cho Khánh

> check pr #13 cho mình

> đăng review lên PR #13, push và soạn tin nhắn cho Khánh

> đã merge PR #13, pull về rồi push

> đăng review lên PR #13 và soạn tin nhắn cho Khánh

> review PR #15

> đăng review lên PR #15 và check PR #13

> đã merge PR #13, pull về rồi push

### 2.48 G1 home page polish: hero buttons, package details, reviews, three widths (2026-11-30)

Tool: Claude Code (Claude Sonnet 4.6), then Claude Code (Claude Sonnet 5.5). On branch `ui/g1-polish`.

> Rà soát và hoàn thiện giao diện + responsive (`360`, `768`, `1280 px`) cho G1 (`/`) theo `PA3-rubric-react-front-end.md`, `FRONTEND.md` và `CLAUDE.md`.
>
> * Phạm vi file được phép sửa: Chỉ sửa `client/src/pages/Home.jsx`, `client/src/components/PackageCarousel.jsx`, `client/src/components/PackageList.jsx`, `client/src/components/ReviewSlider.jsx`, `client/src/components/StoryStage.jsx`, `client/src/components/StoryHero.jsx` và `client/src/styles/home.css`.
> * Tuyệt đối không sửa: `docs/api/`, `mock/`, `client/dist/`, `base.css`, `ui.css`, `tokens.css`, `CustomerLayout.jsx`, `Icon.jsx`, `AI-LOG.md`, `brief.md`.
> * Các điểm cần cập nhật:
>    1. Hero CTA (Cách A): Trong `StoryStage.jsx`, đưa `<div className="story-actions">` vào trong `.cap-open` ngay dưới `<p>Cuộn xuống để bước vào lớp.</p>` (bỏ `.stage-links` ghim góc trên phải); trong `StoryHero.jsx` lúc `bare={true}` cũng đặt `{actions}` vào trong `.hero-text`; trong `home.css` bỏ rule ghim góc trên phải của `.stage-links` và giữ độ tương phản rõ cho nút trên nền 3D.
>    2. Carousel gói chụp (`PackageCarousel.jsx` + `home.css`): Render sẵn đủ các `.pkg-detail` cho mọi dịch vụ với `hidden={i !== front}` để toàn bộ dữ liệu gói có mặt trong DOM ngay khi tải trang; thêm `.pkg-detail[hidden] { display: none; }` trong `home.css` để không bị `display: grid` ghi đè.
>    3. Đánh giá (`ReviewSlider.jsx`): Khi `last === 0` (tất cả thẻ đều đang hiển thị, không cần trượt), ẩn `.review-controls` và chỉ gắn `aria-current="true"` khi `last > 0 && active`.
>    4. Kiểm tra lại toàn bộ trang `/` ở `360 / 768 / 1280 px` không tràn ngang, tap target `>= 44 px`, không nhảy cấp heading, giữ đủ 4 mock mode.
> * Kết thúc: Chạy `git diff -- docs/api mock` (phải rỗng), `npm run format:check`, `npm run lint`, rồi `git commit` độc lập trên nhánh `ui/g1-polish`.
>
> xem trước các thông tin, chưa cần sửa gì

> (An switched the session's model to Claude Sonnet 5.5 with `/model claude-sonnet-5-5`) Giữ nguyên visibility: hidden (shared-cell height) ở dòng 1007–1011, không đổi sang display: none.
> và cần ghi AI-LOG và brief và commit đầy đủ cho phiên này và cả phiên trước

### 2.49 G1 first screen without 3D: a graduation photo instead of the empty classroom (2026-11-30)

Tool: Claude Code (Claude Sonnet 5.5). On branch `ui/g1-polish`.

> (a Pexels photo of young graduates holding red diploma covers with the state emblem, pasted) Thay ảnh nền mặc định trong `client/src/components/StoryHero.jsx` sang ảnh lễ tốt nghiệp mới đã lưu cục bộ tại `client/public/photos/tot-nghiep-hero-800.webp` và `client/public/photos/tot-nghiep-hero-1600.webp` (không xóa `lop-hoc-*.webp`; không sửa `docs/api/` hay `mock/`, không `!important` hay inline style):
>
> 1. Cập nhật `client/src/components/StoryHero.jsx`:
>    * Thay `src` và `srcSet` của `.hero-photo` sang `/photos/tot-nghiep-hero-800.webp 800w, /photos/tot-nghiep-hero-1600.webp 1600w` với đúng `width` và `height` thực tế của ảnh mới để không bị giật layout.
>    * Vì ảnh chỉ dùng để minh họa không khí buổi chụp, đặt `alt=""` và `aria-hidden="true"` (không gắn tên nhân vật).
> 2. Cập nhật `client/src/styles/home.css` (đảm bảo chữ nổi rõ trên nền ảnh):
>    * Vì ảnh mới có nhiều mảng đỏ và trắng sáng, áp dụng `filter: blur(3px)` nhẹ cho `.hero-photo` (kèm `transform: scale(1.04)` để không bị hở viền khi blur) và phủ lớp tối `linear-gradient(180deg, rgba(12, 16, 15, 0.58) 0%, rgba(12, 16, 15, 0.82) 100%)` lên trên ảnh để tiêu đề trắng (`var(--ink)`), chữ nhấn (`var(--accent)`) và 2 nút CTA luôn đạt độ tương phản cao ở cả `360 px` lẫn desktop fallback.
> 3. Cập nhật nguồn ảnh trong `PROTOTYPE.md` và `docs/IMAGE_SOURCES.md`:
>    * Ghi đầy đủ dòng mới cho `tot-nghiep-hero-800.webp`, `tot-nghiep-hero-1600.webp`:
>       * Tác giả: `Nguyễn Tiến Thịnh`
>       * Nguồn: `https://www.pexels.com/photo/asian-students-celebrating-graduation-ceremony-36993791/`
>       * Giấy phép: `Pexels License`
>       * Ghi rõ ảnh chỉ dùng minh họa nền Hero, không phải ảnh khách hàng thật của GradStudio.
> 4. Kiểm tra: Chạy `git diff -- docs/api mock`, `npm run format:check`, `npm run lint`, `npm run build` và kiểm tra trực tiếp ở `360 / 768 / 1280 px` không tràn ngang, W3C 0 lỗi.

> (a second Pexels photo: graduates in gowns throwing their caps, pasted) Thay ảnh nền mặc định trong `client/src/components/StoryHero.jsx` sang ảnh lễ tốt nghiệp đã làm mờ sẵn trong file tại `client/public/photos/tot-nghiep-hero-800.webp` và `client/public/photos/tot-nghiep-hero-1600.webp` (nếu chưa thấy 2 file này trong `client/public/photos/` thì dừng lại và báo cho mình; không cài thêm công cụ/package mới theo NEVER 10, không xóa `lop-hoc-*.webp`, không sửa `docs/api/` hay `mock/`, không `!important` hay inline style):
>
> 1. Cập nhật `client/src/components/StoryHero.jsx`:
>    * Đổi `src` và `srcSet` của `.hero-photo` sang `/photos/tot-nghiep-hero-800.webp 800w, /photos/tot-nghiep-hero-1600.webp 1600w` với đúng `width` và `height` thực tế của ảnh mới.
>    * Ảnh chỉ dùng minh họa nền Hero, đặt `alt=""` và `aria-hidden="true"` (không gắn tên nhân vật).
> 2. Cập nhật `client/src/styles/home.css`:
>    * Giữ `object-fit: cover; object-position: center 30%;` cho `.hero-photo` để phần mũ tung phía trên không bị cắt ở `360`, `768` và `1280 px`.
>    * Phủ lớp gradient tối đủ đậm (`linear-gradient(180deg, rgba(12, 16, 15, 0.56) 0%, rgba(12, 16, 15, 0.84) 100%)`) lên trên ảnh để tiêu đề `var(--ink)`, chữ nhấn `var(--accent)` và 2 nút CTA luôn đạt độ tương phản cao trên cả điện thoại lẫn desktop fallback.
> 3. Cập nhật nguồn ảnh trong `PROTOTYPE.md` và `docs/IMAGE_SOURCES.md`:
>    * Thêm dòng mới cho `tot-nghiep-hero-800.webp`, `tot-nghiep-hero-1600.webp`:
>       * Tác giả: `Hồng Quang Official`
>       * Nguồn: `https://www.pexels.com/photo/graduation-ceremony-in-hanoi-with-students-celebrating-35869274/`
>       * Giấy phép: `Pexels License`
>       * Thay đổi của nhóm: Đã làm mờ khuôn mặt trong file gốc, cắt/resize, xuất `.webp`; chỉ dùng minh họa nền Hero, không phải ảnh khách hàng thật.
> 4. Kiểm tra & commit: Chạy `git diff -- docs/api mock`, `npm run format:check`, `npm run lint`, `npm run build` và kiểm tra trực tiếp trên `360 / 768 / 1280 px` không tràn ngang, W3C 0 lỗi, rồi commit trên nhánh `ui/g1-polish`.

> Đã đặt, làm tiếp

> Bạn xuất trong trình duyệt

> Cập nhật phần Hero trên màn hình nhỏ (`< 768 px`) trong `client/src/styles/home.css` để tiêu đề, mô tả và 2 nút CTA nằm đè lên ảnh nền giống ở `768 px` và `1280 px` (chỉ sửa `client/src/styles/home.css`, không sửa `docs/api/` hay `mock/`, không `!important` hay inline style):
>
> 1. Đưa các rule bố cục đè chữ lên ảnh của `.hero`, `.hero-photo`, `.hero:not(.hero-bare)::before` và `.hero-text` ra làm mặc định cho mọi kích thước (kể cả `360 px`):
>    * `.hero`: `position: relative; min-height: 82svh; align-content: center; justify-items: center;` (từ `768 px` giữ `min-height: 100svh;`).
>    * `.hero-photo`: `position: absolute; inset: 0; width: 100%; height: 100%; aspect-ratio: auto; object-fit: cover; object-position: center 30%;`.
>    * `.hero:not(.hero-bare)::before`: giữ lớp phủ gradient tối `linear-gradient(180deg, rgba(12, 16, 15, 0.56) 0%, rgba(12, 16, 15, 0.84) 100%)` với `z-index: 1; pointer-events: none;`.
>    * `.hero-text`: `position: relative; z-index: 2; justify-items: center; text-align: center; padding: var(--space-32) var(--space-16);`.
>    * Trên `< 768 px`, `.hero .story-actions`: căn giữa (`justify-content: center; width: 100%;`), mỗi nút giữ `min-height: 48px` (hoặc xếp 2 nút full-width `max-width: 20rem` nếu cần gọn trên `360 px`), giữ `.btn-secondary` nền tối `var(--scrim)` để rõ chữ trên nền ảnh.
> 2. Kiểm tra lại trên `360 / 768 / 1280 px` (cả `normal` lẫn `error` mode), chạy `git diff -- docs/api mock`, `npm run format:check`, `npm run lint`, rồi commit trên nhánh `ui/g1-polish`.

### 2.50 Merging `ui/g2-polish` into `main` (2026-11-30)

> Đang có merge conflict trong AI-LOG.md khi git merge ui/g2-polish vào main. Hãy xử lý giúp mình

### 2.51 G2 sign-in polish: the prompts of `ui/g2-polish` (2026-11-30)

These prompts were given on `ui/g2-polish` before 2.48–2.50 were merged, but that branch did not record them; they are added here after the merge, in the order they were given.

> Rà soát và hoàn thiện giao diện + responsive (`360`, `768`, `1280 px`) cho G2 (`/dang-nhap`) theo `PA3-rubric-react-front-end.md`, `FRONTEND.md` và `CLAUDE.md`.
>
> * Phạm vi file được phép sửa: Chỉ sửa `client/src/pages/SignIn.jsx`, `client/src/styles/sign-in.css` và `client/src/components/Icon.jsx`.
> * Tuyệt đối không sửa: `docs/api/`, `mock/`, `client/dist/`, `base.css`, `ui.css`, `tokens.css`, `CustomerLayout.jsx`, `AI-LOG.md`, `brief.md`.
> * Các điểm cần cập nhật:
>    1. Card & nội dung `/dang-nhap`: Bọc form trong card nổi (`background: var(--surface)`, `border: 1px solid var(--line)`, `border-radius: var(--radius-md)`, `box-shadow: var(--shadow-panel)`). Luôn hiển thị 1 dòng mô tả ngắn dưới `<h1> Đăng nhập` (khi có `from` giữ dòng cũ, khi vào trực tiếp hiện dòng mô tả ngắn về tài khoản GradStudio). Cuối card thêm 1 link thật dẫn về `/` ("Muốn xem bảng giá và gói chụp trước? Về trang chủ"). Không thêm link `#`, đăng ký, quên mật khẩu hay nút demo.
>    2. Icon con mắt ẩn/hiện mật khẩu: Thêm `eye` và `eye-off` (SVG nội tuyến, `aria-hidden="true"`) vào `Icon.jsx`. Trong `SignIn.jsx`, bọc riêng `<input>` mật khẩu và `<button type="button" className="password-eye">` trong `.password-wrap` (không bọc `.field-error` vào trong để nút không lệch tâm khi báo lỗi); giữ đúng 1 ô email, 1 ô password, 1 nút submit trong form.
>    3. Accessibility & Tooltip: Không dùng `aria-pressed` và không dùng thuộc tính `title`; đổi `aria-label` và `data-tooltip` qua lại giữa `"Hiện mật khẩu"` (`eye`) và `"Ẩn mật khẩu"` (`eye-off`), hiện tooltip CSS phía trên nút (`right: 0`) khi hover trong `@media (hover: hover)` hoặc `:focus-visible`. Kích thước nút `44×44 px`, input có `padding-right: 52px`.
>    4. Responsive: `360 px` card `width: 100%`, `padding: var(--space-24) var(--space-16)`; `768 px` và `1280 px` căn giữa `max-width: 28rem; padding: var(--space-32)`, không cuộn ngang.
> * Kết thúc: Chạy `git diff -- docs/api mock` (phải rỗng), `npm run format:check`, `npm run lint`, rồi `git commit` độc lập trên nhánh `ui/g2-polish`.
>
> xem trước các thông tin, chưa cần sửa gì

> dùng <span className="password-wrap"> thay cho <div> bên trong <p className="field">
> ghi lại AI_LOG đầy đủ cho mình ở cả phiên trước và phiên này, ghi theo đúng cấu trúc
> đợi mình xem xét các phương án

> làm đi,
>
> 2 lưu ý kỹ thuật nhỏ để tránh sót khi viết tay ô mật khẩu thay cho `TextField`:
>
> 1. Giữ đúng `name="password"` và `autoComplete="current-password"` trên `<input>` mật khẩu (vì `useForm.js` dùng `form.querySelector('[name="..."]')` để tự động focus khi có lỗi validation hoặc lỗi `400`).
> 2. Tooltip `::after`: Nhớ đặt `pointer-events: none;` trên `::after` của nút con mắt để tooltip không chặn chuột, và kiểm tra `:focus-visible` trên nút không bị cắt viền focus.

> xóa file ảnh đó
> dưới đây là prompt với G2

### 2.52 Push of `main`; second look at PR #15 (2026-11-30)

> push lên đi

> xem PR #15 của Khánh đã push chưa

> kiểm tra chạy thật rồi soạn lại review

> đăng review lên PR #15
> cần review cải thiện điểm nhỏ đó luôn

### 2.53 G5 Admin clash check and proposal form audit and fixes (2026-11-30)

Tool: Antigravity (Gemini).

These prompts were moved from 2.48 to 2.53 after merging `origin/main` (which uses 2.48–2.52).

> Chuyển sang rà soát G5

> Trong yêu cầu nghiệp vụ G5 (The clash check: ... Propose a time in the chat.). Kiểm tra thử xem nếu AI chấm thì còn vướng chỗ nào không. Đang có câu hỏi là: 'Prose a time in chat' tức là gửi đề xuất lịch cho khách chốt; hiện tại web đang làm kiểu button để gửi đi tức là sau khi ấn mới có text vào khung chat thì AI có chấm được không hay là phải để đoạn hội thoại đó vào chat trước đó luôn

> Giải thích chi tiết của luồng G5, chưa hiểu luồng G5 đi như thế nào

> Tôi test có 1 trường hợp là khi chỉnh mà xuất hiện 2 lỗi thì sẽ output ra 1 thông báo kèm 2 lỗi như thế này. Nếu bây giờ chỉnh kiểu như là lỗi ở chỗ nào thì output ra lỗi ở ngay dưới chỗ đó thì có bị ảnh hưởng đến flow hay nghiệp vụ gì không vì ví dụ như vậy thì sẽ xuất ra 2 thông báo

> Có 1 cái cần thảo luận về flow là hiện tại khi trùng lịch thì sẽ bấm vào đề xuất chọn giờ để đổi lại giờ, có cần ghi luồng là chọn 1 giờ bất kì không trùng có được không hay đã có rồi (luồng ở đây là để AI của thầy check)

> Tạo nhánh mới và fix các chỗ đề xuất cần sửa, vẫn phải tuân thủ AI-LOG.md, brief.md

> Đã có feedback từ lead, pull về và fix theo chỉ dấn đó, vấn tuân thủ AI-LOG.md + brief.md và các file .md khác

> Quay lại pr #15 để lấy feedback và sữa theo chỉ dẫn. Sau đó push + comment những gì đã thực hiện lên

### 2.54 PR #17 merged; `main` pulled; the log branch deleted (2026-11-30)

2.53 is left for Khánh's G5 prompts on PR #15 (the note in PR #17).

> đã merge PR #17, pull về main

> xóa nhánh log/pr15-review-2
> nhớ ghi log và brief cho mình

> push và mở PR vào main

> bạn kiểm tra pr#15 cho mình trước đã

> đã merge PR #15, merge main vào PR #18 rồi push

> làm cách 1, mở PR vào main, có cần thành viên khác approve trước khi merge thì nhớ báo mình

> khánh cần approve cái nào theo thứ tự nào, mình vẫn là người merge hết được không

> sửa lại 17 để approve lại được không

> đã có comment PR#17

> PR #19 cho khánh review rồi merge luôn đúng không

> đã merge PR #19, merge main vào PR #18 rồi push

### 2.55 Header, menu, footer and the G1/G2 work on `feature/an-handin-2` (2026-11-30)

These prompts were given on An's branch `feature/an-handin-2` after 2.47 and were first added at the end of 2.47 there. When `main` (2.48–2.52) was merged into that branch they would have read as part of 2.52, so they now sit under their own heading, in the order they were given. This section was first numbered 2.53; `main` took 2.53 (G5, PR #15) and 2.54 (PR #18) before this branch was merged, so it was renamed 2.55 on 2026-11-30, heading only, and AI-LOG entries of this branch that cite `brief.md` 2.53 mean 2.55.

> đã merge PR #14, pull về rồi push

> giờ mình merge pr#15 luôn được không, các lỗi kia sẽ làm ở pr khác được không

> vậy để Khánh làm đủ theo review

> đồng ý, làm việc 4 luôn

> đồng ý, push nhánh luôn

> Chỉnh lại phần <footer> trong client/src/layouts/CustomerLayout.jsx và client/src/styles/base.css theo phong cách editorial tối giản nhiều cột giống Maven Clinic, nhưng toàn bộ nội dung, cấu trúc và style tự viết cho GradStudio (không copy code hay chữ từ trang tham khảo, không sửa docs/api/ hay mock/):
>
> Bố cục (dùng CSS tokens trong tokens.css, không inline style, không !important):
> Nền var(--surface) (hoặc tối hơn var(--ground)), viền trên 1px solid var(--line), căn giữa theo max-width: var(--content-max) đồng bộ với .page-main.
> Phần trên (lưới cột): Trên 360 px xếp 1 cột; 768 px chia 2 cột; 1280 px chia 4 cột:
> Cột 1 (Thương hiệu): Tên GradStudio (font var(--font-display)) và 1 câu mô tả ngắn về dịch vụ chụp kỷ yếu lớp, tốt nghiệp, chân dung CV.
> Cột 2 (Dịch vụ): Các link dẫn tới /#goi-chup, /#dich-vu-them, /#danh-gia, /#chat.
> Cột 3 (Tài khoản): Các link router tới /tu-van, /lich-chup, /dang-nhap.
> Cột 4 (Liên hệ & Đặt lịch): Thông tin chữ thuần ngắn gọn (ví dụ: tư vấn & chốt lịch trực tiếp trên web, giữ lịch sau khi cọc 30% thành công).
> Phần dưới (bottom bar): Ngăn cách bằng 1px solid var(--line), giữ dòng "GradStudio. Bản mẫu cho môn CSC13008, dữ liệu minh họa." bằng chữ 14px (var(--ink-muted)).
> Ràng buộc PA#3 & Semantic bắt buộc:
> Tuyệt đối không thêm link chết (#) hay trang không tồn tại (như Terms, Privacy, Blog, Careers) và không thêm form đăng ký newsletter vì contract không có endpoint.
> Dùng <nav aria-label="Điều hướng chân trang"> cho phần link; tiêu đề các cột dùng <p> in đậm hoặc <h2> (tuyệt đối không dùng <h3> để tránh nhảy cấp heading ở các trang chỉ có <h1> như /dang-nhap).
> Mọi link <a> trong footer phải có min-height: 44px (inline-flex, align-items: center) để đạt chuẩn tap target ở 360 px, không gây cuộn ngang ở 360 / 768 / 1280 px.
> Kiểm tra bằng npm run format:check, npm run lint, npm run build và test W3C không có lỗi HTML.

> footer ở trang đăng nhập bị chiếm 1/2 trang

> Chỉnh lại phần header và menu điều hướng (.page-header, .page-nav) trong client/src/styles/base.css (chỉ sửa CSS trong client/src/, không sửa docs/api/ hay mock/, dùng token từ tokens.css, không dùng !important hay inline style):
>
> Cố định vị trí menu để không nhảy trái/phải giữa các trang:
> Ở 360 px và 768 px, giữ display: flex; flex-wrap: wrap; justify-content: space-between; để không bị tràn ngang khi tên tài khoản dài.
> Từ @media (min-width: 1280px), chuyển .page-header sang display: grid; grid-template-columns: 1fr auto 1fr; với .page-brand căn trái (justify-self: start), .page-nav căn chính giữa (justify-self: center), .account-bar căn phải (justify-self: end) để menu luôn đứng cố định giữa màn hình dù đã đăng nhập hay chưa.
> Đổi trạng thái chọn của .page-nav sang kiểu Soft Pill (Phương án A):
> Bỏ gạch chân mặc định (text-decoration: none) trên .page-nav a; giữ min-height: var(--control-height-sm) (44 px), padding-inline: var(--space-12), border: 1px solid transparent, border-radius: var(--radius-pill), chữ mặc định var(--ink-muted).
> Hover (chỉ trong @media (hover: hover) cho link chưa active): chữ var(--ink), nền color-mix(in srgb, var(--ink) 6%, transparent).
> Link đang chọn (.page-nav a[aria-current='page']): chữ var(--accent), nền var(--accent-soft), viền color-mix(in srgb, var(--accent) 35%, transparent), font-weight: 600.
> Hỗ trợ @media (prefers-reduced-motion: reduce) tắt transition.
> Kiểm tra sau khi sửa: Chạy npm run format:check, npm run lint, npm run build và kiểm tra không tràn ngang ở 360 / 768 / 1280 px.

> Chỉnh lại header và menu điều hướng trong client/src/layouts/CustomerLayout.jsx và client/src/styles/base.css theo hướng nút Menu đổ xuống kiểu Maven Clinic ở màn hình nhỏ/trung bình và menu ngang cố định giữa ở màn hình lớn (chỉ sửa trong client/src/, không sửa docs/api/ hay mock/, dùng token từ tokens.css, không dùng !important hay inline style):
>
> Ở < 1280 px (bao gồm cả 360 px và 768 px — khớp breakpoint trong CLAUDE.md):
> Thanh header trên cùng chỉ hiển thị GradStudio bên trái, cụm <AccountBar /> và 1 nút <button type="button" className="nav-toggle"> (Menu, min-height: 44px, aria-expanded={open}, aria-controls="customer-nav") ở bên phải.
> Ở 360 px (hoặc < 768 px), nếu .account-who làm hàng trên bị chật khi đã đăng nhập, ẩn phần vai trò (hoặc cho phép tên rút gọn sạch sẽ) để GradStudio, tài khoản và nút Menu không gây tràn ngang.
> Khi mở menu (open === true), <nav id="customer-nav" className="page-nav" aria-label="Trang khách"> đổ xuống ngay dưới header thành danh sách dọc (width: 100%), mỗi link (Trang chủ, Hội thoại, Lịch chụp của tôi — giữ nguyên tên) có min-height: 44px, áp dụng kiểu Soft Pill (Phương án A).
> Tự động đóng menu khi chuyển route (useLocation().pathname thay đổi), khi bấm vào link, hoặc khi nhấn phím Escape (trả focus về nút Menu).
> Ở >= 1280 px (@media (min-width: 1280px)):
> Ẩn nút .nav-toggle, luôn hiển thị <nav id="customer-nav"> nằm ngang.
> Dùng display: grid; grid-template-columns: 1fr auto 1fr; cho .page-header (.page-brand trái, .page-nav chính giữa, .account-bar phải) để menu không bị nhảy trái/phải khi tên tài khoản dài/ngắn khác nhau.
> Kiểu chọn Soft Pill (Phương án A) cho .page-nav a:
> text-decoration: none, border: 1px solid transparent, border-radius: var(--radius-pill), padding-inline: var(--space-12), color: var(--ink-muted).
> Hover (trong @media (hover: hover) cho link chưa active): chữ var(--ink), nền color-mix(in srgb, var(--ink) 6%, transparent).
> Link đang chọn (aria-current="page"): chữ var(--accent), nền var(--accent-soft), viền color-mix(in srgb, var(--accent) 35%, transparent), font-weight: 600.
> Hỗ trợ @media (prefers-reduced-motion: reduce) tắt transition.
> Kiểm tra sau khi sửa:
> Chạy npm run format:check, npm run lint, npm run build.
> Kiểm tra thực tế ở 360 px, 768 px, 1280 px (cả lúc chưa đăng nhập và lúc đã đăng nhập linh@gradstudio.test): không tràn ngang, tap target >= 44 px, không lỗi W3C HTML.

> bấm hội thoại thì hiện màn hình đăng nhập nhưng không có thông báo gì và không có viên thuốc, có nên thêm thông báo cần phải đăng nhập trước không, xem lại yêu cầu, chưa sửa ở phiên này để xác định lỗi

> đề xuất tiêu đề khác, đăng nhập để ...
> Cập nhật header cho /dang-nhap và bố cục trang đăng nhập trong client/src/layouts/CustomerLayout.jsx, client/src/pages/SignIn.jsx, client/src/styles/sign-in.css và client/src/styles/base.css (chỉ sửa client/src/, không đụng docs/api/ hay mock/, dùng token từ tokens.css, không !important hay inline style):
>
> Header tối giản trên /dang-nhap (tất cả kích thước 360, 768, 1280 px):
> Khi pathname === '/dang-nhap', ẩn .page-nav, ẩn .nav-toggle và AccountBar; chỉ giữ GradStudio (<Link to="/">) bên trái và 1 link ‹ Trang chủ (<Link to="/">, min-height: 44px) bên phải, luôn nằm gọn 1 hàng.
> Bố cục card & nội dung trên /dang-nhap:
> Bọc form trong card nổi (background: var(--surface), border: 1px solid var(--line), border-radius: var(--radius-md), box-shadow: var(--shadow-panel)).
> Luôn hiện 1 dòng mô tả ngắn dưới <h1> Đăng nhập (khi bị redirect giữ dòng "Đăng nhập để mở trang bạn vừa chọn.", khi vào trực tiếp hiện "Đăng nhập tài khoản GradStudio để xem lịch chụp, hội thoại hoặc công việc.").
> Thêm nút <button type="button"> (Hiện / Ẩn, aria-pressed, min-height: 48px) bên cạnh ô mật khẩu (dùng flex với min-width: 0 trên input để không tràn ngang ở 360 px; giữ nguyên duy nhất 1 ô email, 1 ô password và 1 nút submit trong form).
> Cuối card thêm 1 link thật về trang chủ: "Muốn xem bảng giá và gói chụp trước? Về trang chủ". Không thêm link #, không thêm nút đăng ký/quên mật khẩu/tài khoản demo.
> Responsive theo 3 mốc:
> 360 px: card width: 100%, padding: var(--space-24) var(--space-16), khối phụ (nếu có) nằm dưới card.
> 768 px: 1 cột căn giữa (max-width: 28rem; margin-inline: auto; padding: var(--space-32)).
> 1280 px: giữ card trung tâm max-width: 28rem (hoặc chia 2 cột max-width: 56rem với card Đăng nhập đặt trước trong DOM để giữ đúng thứ tự <h1> và Tab).
> Kiểm tra: Chạy npm run format:check, npm run lint, npm run build, và kiểm tra /dang-nhap ở 360 / 768 / 1280 px không cuộn ngang, tap target >= 44 px, W3C 0 lỗi.

> chọn c,
>
> Cập nhật nút ẩn/hiện mật khẩu trên /dang-nhap dùng icon con mắt kiểu Maven Clinic và hỗ trợ hover xem nhãn ở client/src/components/Icon.jsx, client/src/pages/SignIn.jsx, client/src/styles/sign-in.css (hoặc TextField.jsx nếu truyền suffix; không thêm thư viện ngoài, không sửa docs/api/ hay mock/, không !important hay inline style):
>
> Thêm 2 SVG nội tuyến vào PATHS trong client/src/components/Icon.jsx:
> eye: icon con mắt mở (viewBox="0 0 24 24", nét stroke 2.2 đồng bộ với các icon có sẵn).
> eye-off: icon con mắt có gạch chéo.
> Giữ aria-hidden="true" focusable="false" trên <svg>.
> Đặt nút con mắt bên trong ô mật khẩu (đạt chuẩn 360 / 768 / 1280 px):
> Bọc riêng thẻ <input> mật khẩu và <button type="button" className="password-eye"> trong <span className="password-wrap"> (position: relative; display: block;), không bọc <span className="field-error"> vào trong .password-wrap để nút không bị lệch khi hiện lỗi validation.
> Trên <input>, đặt padding-right: 52px để chữ mật khẩu không đè lên icon; vẫn giữ đúng 1 ô email, 1 ô password và 1 nút submit trong <form className="sign-in-form">.
> Nút .password-eye đặt position: absolute; right: 4px; top: 50%; transform: translateY(-50%);, kích thước width: 44px; height: 44px; (đạt tap target >= 44 px trên 360 px), màu chữ var(--ink-muted), hover sang var(--ink).
> Trạng thái, Accessibility & Hover tooltip:
> Dùng type={show ? 'text' : 'password'}.
> Không dùng aria-pressed khi đổi nhãn:
> Lúc show === false: hiện <Icon name="eye" />, aria-label="Hiện mật khẩu", title="Hiện mật khẩu" (và data-tooltip="Hiện mật khẩu").
> Lúc show === true: hiện <Icon name="eye-off" />, aria-label="Ẩn mật khẩu", title="Ẩn mật khẩu" (và data-tooltip="Ẩn mật khẩu").
> Thêm tooltip CSS gọn phía trên nút (hiện khi :hover trong @media (hover: hover) hoặc :focus-visible, nền var(--surface-raised), viền 1px solid var(--line-strong), chữ 12px–14px var(--ink), pointer-events: none, white-space: nowrap, căn phải right: 0 để không bao giờ tràn mép phải ở 360 px).
> Hỗ trợ @media (prefers-reduced-motion: reduce) tắt transition.
> Kiểm tra: Chạy npm run format:check, npm run lint, npm run build và kiểm tra trực tiếp ở 360 px, 768 px, 1280 px (cả lúc bình thường và lúc hiện lỗi 400/validation trên ô mật khẩu).

> icon cần trích nguồn đầy đủ không

> chỉ giữ aria-label + data-tooltip, bỏ thuộc tính title trên <button>.

> Chỉnh lại vị trí 2 nút CTA của Hero (Xem gói chụp, Chat với studio) theo Cách A (kiểu Maven) và tăng độ thoáng cho thanh header trong client/src/components/StoryStage.jsx, client/src/components/StoryHero.jsx, client/src/styles/home.css và client/src/styles/base.css (chỉ sửa client/src/, không sửa docs/api/ hay mock/, dùng token từ tokens.css, không !important hay inline style):
>
> Trong client/src/components/StoryStage.jsx:
> Di chuyển <div className="story-actions"> từ ngoài vào bên trong <div className="cap at-center cap-open">, đặt ngay sau <p>Cuộn xuống để bước vào lớp.</p> (bỏ class stage-links để không còn ghim ở góc trên bên phải).
> Đảm bảo khi .cap-open ẩn đi lúc cuộn trang (visibility: hidden), 2 nút bên trong cũng không che hay nhận nhầm click/focus.
> Trong client/src/components/StoryHero.jsx:
> Khi bare={true} (lúc đang chờ nạp 3D), đặt {actions} vào bên trong .hero-text ngay dưới <p>Cuộn xuống để bước vào lớp.</p> (giống bare={false}) để không bị giật vị trí khi chuyển sang StoryStage.
> Trong client/src/styles/home.css và client/src/styles/base.css:
> Trong home.css: bỏ rule ghim góc trên phải của .stage-links (top: var(--space-16); right: var(--space-24);), căn giữa .cap-open .story-actions (justify-content: center; margin-top: var(--space-8);) và giữ nền tối bán trong suốt cho .cap-open .btn-secondary (.btn-secondary trên nền cảnh 3D vẫn rõ chữ).
> Trong base.css: tăng padding-block của .page-header từ var(--space-8) lên var(--space-12) để thanh menu thoáng hơn với đường viền dưới.
> Kiểm tra: Chạy npm run format:check, npm run lint, npm run build và kiểm tra trực tiếp trang / ở 360 px, 768 px, 1280 px (cả khi đứng đầu trang lẫn khi cuộn xuống cảnh 3D tiếp theo) không tràn ngang, tap target >= 44 px, W3C 0 lỗi.

> nhánh feature/an-handin-2, chưa được merge vào main:
>
> 541f84c / 836b690: Header menu căn giữa từ 1280 px, các link menu đổi thành Soft Pill.
> 69c40f5 / fffbf14: Nút Menu đổ xuống dưới 1280 px.
> 0a4ffde / 0a2b1b9: Footer nhiều cột.
> Kèm một số commit ở G1/G2 (81ecda7..4480751) làm trùng với ui/g1-polish và ui/g2-polish bạn vừa merge vào main.
>
> lên kế hoạch xử lý vấn đề trên

> đưa lại cả hai, làm đi

> Kiểm tra lại phạm vi bỏ qua trong 3 script:
>
> Đảm bảo 3 script chỉ bỏ qua kiểm tra thanh menu (.page-nav) / AccountBar ở /dang-nhap (vì trang này cố tình dùng header tối giản), vẫn giữ các kiểm tra chung trên /dang-nhap như: đủ landmarks (header, main, footer), 1 <h1>, không tràn ngang ở 360 / 768 / 1280 px, <label> cho input, và tap target >= 44 px.
> Chạy lại cả 3 script đó để xác nhận pass 100%.
>
> Ghi thêm 1 entry mới ở cuối AI-LOG.md (không sửa entry cũ):
>
> Nêu rõ đính chính: entry trước ghi origin/main là 1cfae43, đúng là 5be4a13 (commit merge PR #17).
> Nêu rõ lý do sửa 3 script kiểm tra (do /dang-nhap dùng header tối giản) và kết quả chạy lại các script + các gate (format:check, lint, test, build).
>
> Commit các thay đổi đó (3 script + AI-LOG.md), đảm bảo git diff -- docs/api mock trống.
>
> kiểm tra có conflict nào không

> đồng ý, đổi sang 2.55 nhưng sẽ làm sau, cần sửa lại
>
> Cập nhật nút đóng/mở menu trên màn hình nhỏ (< 1280 px) trong client/src/components/Icon.jsx, client/src/layouts/CustomerLayout.jsx và client/src/styles/base.css (chỉ sửa client/src/, không sửa docs/api/ hay mock/, không !important hay inline style):
>
> Trong client/src/components/Icon.jsx:
> Thêm icon menu (3 gạch ngang viewBox="0 0 24 24", stroke 2.2 đồng bộ với các icon có sẵn) vào PATHS.
> Dùng lại icon close (dấu ×) đang có sẵn trong Icon.jsx.
> Trong client/src/layouts/CustomerLayout.jsx:
> Nút .nav-toggle (type="button", aria-expanded={open}, aria-controls="customer-nav", không dùng aria-pressed):
> Khi đóng (!open): hiện <Icon name="menu" />, aria-label="Mở menu".
> Khi mở (open): hiện <Icon name="close" />, aria-label="Đóng menu".
> Khi bấm mở, danh sách <nav id="customer-nav" className="page-nav"> xổ xuống theo chiều dọc ngay dưới hàng header (Trang chủ, Hội thoại, Lịch chụp của tôi), mỗi link rộng 100%, min-height: 44px, giữ nguyên kiểu Soft Pill cho mục đang chọn (aria-current="page").
> Đóng menu khi bấm chọn link, đổi route, hoặc nhấn phím Escape (trả focus về .nav-toggle).
> Trong client/src/styles/base.css:
> Ở < 1280 px: đặt .nav-toggle kích thước 44×44 px (min-width: var(--control-height-sm); min-height: var(--control-height-sm);), căn giữa icon (display: inline-grid; place-items: center;), kích thước icon 22px–24px, đặt ở góc phải ngoài cùng hàng header; .page-nav khi mở chiếm flex-basis: 100%; và xếp dọc các <li> với khoảng cách thoáng (gap: var(--space-4) hoặc --space-8, padding-block: var(--space-12)).
> Từ >= 1280 px: ẩn .nav-toggle, giữ nguyên header Grid 3 cột với menu ngang ở chính giữa.
> Kiểm tra: Chạy git diff -- docs/api mock, npm run format:check, npm run lint, npm run build và kiểm tra thực tế ở 360 / 768 / 1280 px (cả trạng thái đóng/mở menu), W3C 0 lỗi, sau đó ghi AI-LOG.md + brief.md và commit.

> Chỉnh lại style của nút .nav-toggle trong client/src/styles/base.css (chỉ sửa client/src/styles/base.css, không sửa docs/api/ hay mock/, không !important hay inline style):
>
> Bỏ khung viền và nền mặc định của .nav-toggle: border: 0; background: transparent; padding: 0; color: var(--ink); (chỉ hiện icon 3 gạch ngang hoặc dấu ×, không có vòng tròn hay ô vuông bao quanh).
> Vẫn giữ vùng bấm min-width: var(--control-height-sm); min-height: var(--control-height-sm); (44×44 px) để đạt chuẩn tap target trên 360 px, và giữ :focus-visible rõ ràng khi Tab vào bằng bàn phím.
> Hover (trong @media (hover: hover)): chỉ đổi màu icon nhẹ sang var(--accent) (không hiện khung viền bao quanh).
> Chạy npm run format:check, npm run lint, npm run build, ghi AI-LOG.md + brief.md và commit.

> đổi sang 2. phù hợp vì vừa có phần merge mới vào nên cần kiểm để đổi cho đúng rồi push và mở PR

### 2.56 PR #20 merged; `main` pulled (2026-11-30)

> đã merge PR #20, pull về rồi push

> soạn review cho pr16 của Khánh để khánh sửa

> đăng review lên PR #16

### 2.57 PR #21 merged; `main` pulled (2026-11-30)

> push lên và mở PR đi

> đã merge PR #21, pull về rồi push

> Sửa 2 lỗi căn chỉnh trong client/src/styles/sign-in.css (chỉ sửa client/src/styles/sign-in.css, không sửa docs/api/ hay mock/, không !important hay inline style):
>
> Giữ chiều cao card .sign-in gọn theo nội dung (không bị kéo giãn khoảng trống khi có thông báo):
> Thêm align-self: start; align-content: start; (hoặc align-self: center; align-content: start; từ 768 px trở lên) cho .sign-in để khoảng cách giữa <h1>, .sign-in-note, .sign-in-form và .sign-in-home luôn giữ đúng gap: var(--space-16), không bị .page-main kéo giãn ra.
> Căn đúng tâm dọc cho nút con mắt .password-eye:
> Thêm display: block; cho .password-wrap .input (và đặt line-height: 1; cho .password-eye) để loại bỏ khoảng thừa inline-block dưới đáy ô <input>, giúp top: 50% của .password-eye nằm đúng chính giữa ô mật khẩu ở mọi kích thước 360 / 768 / 1280 px.
> Kiểm tra: Chạy npm run format:check, npm run lint, npm run build và kiểm tra lại /dang-nhap (cả khi vào thẳng lẫn khi bị redirect từ trang bảo vệ) ở 360 / 768 / 1280 px, ghi AI-LOG.md + brief.md và commit.

> Chỉnh lại căn chỉnh dọc cho card đăng nhập ở client/src/styles/sign-in.css (và thu gọn footer trên /dang-nhap trong CustomerLayout.jsx / base.css nếu cần; không sửa docs/api/ hay mock/, không !important hay inline style):
>
> Trong client/src/styles/sign-in.css: đổi .sign-in từ align-self: start; sang align-self: center; (giữ nguyên align-content: start;) để card nằm cân đối giữa header và footer ở 360 px, 768 px và 1280 px, không bị dồn khoảng trống xuống dưới đáy.
> Trên /dang-nhap, giữ thẻ <footer> landmark nhưng chỉ hiện dòng bottom bar bản quyền gọn bên dưới, ẩn phần lưới cột link để trang đăng nhập gọn gàng trong một màn hình.
> Chạy npm run format:check, npm run lint, npm run build, kiểm tra ở 360 / 768 / 1280 px, ghi AI-LOG.md + brief.md và commit.

> có nên bỏ GradStudio. Bản mẫu cho môn CSC13008, dữ liệu minh họa. không

> push lên và mở PR đi

### 2.58 iPad Single View Navigation for Admin Workspace (2026-11-30)

Tool: Antigravity (Gemini 4 Hydrogen).

These prompts were moved from 2.48–2.50 to 2.58–2.60 after merging `origin/main` (2.48–2.56; 2.57 reserved for `log/after-pr21`).

> Hãy kiểm tra và sửa lại toàn bộ Responsive của giao diện quản lý studio trên thiết bị iPad, đặc biệt tại kích thước màn hình **768x1024 (iPad Portrait)**. (Chuyển sang Single View Navigation cho 3 trạng thái Hội thoại → Khung chat → Form booking dựa trên state, không render đồng thời layout không cần thiết, tối ưu `100dvh`, cuộn độc lập, không tràn ngang, giữ nguyên dữ liệu/trạng thái khi quay lại, giữ nguyên Desktop và Mobile.)

> Tạo nhánh mới và triển khai. Luôn phải tuân thủ theo các file rule, và phải cập nhật AI-LOG.md + brief.md

### 2.59 Mobile (360x800) Single View Navigation for Admin Workspace (2026-11-30)

Tool: Antigravity (Gemini 4 Hydrogen).

> Tiếp tục layout như vậy áp dụng với mobile (360x800)

### 2.60 Push and request review from An (2026-11-30)

Tool: Antigravity (Gemini 4 Hydrogen).

> Push lên + comment những gì đã làm và request review tới An

### 2.61 Address PR #16 review: merge `main`, focus management, and history-backed booking view (2026-11-30)

Tool: Antigravity (Gemini 4 Hydrogen).

> Quay lại pr #16 để pull comment mới nhất của lead, phân tích kĩ kĩ các yêu cầu trong để fix theo yêu cầu. Trong comment có bảo ghi brief từ 2.57 nhưng mà khi ghi brief thì đánh số từ 2.58

### 2.62 Second look at PR #16 (2026-11-30)

2.57 is taken by `log/after-pr21`, 2.58–2.61 by PR #16.

> giờ mình nhờ Khánh approve và merge PR#20 đúng không

> PR#21 để Khánh approve và merge đúng không

> review PR16

> mình approve rồi merge luôn được không

> có nên sửa lại cho đúng trước không

> đăng review approve rồi mình merge

> đã merge PR #16, merge main vào nhánh log rồi push

### 2.63 PR #22 merged; `main` pulled (2026-11-30)

> đã merge PR #22, pull về rồi push

### 2.64 Audit and fix G6 (Admin booking creation & summary) + error field alignment (2026-11-30)

Tool: Antigravity (Gemini 4 Hydrogen).

> Chuyển sang rà soát G6 (phía Admin) cho tôi

> Phải làm rõ hết tất cả lỗi, tại sao chỗ đó lỗi so vớ rubric, hướng đề xuất fix và AI chấm sẽ có ảnh hưởng nào

> Sửa 7 lỗi trên theo đúng nghiệp vụ đề xuất. Còn 1 lỗi nữa là khi thông báo phải sắp xếp layout lại sao cho không đẩy ô lên như trong hình

### 2.65 Icon-only action buttons + desktop hover tooltips & right-aligned logout header (2026-11-30)

Tool: Antigravity (Gemini 4 Hydrogen).

> 1/ Chuyển tất cả các nút như Đăng xuất, Gửi,( Mở booking, Quay lại hộp thoại bên mobile, ipad) chuyển thành icon hết cho tôi, ở Desktop thì có hover giống nút Mở booking hiêtnj tại
> 2/ Nút đăng xuất ở mobile, ipad chuyển sang lề bên phải cho tôi

### 2.67 Hide duplicate role label on iPad/Desktop workspace header (2026-11-30)

Tool: Antigravity (Gemini 4 Hydrogen).

2.66 is reserved for the PR #24 review.

> Tiếp theo là ở Desktop, ipad đang có 2 Quản lý studio - Thảo bỏ đi cá bên trái đi. Còn ở mobile đang có 1 cái nếu như cần phải để đó (để AI chấm thì giữ lại) không thì bỏ đi

### 2.68 Address PR #24 review: merge `main`, schedule-derived shoot times, and 360 px page header (2026-11-30)

Tool: Antigravity (Gemini 4 Hydrogen).

> Đã có feedback trong #24 hãy pull về đọc kĩ hướng dẫn và fix theo đó

### 2.69 Address PR #24 review #2: restore earlier `AI-LOG.md` lines and keep make-up ending before shoot (2026-11-30)

Tool: Antigravity (Gemini 4 Hydrogen).

> Tiếp tục có feedback mới, fix theo chỉ dẫn

The sections below, up to the first one headed by date and name, come from `ui/tu-van-layout`, merged after PR #24. Their numbers 2.64–2.67 repeat numbers used above by PR #24, and 2.74 skips ahead; they keep their numbers, as old sections are not rewritten. Read them by their titles. From 2026-12-01 new sections are headed by date and name.

### 2.64 Layout of `/tu-van`: two columns, flat extras, form spacing (2026-11-30)

> Cải thiện bố cục trang /tu-van trong client/src/pages/Conversations.jsx và client/src/styles/chat.css (chỉ sửa 2 file này, không sửa docs/api/ hay mock/, dùng token từ tokens.css, không !important hay inline style):
>
> Bố cục 2 cột trên desktop (@media (min-width: 1280px)):
> Bọc 2 section (Hội thoại của bạn và form gửi mới) vào <div className="conv-workspace">.
> Từ 1280 px, chia .conv-workspace thành 2 cột grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: var(--space-32); align-items: start; (cột trái là danh sách hội thoại + #conv-destination, cột phải là card form background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius-md); padding: var(--space-24);). Dưới 1280 px xếp 1 cột dọc bình thường.
> Làm phẳng fieldset.request-extras & sửa khoảng cách form:
> Giữ nguyên <fieldset className="request-extras"> và <legend>, nhưng trong chat.css bỏ khung viền của .request-extras, đổi thành border: 0; border-top: 1px solid var(--line); border-radius: 0; padding: var(--space-16) 0 0; và padding-inline: 0; cho legend.
> Thêm className="extra-option" cho <div key={extra.id}> trong Conversations.jsx với .extra-option { display: grid; gap: var(--space-8); }.
> Dùng form.chat-form { gap: var(--space-16); }; nút submit rộng 100% ở 360 px và justify-self: start; từ 768 px.
> Kiểm tra: Chạy git diff -- docs/api mock, npm run format:check, npm run lint, npm run build, kiểm tra /tu-van ở 360 / 768 / 1280 px (cả lúc mở form đặt lịch + thuê trang phục), ghi AI-LOG.md + brief.md và commit.

### 2.65 G3 look: conversation cards, the thread panel, bubbles, send buttons (2026-11-30)

> Hoàn thiện giao diện G3 (/tu-van và /tu-van/:id) trong client/src/pages/Conversations.jsx, client/src/pages/Conversation.jsx, client/src/components/chat/MessageList.jsx và client/src/styles/chat.css (dùng lại icon có sẵn trong Icon.jsx, dùng token từ tokens.css, không thêm thư viện ngoài, không sửa docs/api/ hay mock/, không !important hay inline style):
>
> Item card danh sách hội thoại (.conv-links a trong Conversations.jsx & chat.css):
> Thẻ bo góc 12px, nền tối dịu var(--surface), viền 1px solid var(--line) tách nhẹ khỏi nền tổng thể var(--ground).
> Giữ kích thước các thẻ đồng đều nhau (display: grid; grid-template-rows: 1fr auto; min-height: 96px; padding: var(--space-16); gap: var(--space-12);): phần trên là nội dung tin nhắn cuối, phần dưới là StatusBadge + <time>.
> Hover (trong @media (hover: hover)): chuyển viền sang var(--accent) và nền var(--surface-raised). Không thêm ảnh avatar người thật hay chấm tròn màu đứng một mình.
> Panel hội thoại chi tiết /tu-van/:id (Conversation.jsx & chat.css):
> Gom phần trạng thái (StatusBadge), luồng tin nhắn (MessageList) và thanh soạn tin nhắn ở đáy vào một panel .conv-thread (background: var(--surface); border: 1px solid var(--line); border-radius: 12px;).
> Ngăn cách phần đầu, phần tin nhắn và phần soạn tin ở đáy bằng đường kẻ ngang 1px solid var(--line).
> Từ 1280 px, giới hạn chiều rộng đọc tối đa dễ chịu (max-width: 56rem;) để tin nhắn 2 phía không bị trôi quá xa nhau. Giữ luồng tin nhắn chảy tự nhiên theo trang (tuyệt đối không tạo hộp cuộn riêng overflow-y: auto để tránh cắt chữ ở 360 px).
> Sắc độ màu sắc & Bong bóng tin nhắn (MessageList.jsx & chat.css):
> Tin nhắn đến (Studio — .msg, căn trái): bo góc 12px, nền tối sẫm nâng rõ hơn nền panel (background: var(--surface-raised); border: 1px solid var(--line-strong);) để phân biệt rõ với nền var(--surface) và var(--ground). Các thẻ RequestCard / ProposalCard bên trong giữ vạch nhấn trái 4px solid var(--accent).
> Tin nhắn gửi đi (Khách — .msg-mine, căn phải): bo góc 12px, giữ nền tối var(--surface) và dùng viền highlight 1.5px solid color-mix(in srgb, var(--accent) 70%, transparent) để tạo điểm nhấn khác biệt rõ ràng.
> Dòng thời gian (.msg-time): Căn gọn bên dưới góc phải của bong bóng; với tin .msg-mine, gắn thêm <Icon name="double-check" /> nhỏ (aria-hidden="true") màu var(--accent) cạnh thời gian.
> Thanh soạn tin nhắn & nút gửi có icon (Conversation.jsx, Conversations.jsx, chat.css):
> Giữ nguyên <TextField> (có <label> hiển thị rõ, validation và lỗi 400 đúng chuẩn useForm), không thêm nút mic, emoji, đính kèm hay chuông giả.
> Gắn <Icon name="send" /> vào nút gửi ở cả Conversation.jsx (Gửi) và Conversations.jsx (Gửi cho studio). Trên 360 px nút gửi rộng 100% (min-height: 48px), từ 768 px đặt justify-self: start; width: auto;.
> Kiểm tra:
> Chạy git diff -- docs/api mock (phải rỗng), npm run format:check, npm run lint, npm test, npm run build.
> Kiểm tra trực tiếp /tu-van và /tu-van/c-anh ở 360 / 768 / 1280 px (cả 4 MOCK_MODE, kiểm tra không tràn ngang, tap target >= 44 px, W3C 0 lỗi), ghi AI-LOG.md + brief.md và commit.

The assistant asked about the `double-check` icon (the API has no read status; the icon already marks the status Hoàn thành). Answer chosen in the question dialog:

> Một dấu tick (Recommended)

### 2.66 G3 master–detail, softer cards, one-row composer (2026-11-30)

> Nâng cấp G3 (/tu-van và /tu-van/:id) trong client/src/pages/Conversations.jsx, client/src/pages/Conversation.jsx, client/src/components/chat/MessageList.jsx và client/src/styles/chat.css sau khi đã có icon send (máy bay giấy) từ PR #24 (chỉ sửa các file trên, không sửa docs/api/, mock/, Icon.jsx, base.css, tokens.css, không !important hay inline style):
>
> Bố cục 2 cột Master–Detail trên desktop (>= 1280 px) cho cả /tu-van và /tu-van/:id:
> Giữ duy nhất <h1> Hội thoại với studio ở đầu trang; đổi tiêu đề cột trái thành <h2> Danh sách hội thoại (bỏ lặp chữ "Hội thoại của bạn").
> Từ 1280 px, cả /tu-van lẫn /tu-van/:id dùng cùng lưới 2 cột (minmax(0, 5fr) minmax(0, 7fr), gap: var(--space-32), align-items: start):
> Cột trái: Danh sách các thẻ hội thoại (bấm vào vẫn dùng <Link to="/tu-van/:id"> đổi URL, thẻ đang mở trên /tu-van/:id có aria-current="page" và viền nổi var(--accent) + nền var(--surface-raised)), kèm 1 link <Link to="/tu-van"> (Bắt đầu hội thoại mới) khi đang xem chi tiết.
> Cột phải: Trên /tu-van/:id hiển thị khung chat của hội thoại đang mở (.conv-thread); trên /tu-van hiển thị card form soạn tin nhắn + yêu cầu đặt lịch (.conv-new).
> Dưới 1280 px (360 px và 768 px): xếp 1 cột bình thường (trên /tu-van/:id chỉ hiện khung chat + link ‹ Tất cả hội thoại để quay lại, không để 2 cột chen chúc; giữ luồng tin nhắn chảy tự nhiên theo trang, không dùng overflow-y: auto).
> Item card bên trái mềm và cân đối hơn:
> Bo góc 16px, padding: var(--space-16) 20px, min-height: 108px, nền var(--surface), viền 1px solid var(--line).
> Bỏ grid-auto-rows: 1fr (để 1 tin nhắn dài không kéo cao toàn bộ thẻ khác); giới hạn dòng xem trước tin nhắn tối đa 2 dòng gọn gàng (overflow-wrap: anywhere).
> Khung chat /tu-van/:id, bong bóng tin nhắn & icon tick:
> Panel .conv-thread: nền var(--surface), viền 1px solid var(--line), bo góc 16px, phân tách đầu khung (StatusBadge), luồng tin nhắn và đáy soạn tin bằng đường kẻ 1px solid var(--line).
> Tin nhắn đến (Studio — .msg, trái): bo góc 12px, nền tối sẫm nâng rõ (var(--surface-raised)), viền 1px solid var(--line-strong).
> Tin nhắn đi (Khách — .msg-mine, phải): bo góc 12px, nền var(--surface), viền highlight 1.5px solid color-mix(in srgb, var(--accent) 75%, transparent); dòng thời gian gắn 1 dấu tick <Icon name="check" /> (aria-hidden="true", nghĩa là đã gửi).
> Thanh nhập tin nhắn 1 hàng ngang & nút gửi icon máy bay giấy đồng bộ PR #24:
> Trong Conversation.jsx, đặt ô nhập tin nhắn (chiều cao gọn min-height: 48px, vẫn giữ <label> hiển thị rõ phía trên) và nút gửi nằm cùng 1 hàng ngang (.chat-composer-row).
> Nút gửi dùng <Icon name="send" /> (máy bay giấy), min-width: 48px; min-height: 48px;, có aria-label={form.busy ? 'Đang gửi tin nhắn' : 'Gửi'} và tooltip hover trên desktop (>= 1280 px) đồng bộ với AdminChatWindow.jsx.
> Trạng thái khi chưa nhập chữ (giữ nguyên validation PA#3): Không khóa disabled nút gửi (bấm khi trống vẫn kích hoạt validation báo "Nhập tin nhắn."), chỉ đổi sắc độ: khi ô trống dùng màu dịu cùng tông hổ phách (background: var(--accent-soft); color: var(--accent); border: 1px solid color-mix(in srgb, var(--accent) 40%, transparent); — không dùng màu xám); khi đã có chữ thì sáng nổi background: var(--accent); color: var(--on-accent);. Áp dụng tương tự cho nút Gửi cho studio ở Conversations.jsx (vẫn giữ chữ + <Icon name="send" />).
> Kiểm tra: Chạy git diff -- docs/api mock, npm run format:check, npm run lint, npm test, npm run build; kiểm tra trực tiếp /tu-van và /tu-van/c-anh ở 360 / 768 / 1280 px (cả 4 MOCK_MODE, kiểm tra bấm Gửi khi ô trống vẫn báo lỗi validation, W3C 0 lỗi), ghi AI-LOG.md + brief.md và commit.
>
> chưa merge được pr#24 nhưng bạn xem trước để làm

### 2.67 G3 as a chat workspace from 1280 px (2026-11-30)

> Nâng cấp /tu-van và /tu-van/:id sang dạng khung chat workspace cố định trên desktop (>= 1280 px) giống /quan-ly trong client/src/layouts/CustomerLayout.jsx, client/src/pages/Conversations.jsx, client/src/pages/Conversation.jsx, client/src/styles/base.css và client/src/styles/chat.css (không sửa docs/api/ hay mock/, không !important hay inline style):
>
> Thêm variant="workspace" cho CustomerLayout.jsx (dùng cho Conversations.jsx và Conversation.jsx):
> Khi variant="workspace": bọc trong .customer-shell và dùng <footer> thu gọn 1 dòng duy nhất (giống .admin-footer ở /quan-ly), không hiện footer 4 cột lớn.
> Từ @media (min-width: 1280px): .customer-shell có height: 100svh; display: flex; flex-direction: column;, <main> chiếm phần còn lại (flex: 1 1 0; min-height: 0;), thanh nhập tin nằm cố định ở đáy khung chat, chỉ vùng danh sách tin nhắn bên trong cuộn khi tin dài.
> Dưới 1280 px (360 px và 768 px): không khóa 100svh, giữ trang cuộn tự nhiên bình thường để không bị cắt nội dung.
> Bỏ lặp tiêu đề trên giao diện:
> Giữ duy nhất <h1> Hội thoại với studio; gắn className="sr-only" cho <h2> Danh sách hội thoại để không lặp 2 dòng tiêu đề lớn sát nhau mà vẫn đúng semantic heading.
> Dạng khung chat thống nhất ở cột phải (cả /tu-van khi chưa chat lẫn /tu-van/:id):
> Cột phải luôn là panel .conv-thread (display: flex; flex-direction: column; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; ở 1280 px chiếm hết chiều cao workspace):
> Đầu khung: Tên Hội thoại với GradStudio + StatusBadge (hoặc dòng đích đến #conv-destination gọn khi ở /tu-van).
> Giữa khung (flex: 1 1 auto): Luồng tin nhắn (MessageList) khi đang xem /tu-van/:id; còn khi ở /tu-van (chưa mở hội thoại nào) hiện khung trống với 1 lời chào ngắn mời khách nhắn tin hoặc gửi yêu cầu đặt lịch — trông như khung chat bình thường thay vì form đứng tách biệt.
> Đáy khung: Thanh nhập tin nhắn 1 hàng ngang (ô nhập + nút gửi icon <Icon name="send" /> máy bay giấy có aria-label + tooltip desktop, chưa nhập thì màu dịu --accent-soft/--accent, có chữ thì --accent/--on-accent, vẫn bấm được để trigger validation). Trên /tu-van, đặt checkbox "Gửi kèm yêu cầu đặt lịch" và các trường đặt lịch (khi tích chọn) gọn ngay phía trên thanh nhập bên trong đáy khung chat.
> Kiểm tra: Chạy git diff -- docs/api mock, npm run format:check, npm run lint, npm test, npm run build, kiểm tra /tu-van (linh và customer2) và /tu-van/c-anh ở 360 / 768 / 1280 px (W3C 0 lỗi, tap target >= 44 px, không tràn ngang), ghi AI-LOG.md + brief.md và commit.

### 2.74 Hand-off prompt for another assistant (2026-11-30)

Numbered 2.74, the next number free on both `main` (2.64–2.69 from PR #24) and this branch, whose 2.64–2.67 become 2.70–2.73 when `main` is merged in.

> viết prompt cho AI khác sửa tiếp và đúng trạng thái hiện tại, việc sửa gì mình sẽ nêu sau, nêu sao để ghi đúng commit và các file theo đúng quy định

### 2026-12-01 (An) — question: `merge=union` for the logs, and brief headings by date and name

First section headed by date and name instead of a number (the proposal below); the numbered sections above are kept as they are.

> Bật merge=union trong .gitattributes (hết conflict tự động)
>
> Thêm 2 dòng này vào cuối file .gitattributes trên main:
>
> gitattributes
> AI-LOG.md merge=union
> brief.md merge=union
> Tác dụng: Vì cả 2 bạn chỉ nối thêm vào cuối file (append-only, không sửa entry cũ), khi 2 nhánh cùng ghi vào cuối AI-LOG.md hoặc brief.md, Git sẽ tự động giữ cả 2 phần nối tiếp nhau mà không báo conflict nữa.
> Mẹo tránh trùng số mục trong brief.md: Thay vì đánh số thứ tự tăng dần (2.62, 2.63, 2.64 — rất dễ trùng khi 2 người làm song song), đặt tiêu đề theo ngày + tên: ví dụ ### 2026-11-30 (An) — G3 /tu-van và ### 2026-11-30 (Khánh) — G6 audit.
>
> Giữ nguyên toàn bộ các mục cũ đã đánh số 2.1 → 2.64 ở phía trên (không sửa lại các mục cũ để đúng nguyên tắc không viết lại lịch sử trong CLAUDE.md).
> Từ mục mới tiếp theo trở đi, bạn chỉ cần chuyển sang ghi theo ngày + tên (ví dụ ### 2026-11-30 (An) — ... và ### 2026-11-30 (Khánh) — ...) — rubric PA#3 không chấm cách đánh số trong brief.md, chỉ cần các prompt thực tế được dán theo thứ tự là đạt chuẩn.
> mình muốn đổi lại như trên được không

### 2026-12-01 (An) — merge `main` into `ui/tu-van-layout`; the brief heading rule in CLAUDE.md; the hand-off prompt

> có

### 2026-12-01 (An) — the Minimal Soft UI design: what fits the rules, status colours on /tu-van

> mình có bản design, bạn có thể xem được không, nó ở trong claude design mình không biết cho bạn xem thế nào

> Minimal Soft UI

> 1 khóa nút gửi có đúng quy định không, nếu không vi phạm thì áp dụng
> 2 xem lại quy định có nên thêm "đã xem" không
> 3 theo quy định của nhóm
> 4 mình chưa hiểu
> 5 không bịa nhưng có thể áp dụng màu các status cho các trạng thái đang có của hệ thống
> 6 đối chiếu lại rồi báo cho mình
> nhớ ghi brief.md và AI-LOG.md đầy đủ và đúng fomat

### 2026-12-01 (An) — Minimal Soft UI on /tu-van: corners, glow, space between messages, a wider chat panel

> áp dụng góc bo thêm được không
> thêm để có bóng "phát sáng" (glow) được không
> bản design có thêm cập nhật
> giữa message outgoing và message comming chưa có khoảng cách, ở trên bản desktop và điện thoại đang dính nhau liên tiếp, chưa có phân chia như bản design
> chiều cao của conversation list cũng chưa khớp bản gốc và main chat ở bản desktop quá nhỏ, có thể lấp đầy như bản design không

### 2026-12-01 (An) — /tu-van: panel to the foot at 768 and 360 px, times outside the bubbles, a new-conversation screen, newest message at the bottom

Sent with two screenshots of `/tu-van/c-anh` at 360 and 768 px (the panel ending mid-screen).

> ở kích thước 768 và 360 chưa nằm ở cuối như bản mẫu, thời gian nằm ngoài message chứ không nằm bên trong message luôn
> main message khi bắt đầu cuộc hội thoại mới không nằm trong conversaton list, sẽ có icon new conversation trong design, bạn xem thêm thử

Answer to the assistant's question whether `App.jsx` (a `/tu-van/moi` route) and `Icon.jsx` (a new icon), outside the G3 files, may change:

> Cho sửa cả hai (Recommended)

Sent while the work was running:

> khi gửi tin nhắn mới nhất thì message outgoing phải nằm dưới cùng, ngay trên input rồi dần dần tràn lên

### 2026-12-01 (An) — list header with a segmented filter, card padding at 360 px, the booking form reviewed against the rules

> thêm thanh segmented sau đó đặt icon new conversation ngay cạnh đó
> ở 360 px, nhãn trạng thái và giờ trong thẻ hội thoại bị xuống hai dòng, do khoảng đệm hai bên 24 px thêm ở bước trước có nên sửa không
> xem lại cách thiết kế form cho cả 3 responsive để áp dụng, cái nào có thể vi phạm quy định thì báo mình
> Nút new conversation chuyển lên header danh sách hội thoại
>
> Đặt lịch giờ là tệp đính kèm (card BookingForm, có 4 bước ở cả desktop và điện thoại):
>
> 1. Bấm + ở composer, một dropup mở lên phía trên với ba mục: Ảnh / video, Tệp, Yêu cầu đặt lịch (mục này có nền cam để nổi bật). Lúc menu mở, dấu + xoay thành ✕.
> 2. Chọn mục đặt lịch thì form hiện ra:
>    * Trên desktop, form nằm trong khay phía trên composer, cuối khay có dòng "Tạm tính" và hai nút Huỷ / Xong.
>    * Trên điện thoại, form mở thành bottom sheet có nền mờ phía sau và thanh kéo ở trên.
> 3. Bấm Xong thì form gọn lại thành chip trong composer, ví dụ Kỷ yếu lớp · 20/12 08:30 · 32 người · +2 dịch vụ, kèm nút sửa và nút gỡ.
> 4. Bấm gửi thì trong khung chat hiện thẻ đặt lịch, có badge trạng thái Chờ xác nhận. Còn hai badge khác để dùng sau: Đã xác nhận và Đã huỷ.
>
> xem cập nhật trong design

### 2026-12-01 (An) — the booking form as an attachment, without the parts that break a rule

Answers to the six points of the previous step's booking-form review (1 photo and file items, 2 the card's status badges, 3 the note field, 4 the extras' prices, 5 attaching inside an open conversation, 6 the disabled send button, small text and 36 px controls).

> 1 đồng ý
> 2 dùng trạng thái hội thoại đang có
> 3 icon ghi chú mặc định mở form được không
> 4 đồng ý
> 5 chưa hiểu
> 6 trái thì không thực hiện

### 2026-12-01 (An) — booking form controls as in the design; the note button in an open conversation

Sent with three screenshots of the booking form at 1280 px: the people box with its own spinner, the tray's fields scrolling, the service list open in the system's style.

> trong form có số người nhưng lại có srcoll riêng
> select chưa giống trong design
> bị scroll riêng trong form có sai quy định không
> select list đang dùng fomat mặc định chứ chưa dùng trong design
> ghi chú dẫn sang "Hội thoại mới" (có câu nói rõ yêu cầu sẽ vào hội thoại nào) nên có thông báo giải thích cho trường hợp này để khách không hiểu lầm
> việc mỗi hội thoại chỉ có 1 form là do đâu

### 2026-12-01 (An) — the date and time icons' contrast; a slot picker for date and time; one costume size for everyone

Sent with a screenshot of the time box's end on the dark theme, and a pasted UI element from a reference site (Lucian UX/UI Prompt #279, "Booking slot that splits to confirm": a date strip, each day's open times, a time that splits into a Confirm button). The element's code is not copied here (NEVER 12); An's own words:

> icon calendar và clock trong form có độ tương phản chưa tốt
>
> áp dụng cho calendar và clock
>
> mình muốn hỏi thêm là trang phục chọn size như vậy là bao nhiêu người là cùng 1 size hết à

### 2026-12-01 (An) — the preferred day as the design's date strip

> lưu ý lại phần khách chọn size cho các PA sau
> mình đã tự thiết kế lại slotpicker trong design, bạn xem và áp dụng

Answer to the assistant's question (the full SlotPicker needs the studio's free times, which a customer cannot read, and its README says it is adapted from a reference site):

> Chỉ dải ngày (Recommended)

### 2026-12-01 (An) — month buttons on the date strip; the time as the design's TimePicker

> không chọn theo tháng khác được à, nếu muốn chọn sang tháng sau thì sao
> chính lại clock picker theo component TimePicker cơ bản trong design

Answers to the assistant's two questions (the design's TimePicker offers whole hours 07:00–20:00 and an "any time" box that sends no time; a faster way to reach another month):

> xem trong form đề xuất step time là bao nhiêu, mình nhớ phút không chia quá nhỏ, làm đúng contract, cần thì hỏi lại
>
> Thêm nút tháng (Recommended)

### 2026-12-01 (An) — hours within opening hours; a taller chat panel; the new BookingForm design

> chọn giờ theo giờ mở cửa của studio được không, hiện tại giờ đang hơi lung tung và hơi vô lý
> tăng chiều cao của main chat được không, khi mở form lên nhìn hơi chật chội và bị che hết chat nên nhìn không được phù hợp cho lắm
> xem form design mới

Answer to the assistant's question (opening hours are readable only by the Admin and the Superadmin; add a public endpoint to the contract, write 08:00–18:00 into the screen, or keep 24 hours folded):

> nếu vi phạm never 2 thì có ảnh hưởng gì
> xem xét lại, chưa sửa

### 2026-12-01 (An) — inner scrolling and the rules

> scroll bên trong form và chat thì có vi phạm dom tĩnh và w3c không

### 2026-12-01 (An) — the chat pages one screen; GET /api/opening-hours in order

Answer to the assistant's question (the footer moved below the screen made the chat pages 53 px taller than one screen, against the team's earlier choice):

> làm đúng theo trang vừa đúng một màn hình cho mình, thêm API theo đúng trình tự cho mình

> bạn làm tới đâu rồi

### 2026-12-01 (An) — LongChat patterns from the design

> trong design đã
>
> áp dụng thêm Phân trang ngược (Reverse Infinite Scroll)
> Giữ vị trí cuộn (Scroll Anchoring)
> Ảo hóa danh sách (List Virtualization)
> Thanh trượt nổi có chiều cao tối thiểu
> thiết kế thanh trượt lại cho chat dài
>
> xem cái nào có thể thêm vào mà không vi phạm nguyên tắc

### 2026-12-01 (An) — equal conversation cards; three LongChat items

Sent with a screenshot of two conversation cards of different heights.

> làm ba mục đề xuất và hiển thị thông tin trong conversation list sao cho các item card có kích thước bằng nhau, đề xuất thông tin nên hiển thị, trong đề có quy định hay yêu cầu không
> Sửa xong check_g3n và chạy lại các script G3 cũ chưa

### 2026-12-01 (An) — costume counts per size in the booking request

> Bạn xem có nên thêm cho khách chọn số lượng size trang phục không, có thể mình sẽ thêm API

> Mình muốn thêm số lượng vào yêu cầu đặt lịch, admin có thể thay đổi sau, lúc gửi yêu cầu khách có thể biết số lượng size luôn, có thể thuê ít áo hơn số người, không nên trộn nhiều mẫu áo, mình nghĩ nhóm có thể tự quyết định việc này không cần qua product owner

Answers to the assistant's two questions (may the Admin's booking form, G6, and booking detail, G10, written by Khánh, change to take several sizes; may a request ask for more costumes than people):

> Sửa cả hai (Recommended)
>
> Không quá số người (Recommended)

### 2026-12-01 (An) — push and open the G3 pull request

> mình muốn chuyển sang G khác, nên pr luôn không

> Push và mở PR

### 2026-12-01 (Khánh) — G4 sliding status filter bar

Sent with a reference mockup image of the rounded status filter bar.

> Thiết kế lại thanh lọc trạng thái theo hình ảnh tham khảo, giữ nguyên theme màu be – kem – nâu, phong cách tối giản và bo góc mềm mại.
>
> **Yêu cầu chức năng và giao diện:**
> 1. Hiển thị tối đa 3 tab cùng lúc trong một container bo tròn. Các tab gồm: Tất cả, Chưa trả lời, Đang tư vấn, Đã chốt lịch, Hoàn thành.
> 2. Cả 3 tab đang hiển thị đều có thể nhấn để chọn. Tab được chọn có màu nền nổi bật giống thiết kế mẫu.
> 3. Khi chuyển tab, trạng thái active phải có animation trượt mượt mà giữa các tab, không chuyển đổi đột ngột.
> 4. Sử dụng icon chevron trái/phải (không có vòng tròn hoặc background bao quanh) để điều hướng danh sách theo chiều ngang.
> 5. Khi danh sách đang ở vị trí đầu tiên, ẩn mũi tên trái. Khi ở vị trí cuối cùng, ẩn mũi tên phải. Chỉ hiển thị mũi tên khi còn nội dung để trượt theo hướng đó.
>
> **Lưu ý:** Giữ nguyên phong cách thiết kế của hình tham khảo, đảm bảo responsive trên mobile và animation mượt mà.

### 2026-12-01 (Khánh) — plain-text inactive tabs and full 5-tab bar on iPad/wide view

Sent with an iPad `768×1024` screenshot showing 3 tabs with empty space on the right and pill borders around inactive tabs.

> Chỉnh tiếp cho tôi 2 lỗi nhỏ sau:
> 1/ Là nếu chữ nào đang không được chọn thì chĩ để text, bỏ bo tròn xung quanh đi
> 2/ Ở reponsive của ipad và dài nên để full luôn 5 cái

### 2026-12-01 (Khánh) — question: removing `.interest-banner` and the linked-booking banner under PA#3 rubric

> Hiện tại trong UI của form booking thì đang có chỗ: 'Gói đang quan tâm Chân dung/CV', 'Gói dang quan tâm Kỷ yếu lớp ...' hay là 'Hội thoại này đã gắn với booking GS-1022.'. Hiện tại show ra đang bị thừa tôi muốn hỏi là nếu bỏ đi các UI hay dòng đó đi thì có ảnh hưởng đến flow hay quy tắc chấm của AI trong PA3-rubric không

### 2026-12-01 (Khánh) — remove `.interest-banner` and the linked-booking banner

> Vì không ảnh hưởng đến quy tắc, nên xử lý những cái trên khoải UI đi

### 2026-12-01 (Khánh) — G4/G5 vertical radio package selector

Sent with a reference mockup of the vertical radio-card package list.

> Thiết kế lại khu vực chọn gói dịch vụ theo đúng UI/UX của hình ảnh tham khảo.
>
> **Yêu cầu giao diện:**
> - Hiển thị 3 gói theo dạng danh sách dọc, mỗi gói là một card riêng biệt.
> - Các card có chiều rộng bằng nhau, bo góc mềm mại, viền mảnh.
> - Mỗi card gồm: radio button bên trái, tên gói và giá tiền bên phải.
> - Card được chọn có nền màu be nhạt, viền nâu nổi bật và radio button có màu nâu.
> - Card chưa chọn có nền trắng, viền xám/be nhẹ.
> - Giữ nguyên theme màu be – kem – nâu của ứng dụng.
> - **Không hiển thị badge hoặc text "ĐÃ CHỌN"** trên card đang active. Chỉ sử dụng màu nền, viền và radio button để thể hiện trạng thái được chọn.
>
> **Yêu cầu tương tác:**
> - Cho phép nhấn toàn bộ card để chọn gói.
> - Tại một thời điểm chỉ được chọn một gói.
> - Khi chọn gói khác, trạng thái active chuyển sang card mới với animation nhẹ.
> - Khi thay đổi gói, cập nhật thông tin chi tiết giá bên dưới tương ứng.
>
> **Lưu ý:** Ưu tiên tiết kiệm không gian theo chiều dọc vì khu vực hiển thị có chiều rộng hạn chế. Giữ nguyên logic nghiệp vụ hiện tại, chỉ thay đổi UI và bổ sung tương tác cần thiết. Không làm ảnh hưởng đến các khu vực khác.

### 2026-12-01 (Khánh) — question: why `Gói Kỷ yếu lớp` shows `referenceOnly` instead of full deposit/remainder breakdown

Sent with a screenshot of *Tư vấn & Báo giá* for Trần Minh Anh with `Gói Kỷ yếu lớp` selected.

> Tại sao trong gói đâu tiên thì lại không có thông tin bill của 'Chi tiết giá dự kiến' trong khi các gói sau lại có

### 2026-12-01 (Khánh) — clearer per-person `PriceSummary` and quote message

Sent with a screenshot of the plain-text *Báo giá tham khảo Gói Kỷ yếu lớp* bubble and `PriceSummary`.

> Có 1 vấn đề ở chỗ đó là nếu tính theo đàu người như bạn nói thì thông tin đang hiện thị, và khi gửi báo giá nó output ra 1 câu mà thông tin cung cấp rất khó hiểu. Nếu là data bắt buộc trong theo yêu cầu trong rubric hay docs thì không thay đổi, nếu dữ liệu đó được thay đỏi thì chỉnh lại thông tin hiện thị và khi gửi báo giá output ra câu cho nó dễ hiểu hơn

### 2026-12-01 (Khánh) — remove extra note lines from `PriceSummary` and quote card

> Bỏ các thông tin sau: Cách tính 350.000đ × số người, Lưu ýnhân theo số người chốt, Tổng tiền nhân theo số người chốt khi tạo booking. Dịch vụ thêm không tính tiền.

### 2026-12-01 (Khánh) — align `File ảnh` link and `Gửi hóa đơn` button in `InvoicePanel`

Sent with a screenshot of `InvoicePanel` for `GS-1021` showing a right-aligned wrapped URL under `File ảnh` and a 2-line `"Gửi hóa đơn cho khách"` button taller than `"Xem hóa đơn"`.

> Sửa 2 lỗi UI sau, giữ nguyên theme và bố cục hiện tại:
>
> 1. **Link File ảnh:** Căn link thẳng hàng với nội dung bên trái, không bị thụt vào hoặc lệch khi xuống dòng. Đảm bảo URL tự động wrap trong phạm vi container, không tràn hoặc làm vỡ layout.
>
> 2. **Nút gửi hóa đơn:** Đổi text từ "Gửi hóa đơn cho khách" thành "Gửi hóa đơn". Đảm bảo nút có chiều cao bằng nút "Xem hóa đơn" bên cạnh, hai nút cân đối và nằm thẳng hàng.
>
> Chỉ sửa 2 vấn đề trên, không thay đổi logic nghiệp vụ hoặc các thành phần UI khác.

### 2026-12-01 (Khánh) — push and open PR #26

> Tạo pull request comment những gì đã làm và request review tới An

### 2026-12-01 (Khánh) — address PR #26 review from An

Review `PRR_kwDOVmGl5c8AAAABbaS9Bw` (*Changes requested* on `6c18784`): active filter tab out of view after returning from chat at `360 px` / resizing, plus two non-blocking notes (roving `tabIndex` in `PackageSelector` and `"tạm tính"` on per-person estimate deposit).

> Đã có review mới nhất trong pull request, phân tích feedbnack để sửa cho đúng như chỉ dẫn của reviwe

### 2026-12-01 (An) — faces in the package photos; how Nhận ảnh works; blur the three photos

> hình minh họa dùng các gói chụp ở landing page đang để mặt người thật, trong G9 minh họa cũng như vậy, kiểm tra có nên làm mờ không,

> phần nhận ảnh quy trình đang thực hiện thế nào

> làm mờ 3 file cho mình và xem lại fix these kêu không dùng ảnh người thật nên mình vẫn sợ landing page bị vi phạm, xem kỹ lại quy định

Answer to the assistant's question (the blurred files changed size, and `mock/data/previews.json` and two examples in `09-gallery.md` hold the old sizes):

> Cập nhật contract và mock (Recommended)

### 2026-12-02 (An) — main after pull request #26; push and open three pull requests

> Mình vừa merge trên main pr của Khánh, bạn kiểm tra lại trước khi push

Answer to the assistant's proposal (merge the new `main` into each branch, push the three, open three pull requests in the order `fix/blur-faces`, `fix/g7-receive-status`, `feature/g9-stepper`):

> Làm theo ba bước, push và mở PR, khi nào cần Khánh approve và merge ở bước nào thì dừng nào báo mình để merge từng bước và xử lý AI-LOG.md và brief.md cho chính xác

### 2026-12-01 (An) — G9 against the PA#1 proposal; the product owners' answers re-read; the G7 line after the 70%

Sent with the PA#1 proposal (`PROPOSAL.md`, another team's, the class baseline):

> bạn xem lại luồng chính và sơ đồ để kiểm tra lại G9

> đã merge pr của mình, bạn xem có cần pull luôn không rồi mới sửa, xem lại link các câu hỏi và các câu trả lời có khác không thì mới sửa, các câu trả lời mới là cập nhật mới nhất

After the assistant asked An to sign in to Facebook in the app's browser:

> xong

### 2026-12-02 (An) — pull request #27 merged; the other two branches brought up to date

> Đã merge #27, cập nhật hai nhánh còn lại

### 2026-12-01 (An) — G9 from the design's proofing components; the stepper first

> xem xét để áp dụng fulfillment stepper, galleryFilterBar
> photo Lightbox, proofing Gallery thay cho giao diện G9 hiện tại cho mình, bạn xem có thay thế được không thì báo cho mình, cái nào không được vì sao

After the assistant's answer (what each component keeps and drops, and why):

> muốn lưới justified thì thêm trường vào contract và mock thì có vi phạm gì không
> Ảnh mờ màu chủ đạo làm chỗ giữ bổ sung dữ liệu màu được không, bạn cần thông tin gì để có dữ liệu màu thì báo mình
> còn lại áp dụng cách sửa bạn đề xuất
> làm stepper trước

Sent while the stepper was being written:

> * Máy trạng thái hữu hạn (FSM): cả trang chạy theo một biến `phase` duy nhất (`selecting → awaiting_payment → paying → awaiting_delivery → ready`), không ghép nhiều biến boolean với nhau. Bảng chuyển trạng thái quy định sự kiện nào hợp lệ ở pha nào, ví dụ chỉ được `LOCK` khi đã chọn đủ 30 ảnh. Sự kiện không hợp lệ bị bỏ qua.
> * Chống bấm trùng và idempotency khi thanh toán:
>    * Mỗi lần mở hộp xác nhận tạo một mã giao dịch bằng `crypto.randomUUID()`. Thử lại vẫn dùng mã đó, nên server trừ tiền tối đa một lần.
>    * Nút bị khoá ngay lần bấm đầu, và pha chuyển sang `paying` trước khi gửi request. Cú bấm thứ hai thấy sai pha nên không làm gì.
>    * Nút hiện `is-loading` với spinner và `aria-busy`, đồng thời khoá "Sửa lựa chọn".
> * Hộp xác nhận trước bước không hoàn tác: dùng `role="alertdialog"`, bắt buộc tick "Tôi đã kiểm tra kỹ…" thì nút thanh toán mới bật.
> * Hé lộ dần nội dung và trạng thái chờ rõ ràng: bước đã xong thu gọn thành dấu ✓ kèm dòng "Đã chốt 30/30". Bước chờ studio dùng trạng thái `wait` (đồng hồ cát) cùng thẻ chờ hậu kỳ có các mốc tiến độ và ngày dự kiến, thay vì một nút mờ.
> * Đường nối liền mạch bằng CSS thuần: mỗi đoạn nối là `::before`/`::after` đặt từ `calc(-50% + 18px)` đến `calc(50% + 18px)` nên chạm sát mép chấm. Phần tô cam dùng `transform: scaleX()` để chỉ ghép layer, không tính lại layout.
> * Chuyển động có độ trễ so le (port từ prompt #444): render với trạng thái cũ trước, rồi sau hai `requestAnimationFrame` mới đổi sang trạng thái mới, để transition thật sự chạy. Các biến CSS `--d` và `--ld` giữ độ trễ cho từng bước: đường nối tô xong rồi dấu ✓ mới bật ra.
> * Accessibility:
>    * Danh sách các bước là `ol`, bước hiện tại có `aria-current="step"`, bước chưa tới bị disabled.
>    * Phím ← → di chuyển giữa các bước bấm được (roving tabindex).
>    * Một vùng `role="status"` ẩn đọc cho screen reader biết bước mới.
> * Reduced motion: tắt vòng sáng nhịp thở và mọi transition, trạng thái cuối vẫn hiện đầy đủ.
>
> áp dụng thêm kỹ thuật front-end trên, cái nào không áp dụng được thì báo mình

### 2026-12-01 (An) — G9 steps in order; step 1 folded to the chosen photos

Quoting two open points from the assistant's report:

> * Sau khi trả 70%, trang vẫn hiện cả 5 ảnh, chưa lọc còn các ảnh đã chọn.
> * Thẻ "2." hoặc "3." nằm trên phần "1. Chọn ảnh". Số bước vẫn khớp stepper, nhưng thứ tự trên trang bị ngược.
>
> nên sửa thế nào

Answer to the assistant's question (fold step 1 while the 70% is due, or keep the whole grid open above the payment card):

> Thu gọn bước 1

### 2026-12-01 (An) — G9: one Sửa lựa chọn button

Answer to the assistant's question (drop the Sửa lựa chọn button in the payment card and keep the one in step 1):

> Bỏ nút trong thẻ

### 2026-12-02 (An) — G9: the status filter, the selection bar and the viewer

> thực hiện phần còn lại

### 2026-12-02 (An) — pull request #28 merged; the G9 branch brought up to date

> Đã merge #28, cập nhật nhánh G9

### 2026-12-01 (An) — customer sign-up (đăng ký): is it missing from G2, and how to add it

> bạn xem lại G2 hình như chưa có đăng ký đúng không, có nên làm thêm không

> mình xem lại proposal thì thấy sơ đồ luồng chính có đăng ký nữa, mình xem trong repo của product owner https://github.com/NhatVy177/gradstudio.git

(An pasted the product owners' `PROPOSAL.md` with this message.)

> một nhánh log riêng
> mình nghĩ nên làm đăng ký luôn, nêu rõ quy trìn làm cho mình

> đăng ký xong tự đăng nhập luôn, theo bạn MOCK_MODE=error thì đăng ký vẫn chạy như đăng nhập hay báo lỗi thì diễn đạt đúng ý nghĩa hơn

### 2026-12-01 (An) — G2 customer sign-up: contract, mock, `/dang-ky`

The questions and decisions before this step (sign-up missing from G2, the product owners' diagram, signed in on success, a 500 in `error` mode) are in the section of the same name on `log/register-question`.

> đồng ý, làm đi

> thực hiện tiếp

The assistant asked how to keep `/dang-nhap` to one screen once the sign-up link was added. Answer chosen in the question dialog:

> Thay dòng cuối (Recommended)

### 2026-12-02 (An) — prepare the sign-up pull request without conflicts

> đang có các pr mới chuẩn bị merge trước, bạn chuẩn bị pr sao cho đừng để bị conflict, kiểm tra lại trước

### 2026-12-02 (An) — merge `main` after pull requests #28 and #29; push and open the sign-up pull request

> đã merge #28 và #29, gộp main rồi push và mở PR

### 2026-12-02 (An) — all parts, one at a time; part 0: the G9 stepper motion

Answer to the assistant's split (part 0: the G9 stepper motion; parts 1–3: G11 on the current contract; part 4: contract and mock for per-day hours and exceptions; part 5: the client on the new contract):

> làm đầy đủ các phần cho mình
> làm từng phần một

### 2026-12-02 (An) — the add-Admin form too long on phones; lone buttons at the left on phones

With two screenshots at 360 px: the add-Admin dialog filling the screen with empty space, and G9's selection bar and payment card with their buttons at the left.

> form trên điện thoại đang quá dài, xem lại trên design
> G6 có vài nút trên điện thoại bị nằm bên trái hơi ngược tay như nút thu gọn hay bấm thanh toán, kiểm tra lại nên chuyển vài nút sang bên phải
> xem còn nút nào bên trái hơi gây bất tiện nữa không

### 2026-12-02 (An) — G11 part 1: the settings shell and its two tab routes

Answer to the assistant's question (push part 0 and open its pull request first, or go on):

> Sang phần 1 luôn cho mình, xong hết các phần rồi nhắc mình push và PR đầy đủ

### 2026-12-02 (An) — the product owners' part II, answer 4, read before part 4

> cho mình link để xem lại phần đó

The answer, pasted from the product owners' post (part II, answer 4 only; answers 5–7 of the same paste are left out here):

> Lịch phải nằm trong giờ mở cửa do Superadmin cài đặt (ngày thường thứ Hai đến thứ Sáu, cuối tuần thứ Bảy và Chủ nhật): giờ bắt đầu không sớm hơn giờ mở, giờ kết thúc không muộn hơn giờ đóng. Khi Admin đề xuất giờ, tạo booking hoặc đổi giờ mà lịch nằm ngoài giờ mở cửa, hệ thống từ chối và nói lý do bằng chữ (ví dụ "Thứ Bảy studio mở 07:30–20:00"), như khi trùng lịch. Giờ khách gửi trong yêu cầu chỉ là mong muốn, không bị chặn. Giờ mở cửa trong dữ liệu mẫu phải bao được lịch của GS-1024 (thứ Bảy 24/10/2026, từ 09:00 đến 16:00).
>
> đây là câu trả lời của của PO

### 2026-12-02 (An) — part 4: hours per day and exceptions, the team's decision

Answer to the assistant's question (whether the weekday/weekend grouping was the product owners' or the team's; it was the product owners'):

> làm phần 4 theo quyết định của mình, vẫn đúng nghiệp vụ là được

### 2026-12-02 (An) — part 5: the client on hours per day and exceptions

> Làm phần 5

### 2026-12-02 (An) — the Admin footer, and G11's time, date and copy controls after the design

> cần sửa chân trang cho tài khoản admin
> chép giờ nên để icon giống trong design, các ô giờ, calendar, clock nên tham khảo lại inviteadmindialog businesshours, controlspopovers

Sent while the assistant was working:

> cả responsive 1280 cũng bị trôi giữa màn hình


### 2026-12-02 (An) — pull request #29 merged; main checked

> Đã merge #29, kiểm tra lại main

### 2026-12-02 (An) — G11 redesign checked against the contract and the rules

> mình muốn sửa lại G11 theo cách dưới đây, bạn xem cần thay đổi gì cho phù hợp và đúng quy định
>
> 1. Cấu trúc trang & routing
>
> * Hai route riêng, mỗi tab một route, ví dụ `/settings/admins` và `/settings/hours`. Trong React dùng React Router: `<NavLink>` gắn sẵn `aria-current="page"` cho route đang mở.
> * Header gồm logo bên trái và menu tài khoản bên phải (Hồ sơ của tôi, Đăng xuất). Không đặt tab trong header.
> * Nav dạng pill căn giữa (`.ds-navpills` › `.ds-navpill`). Pill đang chọn có nền cam nhạt, viền cam mờ và chữ cam đậm. Trên điện thoại hai pill chia đôi chiều ngang, nhãn rút gọn "Admin" / "Giờ & nhắc lịch".
> * Bố cục Polaris 2 cột (`.ds-asec`): tỉ lệ 2 : 5, cột trái là tiêu đề nhóm và mô tả, cột phải là thẻ. Các nhóm ngăn nhau bằng một đường kẻ. Nội dung rộng tối đa 1080px, căn giữa.
>
> 2. Responsive bằng container queries
>
> * Đặt `container-type: inline-size` trên khung `.ds-app`, rồi đổi bố cục theo chiều rộng thật của khung chứa thay vì theo màn hình:
>    * ≥ 1000px: 2 cột, bảng admin đầy đủ, thanh lưu thay chỗ header.
>    * 481–999px: 1 cột, thẻ có lề và bo góc, bảng gộp tên với email, hộp thoại rộng 500px.
>    * ≤ 480px: thẻ tràn sát mép, mỗi admin một dòng, hộp thoại toàn màn hình, mỗi ngày trong giờ mở cửa hiện thành 2 dòng, thanh lưu ghim ở đáy.
> * Ưu điểm: component tự thích nghi dù đặt trong khung hẹp như sidebar hay iframe.
>
> 3. Theme & design token
>
> * Dùng biến CSS: `--bg-000…300`, `--ink`, `--ink-muted`, `--line`, `--line-strong`, `--accent`, `--accent-soft`, `--accent-line`, `--accent-text`, `--on-accent`, `--success`, `--danger`, `--scrim`, `--seg-active`, `--shadow-*`, `--radius-*`, `--space-*`.
> * Đổi theme qua `data-theme="light|dark"` trên `<html>`. Mặc định theo `prefers-color-scheme`.
> * Mỗi màn chỉ một nút cam: "Thêm admin" ở tab Admin, "Lưu" ở tab Giờ (chỉ hiện khi có thay đổi). Công tắc từng ngày dùng biến thể trung tính `.ds-switch--neutral` để không tranh màu nhấn.
> * Font Be Vietnam Pro, đủ dấu tiếng Việt.
>
> 4. Tab Tài khoản Admin
> Danh sách admin
>
> * Desktop là `<table>` đầy đủ (tên, email, vai trò, ngày tham gia, "…"). Tablet ẩn cột phụ bằng class `.is-wide`. Điện thoại chuyển mỗi `tr` thành dòng dạng grid.
> * Nút "…" bọc trong `.ds-rowact` (`position: relative`), vì `position: relative` trên `td` không ổn định giữa các trình duyệt. Nhớ đặt `left: auto` cho menu.
> * Chống tự khoá:
>    * Dòng của chính mình có tag "Bạn". Mục đổi vai trò và xoá dùng `aria-disabled` kèm dòng lý do.
>    * Không cho hạ quyền hay xoá chủ studio cuối cùng.
>    * Server cũng phải kiểm tra lại các quy tắc này, không chỉ dựa vào giao diện.
> * Sau mỗi thay đổi: cập nhật danh sách ngay, hiện toast, và dòng mới nháy nền cam nhạt một lần.
>
> Hộp thoại thêm admin
>
> * Mở bằng dialog, không đặt form cố định dưới danh sách. Trên điện thoại là toàn màn hình, nút ghim ở đáy.
> * Chống trình duyệt tự điền nhầm tài khoản của admin đang đăng nhập:
>    * Ô email: `autocomplete="off"`, `name="new-staff-login"`, `autocapitalize="off"`, `spellcheck="false"`.
>    * Ô mật khẩu: `autocomplete="new-password"`.
> * Mật khẩu tạm:
>    * Có nút ẩn/hiện (`aria-pressed`) và thanh đo 4 mức độ mạnh.
>    * Nút "Tạo ngẫu nhiên" dùng `crypto.getRandomValues`, tạo 12 ký tự có đủ chữ thường, chữ hoa, số, ký tự đặc biệt, bỏ các ký tự dễ nhầm (0/O, 1/l/I).
> * Kiểm tra khi bấm tạo: bắt buộc có tên, email đúng định dạng, email chưa có tài khoản, mật khẩu từ 8 ký tự và đạt mức "Mạnh". Lỗi hiện dưới từng ô (`aria-invalid` + `aria-describedby`), focus nhảy về ô sai đầu tiên.
> * Chống bấm trùng: khoá nút kèm spinner ngay khi bấm.
> * Sau khi tạo thành công:
>    * Hộp thoại chuyển sang thẻ thông tin đăng nhập, có nút "Sao chép" (`navigator.clipboard.writeText`).
>    * Nếu trình duyệt chặn sao chép, hiện ô văn bản đã bôi sẵn để nhấn Ctrl+C.
>    * Mật khẩu không hiện lại sau khi đóng. Mở lại thì form trống.
>
> 5. Tab Giờ mở cửa & nhắc lịch
> Giờ hằng tuần
>
> * Không dùng `<input type="time">`, vì nó tự đổi sang AM/PM theo ngôn ngữ hệ điều hành. Thay bằng danh sách 48 mốc `00:00…23:30` trong dropdown thống nhất (mục 6).
> * Một ngày có thể có nhiều khung giờ ("Thêm khung giờ", nút ✕ để xoá khung thêm).
> * Chép giờ sang T2–T6 / T7, CN / tất cả các ngày.
> * Chọn múi giờ ở đầu thẻ.
>
> Kiểm tra chéo
>
> * Giờ đóng phải sau giờ mở, các khung trong ngày không được chồng nhau. Ô sai có viền đỏ, lỗi hiện ngay dưới ngày đó.
> * Xung đột với lịch đã đặt: sau mỗi thay đổi, so các lịch hẹn sắp tới với giờ mới và hiện cảnh báo (vẫn cho lưu).
>
> Ngày ngoại lệ
>
> * Danh sách sắp xếp theo ngày, có nút xoá từng dòng.
> * Dialog thêm ngày gồm: lịch chọn ngày (chặn ngày đã qua và ngày đã có ngoại lệ), tên, công tắc "Nghỉ cả ngày", hoặc một khung giờ riêng.
>
> Nhắc lịch
>
> * Ô số có đơn vị "giờ" cố định bên trong. Chặn ký tự `e + - . ,` khi gõ, khi dán chỉ giữ chữ số, tối đa 3 chữ số, ẩn mũi tên tăng/giảm. Giới hạn 1–168.
> * Bên cạnh hiện quy đổi, ví dụ 48 → "= 2 ngày trước buổi chụp", cùng một dòng xem trước thời điểm nhắc thật.
> * Lần nhắc 2 phải gần buổi chụp hơn lần 1. Phải chọn ít nhất một kênh gửi.
> * Ô số kiểm tra ngay tại chỗ, không render lại, để con trỏ không bị nhảy.
>
> 6. Dropdown & lịch chọn ngày (`controls.js`)
>
> * Tăng cường dần (progressive enhancement): bạn viết `<select>` và `<input type="date">` bình thường, rồi gọi `DSControls.enhance(root)` sau mỗi lần render. Thẻ gốc được giữ ẩn để lưu giá trị và vẫn phát sự kiện `change`. Trong React: gọi trong `useEffect`, hoặc viết lại thành component `<Select>` / `<DatePicker>` theo cùng hành vi.
> * Popover dùng `position: fixed`, tính vị trí theo nút bấm. Nhờ vậy thoát được khung cuộn của hộp thoại, tự lật lên khi phía dưới hết chỗ, và đóng khi bấm ra ngoài, đổi kích thước hoặc cuộn trang.
> * Listbox:
>    * `role="listbox"` với `aria-activedescendant`; phím ↑↓, Home/End, PageUp/PageDown, Enter, Esc.
>    * Gõ để nhảy (type-ahead): gõ "18" là tới 18:00.
>    * Mở ra là cuộn sẵn tới giá trị đang chọn bằng cách tự đặt `scrollTop`. Không dùng `scrollIntoView`, vì nó cuộn luôn cả trang và làm popover đóng.
> * Thanh cuộn nổi: ẩn thanh cuộn gốc (`scrollbar-width: none`), vẽ thumb dạng viên thuốc tối thiểu 24px, tự ẩn, kéo được.
> * Lịch chọn ngày:
>    * Tuần bắt đầu từ Thứ Hai, ô chọn hiện dạng "Thứ Bảy, 09/01/2027".
>    * Ngày không chọn được dùng `aria-disabled` chứ không dùng `disabled`, để phím mũi tên vẫn đi qua được.
>    * Phím tắt theo mẫu date picker của WAI-ARIA.
>
> 7. Trạng thái form & thanh lưu
>
> * Theo dõi thay đổi: giữ hai bản `saved` (lấy từ server) và `cur` (đang sửa), coi là đã sửa khi `JSON.stringify(cur) !== JSON.stringify(saved)`. Thực tế nên dùng React Hook Form (`formState.isDirty`) hoặc so sánh sâu.
> * Thanh lưu "Chưa lưu thay đổi · Huỷ · Lưu" chỉ hiện khi có thay đổi:
>    * Kèm số lỗi cần sửa, nút Lưu khoá khi còn lỗi.
>    * Khi đang lưu có spinner và `aria-busy`.
>    * "Huỷ" đưa form về bản đã lưu.
> * Chặn rời trang khi chưa lưu:
>    * Chuyển tab hoặc đăng xuất thì thanh lưu rung lên và mở hộp thoại "Ở lại / Bỏ thay đổi / Lưu rồi đi tiếp". Trong React Router dùng `useBlocker`.
>    * Đóng hoặc tải lại tab trình duyệt thì dùng `beforeunload`.
>
> 8. Accessibility
>
> * Dialog dùng `role="dialog"` hoặc `alertdialog` với `aria-modal`. Focus bị giữ trong hộp thoại, Esc để đóng, đóng xong focus quay về nút đã mở. Trang nền bị khoá cuộn.
> * Menu có `role="menu"`, phím ↑↓, Enter, Esc. Lỗi có `role="alert"`, toast có `role="status"`.
> * Tôn trọng `prefers-reduced-motion`: tắt hiệu ứng rung, nháy dòng mới và các transition.

Follow-up questions on the assistant's answer:

> Giờ từng ngày, nhiều khung giờ một ngày, chép giờ sang các ngày làm thêm thì có hợp lý hơn không
> Ngày ngoại lệ (lễ, nghỉ) mình nghĩ nên thêm thì hợp lý với thực tế
> Lần nhắc thứ 2, chọn kênh gửi: dùng luôn inApp + email được không
> Date picker: chỉ phục vụ ngày ngoại lệ, mà mục đó thuộc nhóm B là sao
> chưa làm phần A ngay, các phần mình đề xuất ở trên là trong design, bạn xem thử và trả lời câu hỏi của mình trước đã, phân tích xong hết rồi mới chia nhỏ từng phần làm cho chính xác

Decisions on the assistant's open points, and the design itself:

> Ngày có giờ riêng thay cho giờ của thứ đó: theo quy tắc ở trên, mỗi ngày chỉ một khung.
> nếu nghỉ các ngày lễ thì mình nghĩ đã có một bộ list ngày trong năm rồi
> câu từ chối viết theo đề xuất
> Ngày nghỉ cả ngày thì đề xuất, tạo booking và dời lịch vào ngày đó chắc chắn bị từ chối
> Booking đã có sẵn vào ngày vừa đặt làm ngày nghỉ thì sao? PO đã chốt "đổi giờ không động vào booking đã có", nên áp dụng giống vậy là hợp lý nhất. Màn hình chỉ cần hiện cảnh báo. đồng ý
> mình nghĩ là nên thấy Ở G3, khách có thấy ngày nghỉ không? GET /api/opening-hours sẽ trả thêm danh sách này.
> lưu theo đề xuất
> bỏ lần nhắc thứ 2
> mình chưa thấy bạn xem bản minimal soft design của mình
>
> xem xong chốt lại rồi báo cho mình, chưa làm ngay

Sent while the assistant was working:

> có đang ghi AI_LOG và brief chưa

> có 1 commit chưa commit nên nhớ làm để commit chung

### 2026-12-02 (An) — the reworked SlotPicker and stepper motion; G11 split into parts

> Mình đã làm lại SlotPicker và chuyển động của stepper thành thiết kế riêng của Minimal Soft UI
> bạn xem lại có lấy được không
> các hướng theo đề xuất

Sent while the assistant was working:

> vẫn chưa làm ngay, còn gì hỏi mình nữa không

### 2026-12-02 (An) — the four branches pushed, pull requests opened

> Push và mở PR

### 2026-12-02 (An) — G9: rules for step 1 and the payment card, checked before fixing

> về nhầm lẫn phạm vi hành động (Scope Confusion) ở phần 1 và đứt gãy đường quét mắt (Broken Gaze Path) vẫn còn, bạn xét thử quy tắc dưới đây để chuẩn bị sửa

The rules (pasted): both parts in cards of one style; part 1 titled "1. Ảnh đã chọn · 1/30" with Sửa lựa chọn at its top right; the photo opens the viewer and the Xem lớn button goes; part 2 titled "Thanh toán phần còn lại" without repeating the amount, the deposit as a negative number, no "Ảnh đã chọn" row, the lock warning above the button, the button "Thanh toán 1.260.000đ", a confirmation when fewer photos than the package are chosen; at 360 px one column, 2–3 photo columns 8 px apart, the zoom icon always shown (`hover: none`), long labels with the date on a second line, a full-width pay button that may be pinned with its amount; at 768 px one column, 4 photo columns, the payment card 560–640 px wide, the button at the right under the amounts; at 1280 px two columns (photos about 2/3, the payment card 360–420 px, sticky) or one column with the card 560–640 px, 5–6 photo columns, the zoom icon on hover with `cursor: zoom-in`.

> mình vẫn chưa thấy sửa nhỉ hay do mình đang xem bản cũ

### 2026-12-02 (An) — G9 points 1 and 2 agreed; where the icon rule comes from

> để mình chốt từng điểm
> 1 2 mình đồng ý
> 3 quy tắc "icon không đứng một mình" nêu ở đâu và vì sao có nguyên tắc này

### 2026-12-02 (An) — G9 points 4 and 5 as proposed; the same kind of problem elsewhere in An's steps; pull request #31 merged

> theo đề xuất, ngoài ra còn các nút nào trong phần mình làm bị lỗi tương tự nữa không thì nói ở G nào để mình xem xét thêm các điểm đó

> đã merge pr#31

### 2026-12-02 (An) — the three branches pushed after the merge of #31

> Push cả ba

### 2026-12-02 (An) — pull request #32 merged

> đã merge pr#32

### 2026-12-02 (An) — three branches pushed and opened as pull requests; #33 merged

> Push cả ba và mở PR đã merge #33

### 2026-12-01 (Khánh) — redesign My Booking Schedule (/lich-chup) two-column studio layout

Sent with a 2-column booking UI reference image.

> # REDESIGN UI/UX – GRADSTUDIO BOOKING SCHEDULE PAGE
>
> Hãy redesign toàn bộ giao diện trang **"Lịch chụp của tôi" (My Booking Schedule)** của GradStudio dựa trên hình ảnh UI mẫu tham khảo được cung cấp.
>
> ## 1. Mục tiêu thiết kế
>
> Thay đổi hoàn toàn layout hiện tại vì giao diện đang quá đơn điệu, thiếu phân cấp thị giác, thông tin phân tán và sử dụng quá nhiều card không cần thiết.
>
> Lấy cảm hứng trực tiếp từ layout của hình mẫu:
>
> - Bố cục 2 cột rõ ràng.
> - Cột trái chiếm khoảng 65–68% chiều rộng, chứa nội dung và lịch trình chính.
> - Cột phải chiếm khoảng 32–35%, chứa thông tin booking và thanh toán.
> - Thiết kế theo dạng các section nằm trong một container lớn, phân tách bằng đường viền mảnh.
> - Giao diện sáng, sạch sẽ, hiện đại, chuyên nghiệp và dễ sử dụng.
> - Ưu tiên trải nghiệm khách hàng thay vì phong cách dashboard quản trị.
>
> ## 2. Cấu trúc layout mới
>
> ### HEADER
> Giữ lại header GradStudio nhưng tinh giản:
> - Logo GradStudio bên trái.
> - Navigation ở giữa: Trang chủ, Hội thoại, Lịch chụp của tôi.
> - Tên khách hàng và nút đăng xuất bên phải.
> - Background trắng, border-bottom nhẹ, chiều cao hợp lý.
>
> ### MAIN CONTENT – TWO COLUMN LAYOUT
>
> **CỘT TRÁI – PRIMARY CONTENT**
>
> Chia thành các section theo thứ tự:
>
> **Section 1: Booking Selector**
> - Tiêu đề "Lịch chụp của tôi".
> - Hiển thị các booking dưới dạng tab hoặc selector ngang.
> - Mỗi booking hiển thị mã booking, ngày chụp và trạng thái.
> - Booking đang được chọn phải có trạng thái active nổi bật.
>
> **Section 2: Select Date / Calendar**
> - Thiết kế lịch tuần theo dạng các ô ngày ngang giống hình tham khảo.
> - Hiển thị thứ, ngày và tháng.
> - Ngày có lịch chụp được đánh dấu bằng màu accent.
> - Ngày đang chọn có border hoặc background nổi bật.
> - Không sử dụng calendar quá lớn gây chiếm diện tích.
>
> **Section 3: Shooting Schedule**
> - Tiêu đề "Lịch trình buổi chụp".
> - Hiển thị timeline trực quan theo giờ.
> - Các hoạt động được sắp xếp theo thời gian.
> - Ví dụ:
>   - 13:00–14:00: Makeup với Mai.
>   - 14:00–16:00: Chụp với Tuấn – Phòng B.
> - Phân biệt các hoạt động bằng màu sắc hoặc icon nhẹ.
> - Thông tin dễ đọc, không nhồi nhét.
>
> **Section 4: Shooting Reminder**
> - Hiển thị thời gian nhắc lịch.
> - Nội dung thông báo.
> - Kênh nhắc lịch (trong tài khoản, email).
> - Trạng thái đã gửi/chưa gửi.
> - Thiết kế thành một section gọn gàng, không tạo quá nhiều card lồng nhau.
>
> ### CỘT PHẢI – BOOKING DETAILS & PAYMENT
>
> Cột phải nên có vị trí sticky khi cuộn trang trên desktop.
>
> **Section 1: Booking Details**
> Hiển thị đầy đủ:
> - Mã booking.
> - Trạng thái đặt lịch.
> - Loại buổi chụp.
> - Tên gói chụp.
> - Thời lượng và số ảnh chỉnh sửa.
> - Dịch vụ thêm.
> - Ngày chụp.
> - Thời gian makeup.
> - Thời gian chụp và phòng chụp.
> - Tổng giá trị gói.
>
> Sử dụng layout label/value rõ ràng, các thông tin liên quan được nhóm hợp lý.
>
> **Section 2: Payment Summary**
> Đây là khu vực cần được ưu tiên về mặt thị giác.
>
> Hiển thị:
> - Tổng giá trị gói.
> - Số tiền đặt cọc 30%.
> - Số tiền còn lại 70%.
> - Thanh progress thể hiện tỷ lệ thanh toán.
> - Trạng thái giao dịch đặt cọc.
> - Thời gian thanh toán.
> - Nút CTA "Chọn ảnh & thanh toán 70%".
>
> Nút CTA sử dụng màu primary nổi bật, kích thước lớn, dễ nhận biết.
>
> Nếu chưa đủ điều kiện thanh toán, phải giữ đúng logic trạng thái hiện tại và hiển thị thông báo giải thích rõ ràng. Không cho phép thanh toán sai thời điểm.
>
> **Section 3: Transaction History**
> - Hiển thị lịch sử giao dịch.
> - Số tiền, loại giao dịch, thời gian và trạng thái.
> - Thiết kế gọn, có thể sử dụng accordion nếu lịch sử có nhiều giao dịch.
>
> ## 3. Visual Design System
>
> Phong cách: Modern Booking UI / Clean Professional / Minimalist.
>
> - Background: trắng hoặc trắng ngà rất nhẹ.
> - Primary color: xanh dương hiện đại hoặc màu nhận diện hiện có của GradStudio.
> - Secondary color: xám nhạt.
> - Success: xanh lá.
> - Warning: vàng cam.
> - Typography: Inter hoặc font sans-serif hiện đại.
> - Border radius: 6–10px, đồng nhất.
> - Border: mảnh, nhẹ.
> - Box shadow: rất nhẹ, chỉ sử dụng khi cần phân lớp.
> - Spacing: nhất quán, có khoảng trắng hợp lý.
> - Icon: sử dụng icon đồng bộ, hạn chế icon trang trí không cần thiết.
>
> Tránh:
> - Card lồng card.
> - Quá nhiều đường viền đậm.
> - Gradient và hiệu ứng màu sắc không cần thiết.
> - Quá nhiều màu accent.
> - Font size không đồng nhất.
> - Các thành phần bị dồn sát nhau.
> - Khoảng trống vô nghĩa.
> - Giao diện mang cảm giác admin dashboard.
>
> ## 4. Responsive Design
>
> Desktop:
> - Sử dụng layout 2 cột theo hình tham khảo.
> - Main container có max-width hợp lý, khoảng 1100–1200px.
> - Cột phải có thể sticky.
> - Nội dung không bị bó hẹp hoặc lệch tâm.
>
> Tablet:
> - Thu hẹp khoảng cách và tỷ lệ 2 cột.
> - Đảm bảo nội dung không bị tràn.
>
> Mobile:
> - Chuyển thành một cột.
> - Booking details và payment summary được bố trí hợp lý, không làm mất CTA.
> - Timeline có thể cuộn hoặc chuyển sang dạng danh sách dọc.
> - Không xuất hiện horizontal overflow.
>
> ## 5. Yêu cầu kỹ thuật và bảo toàn chức năng
>
> Đây là yêu cầu redesign giao diện, không phải xây dựng lại hệ thống.
>
> - Kiểm tra source code và cấu trúc component hiện tại trước khi chỉnh sửa.
> - Giữ nguyên toàn bộ backend, API, database và business logic.
> - Giữ nguyên chức năng chuyển đổi giữa các booking.
> - Giữ nguyên dữ liệu lịch, timeline và reminder.
> - Giữ nguyên trạng thái booking và lịch sử giao dịch.
> - Giữ nguyên logic thanh toán đặt cọc 30% và thanh toán 70% còn lại.
> - Không hardcode dữ liệu mẫu thay thế dữ liệu thật.
> - Không xóa bất kỳ chức năng hiện có nào.
> - Tái sử dụng component nếu phù hợp, refactor khi cần thiết.
> - Đảm bảo các nút và tương tác vẫn hoạt động chính xác.
>
> ## 6. Kết quả mong muốn
>
> Tạo ra một trang booking chuyên nghiệp với cấu trúc trực quan tương tự hình tham khảo: nội dung chính ở bên trái, thông tin booking và thanh toán ở bên phải.
>
> Khách hàng khi truy cập phải nhanh chóng hiểu được:
> 1. Mình đã đặt lịch nào?
> 2. Ngày và giờ chụp là khi nào?
> 3. Lịch trình trong ngày gồm những hoạt động gì?
> 4. Gói chụp bao gồm những gì?
> 5. Đã thanh toán bao nhiêu và còn phải thanh toán bao nhiêu?
> 6. Mình cần thực hiện hành động gì tiếp theo?
>
> **IMPORTANT:** Hãy ưu tiên tái tạo cấu trúc layout, cách phân chia section, tỷ lệ 2 cột, cách trình bày thông tin và trải nghiệm trực quan của hình tham khảo. Không chỉ thay đổi màu sắc hoặc CSS trên layout cũ. Phải thực sự tổ chức lại toàn bộ giao diện theo bố cục mới.

### 2026-12-02 (Khánh) — redesign Date Picker / Chọn ngày compact week strip

Sent with a compact horizontal date picker reference image.

> Hãy redesign component **Date Picker / Chọn ngày** hiện tại của GradStudio dựa trên layout hình mẫu trên.
>
> ### Yêu cầu thiết kế
>
> 1. **Thu gọn chiều cao và kích thước các ô ngày:** Chuyển các ô ngày lớn hiện tại thành các ô nhỏ, compact, nằm ngang giống mẫu tham khảo. Các ô có kích thước đồng nhất, padding vừa phải, không chiếm quá nhiều diện tích.
>
> 2. **Tối giản nội dung:**
>
>    - Phía trên chỉ hiển thị: `Chọn ngày · Tháng 10, 2026`.
>    - Bỏ dòng thông tin tuần `Tuần 12–18/10/2026` nếu không thực sự cần thiết.
>    - Mỗi ô ngày chỉ giữ 2 thông tin: thứ trong tuần và ngày/tháng (ví dụ: T7 / 17).
>    - Không lặp lại tháng `T10` bên trong từng ô ngày.
>    - Loại bỏ các icon, ký hiệu trang trí không cần thiết.
>
> 3. **Trạng thái ngày:**
>
>    - Ngày đang chọn: sử dụng background màu primary, chữ trắng, dễ nhận diện.
>    - Ngày có lịch booking: đánh dấu bằng một indicator nhỏ, tinh tế.
>    - Ngày bình thường: background trắng hoặc neutral nhẹ, border mảnh.
>    - Hover có hiệu ứng nhẹ nhàng.
>    - Đảm bảo trạng thái selected và booking marker không bị nhầm lẫn.
>
> 4. **Thông tin ngày được chọn:**
>
>    - Giữ một dòng thông tin ngắn bên dưới date picker, ví dụ: `Thứ Bảy, 17/10/2026 · Ngày chụp GS-1020`.
>    - Typography rõ ràng, không quá lớn và không chiếm nhiều không gian.
>
> ### Visual Style
>
> - Clean, Minimalist, Modern Booking UI.
> - Background trắng.
> - Border màu xám nhạt.
> - Border radius khoảng 6–8px.
> - Typography gọn gàng, dễ đọc.
> - Spacing nhất quán.
> - Màu primary kế thừa từ design system hiện tại.
> - Hạn chế tối đa shadow và hiệu ứng trang trí.
>
> ### Responsive
>
> - Desktop: Các ngày hiển thị thành một hàng ngang như hình mẫu.
> - Mobile: Cho phép cuộn ngang nếu không đủ không gian, không làm vỡ layout.
>
> ### Ràng buộc
>
> - Chỉ redesign giao diện component Date Picker này.
> - Giữ nguyên toàn bộ logic chọn ngày, chuyển tuần/tháng, dữ liệu booking và các sự kiện tương tác hiện có.
> - Không hardcode ngày hoặc dữ liệu mẫu.
> - Không ảnh hưởng đến các component khác.
> - Tái sử dụng CSS variables/design tokens hiện tại nếu có.
>
> **Mục tiêu:** Tạo Date Picker nhỏ gọn, sạch sẽ, trực quan như hình mẫu thứ 2. Ưu tiên giảm chiều cao, loại bỏ thông tin dư thừa và giúp người dùng nhận biết ngày đang chọn chỉ trong nháy mắt. Không giữ lại thiết kế card ngày lớn của giao diện cũ.

### 2026-12-02 (Khánh) — remove redundant status banner and selector badge on /lich-chup

Sent with a screenshot of the Booking Selector section on `/lich-chup`.

> Có các text tôi thấy thừa như: 'GS-1022 đã đặt lịch ngày 18/10/2026 (14:00–16:00). Chọn ảnh và thanh toán 70% còn lại sau buổi chụp.', hay 'Đã đặt lịch' như vậy không càn thiết, Bạn check xem có phải đó là các thông tin cần thiết phải thể hiện không; nếu không thì bỏ đi dùm tôi

### 2026-12-02 (Khánh) — commit and update AI-LOG.md and brief.md

> Commit, cập nhật AI-LOG.md, brief.md đó là các rule

### 2026-12-02 (Khánh) — keep required statuses (`Đã gửi`, `Đã đặt lịch`) and remove redundant paid-deposit alert in `DepositCard`

> Chuẩn bị sang prompt làm việc, phải tuân thủ các rule. Các text như: 'Đã gửi', 'Đã đặt lịch', hay 'Đã thanh toán cọc 30% lúc 16:00, 12/10/2026.
>
> Thanh toán 70% chỉ mở sau khi buổi chụp hoàn thành và bạn lưu danh sách ảnh cần chỉnh.' Có phải là các text trong yêu cầu hay không, nếu không thì hãy bỏ nó đi

### 2026-12-02 (Khánh) — add blurred animated bill modal sheet for mobile and iPad on /lich-chup

> Bây giờ tôi muốn sửa 2 giao diện của mobile và ipad đó là thêm 1 button để hiện bill lên giống với 'Lịch chụp và phòng' kiểu animation lên còn đằng sau blur đi

### 2026-12-02 (Khánh) — switch /lich-chup to dark theme, admin-style logout icon, and top-right bill button

> Đầu tiên là sửa lại nút 'Đăng xuất' cho 3 responsively làm giống component bên 'admin'. Tiếp theo là button hoá đơn ở mobile và app chỉcần đẻ button và để lên góc trên bên phải trong ô block lịch chụp thôi. Và chỉnh lại theme là tối

### 2026-12-02 (Khánh) — make bill trigger icon-only on mobile and iPad

> Button 'Hoá đơn' chỉ đề button thôi không cần chữ 'Hoá đơn' luôn cho cả mobile ipad

### 2026-12-02 (Khánh) — redesign Booking Bill / Payment Details in Payment Record layout (dark theme)

Sent with the Payment Record reference image.

> Hãy redesign giao diện Bill/Payment Details hiện tại theo mẫu Payment Record đính kèm.
>
> **Yêu cầu:**
>
> - Học theo phong cách tối giản của mẫu: card trắng, nền sáng, bo góc mềm, shadow nhẹ, typography rõ ràng.
> - Sắp xếp lại bố cục gồm 3 phần chính: **Thông tin booking → Tổng quan thanh toán → Lịch sử giao dịch**.
> - Làm nổi bật số tiền còn lại 1.260.000đ, tiến độ thanh toán 30% và trạng thái thanh toán.
> - Giữ nguyên toàn bộ nội dung, dữ liệu và chức năng hiện có, đặc biệt là nút "Chọn ảnh & thanh toán 70%".
> - Responsive tốt cho Galaxy S21 (360px) và iPad (768px).
> - Không thay đổi logic nghiệp vụ, API, cách tính tiền hoặc các thành phần không liên quan.
>
> Hãy kiểm tra code hiện tại trước khi sửa, tái sử dụng component và design token sẵn có. Sau khi hoàn thành, chạy thử trên cả hai kích thước màn hình và báo cáo những file đã thay đổi.
>
> **Lưu ý:** Ưu tiên bám sát phong cách và cách phân cấp thông tin của ảnh tham khảo, không cần sao chép nguyên xi.
> Giữ theme tối

### 2026-12-02 (Khánh) — boost bill total contrast and trim duplicate non-rubric copy

> Ở trên thanh hoá đơn chỉnh lại độ tương phản của màu của giá tổng giá trị nó đang bị hơi chìm, Trên thanh đó thông tin nào cần thì hiện thị, không cần cũng không yêu cầu trong rubric thì bỏ đi thừa nhiều text quá

### 2026-12-02 (Khánh) — Stack payment status badges cleanly inside rounded lower bill cards

Sắp xếp lại layout cho 2 cụm text là: 'Đã thanh toán', 'Chưa thanh toán'. vì để bên dưới như hiện tại nó đang bị chồng layout. Vè Layout ở khung bên dưới phải được bo tròn giống ở trên

### 2026-12-02 (An) — review of Khánh's pull request #35 and its conflicts with main

> Review và xử lý conflict để merge PR 36 của Khánh, có lỗi gì thì sửa ở pr sau

(Khánh's pull request is #35, `fix/g7-audit`; #36 is An's G9 work.)

> Làm tiếp cho mình

### 2026-12-02 (An) — G9 laid out by An's rules, on a branch from main

> push cả hai và Phần sửa G9 theo năm điểm An đã chốt có thể bắt đầu trên một nhánh mới từ main luôn được không

The rules and An's decisions on the five open points are in the `brief.md` sections "2026-12-02 (An) — G9: rules for step 1 and the payment card, checked before fixing" to "2026-12-02 (An) — G9 points 4 and 5 as proposed; …" on `log/main-after-29` (#34).

### 2026-12-02 (An) — G9 on phones: the pinned pay bar over the footer; the cards unbalanced at 768 and 1280 px

With a 360 px screenshot of the pay bar covering the footer at the page's end:

> bản điện thoại khi bấm thanh toán bị cố định nên tràn xuống thấy chân trang luôn

With screenshots at 1280 and 768 px:

> bố cục card ở responsive 768 và 1280 nhìn không được cân đối

### 2026-12-02 (An) — pull request #35 merged; #36, #37 and #38 brought up to date

> đã merge #35, cập nhật ba PR còn lại

### 2026-12-02 (An) — which pull request Khánh merges next; #38 brought up to date

> mình nên nhờ Khánh merge tiếp pr nào

> cập nhật #38 đi, đang chưa merge được

### 2026-12-02 (An) — G1's package buttons and G11's time row on phones

> Hai chỗ ở G1 (nút chuyển gói nằm xa thẻ gói) và G11 (hai ô giờ mỗi ngày tách hai dòng ở 360px) làm luôn cho mình

(The G11 part is logged on `feature/g11-redesign`, with a pointer to this section.)

### 2026-12-02 (An) — G1: the package buttons back under the photos

> Không đồng ý với G1, chuyển về như cũ cho mình, nút hỏi studio về gói này mới cần chuyển sang phải

### 2026-12-02 (An) — #38 merged; #37 brought up to date

> đã merge #38, cập nhật #37 đi

### 2026-12-02 (Khánh) — G8 preview upload rule check & paired job-booking layout on /cong-viec

> Đọc hết tất cả các rule, và luôn tuần thủ AI-LOG.md, brief.md

> Có 1 thông tin trong staff đó là upload ảnh: 'Chấp nhận JPEG, PNG hoặc WebP, tối đa 5 MB.' Đây có phải yêu cầu trong rubric không

> Thay đổi lại layout cho đó là cùng 1 GS thì Makeup và booking phải nằm đối diện nhau để có thể check được, chứ hiện tại đang để list hết make up trước rồi tói booking thì không thể hiện đươjc


### 2026-12-02 (Khánh) — G8 equal-height paired cards, wider +N grid, and preview lightbox on /cong-viec

> Tôi đang cần hỏi 1 vấn đề đó là có cần phải hiện thị tất cả các ảnh ra hảnh không, hay chỉ cần hiện 3 ảnh sau đó bấm vào thì mới hiện ra hết luôn. Vì tôi muốn kiểu như 2 khung đối diện chiều cao phải bằng nhau nhưng hiện tại có quá nhiều hình nên nó bị dài xuống dưới

> Hãy chỉnh sửa giao diện danh sách công việc và khung ảnh xem trước theo các yêu cầu sau:
>
> 1. **Đồng bộ chiều cao:** Hai khung bên trái (thông tin công việc) và bên phải (ảnh booking) phải luôn có cùng chiều cao, kể cả khi booking chưa có ảnh hoặc có nhiều ảnh.
>
> 2. **Mở rộng khung ảnh:** Tăng chiều rộng và không gian hiển thị của khung bên phải để chứa được nhiều ảnh hơn. Tối ưu layout dạng grid, ảnh có kích thước đồng đều và không bị méo.
>
> 3. **Xử lý nhiều ảnh:** Nếu số ảnh vượt quá số ảnh hiển thị, đặt overlay trên ảnh cuối cùng với biểu tượng `+N` để cho biết còn bao nhiêu ảnh. Có thể nhấn để xem toàn bộ.
>
> 4. **Hiệu ứng xem ảnh:** Khi nhấn vào một ảnh, mở giao diện Lightbox/Modal với hiệu ứng phóng to và fade-in mượt mà, tham khảo hình 2. Trong giao diện này:
>    - Có ảnh lớn ở giữa và danh sách thumbnail phía dưới.
>    - Có nút chuyển ảnh trước/sau.
>    - Khi chuyển ảnh, sử dụng hiệu ứng slide hoặc fade mượt mà, không chuyển ảnh đột ngột.
>    - Có thể đóng bằng nút X hoặc phím Escape.
>
> **Lưu ý:** Giữ nguyên logic nghiệp vụ, dữ liệu và các chức năng hiện tại. Chỉ cải thiện layout, trải nghiệm xem ảnh và animation. Đảm bảo responsive và không làm ảnh hưởng đến các thành phần khác.


### 2026-12-02 (Khánh) — G8 drag-and-drop upload dropzone and fixed footer on /cong-viec

> Hãy phân tích và chỉnh sửa UI/UX theo các yêu cầu sau:
>
> 1. **Khu vực tải ảnh xem trước:** Thay giao diện Choose File mặc định bằng một khu vực Upload hiện đại với khung viền nét đứt (dashed border), bo góc nhẹ, màu sắc tinh tế. Hỗ trợ cả hai thao tác: click để chọn file và kéo thả (drag & drop). Có trạng thái hover, hiển thị icon, hướng dẫn ngắn và preview ảnh sau khi tải lên. Giữ nguyên chức năng upload hiện tại, hỗ trợ JPEG, PNG, WebP và giới hạn 5 MB.
>
> 2. **Footer cố định:** Khi chuyển đổi giữa các bộ lọc "Tất cả", "Chưa bắt đầu", "Đang làm", "Hoàn thành", footer hiện đang bị thay đổi vị trí hoặc không được cố định nhất quán. Hãy kiểm tra và xử lý để footer luôn nằm cố định ở cùng một vị trí như giao diện "Tất cả", không bị nhảy lên xuống khi số lượng nội dung thay đổi. Nội dung chính cần cuộn độc lập, không để footer che khuất dữ liệu.
>
> **Lưu ý:** Giữ nguyên logic nghiệp vụ và các chức năng hiện có. Ưu tiên giao diện hiện đại, responsive, animation chuyển trạng thái mượt mà và tuân thủ cấu trúc UI hiện tại. Hãy kiểm tra trên cả mobile và desktop sau khi hoàn thành.


### 2026-12-02 (Khánh) — G8 right-align preview upload button

> Cho nút tải ảnh xem trước qua lề bên phải


### 2026-12-02 (Khánh) — G8 pagination question and multi-file preview upload queue

> Hiện tại có 1 vấn đè đó là nếu 'Tất cả' quá dài thì không đượcc, tôi muốn làm phân trang chỉ là không biết nếu làm phân trang như vậy thì khi chấm bài AI có chấm được hết nội dung không

> Trong phần chọn ảnh, hay drag drog thì cho phép thêm nhiều ảnh 1 lúc.


### 2026-12-02 (Khánh) — G8 contain scroll-box overflow so footer stays fixed across all filters

> Footer đang bị lỗi ở các filter khác chỉnh lại giống 'Đang làm' cho các filter còn lại


### 2026-12-02 (Khánh) — G8 clarify multi-file limits and raise per-image preview upload limit to 20 MB

> Tôi có 1 câu hỏi là khi thêm nhiều ảnh cùng lúc thì có giới hạn bao nhiêu ảnh không, giới hạn Mb mỗi ảnh là bao nhiêu; hay là tổng tất cả các ảnh phải dưới 5Mb

> Thay đổi chất lượng mỗi ảnh lên thành 20Mb, nếu có liên quan đến các file docs với con số 5Mb cũ thì nâng lên thành 20Mb hết

### 2026-12-02 (An) — reviews of #26, #35 and #40; the fixes go into #40

> Bản approve bù cho PR #24 đã làm rồi
> pr#26 mình cần review để làm làm các chỗ còn sót
> pr#35 cũng cần review
> pr#40 cũng cần review
> mình nghĩ nên sửa chung các lỗi nếu có vào pr#40 luôn vì các pr kia đã close

### 2.75 First look at PR #24 (2026-11-30)

2.63–2.65 are left for PR #24, whose 2.62–2.64 clash with 2.62 above.

> kiểm tra pr#24

> đăng review request changes lên PR #24

> khánh đã sửa xong, review lại PR #24

> đăng review request changes lên PR #24

> khánh đã sửa xong, review lại PR #24

### 2.76 First look at PR #26 (2026-12-01)

> check pr#26 cho mình

> làm nốt cho mình

### 2.77 Merge order of the open pull requests; PR #33 in the browser (2026-12-02)

> mình đang có vài pr đang open, bạn xem thử nên merge theo thứ nào nào cho an toàn và không ảnh hưởng đến quá trình làm

> kiểm #33 trên trình duyệt trước

### 2.78 #37 merged; the log branch brought up to date and pushed (2026-12-02)

> đã merge #37, gộp nhánh log vào main rồi push

### 2026-12-02 (An) — PR #40 approved

> merge được luôn không cần Khánh sửa gì à

> đăng approve lên #40

### 2026-12-02 (An) — #40 merged; the log branch brought together with main

> đã merge #40, gộp nhánh log vào main rồi push

### 2026-12-02 (An) — G6 whole flow checked; the customer's page after a 409

> mình muốn kiểm tra lại toàn luồng G6 hoạt động đúng chưa, trong lúc làm mình thấy có vẻ có chỗ chưa ổn

After the findings were reported:

> đúng các chỗ trên, mình cũng cần kiểm tra lại contract và mock nữa

After the contract and mock were compared:

> có thể sửa, phần cần hỏi PO mình có thể tự quyết định nhưng giải thích rõ lại cho mình

### 2026-12-02 (An) — G6 by hand; the chat box: Enter sends, the box grows to a third of the chat

> làm sao để test G6 trên giao diện

With the preview's proxy error pasted:

> AggregateError [ECONNREFUSED]:
>     at internalConnectMultiple (node:net:1134:18)
>     at afterConnectMultiple (node:net:1715:7) (x3)
> mình mở hai trình duyệt nhưng không vào được

> composer khi bấm enter không gửi mà bị xuống dòng là đúng hay sai quy định

With a screenshot of a chat composer whose box has grown over several lines with a thin scrollbar:

> sửa lại làm theo kiểu enter thì gửi và nội dung tin nhắn dài thì mở rộng như ảnh sao cho tối đa chỉ chiếm 1/3 main chat, nếu hơn thì dùng thanh trượt theo thiết kế chứ không phải mặc định, tham khảo cách như ảnh

### 2026-12-02 (An) — the chat box's buttons at its foot

With a screenshot of the grown box, the note and send buttons beside its first line:

> nút gửi vẫn phải bám ở phía dưới chứ, giờ nó lại bị nhảy lên trên theo

### 2026-12-02 (An) — no refresh between two browsers: kept as designed

> mình còn thắc mắc là khi test bằng cách mở hai trình duyệt thì khi nhắn tin và gửi thì phải refresh mới thấy tin nhắn thì có phải lỗi không, kiểm tra

After the check:

> Giữ nguyên

### 2026-12-02 (An) — the Admin's menu on phones as the customer's; Đăng xuất in the menu

With screenshots of the Admin's header at 360, 768 and 1280 px, the customer's logout icon and Menu button, and the customer's open menu:

> trang admin ở kích thước điện thoại chưa có menu như trang khách, bạn xem trang khách để sửa lại cho đồng bộ, mình nghĩ logout ở 360 768 nên để vào trong menu luôn và nên để chữ cho đồng bộ cấu trúc của menu được không

### 2026-12-02 (An) — push and open the two pull requests; a retest plan and a self-assessment before hand-in

> push và mở PR, chuẩn bị kế hoạch test lại toàn bộ để chuẩn bị nộp, đánh giá thử theo thang điểm

### 2026-12-02 (An) — raise the total a little; check the DOM and W3C thoroughly

With pull requests #42 and #43 not mergeable yet:

> pr 42 43 chưa merge được, bạn xem nâng tổng điểm lên xíu được không, cần cải thiện gì thì cải thiện

While the checks ran:

> kiểm tra kỹ lại dom và w3c

> phiên sau nhắc mình kiểm tra độ tương phản, cỡ chữ, ...
