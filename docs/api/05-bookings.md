# Bookings

What the Admin and customer do with bookings: create a booking once the customer agrees in chat (`03-conversations.md`, step G6), read bookings and payment status (steps G7, G10), reschedule or cancel with the clash check at the new time, and add the final file link (step G10). Deposits and remainders are in `06-payments.md`; previews, photo selection, and *Nhận ảnh* are in `09-gallery.md`.

Only bookings in *Đã đặt lịch* hold staff and rooms (R1). Creating a booking starts it in *Chờ cọc 30%* and links it to the conversation (`bookingId`), without holding any slot yet; the slot is held only when the 30% deposit succeeds (`06-payments.md`).

**Product owner decisions, team assumptions, and sample data.** Per the product owners' answers ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798)):
1. A cancelled booking's status is *Đã hủy* (seen by the Admin and customer). Only the Admin cancels, from *Chờ cọc 30%* or *Đã đặt lịch* (*Hoàn thành* answers `409`); cancelling frees staff and rooms and removes reminders. When a booking is cancelled, the conversation linked to that booking keeps status *Đã chốt lịch* (it neither reverts to *Đang tư vấn* nor moves to *Hoàn thành*; 2026-11-27 [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622)). There is no refund tracking in the system: the booking keeps what was paid in `payment`, and the studio refunds outside the system. Rescheduling checks availability at the new time without the customer agreeing again; normally the status stays unchanged (unpaid *Chờ cọc 30%* stays *Chờ cọc 30%*; *Đã đặt lịch* stays *Đã đặt lịch*), while reminders and jobs update. Per the product owners ([2026-11-28 part I](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858446627187468)), if a booking's 30% deposit is already `paid` but the booking stayed *Chờ cọc 30%* because another customer paid first for the same slot (`06-payments.md` rule 3), moving it to a free time via `PATCH /api/bookings/:id` transitions it to *Đã đặt lịch*, adds its blocks to `busy`, and creates its pending reminder and assigned jobs.
2. Extras have no price of their own: a booking costs its package's price (`pack.price * people` when `pack.priceUnit` is `"người"`, otherwise `pack.price`), computed by the server. The Admin cannot edit or discount a price. Extras are recorded only so the Admin can plan make-up staff and prepare costumes; costume stock is not checked. Per the product owners ([2026-11-29 answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28889064580792339&reply_comment_id=28891001313931999)), every package may record Makeup and Thuê trang phục at no price, and costumes are recorded only without checking stock.
3. For a class yearbook (`Kỷ yếu lớp`, `350.000đ/người`), per the product owners' 2026-11-27 decision ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28854602184238579)), the customer or class representative enters the estimated head count in the booking request, the Admin confirms `people` (integer `1` to `200`) when creating the booking, the server computes total and 30% deposit from `people` (no manual price entry), and `people` is locked once the 30% deposit is paid (editable only while *Chờ cọc 30%* with `depositStatus === "unpaid"`).

## Before the examples

Each contract file is run on its own fresh seed. The seed has no conversation for Linh: `03-conversations.md` opens `c-linh`, and there Linh agrees to the free time Thảo proposes (step G6). The examples below create GS-1024 from that agreed conversation, so this file first makes it through the API, with the same requests as `03-conversations.md`.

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

## Statuses

