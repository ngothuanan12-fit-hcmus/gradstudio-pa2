# Payments

Deposit (30%, step G7) and remainder (70%, step G9) payments through the **VNPay sandbox** (PA#4, rule R8). `POST /api/payments` makes a `pending` payment and answers its `paymentUrl`, the signed VNPay page the customer is sent to. VNPay sends the browser back to `VNP_RETURN_URL` (`/thanh-toan/ket-qua`) with its `vnp_*` result parameters; the client passes them to `POST /api/payments/vnpay/return`, and the server moves the payment and the booking only after it has checked VNPay's signature. No endpoint records a result without that signature.

**The signature.** Both ways, `vnp_SecureHash` is HMAC-SHA512 with `VNP_HASH_SECRET` over every other `vnp_` parameter (without `vnp_SecureHashType`), sorted by name and written `name=value` joined with `&`, each value URL-encoded with `+` for a space. The secret and the merchant code (`VNP_TMN_CODE`) live only in `server/.env` and `marking.env`.

**The amount.** The server computes it from the booking's package (30% or 70%); an `amount` in a request body is ignored. `vnp_Amount` is that amount times 100.

**Rules (R1, brief section 3, product owners' decisions, and team reading of G9):**
1. A booking's time, staff, and room are held **only after the 30% deposit succeeds** and the resources are checked again against already-booked slots (*Đã đặt lịch*). Costume stock is not checked ([2026-11-22 answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798)). Because changing opening hours leaves existing bookings as they are ([2026-11-28 part II, answer 4](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108)), deposit checkout and deposit completion check people and rooms only (`checkHours: false` in `04-schedule.md`).
2. When a deposit succeeds on a free slot, the booking moves from *Chờ cọc 30%* to *Đã đặt lịch*, and its make-up and shoot blocks are added to `busy` so the clash check (`03-conversations.md`, `04-schedule.md`, `05-bookings.md`) sees them.
3. **Concurrent second-customer deposit ([product owners](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798)):** if two bookings in *Chờ cọc 30%* reach checkout together for overlapping resources and the first customer pays first, when the second customer's deposit finishes (a signed successful result at `POST /api/payments/vnpay/return`), the payment is still recorded as **`succeeded`** (never `failed`) and `booking.payment.depositStatus` becomes **`paid`** (preventing paying twice, `409`), while the booking **keeps status *Chờ cọc 30%*** (no blocks added to `busy`) and `payment.message` explains that the slot is already held by another customer. No auto-refund happens: the Admin refunds outside the system, cancels the booking, or — per the product owners ([2026-11-28 part I](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858446627187468)) — agrees on a new free time with the customer and moves the booking via `PATCH /api/bookings/:id` (`05-bookings.md`), which transitions the booking to *Đã đặt lịch*, adds its blocks to `busy`, and unlocks the remaining 70% payment (`GS-1025` illustrative example in `05-bookings.md`; verified end to end on its own fresh mock process in `test/mock.test.mjs`).
4. **Failed payments & retries ([product owners](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798)):** when a signed result says the payment failed or was cancelled (`vnp_ResponseCode` or `vnp_TransactionStatus` other than `00`), the booking keeps its status (*Chờ cọc 30%* or *Đã đặt lịch* waiting for 70%), with message `"Thanh toán không thành công, booking vẫn chờ cọc."` (deposit) or `"Thanh toán không thành công, booking vẫn chờ thanh toán 70% còn lại."` (remainder), and unlimited retries via `POST /api/payments`. An amount already `paid` answers `409`.
5. **Team reading of step G9 in the brief & product owners' 2026-11-27 decision ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622)):** the remaining 70% follows the order *chọn ảnh → trả 70% → Nhận ảnh*. Paying `remainder` (`POST /api/payments`, and a successful result at `POST /api/payments/vnpay/return`) requires: (1) booking in *Đã đặt lịch* with `depositStatus === "paid"`, (2) the booking's `shoot` job (`role === "shoot"` in `08-jobs.md`) has status *Hoàn thành*, and (3) a saved photo selection (`09-gallery.md`) with `remainderStatus !== "paid"`. If the `shoot` job is not *Hoàn thành*, the API answers `409` (`"Buổi chụp chưa hoàn thành, chưa thể thanh toán 70% còn lại."`); if no photo selection is saved yet, the API answers `409` (`"Cần chọn ảnh trước khi thanh toán 70% còn lại."`). When a remainder payment succeeds, `payment.remainderStatus` becomes `paid`; the booking stays *Đã đặt lịch* until *Nhận ảnh* (`09-gallery.md`).
6. **15-minute payment expiry ([2026-11-28 time-limit reply](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28865135763185221&reply_comment_id=28865342853164512)):** every `Payment` has `expiresAt = createdAt + 15 phút`, and the same moment is sent to VNPay as `vnp_ExpireDate` (product owners: the limit in the system matches the one sent to the gateway). These two moments use the real clock, as VNPay does, not `APP_NOW`. While a booking has an unexpired `pending` payment of a kind, `POST /api/payments` for the same kind answers `409` `"Đang có giao dịch chờ thanh toán đến HH:MM."` and the customer continues that payment with its `paymentUrl`; `PATCH /api/bookings/:id` and `POST /api/bookings/:id/cancel` refuse with `409` stating the time (`05-bookings.md`). After `expiresAt` the payment is `failed` (`"Giao dịch đã hết hạn thanh toán (15 phút)."`). Closing the tab does not fail a payment.
7. **A result that arrives after expiry (product owners, 2026-12-10, [round 2 answer 2](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28912925911739539&reply_comment_id=28932811376417659) and [round 1 answer 3](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28996119823420147&reply_comment_id=28996873053344824)):** judged by when the server receives the verified result. The payment stays `failed`, the booking does not change and the answer is `409`; when the result says the money was taken, the payment records `receivedLateAmount` and `receivedLateAt` so the Admin can refund it outside the system. That money counts for neither the deposit nor the remainder.
8. **The same result twice** (a reload, the Back button): the second answer is `200` with the same payment and booking, and nothing is applied again. A successful result for a still-valid payment of a booking that is `Đã hủy` is recorded as `succeeded` with the deposit or remainder `paid`, the booking stays `Đã hủy`, and the message says the studio refunds outside the system.

## Before the examples

Each contract file is run on its own fresh seed. The seed has no conversation for Linh and no GS-1024: `03-conversations.md` opens `c-linh`, where Linh agrees to the free time Thảo proposes, and `05-bookings.md` creates GS-1024 from it (step G6). The examples below pay for GS-1024 while it is *Chờ cọc 30%*, so this file first makes it through the API, with the same requests as those two files.

Linh asks about 24/10 at 09:00, with make-up, which opens `c-linh`:

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"text": "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?", "request": {"serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "date": "2026-10-24", "time": "09:00", "people": 1, "extras": [{"extraId": "makeup"}]}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "status": "Chưa trả lời", "lastMessage": {"from": "customer", "text": "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?", "at": …}, "updatedAt": …, "bookingId": null, "messages": […]}
```

Thảo proposes the free time (Mai is busy 08:00–12:00):

```http
POST /api/conversations/c-linh/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "status": "Đang tư vấn", "lastMessage": {"from": "studio", "text": "Studio đề xuất ngày 24/10/2026: makeup 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B.", "at": …}, "updatedAt": …, "bookingId": null, "messages": […]}
```

Linh agrees; the conversation is *Đã chốt lịch*:

```http
POST /api/conversations/c-linh/proposals/pr-1/answer
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"answer": "agree"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "status": "Đã chốt lịch", "lastMessage": {"from": "customer", "text": "Đồng ý lịch đề xuất.", "at": …}, "updatedAt": …, "bookingId": null, "messages": […]}
```

Thảo creates GS-1024 from it, in *Chờ cọc 30%*:

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId": "c-linh", "serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "sessionType": "Tốt nghiệp cá nhân", "people": 1, "makeupStaffId": "u-mai", "shootStaffId": "u-tuan", "editStaffId": "u-tuan", "extras": [{"extraId": "makeup"}]}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "GS-1024", "conversationId": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "admin": {"id": "u-thao", "name": "Thảo"}, "serviceId": "tot-nghiep", "serviceName": "Tốt nghiệp", "packageId": "tot-nghiep-premium", "packageName": "Gói Tốt nghiệp Premium", "durationMinutes": 120, "editedPhotos": 30, "sessionType": "Tốt nghiệp cá nhân", "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "r-b", "roomName": "Phòng B"}, "edit": {"staffId": "u-tuan", "staffName": "Tuấn"}, "status": "Chờ cọc 30%", "pricing": {"items": [{"label": "Gói Tốt nghiệp Premium", "amount": 1800000}], "total": 1800000, "deposit": 540000, "remainder": 1260000}, "payment": {"depositStatus": "unpaid", "depositPaidAt": null, "remainderStatus": "unpaid", "remainderPaidAt": null}, "fileLink": null}
```

## Objects

**Payment**

| Field | Type | Notes |
|---|---|---|
| `id` | string | `pay-…` |
| `bookingId` | string | e.g. `GS-1024` |
| `customerId` | string | Owner of the booking |
| `kind` | string | `deposit` (30%) or `remainder` (70%) |
| `amount` | integer | Computed by the API from the booking's `pricing` (`540000` or `1260000` for `GS-1024`) |
| `status` | string | `pending`, `succeeded`, or `failed` |
| `message` | string or `null` | Vietnamese outcome message once `succeeded` or `failed` |
| `createdAt` | string | ISO 8601 with offset |
| `expiresAt` | string | ISO 8601 with offset (`createdAt + 15 minutes`) |
| `completedAt` | string or `null` | ISO 8601 with offset once finished |
| `paymentUrl` | string or `null` | The signed VNPay page while the payment is `pending` and unexpired; `null` once finished |
| `receivedLateAmount` | integer or `null` | Money a verified result brought after expiry (rule 7) |
| `receivedLateAt` | string or `null` | When that result arrived |

**Result response**: `{ "payment": <Payment>, "booking": <Booking> }`.

## GET /api/payments

Who: a customer (their own payments) or the Admin (all payments). Newest first.

Query:

| Parameter | Type | Required | Limits |
|---|---|---|---|
| `bookingId` | string | no | filter to one booking (`404` if another customer's booking) |

Success: `200` with a list of payment objects.

Errors: `401` without a token; `403` for staff or Superadmin; `404` if `bookingId` belongs to another customer or does not exist.

## POST /api/payments

Who: the booking's customer. Starts a new `pending` payment attempt (`deposit` or `remainder`) for a booking.

Body:

| Field | Type | Required | Limits |
|---|---|---|---|
| `bookingId` | string | yes | an existing booking owned by the caller |
| `kind` | string | yes | `deposit` or `remainder` |

Success: `201` with the new `pending` payment object.

Errors:

| Status | `code` | When | `fields` or `details` |
|---|---|---|---|
| `400` | `VALIDATION_ERROR` | missing `bookingId` or invalid `kind` | `bookingId`: "Chọn booking."; `kind`: "Chọn thanh toán cọc hoặc phần còn lại." |
| `401` | `UNAUTHENTICATED` | no token | — |
| `403` | `FORBIDDEN` | not a customer | — |
| `404` | `NOT_FOUND` | unknown booking or another customer's booking | — |
| `409` | `CONFLICT` | booking is *Đã hủy* or *Hoàn thành*; booking already has an active (unexpired) `pending` payment; `deposit` already `paid`; `remainder` requested before *Đã đặt lịch* (`deposit` unpaid or concurrent clash left slot unheld), while `shoot` job (`08-jobs.md`) is not *Hoàn thành*, before a photo selection is saved, or already `paid`; `amount` is `null`; or resources now clash on `deposit` before opening checkout | `details` (`conflicts`, `freeTime`) on a pre-checkout clash |

Another customer cannot pay for GS-1022 (`linh` vs `customer2`):

```http
POST /api/payments
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1022", "kind": "remainder"}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

Only a customer initiates payment (`thao` is Admin):

```http
POST /api/payments
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"bookingId": "GS-1024", "kind": "deposit"}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

Invalid payment kind:

```http
POST /api/payments
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024", "kind": "full"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"kind": "Chọn thanh toán cọc hoặc phần còn lại."}}}
```

Cannot pay remainder before deposit (`GS-1024` is still *Chờ cọc 30%*):

```http
POST /api/payments
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024", "kind": "remainder"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Cần thanh toán cọc 30% trước khi thanh toán phần còn lại."}}
```

Linh starts her first 30% deposit attempt for GS-1024 (`540.000đ`):

```http
POST /api/payments
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024", "kind": "deposit"}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "pay-1", "bookingId": "GS-1024", "customerId": "u-linh", "kind": "deposit", "amount": 540000, "status": "pending", "message": null, "createdAt": …, "expiresAt": …, "completedAt": null, "paymentUrl": …, "receivedLateAmount": null, "receivedLateAt": null}
```

## GET /api/payments/:id

Who: the payment's customer, or the Admin. Another customer's payment answers `404`.

Success: `200` with the payment object.

Errors: `401` without a token; `403` for staff or Superadmin; `404` for an unknown id or another customer's payment.

Linh reads her pending payment; its `paymentUrl` takes her back to VNPay:

```http
GET /api/payments/pay-1
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "pay-1", "bookingId": "GS-1024", "customerId": "u-linh", "kind": "deposit", "amount": 540000, "status": "pending", "message": null, "createdAt": …, "expiresAt": …, "completedAt": null, "paymentUrl": …, "receivedLateAmount": null, "receivedLateAt": null}
```

Another customer cannot read Linh's payment:

```http
GET /api/payments/pay-1
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

Cannot start a second payment while `pay-1` is still `pending` and unexpired:

```http
POST /api/payments
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"bookingId": "GS-1024", "kind": "deposit"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": …}}
```

## POST /api/payments/vnpay/return

Who: the payment's customer. Applies VNPay's result, passed on by the page VNPay sent the browser back to. Safe to send again (rule 8).

Body: the `vnp_*` parameters of the return URL, as a JSON object of strings.

| Field | Type | Required | Limits |
|---|---|---|---|
| `vnp_TxnRef` | string | yes | the reference of a payment the server made (it starts with the payment's id) |
| `vnp_Amount` | string | yes | the amount times 100 |
| `vnp_ResponseCode` | string | yes | `00` for success |
| `vnp_TransactionStatus` | string | yes | `00` for success |
| `vnp_SecureHash` | string | yes | the signature above |
| other `vnp_*` | string | no | signed with the rest |

Success: `200` with `{ "payment", "booking" }`, for a successful or a failed result.

Errors:

| Status | `code` | When | `fields` |
|---|---|---|---|
| `400` | `VALIDATION_ERROR` | a parameter is missing or not a string, the signature does not match, or the merchant code is another one | `vnp_SecureHash`: "Kết quả thanh toán không hợp lệ." |
| `401` | `UNAUTHENTICATED` | no token | — |
| `403` | `FORBIDDEN` | not a customer | — |
| `404` | `NOT_FOUND` | no payment with this `vnp_TxnRef`, or another customer's | — |
| `409` | `CONFLICT` | the amount is not the payment's; the payment expired (rule 7); the booking is *Hoàn thành*; that part was already paid by another payment | — |

A signed result cannot be written as a fixed example (it depends on the secret and the moment), so the examples show the refusals; the tests in `server/test/` sign successful ones.

A result without a signature:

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

A signature that does not match:

```http
POST /api/payments/vnpay/return
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"vnp_TxnRef": "pay-1", "vnp_Amount": "54000000", "vnp_ResponseCode": "00", "vnp_TransactionStatus": "00", "vnp_SecureHash": "00"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"vnp_SecureHash": "Kết quả thanh toán không hợp lệ."}}}
```

Without a token:

```http
POST /api/payments/vnpay/return
Content-Type: application/json