| Status | When |
|---|---|
| `Chờ cọc 30%` | Created from an agreed conversation; slot is not held yet |
| `Đã đặt lịch` | 30% deposit succeeded (`06-payments.md`); slot is held |
| `Hoàn thành` | Customer received the final files via *Nhận ảnh* (`09-gallery.md`) |
| `Đã hủy` | Cancelled by the Admin (product owners' decision); held blocks released, reminders removed, paid amounts stay in `payment` |

## Objects

**Booking**

| Field | Type | Notes |
|---|---|---|
| `id` | string | `GS-1024`, sequential from `GS-1020` in the seed |
| `conversationId` | string or `null` | Conversation that created it (`c-linh` for `GS-1024`) |
| `customer` | object | `{ "id", "name" }` |
| `admin` | object | `{ "id", "name" }`, the Admin handling it |
| `serviceId`, `serviceName` | string | From `02-catalogue.md` |
| `packageId`, `packageName` | string | From `02-catalogue.md` |
| `durationMinutes` | integer or `null` | From the package (`120` for Premium) |
| `editedPhotos` | integer or `null` | From the package (`30` for Premium) |
| `sessionType` | string | e.g. `"Tốt nghiệp cá nhân"` |
| `people` | integer | Confirmed head count (1 to 200) |
| `extras` | list | Each `{ "extraId", "name", "modelId", "modelName", "size", "quantity" }` (`modelId`, `modelName`, `size` are `null` except for a costume) |
| `date` | string | `YYYY-MM-DD` |
| `makeup` | object or `null` | `{ "from", "to", "staffId", "staffName" }` |
| `shoot` | object | `{ "from", "to", "staffId", "staffName", "roomId", "roomName" }` |
| `edit` | object | `{ "staffId", "staffName" }`, assigned photo editor |
| `status` | string | One of the four statuses above |
| `pricing` | object | `{ "items": [{ "label", "amount" }], "total", "deposit", "remainder" }` (amounts in integer đồng, computed by the API from the package price and `people`; extras add `0đ`) |
| `payment` | object | `{ "depositStatus", "depositPaidAt", "remainderStatus", "remainderPaidAt" }`; status is `unpaid` or `paid`, timestamps are ISO 8601 with offset or `null` |
| `fileLink` | string or `null` | Final delivery URL added by the Admin in step G10 |

## POST /api/bookings

Who: the Admin (step G6, Admin side). Creates a booking from a conversation whose latest proposal was agreed by the customer (*Đã chốt lịch*) and that does not have a booking yet. Checks for clashes (`04-schedule.md` rules) against currently held bookings before creating. Per the product owners ([2026-11-28 parts III–IV](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858454523853345)), the Admin assigns staff per job (`makeupStaffId`, `shootStaffId`, `editStaffId`). Starts the booking in *Chờ cọc 30%* (`payment.depositStatus` = `unpaid`) and sets `conversation.bookingId`.

Body:

| Field | Type | Required | Limits |
|---|---|---|---|
| `conversationId` | string | yes | an existing conversation in *Đã chốt lịch* with `bookingId` `null` |
| `serviceId` | string | yes | a service's id |
| `packageId` | string | yes | a package of that service |
| `sessionType` | string | no | 1 to 100 characters; defaults to the service's `name` |
| `people` | integer | yes | 1 to 200 |
| `makeupStaffId` | string or `null` | no | valid `staff` user id; used for `makeup` when the agreed proposal has `makeup` (defaults to `proposal.makeup.staffId`); ignored when `proposal.makeup` is `null` |
| `shootStaffId` | string | no | valid `staff` user id; defaults to `proposal.shoot.staffId` |
| `editStaffId` | string | yes | valid `staff` user id for the post-production `edit` job (does not block `checkSchedule`) |
| `extras` | list | no | each `{ "extraId", "modelId", "size", "quantity" }`; `modelId` and `size` required for a costume; `quantity` integer 1 to 200 (default `1`) |

Success: `201` with the new booking object.

Errors:

| Status | `code` | When | `fields` or `details` |
|---|---|---|---|
| `400` | `VALIDATION_ERROR` | missing or invalid fields | `conversationId`, `serviceId`, `packageId`, `sessionType`, `people`, `makeupStaffId`, `shootStaffId`, `editStaffId`, `extras` |
| `401` | `UNAUTHENTICATED` | no token | — |
| `403` | `FORBIDDEN` | not the Admin | — |
| `404` | `NOT_FOUND` | unknown conversation | — |
| `409` | `CONFLICT` | conversation is not *Đã chốt lịch* (`"Khách chưa đồng ý lịch đề xuất."`, or `"Khách đã gửi yêu cầu đổi giờ."` when its latest proposal is `voided` because the customer's booking request changed the time, `03-conversations.md`), already has a booking, or the agreed time now clashes with held bookings | `details` (`conflicts`, `freeTime`) when a clash occurs |

Refused when the customer has not agreed to a proposed time yet (`c-uyen`, R2):

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId": "c-uyen", "serviceId": "ky-yeu", "packageId": "ky-yeu-lop", "people": 25, "editStaffId": "u-tuan"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Khách chưa đồng ý lịch đề xuất."}}
```

Refused when the conversation already has a booking (`c-customer2` -> `GS-1022`):

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId": "c-customer2", "serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "people": 1, "editStaffId": "u-tuan"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Hội thoại này đã có booking GS-1022."}}
```

Invalid fields:

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId": "c-linh", "serviceId": "dam-cuoi", "packageId": "vip", "people": 0, "editStaffId": "u-tuan"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"serviceId": "Không có dịch vụ này.", "packageId": "Gói không thuộc dịch vụ này.", "people": "Số người từ 1 đến 200."}}}
```

Only the Admin may create a booking:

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

Thảo creates GS-1024 from Linh's agreed conversation (`c-linh`):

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

## GET /api/bookings

Who: a customer (their own bookings, step G7) or the Admin (all bookings, step G10). Newest first.

Query:

| Parameter | Type | Required | Limits |
|---|---|---|---|
| `status` | string | no | one of the four booking statuses |

Success: `200` with a list of booking objects.

Errors: `400` (`status`: `"Trạng thái không hợp lệ."`), `401` without a token, `403` for staff or Superadmin.

Linh reads her own bookings:

```http
GET /api/bookings
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "GS-1024", "conversationId": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "admin": {"id": "u-thao", "name": "Thảo"}, "serviceId": "tot-nghiep", "serviceName": "Tốt nghiệp", "packageId": "tot-nghiep-premium", "packageName": "Gói Tốt nghiệp Premium", "durationMinutes": 120, "editedPhotos": 30, "sessionType": "Tốt nghiệp cá nhân", "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "r-b", "roomName": "Phòng B"}, "edit": {"staffId": "u-tuan", "staffName": "Tuấn"}, "status": "Chờ cọc 30%", "pricing": {"items": [{"label": "Gói Tốt nghiệp Premium", "amount": 1800000}], "total": 1800000, "deposit": 540000, "remainder": 1260000}, "payment": {"depositStatus": "unpaid", "depositPaidAt": null, "remainderStatus": "unpaid", "remainderPaidAt": null}, "fileLink": null}]
```

Thảo lists all bookings:

```http
GET /api/bookings
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "GS-1024", "conversationId": …, "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "admin": {"id": "u-thao", "name": "Thảo"}, "serviceId": "tot-nghiep", "serviceName": "Tốt nghiệp", "packageId": "tot-nghiep-premium", "packageName": "Gói Tốt nghiệp Premium", "durationMinutes": …, "editedPhotos": …, "sessionType": "Tốt nghiệp cá nhân", "people": 1, "extras": …, "date": "2026-10-24", "makeup": …, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "r-b", "roomName": "Phòng B"}, "edit": {"staffId": "u-tuan", "staffName": "Tuấn"}, "status": "Chờ cọc 30%", "pricing": {"items": …, "total": 1800000, "deposit": 540000, "remainder": 1260000}, "payment": {"depositStatus": "unpaid", "depositPaidAt": …, "remainderStatus": "unpaid", "remainderPaidAt": …}, "fileLink": …}, …]
```

Filter by status (`Chờ cọc 30%`):

```http
GET /api/bookings?status=Ch%E1%BB%9D%20c%E1%BB%8Dc%2030%25
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "GS-1024", "conversationId": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "admin": {"id": "u-thao", "name": "Thảo"}, "serviceId": "tot-nghiep", "serviceName": "Tốt nghiệp", "packageId": "tot-nghiep-premium", "packageName": "Gói Tốt nghiệp Premium", "durationMinutes": 120, "editedPhotos": 30, "sessionType": "Tốt nghiệp cá nhân", "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "r-b", "roomName": "Phòng B"}, "edit": {"staffId": "u-tuan", "staffName": "Tuấn"}, "status": "Chờ cọc 30%", "pricing": {"items": [{"label": "Gói Tốt nghiệp Premium", "amount": 1800000}], "total": 1800000, "deposit": 540000, "remainder": 1260000}, "payment": {"depositStatus": "unpaid", "depositPaidAt": null, "remainderStatus": "unpaid", "remainderPaidAt": null}, "fileLink": null}]
```

Invalid status query:

```http
GET /api/bookings?status=Moi
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"status": "Trạng thái không hợp lệ."}}}
```

Staff cannot list bookings through the admin endpoint:

```http
GET /api/bookings
Authorization: Bearer {{token:mai}}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

No token:

```http
GET /api/bookings
```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"error": {"code": "UNAUTHENTICATED", "message": "Bạn cần đăng nhập."}}
```

## GET /api/bookings/:id

Who: the booking's customer, or the Admin. Another customer's booking answers `404`. Staff and Superadmin answer `403`.

Success: `200` with the booking object.

Errors: `401` without a token; `403` for staff or Superadmin; `404` for an unknown id or another customer's booking.

Linh reads GS-1024:

```http
GET /api/bookings/GS-1024
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "GS-1024", "conversationId": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "admin": {"id": "u-thao", "name": "Thảo"}, "serviceId": "tot-nghiep", "serviceName": "Tốt nghiệp", "packageId": "tot-nghiep-premium", "packageName": "Gói Tốt nghiệp Premium", "durationMinutes": 120, "editedPhotos": 30, "sessionType": "Tốt nghiệp cá nhân", "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "r-b", "roomName": "Phòng B"}, "edit": {"staffId": "u-tuan", "staffName": "Tuấn"}, "status": "Chờ cọc 30%", "pricing": {"items": [{"label": "Gói Tốt nghiệp Premium", "amount": 1800000}], "total": 1800000, "deposit": 540000, "remainder": 1260000}, "payment": {"depositStatus": "unpaid", "depositPaidAt": null, "remainderStatus": "unpaid", "remainderPaidAt": null}, "fileLink": null}
```

Another customer cannot see Linh's booking:

```http
GET /api/bookings/GS-1024
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

Unknown booking id:

```http
GET /api/bookings/GS-9999
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

## PATCH /api/bookings/:id

Who: the Admin (step G10). Updates a booking's date, make-up/shoot slots, confirmed head count (`people`), `sessionType`, or `extras`. Per the product owners ([2026-11-28 part II](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108)), the service (`serviceId`), package (`packageId`), and unit price are locked at booking creation and cannot be edited via `PATCH`, and changing schedule fields (`date`, `makeup`, `shoot`) is allowed only when the booking is *Chờ cọc 30%* or *Đã đặt lịch* **and** its `shoot` job (`role === "shoot"` in `08-jobs.md`) is neither *Đang làm* nor *Hoàn thành* (if a `shoot` job exists, it must be *Chưa bắt đầu*; otherwise `409 CONFLICT` `"Buổi chụp đã bắt đầu hoặc hoàn thành, không thể đổi giờ."`). Runs the clash check (`04-schedule.md` rules, excluding this booking's own blocks) before applying any time, staff, or room change. The Admin cannot type or discount a total price; the server recomputes package pricing from `people`. Normally the booking's status stays unchanged (if *Đã đặt lịch*, held blocks in `busy`, pending reminders, and assigned jobs update); however, per rule 1 ([2026-11-28 part I](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858446627187468)), if the booking is in *Chờ cọc 30%* with `payment.depositStatus` already `"paid"` (concurrent deposit race in `06-payments.md` rule 3) and `PATCH` updates `date`, `makeup`, or `shoot` to a free slot, it transitions to *Đã đặt lịch* and commits its `busy` blocks, reminder, and assigned jobs.

**Head-count (`people`) lock after 30% deposit (product owners' 2026-11-27 decision, [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28854602184238579)):**
- `people` may be changed only while `booking.status === "Chờ cọc 30%"` **and** `booking.payment.depositStatus === "unpaid"`.
- In that state, changing `people` recomputes `pricing.total` (for per-person packages), `pricing.deposit` (`Math.round(total * 0.3)`), and `pricing.remainder` (`total - deposit`).
- Once the 30% deposit is `paid` or the booking is in any other status, sending `people` in `PATCH /api/bookings/:id` is refused with `409 CONFLICT` (`"Chỉ sửa được số người khi booking còn Chờ cọc 30%."`).

Body (all fields optional; at least one field must be sent):

| Field | Type | Limits |
|---|---|---|
| `date` | string | `YYYY-MM-DD`, a real date |
| `makeup` | object or `null` | `{ "from", "to", "staffId" }` |
| `shoot` | object | `{ "from", "to", "staffId", "roomId" }` |
| `people` | integer | 1 to 200 (the server recomputes package total for per-person packages) |
| `sessionType` | string | 1 to 100 characters |
| `extras` | list | same rules as `POST /api/bookings` |

Success: `200` with the updated booking object.

Errors:

| Status | `code` | When | `fields` or `details` |
|---|---|---|---|
| `400` | `VALIDATION_ERROR` | empty body (none of the fields sent), or any sent field is invalid | empty body: form-level `error.message` `"Chọn thông tin cần thay đổi."` with empty `fields` `{}`; `date`: `"Ngày theo dạng YYYY-MM-DD."`; `makeup.from` / `shoot.from`: `"Giờ theo dạng HH:MM."`; `makeup.to` / `shoot.to`: `"Giờ theo dạng HH:MM."` or `"Giờ kết thúc phải sau giờ bắt đầu."`; `makeup.staffId` / `shoot.staffId`: `"Không có nhân viên này."`; `shoot.roomId`: `"Không có phòng này."`; `people`: `"Số người từ 1 đến 200."`; `sessionType`: `"Loại buổi chụp từ 1 đến 100 ký tự."`; `extras`: `"Dịch vụ thêm không hợp lệ."` |
| `401` | `UNAUTHENTICATED` | no token | — |
| `403` | `FORBIDDEN` | not the Admin | — |
| `404` | `NOT_FOUND` | unknown booking | — |
| `409` | `CONFLICT` | booking is *Hoàn thành* or *Đã hủy*, requested slot clashes with held bookings, schedule changed when the `shoot` job is *Đang làm* or *Hoàn thành*, schedule or `people` changed while the booking has an active (non-expired) `pending` payment (`06-payments.md`, [2026-11-28 time-limit reply](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28865135763185221&reply_comment_id=28865342853164512); message states `HH:MM` expiry), or `people` changed when booking is not *Chờ cọc 30%* with `depositStatus` `unpaid` | `details` (`conflicts`, `freeTime`) on a clash |

Refused when trying to move GS-1024 to 09:00 (Mai busy 08:00–12:00):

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

Moving GS-1024 to another free afternoon slot (`15:00–17:00`):

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "14:00", "to": "15:00", "staffId": "u-mai"}, "shoot": {"from": "15:00", "to": "17:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "GS-1024", "conversationId": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "admin": {"id": "u-thao", "name": "Thảo"}, "serviceId": "tot-nghiep", "serviceName": "Tốt nghiệp", "packageId": "tot-nghiep-premium", "packageName": "Gói Tốt nghiệp Premium", "durationMinutes": 120, "editedPhotos": 30, "sessionType": "Tốt nghiệp cá nhân", "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "date": "2026-10-24", "makeup": {"from": "14:00", "to": "15:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"from": "15:00", "to": "17:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "r-b", "roomName": "Phòng B"}, "edit": {"staffId": "u-tuan", "staffName": "Tuấn"}, "status": "Chờ cọc 30%", "pricing": {"items": [{"label": "Gói Tốt nghiệp Premium", "amount": 1800000}], "total": 1800000, "deposit": 540000, "remainder": 1260000}, "payment": {"depositStatus": "unpaid", "depositPaidAt": null, "remainderStatus": "unpaid", "remainderPaidAt": null}, "fileLink": null}
```