{"vnp_TxnRef": "pay-1", "vnp_SecureHash": "00"}
```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"error": {"code": "UNAUTHENTICATED", "message": "Bạn cần đăng nhập."}}
```

Minh Anh lists her payments for GS-1022 (newest first):

```http
GET /api/payments?bookingId=GS-1022
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "pay-gs-1022-deposit", "bookingId": "GS-1022", "customerId": "u-customer2", "kind": "deposit", "amount": 540000, "status": "succeeded", "message": …, "createdAt": …, "expiresAt": …, "completedAt": …, "paymentUrl": null, "receivedLateAmount": null, "receivedLateAt": null}]
```

## Changes

- 2026-11-21 — First version. No client code calls these endpoints yet.
- 2026-11-22 — Require a saved photo selection (`selections` from `09-gallery.md`) before paying the remaining 70% under the team's reading of G9 (replacing GS-1022's remainder-success example with the `409` refusal before selection), align test gateway route names to `/thanh-toan/:paymentId` and `/thanh-toan/:paymentId/ket-qua` (`FRONTEND.md` section 4), state the browser gateway-result assumption explicitly, and replace mixed-English validation messages (`fields.kind` and `fields.result`) with Vietnamese (PR #5 review & agreed items 5, 7). No client code calls these endpoints yet.
- 2026-11-22 — Adopt the product owners' answers ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798)): drop costume stock re-checking, update failed payment messages (`"Thanh toán không thành công, booking vẫn chờ cọc."` / still waiting for 70%), record a second concurrent customer's clashing deposit as `succeeded` (`depositStatus: "paid"`, `409` on retry) while keeping booking status *Chờ cọc 30%* with the conflict reason in `payment.message`, and align GS-1024's `pricing` example to the updated `05-bookings.md` shape. No client code calls these endpoints yet.
- 2026-11-23 — Clarify under Rule 3 (team assumption, follow-up question for product owners) that moving a deposit-paid unheld booking to a free slot via `PATCH /api/bookings/:id` (`05-bookings.md`) promotes it to *Đã đặt lịch*, adds `busy` blocks, and unlocks the 70% remainder payment (PR #6 review follow-up). No client code calls `remainder` recovery yet (`G7`/`G9`/`G10`).
- 2026-11-28 — Require the booking's `shoot` job (`08-jobs.md`) to have status *Hoàn thành* on both `POST /api/payments` (`kind: "remainder"`) and `POST /api/payments/:id/result` (`result: "success"` for `remainder`), returning `409 CONFLICT` (`"Buổi chụp chưa hoàn thành, chưa thể thanh toán 70% còn lại."`) otherwise per the product owners' 2026-11-27 decision; add a `409` example on `GS-1024`.
- 2026-11-28 — Cite product owners' [2026-11-28 part I](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858446627187468) confirming concurrent deposit rescheduling under Rule 3 and [part II, answer 4](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108) that deposit checks look at people and rooms only without re-checking opening hours (PR #10 review).
- 2026-11-29 — Add `expiresAt` (`createdAt + 15 minutes`) to `Payment`; refuse duplicate `pending` payments (`409` `"Đang có giao dịch chờ thanh toán đến HH:MM."`), auto-fail expired `pending` payments, and refuse late `POST /api/payments/:id/result` after expiry with `409` per [2026-11-28 time-limit reply](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28865135763185221&reply_comment_id=28865342853164512); record late `success` on a `Đã hủy` booking as `succeeded` (`depositStatus`/`remainderStatus` `"paid"`) while keeping `booking.status === "Đã hủy"` per [2026-11-28 part I](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858446627187468); add `edit` to `GS-1024` `Booking` examples.
- 2026-12-13 — PA#4, R8: payments go through the VNPay sandbox. `POST /api/payments` answers `paymentUrl`; `POST /api/payments/vnpay/return` applies a result only after checking VNPay's signature; `POST /api/payments/:id/result` (the PA#3 test gateway, an unsigned result) is removed. `Payment` gains `paymentUrl`, `receivedLateAmount`, `receivedLateAt`; the same result twice answers the same (was `409`); a result after expiry records the money received late (product owners, 2026-12-10). A payment's `createdAt`, `expiresAt` and its 15 minutes, and the dates sent to VNPay, use the real clock, not `APP_NOW`: the sandbox refuses a request dated by `APP_NOW` (`code=15`). The mock and the client follow in the same pull request and the next.
- 2026-12-21 — The PA#4 marking runs each contract file on its own fresh seed (rubric, how it is marked, step 5), and the seed has neither `c-linh` nor GS-1024. This file now starts with *Before the examples*: the three requests of `03-conversations.md` that open `c-linh` and agree to the free time (`pr-1`), and the request of `05-bookings.md` that creates GS-1024 (*Chờ cọc 30%*), sent through the API. A signed VNPay result is still shown only by its refusals. No endpoint, field or rule changes.