Restoring GS-1024 to the brief's agreed 13:00–14:00 and 14:00–16:00 slots (for `06-payments.md`–`08-jobs.md`):

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "GS-1024", "conversationId": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "admin": {"id": "u-thao", "name": "Thảo"}, "serviceId": "tot-nghiep", "serviceName": "Tốt nghiệp", "packageId": "tot-nghiep-premium", "packageName": "Gói Tốt nghiệp Premium", "durationMinutes": 120, "editedPhotos": 30, "sessionType": "Tốt nghiệp cá nhân", "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "r-b", "roomName": "Phòng B"}, "edit": {"staffId": "u-tuan", "staffName": "Tuấn"}, "status": "Chờ cọc 30%", "pricing": {"items": [{"label": "Gói Tốt nghiệp Premium", "amount": 1800000}], "total": 1800000, "deposit": 540000, "remainder": 1260000}, "payment": {"depositStatus": "unpaid", "depositPaidAt": null, "remainderStatus": "unpaid", "remainderPaidAt": null}, "fileLink": null}
```

Illustrative recovery after a concurrent deposit clash (`06-payments.md` rule 3 — verified end to end on its own fresh mock process in `test/mock.test.mjs` so sequential ids `pay-3` in `09-gallery.md` stay untouched): moving `GS-1025` (`status: "Chờ cọc 30%"`, `payment.depositStatus: "paid"`) to a free slot moves it to *Đã đặt lịch*, adds its blocks to `busy`, schedules its reminder/jobs, and unlocks the remaining 70%:

```json
{
  "request": {
    "method": "PATCH",
    "path": "/api/bookings/GS-1025",
    "body": {
      "date": "2026-10-26",
      "makeup": null,
      "shoot": { "from": "14:00", "to": "16:00", "staffId": "u-tuan", "roomId": "r-b" }
    }
  },
  "response": {
    "status": 200,
    "body": {
      "id": "GS-1025",
      "date": "2026-10-26",
      "makeup": null,
      "shoot": { "from": "14:00", "to": "16:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "r-b", "roomName": "Phòng B" },
      "status": "Đã đặt lịch",
      "payment": { "depositStatus": "paid", "depositPaidAt": "…", "remainderStatus": "unpaid", "remainderPaidAt": null }
    }
  }
}
```

Cannot change a completed booking (`GS-1021`):

```http
PATCH /api/bookings/GS-1021
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"sessionType": "Tốt nghiệp"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Booking đã hoàn thành hoặc đã hủy, không thể thay đổi."}}
```

Updating head count while GS-1024 is still *Chờ cọc 30%* with `depositStatus` `unpaid` (`people: 2`), then restoring `1`:

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"people": 2}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "GS-1024", "conversationId": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "admin": {"id": "u-thao", "name": "Thảo"}, "serviceId": "tot-nghiep", "serviceName": "Tốt nghiệp", "packageId": "tot-nghiep-premium", "packageName": "Gói Tốt nghiệp Premium", "durationMinutes": 120, "editedPhotos": 30, "sessionType": "Tốt nghiệp cá nhân", "people": 2, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "r-b", "roomName": "Phòng B"}, "edit": {"staffId": "u-tuan", "staffName": "Tuấn"}, "status": "Chờ cọc 30%", "pricing": {"items": [{"label": "Gói Tốt nghiệp Premium", "amount": 1800000}], "total": 1800000, "deposit": 540000, "remainder": 1260000}, "payment": {"depositStatus": "unpaid", "depositPaidAt": null, "remainderStatus": "unpaid", "remainderPaidAt": null}, "fileLink": null}
```

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"people": 1}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "GS-1024", "conversationId": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "admin": {"id": "u-thao", "name": "Thảo"}, "serviceId": "tot-nghiep", "serviceName": "Tốt nghiệp", "packageId": "tot-nghiep-premium", "packageName": "Gói Tốt nghiệp Premium", "durationMinutes": 120, "editedPhotos": 30, "sessionType": "Tốt nghiệp cá nhân", "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai", "staffName": "Mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "staffName": "Tuấn", "roomId": "r-b", "roomName": "Phòng B"}, "edit": {"staffId": "u-tuan", "staffName": "Tuấn"}, "status": "Chờ cọc 30%", "pricing": {"items": [{"label": "Gói Tốt nghiệp Premium", "amount": 1800000}], "total": 1800000, "deposit": 540000, "remainder": 1260000}, "payment": {"depositStatus": "unpaid", "depositPaidAt": null, "remainderStatus": "unpaid", "remainderPaidAt": null}, "fileLink": null}
```

Refused when trying to change `people` after the 30% deposit is already `paid` (`GS-1023` is *Đã đặt lịch*):

```http
PATCH /api/bookings/GS-1023
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"people": 22}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Chỉ sửa được số người khi booking còn Chờ cọc 30%."}}
```

Refused when trying to reschedule after the `shoot` job is already *Đang làm* or *Hoàn thành* (`GS-1022`'s `job-gs-1022-shoot` is *Hoàn thành*):

```http
PATCH /api/bookings/GS-1022
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-19"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Buổi chụp đã bắt đầu hoặc hoàn thành, không thể đổi giờ."}}
```

Empty body on `PATCH` (form-level error, not tied to `date`):

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Chọn thông tin cần thay đổi.", "fields": {}}}
```

Invalid fields on `PATCH`:

```http
PATCH /api/bookings/GS-1024
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"people": 0, "sessionType": ""}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"people": "Số người từ 1 đến 200.", "sessionType": "Loại buổi chụp từ 1 đến 100 ký tự."}}}
```

A customer cannot edit a booking directly:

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

## PUT /api/bookings/:id/file-link

Who: the Admin (step G10). Per the product owners ([2026-11-28 parts III–IV](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858454523853345)), sets the final delivery file link on a booking when all three conditions hold:
1. `booking.status === "Đã đặt lịch"` (`409` `"Chỉ gắn link file ảnh cho booking đã đặt lịch."`),
2. the customer has paid both the 30% deposit and the remaining 70% (`depositStatus === "paid" && remainderStatus === "paid"`, `409` `"Chỉ gắn link file ảnh sau khi khách đã thanh toán 70% còn lại."`), and
3. the booking's `edit` job (`role === "edit"` in `08-jobs.md`) has status *Hoàn thành* (`409` `"Chỉ gắn link file ảnh sau khi việc chỉnh ảnh đã hoàn thành."`).

Body:

| Field | Type | Required | Limits |
|---|---|---|---|
| `fileLink` | string | yes | `http://` or `https://` URL, 1 to 500 characters |

Success: `200` with the updated booking object.

Errors: `400` (`fileLink`: `"Nhập đường dẫn file hợp lệ (http:// hoặc https://)."`), `401`, `403`, `404`, `409` (booking is not *Đã đặt lịch*, remaining 70% is unpaid, or `edit` job is not *Hoàn thành*).

Refused while GS-1022 has not paid the remaining 70% yet (`09-gallery.md` completes `pay-3` and `job-gs-1022-edit` before setting the final link and calling *Nhận ảnh*):

```http
PUT /api/bookings/GS-1022/file-link
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"fileLink": "https://drive.gradstudio.test/gs-1022-final"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Chỉ gắn link file ảnh sau khi khách đã thanh toán 70% còn lại."}}
```

Refused while GS-1024 has not paid its deposit (*Chờ cọc 30%*):

```http
PUT /api/bookings/GS-1024/file-link
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"fileLink": "https://drive.gradstudio.test/gs-1024-final"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Chỉ gắn link file ảnh cho booking đã đặt lịch."}}
```

Invalid file link URL:

```http
PUT /api/bookings/GS-1022/file-link
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"fileLink": "khong-phai-link"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"fileLink": "Nhập đường dẫn file hợp lệ (http:// hoặc https://)."}}}
```

## POST /api/bookings/:id/cancel

Who: the Admin (product owners' decision, [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798)). Cancels a booking in *Chờ cọc 30%* or *Đã đặt lịch*, moves its status to *Đã hủy*, and releases any held blocks in `busy`. The conversation linked to the cancelled booking keeps status *Đã chốt lịch* (it neither reverts to *Đang tư vấn* nor becomes *Hoàn thành*; 2026-11-27 [answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622)). Paid amounts stay recorded in `payment` (there is no refund management in the system; the studio refunds outside the system). Refused with `409` if already *Hoàn thành* or *Đã hủy*, or if the booking has an active (non-expired) `pending` payment (`06-payments.md`, [2026-11-28 time-limit reply](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28865135763185221&reply_comment_id=28865342853164512), message states the `HH:MM` expiry time).

Body: optional `{ "reason" }` (string, 0 to 500 characters).

Success: `200` with the cancelled booking object (`status: "Đã hủy"`).

Errors: `400` (`reason`: `"Lý do hủy tối đa 500 ký tự."`), `401`, `403`, `404`, `409`.

Note: `GS-1020`–`GS-1024` stay active for `06-payments.md`–`09-gallery.md`, so the examples below check the guard paths; `test/mock.test.mjs` verifies the `200` cancellation path and held-slot release on its own fresh mock process.

Refused when trying to cancel a completed booking (`GS-1021`):

```http
POST /api/bookings/GS-1021/cancel
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"reason": "Khách yêu cầu hủy."}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Không thể hủy booking ở trạng thái này."}}
```

A customer cannot cancel a booking directly:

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

Unknown booking id:

```http
POST /api/bookings/GS-9999/cancel
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

## Changes

- 2026-11-21 — First version. No client code calls these endpoints yet.
- 2026-11-22 — Lock `pricing.deposit` once the deposit is `paid` when `total`, `people`, or `extras` change (refuse `total` below paid deposit or price changes after remainder is `paid`), document full per-field `400` validation errors with examples on `PATCH /api/bookings/:id`, and replace the untrue mock-test claim on `POST /api/bookings/:id/cancel` with an accurate reference to `test/mock.test.mjs` (PR #5 review fixes). No client code calls these endpoints yet.
- 2026-11-22 — Compute `pricing` from package price and `people` only (extras add no price; remove `total` from `PATCH /api/bookings/:id` and `included` from `pricing.items`), drop costume stock checks, move `*Đã hủy*` / Admin-only / outside-system refund rules to the product owners' decision ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798)), and make the empty-body `PATCH /api/bookings/:id` error a form-level `error.message` with empty `fields` `{}` instead of `fields.date`. No client code calls these endpoints yet.
- 2026-11-23 — Add team assumption (follow-up question for product owners): moving a *Chờ cọc 30%* booking whose `depositStatus` is already `paid` (concurrent deposit race in `06-payments.md` rule 3) to a free slot via `PATCH /api/bookings/:id` transitions it to *Đã đặt lịch*, commits its `busy` blocks, and schedules its reminder and jobs, with an illustrative JSON example (PR #6 review follow-up). No client code calls `PATCH /api/bookings/:id` yet (`G10`).
- 2026-11-27 — Update `GS-1023`'s `durationMinutes` (`240`) and `editedPhotos` (`60`) in the two `PATCH /api/bookings/GS-1023` examples because `02-catalogue.md` now sets integer package durations and edited-photo counts per the product owners' decision ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622)).
- 2026-11-28 — State explicitly in rule 1 and `POST /api/bookings/:id/cancel` that cancelling a booking keeps its linked conversation in *Đã chốt lịch* (never reverts to *Đang tư vấn* or moves to *Hoàn thành*), verified in `test/mock.test.mjs`.
- 2026-11-28 — Lock `people` edits in `PATCH /api/bookings/:id` unless `status === "Chờ cọc 30%"` and `payment.depositStatus === "unpaid"` (`409 CONFLICT` `"Chỉ sửa được số người khi booking còn Chờ cọc 30%."`) per the product owners' 2026-11-27 decision; replace `GS-1023` `200` head-count examples with `GS-1024` (`Chờ cọc 30%`) and a `GS-1023` `409` refusal.
- 2026-11-28 — State explicitly that `serviceId`, `packageId`, and unit price are locked from booking creation, and refuse schedule edits (`date`, `makeup`, `shoot`) on `PATCH /api/bookings/:id` with `409 CONFLICT` (`"Buổi chụp đã bắt đầu hoặc hoàn thành, không thể đổi giờ."`) once the booking's `shoot` job is *Đang làm* or *Hoàn thành*; add `GS-1022` `409` example.
- 2026-11-28 — Cite product owners' posts for cancelled bookings keeping conversation status *Đã chốt lịch* ([2026-11-27 answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622)), concurrent deposit rescheduling ([2026-11-28 part I](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858446627187468)), and locking package/price + rescheduling once `shoot` starts ([2026-11-28 part II](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108)) (PR #10 review).
- 2026-11-29 — Update rule 2 to the product owners' 2026-11-29 decision ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28889064580792339&reply_comment_id=28891001313931999): every package may record Makeup and Thuê trang phục at no price, costumes recorded only); update rule 3 to the product owners' 2026-11-27 decision ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28854602184238579)); add `edit: { "staffId", "staffName" }` to `Booking` and `makeupStaffId`/`shootStaffId`/`editStaffId` to `POST /api/bookings` (`u-tuan` for `GS-1024` so `08-jobs.md` `staff3` stays unchanged) and require `remainderStatus === "paid"` and `edit` job *Hoàn thành* on `PUT /api/bookings/:id/file-link` (changing `GS-1022` here to `409` before `09-gallery.md` pays 70%) per [2026-11-28 parts III–IV](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858454523853345); block rescheduling and cancelling with `409` while an active `pending` payment exists (`06-payments.md`, [2026-11-28 time-limit reply](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28865135763185221&reply_comment_id=28865342853164512)).
- 2026-12-14 — Clarify that `PATCH /api/bookings/:id` also refuses changing `people` with `409 CONFLICT` (message stating the `HH:MM` expiry) while the booking has an active (non-expired) `pending` payment, so a pending deposit amount cannot go out of sync with `pricing.deposit` (agreed on Issue #50).
- 2026-12-20 — `POST /api/bookings` answers `409` `"Khách đã gửi yêu cầu đổi giờ."` when the conversation's latest proposal is `voided`, because the customer's booking request changed the time (`03-conversations.md`, product owners, 2026-12-10, [round 2 answer 3](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28912925911739539&reply_comment_id=28932811376417659)); any other conversation not *Đã chốt lịch* keeps `"Khách chưa đồng ý lịch đề xuất."`. A booking and a booking request on the same conversation at the same moment are taken one after the other. The example is in `03-conversations.md`, on `c-anh`.
- 2026-12-21 — The PA#4 marking runs each contract file on its own fresh seed (rubric, how it is marked, step 5), and the seed has no conversation for Linh. This file now starts with *Before the examples*: the three requests of `03-conversations.md` that open `c-linh`, propose the free time and agree to it (`pr-1`), sent through the API before GS-1024 is created. No endpoint, field or rule changes.
