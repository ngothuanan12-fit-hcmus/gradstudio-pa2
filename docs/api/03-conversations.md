# Conversations

A customer asks the studio, by chat or with a booking request (step G3); the Admin sees every conversation with its status, opens one and replies (G4), proposes a time after the clash check (G5), and the customer agrees or declines it in the chat (G6, customer side). Creating the booking from an agreed conversation is in `05-bookings.md`.

## Statuses

The brief's names, exactly:

| Status | When |
|---|---|
| `Chưa trả lời` | The customer has written and the studio has not answered yet |
| `Đang tư vấn` | The studio has answered or proposed a time, and no time is agreed |
| `Đã chốt lịch` | The customer agreed to the latest proposed time |
| `Hoàn thành` | The booking made from it is *Hoàn thành* (`09-gallery.md`) |

Moves: a new conversation starts as *Chưa trả lời*; a studio message or proposal on it makes it *Đang tư vấn*; the customer agreeing makes it *Đã chốt lịch*; the customer declining brings it back to *Đang tư vấn*, so the studio can propose another time ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622)). A customer's plain message never moves the status. A booking request added to a conversation without a booking moves it only when it changes the time (below).

**A request that changes the time** (product owners, 2026-12-10, [round 2 answer 3](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28912925911739539&reply_comment_id=28932811376417659)). A conversation without a booking has at most one proposal in force: the `open` one, or the `agreed` one while it is *Đã chốt lịch*. A booking request added to it changes the time when, compared with that proposal:

- its `date` is another day;
- its `time` is not the proposal's `shoot.from` (the customer's form asks when to start the shoot, *Giờ muốn chụp*);
- it asks for make-up (`extras` has `makeup`) and the proposal has none, or the proposal has make-up and the request does not;
- its `serviceId` or `packageId` differs from the latest booking request the customer sent before it in this conversation, not the first one (when there is none, they are not compared).

Then the proposal becomes `voided`: it can no longer be answered, a *Đã chốt lịch* conversation goes back to *Đang tư vấn*, and while the voided proposal is the conversation's latest, `POST /api/bookings` (`05-bookings.md`) is refused with `409` `"Khách đã gửi yêu cầu đổi giờ."`. The Admin checks the new request and proposes again, even the same time as before; the customer agrees, and the conversation is *Đã chốt lịch* again. A request that changes none of these, for example one that only adds costumes (*Thuê trang phục*) or changes the number of people, keeps the proposal and the status; the Admin records them when creating the booking. A request on a conversation with no proposal in force, and a plain message such as "cho em đổi sang 16h", change nothing: the Admin reads it and proposes. The four comparisons, the open proposal, the number of people and make-up removed are the team's reading (An, 2026-12-20), not the product owners' words.

## Objects

**Conversation in a list**

| Field | Type | Notes |
|---|---|---|
| `id` | string | `c-…` |
| `customer` | object | `id`, `name` |
| `status` | string | One of the four statuses |
| `lastMessage` | object | `from` (`customer` or `studio`), `text`, `at` |
| `updatedAt` | string | The moment of the last message, ISO 8601 with offset |
| `bookingId` | string or `null` | The booking made from it, once there is one |

**Conversation** (one, with its messages): the fields above plus `messages`, a list of messages, oldest first.

**Message**

| Field | Type | Notes |
|---|---|---|
| `id` | string | `m-…` |
| `from` | string | `customer` or `studio` |
| `authorName` | string | The customer's name, or the Admin's for the studio |
| `kind` | string | `text`, `request` (a booking request), `proposal` (a proposed time), `answer` (the customer's answer to a proposal) |
| `text` | string | What is shown in the chat |
| `at` | string | ISO 8601 with offset |
| `request` | object or `null` | With `kind` `request`: the booking request (below); otherwise `null` |
| `proposal` | object or `null` | With `kind` `proposal` or `answer`: the proposal (below), with its current status; otherwise `null` |

**Booking request**: `serviceId`, `serviceName`, `packageId` (or `null`), `packageName` (or `null`), `date` (`YYYY-MM-DD`), `time` (`HH:MM`), `people` (integer), `extras` (a list of `{ "extraId", "name", "modelId", "modelName", "size", "quantity" }`; `modelId`, `modelName` and `size` are `null` except for a costume; `quantity` is how many of that size the customer wants for a costume, `1` for any other extra). A costume may appear once per size, all with the same model, so a class can ask for "Áo cử nhân M × 20, L × 12"; its quantities add up to at most `people` (fewer costumes than people is fine). These are the team's rules (2026-12-01), not a product-owner answer. They are a wish: the Admin's booking sets the costumes and counts it holds, and may change them (`05-bookings.md`).

**Proposal**: `id` (`pr-…`), `date`, `makeup` (`{ "from", "to", "staffId", "staffName" }` or `null`), `shoot` (`{ "from", "to", "staffId", "staffName", "roomId", "roomName" }`), `status` (`open`, `agreed`, `declined`, `replaced` when a newer proposal is made on the same conversation, or `voided` when a booking request changed the time, *A request that changes the time* above).

## GET /api/conversations

Who: a customer (their own conversations) or the Admin (all). Newest first, by `updatedAt`.

Query:

| Parameter | Type | Required | Limits |
|---|---|---|---|
| `status` | string | no | one of the four statuses |

Success: `200` with a list of conversations.

Errors:

| Status | `code` | When | `fields` |
|---|---|---|---|
| `400` | `VALIDATION_ERROR` | `status` is not one of the four | `status`: "Trạng thái không hợp lệ." |
| `401` | `UNAUTHENTICATED` | no token | — |
| `403` | `FORBIDDEN` | staff or Superadmin | — |

The Admin's list:

```http
GET /api/conversations
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "c-anh", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Chưa trả lời", "lastMessage": {"from": "customer", "text": "Studio cho em hỏi giá gói chân dung CV ạ.", "at": "2026-10-20T07:50:00+07:00"}, "updatedAt": "2026-10-20T07:50:00+07:00", "bookingId": null}, {"id": "c-uyen", "customer": {"id": "u-uyen", "name": "Nguyễn Thị Hoàng Phương Uyên"}, "status": "Đang tư vấn", "lastMessage": {"from": "studio", "text": "Dạ studio xem lịch thợ makeup cho cả lớp rồi báo lại bạn nhé.", "at": "2026-10-19T08:20:00+07:00"}, "updatedAt": "2026-10-19T08:20:00+07:00", "bookingId": null}, {"id": "c-bao", "customer": {"id": "u-bao", "name": "Lê Gia Bảo"}, "status": "Hoàn thành", "lastMessage": {"from": "customer", "text": "Em nhận đủ ảnh rồi, cảm ơn studio ạ.", "at": "2026-10-16T10:00:00+07:00"}, "updatedAt": "2026-10-16T10:00:00+07:00", "bookingId": "GS-1021"}, {"id": "c-customer2", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Đã chốt lịch", "lastMessage": {"from": "customer", "text": "Đồng ý lịch đề xuất.", "at": "2026-10-12T15:00:00+07:00"}, "updatedAt": "2026-10-12T15:00:00+07:00", "bookingId": "GS-1022"}]
```

Only those not answered yet:

```http
GET /api/conversations?status=Ch%C6%B0a%20tr%E1%BA%A3%20l%E1%BB%9Di
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "c-anh", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Chưa trả lời", "lastMessage": {"from": "customer", "text": "Studio cho em hỏi giá gói chân dung CV ạ.", "at": "2026-10-20T07:50:00+07:00"}, "updatedAt": "2026-10-20T07:50:00+07:00", "bookingId": null}]
```

A status that does not exist:

```http
GET /api/conversations?status=Xong
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"status": "Trạng thái không hợp lệ."}}}
```

A staff member may not read conversations:

```http
GET /api/conversations
Authorization: Bearer {{token:mai}}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

No token:

```http
GET /api/conversations
```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"error": {"code": "UNAUTHENTICATED", "message": "Bạn cần đăng nhập."}}
```

A customer sees only their own:

```http
GET /api/conversations
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "c-anh", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Chưa trả lời", "lastMessage": {"from": "customer", "text": "Studio cho em hỏi giá gói chân dung CV ạ.", "at": "2026-10-20T07:50:00+07:00"}, "updatedAt": "2026-10-20T07:50:00+07:00", "bookingId": null}, {"id": "c-customer2", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Đã chốt lịch", "lastMessage": {"from": "customer", "text": "Đồng ý lịch đề xuất.", "at": "2026-10-12T15:00:00+07:00"}, "updatedAt": "2026-10-12T15:00:00+07:00", "bookingId": "GS-1022"}]
```

## POST /api/conversations

Who: a customer (step G3). Sends a message (`text`), a booking request (`request`), or both, without choosing a conversation (from the services page or `/tu-van`). A message inside a conversation the customer has opened goes through `POST /api/conversations/:id/messages`. Per the product owners ([part II, answer 6](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108), which replaces the rule of [answer 5](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622) for this case), the message goes to:

- the customer's conversation that has no booking (`bookingId` `null`) and is not *Hoàn thành*: a customer has at most one, and if the data holds more, the one with the newest message (`updatedAt`; on a tie, the one listed first by `GET /api/conversations`). The message is added to it, even a booking `request`; a request that changes the time voids the proposal in force (*A request that changes the time*, above), otherwise the `status` stays; answer `200` with that conversation;
- when there is no such conversation, a booking `request` opens a new conversation in *Chưa trả lời* (`201`), and plain `text` is added to the conversation that is not *Hoàn thành* with the newest message (`200`), or opens a new conversation (`201`) when every conversation is *Hoàn thành* or there is none.

A booking request is never added to a conversation that already has a booking: one conversation holds one booking. A request and *Tạo booking* (`POST /api/bookings`) on the same conversation at the same moment are taken one after the other: when the request comes first and changes the time, it voids the agreement and the booking is refused (`409`); when the booking comes first, the request goes on as if the conversation already had it, so it opens a new conversation (`201`) unless the customer has another one without a booking.

Body:

| Field | Type | Required | Limits |
|---|---|---|---|
| `text` | string | when there is no `request` | 1 to 1000 characters, not only spaces or line breaks (also when sent beside a `request`); stored as sent |
| `request` | object | when there is no `text` | below |
| `request.serviceId` | string | yes | a service's id |
| `request.packageId` | string | no | a package of that service |
| `request.date` | string | yes | `YYYY-MM-DD`, a real date |
| `request.time` | string | yes | `HH:MM` |
| `request.people` | integer | yes | 1 to 200; for a class yearbook the representative's estimate, confirmed later by the Admin |
| `request.extras` | list | no | each `{ "extraId" }`, every extra other than a costume at most once; for a costume also `modelId` and `size`, from that extra's models, and `quantity` (integer 1 to 200, `1` when left out); a costume once per size, all with the same model, its quantities adding up to at most `request.people` |

Success: `201` when a new conversation is opened, or `200` when the message is added to a conversation; both return the conversation object with its `messages`. Examples for each branch sit at the end of this file, after Anh's proposals, and at the end of `09-gallery.md`, after Linh's conversation has its booking.

Errors:

| Status | `code` | When | `fields` |
|---|---|---|---|
| `400` | `VALIDATION_ERROR` | nothing to send, or a field outside its limits | `text`: "Nhập tin nhắn hoặc gửi yêu cầu đặt lịch." or "Tin nhắn tối đa 1000 ký tự."; `request.serviceId`: "Không có dịch vụ này."; `request.packageId`: "Gói không thuộc dịch vụ này."; `request.date`: "Ngày theo dạng YYYY-MM-DD."; `request.time`: "Giờ theo dạng HH:MM."; `request.people`: "Số người từ 1 đến 200."; `request.extras`: "Dịch vụ thêm không hợp lệ.", "Chỉ chọn một mẫu trang phục.", "Mỗi size chỉ chọn một lần.", "Số lượng từ 1 đến 200." or "Tổng số áo không quá số người." |
| `401` | `UNAUTHENTICATED` | no token | — |
| `403` | `FORBIDDEN` | not a customer | — |

Linh asks about 24/10 at 09:00, with make-up:

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"text": "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?", "request": {"serviceId": "tot-nghiep", "packageId": "tot-nghiep-premium", "date": "2026-10-24", "time": "09:00", "people": 1, "extras": [{"extraId": "makeup"}]}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "status": "Chưa trả lời", "lastMessage": {"from": "customer", "text": "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?", "at": "2026-10-20T09:40:00+07:00"}, "updatedAt": "2026-10-20T09:40:00+07:00", "bookingId": null, "messages": [{"id": "m-1", "from": "customer", "authorName": "Nguyễn Thùy Linh", "kind": "request", "text": "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?", "at": "2026-10-20T09:40:00+07:00", "request": {"serviceId": "tot-nghiep", "serviceName": "Tốt nghiệp", "packageId": "tot-nghiep-premium", "packageName": "Gói Tốt nghiệp Premium", "date": "2026-10-24", "time": "09:00", "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}]}, "proposal": null}]}
```

Nothing to send:

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"text": "Nhập tin nhắn hoặc gửi yêu cầu đặt lịch."}}}
```

A request with every field wrong:

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"request": {"serviceId": "dam-cuoi", "date": "24/10/2026", "time": "9h", "people": 0}}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"request.serviceId": "Không có dịch vụ này.", "request.date": "Ngày theo dạng YYYY-MM-DD.", "request.time": "Giờ theo dạng HH:MM.", "request.people": "Số người từ 1 đến 200."}}}
```

A class of 30 asking for 32 costumes (20 in M, 12 in L) is refused:

```http
POST /api/conversations
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"request": {"serviceId": "ky-yeu", "packageId": "ky-yeu-lop", "date": "2026-12-20", "time": "08:00", "people": 30, "extras": [{"extraId": "trang-phuc", "modelId": "ao-cu-nhan", "size": "M", "quantity": 20}, {"extraId": "trang-phuc", "modelId": "ao-cu-nhan", "size": "L", "quantity": 12}]}}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"request.extras": "Tổng số áo không quá số người."}}}
```

## GET /api/conversations/:id

Who: the conversation's customer, or the Admin. Another customer's conversation answers `404`, as if it did not exist.

Success: `200` with the conversation and its messages.

Errors: `401` without a token; `403` for staff or Superadmin; `404` for an unknown id or another customer's conversation.

```http
GET /api/conversations/c-linh
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "status": "Chưa trả lời", "lastMessage": {"from": "customer", "text": "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?", "at": "2026-10-20T09:40:00+07:00"}, "updatedAt": "2026-10-20T09:40:00+07:00", "bookingId": null, "messages": [{"id": "m-1", "from": "customer", "authorName": "Nguyễn Thùy Linh", "kind": "request", "text": "Gói tốt nghiệp có makeup còn lịch 24/10 lúc 09:00 không?", "at": "2026-10-20T09:40:00+07:00", "request": {"serviceId": "tot-nghiep", "serviceName": "Tốt nghiệp", "packageId": "tot-nghiep-premium", "packageName": "Gói Tốt nghiệp Premium", "date": "2026-10-24", "time": "09:00", "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}]}, "proposal": null}]}
```

Another customer's conversation:

```http
GET /api/conversations/c-anh
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

## POST /api/conversations/:id/messages

Who: the conversation's customer, or the Admin. A studio message on a *Chưa trả lời* conversation makes it *Đang tư vấn*.

Body: `text`, string, required, 1 to 1000 characters, not only spaces or line breaks; stored as sent.

Success: `201` with the whole conversation, the new message last.

Errors: `400` (`text`: "Nhập tin nhắn." or "Tin nhắn tối đa 1000 ký tự."); `401`; `403` for staff or Superadmin; `404` for an unknown id or another customer's conversation.

Thảo answers Linh:

```http
POST /api/conversations/c-linh/messages
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"text": "Dạ để studio kiểm tra lịch thợ makeup, thợ chụp và phòng rồi báo lại ạ."}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "status": "Đang tư vấn", "lastMessage": {"from": "studio", "text": "Dạ để studio kiểm tra lịch thợ makeup, thợ chụp và phòng rồi báo lại ạ.", "at": "2026-10-20T09:41:00+07:00"}, "updatedAt": "2026-10-20T09:41:00+07:00", "bookingId": null, "messages": […]}
```

An empty message:

```http
POST /api/conversations/c-linh/messages
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"text": ""}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"text": "Nhập tin nhắn."}}}
```

## POST /api/conversations/:id/proposals

Who: the Admin. Proposes a time in the chat (step G5). The API runs the clash check of `04-schedule.md` (`POST /api/schedule/check`), with the same rules: the people and the room against bookings that hold a slot (*Đã đặt lịch*; a booking in *Chờ cọc 30%* does not, brief section 3), and the studio's opening hours for that day of the week (product owners, [part II, answer 4](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108)). Costume stock is not checked: the product owners decided the clash check covers people and rooms only ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798)). A clash is refused with `409`, saying who is busy or which hours are open, and which time is free instead when there is one. An accepted proposal becomes a message of kind `proposal`; an earlier open proposal on the same conversation becomes `replaced`, and so does a proposal the customer already agreed to while the conversation has no booking: per the product owners ([part II, answer 5](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108)) the agreed time is void, the conversation goes back to *Đang tư vấn*, and *Tạo booking* (`POST /api/bookings`, `05-bookings.md`) is refused until the customer agrees to the new proposal; a *Chưa trả lời* conversation becomes *Đang tư vấn*. A conversation that already has a booking takes no new proposal: that booking's time is changed in the booking itself (`PATCH /api/bookings/:id`, `05-bookings.md`, step G10), and the refusal names the booking in `details.bookingId`, so the screen can link to it.

Body:

| Field | Type | Required | Limits |
|---|---|---|---|
| `date` | string | yes | `YYYY-MM-DD` |
| `makeup` | object or `null` | no | `from`, `to` (`HH:MM`, `to` after `from`), `staffId` (a staff member) |
| `shoot` | object | yes | `from`, `to` (`HH:MM`, `to` after `from`), `staffId` (a staff member), `roomId` (a room) |

Success: `201` with the whole conversation, the proposal last.

Errors:

| Status | `code` | When | `fields` or `details` |
|---|---|---|---|
| `400` | `VALIDATION_ERROR` | a field missing or outside its limits | `fields`, keyed `date`, `makeup.from`, `shoot.staffId`, …: "Ngày theo dạng YYYY-MM-DD.", "Giờ theo dạng HH:MM.", "Giờ kết thúc phải sau giờ bắt đầu.", "Không có nhân viên này.", "Không có phòng này." |
| `401` | `UNAUTHENTICATED` | no token | — |
| `403` | `FORBIDDEN` | not the Admin | — |
| `404` | `NOT_FOUND` | unknown conversation | — |
| `409` | `CONFLICT` | a person or the room is busy then, or the time is outside opening hours | `details.conflicts`: a list of `{ "who", "kind" (`staff`, `room` or `hours`), "date", "from", "to" }` (`from` and `to` are the opening hours for `hours`); `details.freeTime`: `{ "makeup": { "from", "to" }, "shoot": { "from", "to" } }` when every conflict is a busy person or room and the API has a time that is really free that day, otherwise `null` |
| `409` | `CONFLICT` | the conversation already has a booking | `details.bookingId`: that booking's id |

09:00, the time Linh asked for, clashes: Mai is busy 08:00–12:00:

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

Outside the studio's Sunday hours (`08:00`–`18:00`), so no free time is offered:

```http
POST /api/conversations/c-linh/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-25", "makeup": null, "shoot": {"from": "17:00", "to": "19:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Chủ nhật studio mở 08:00–18:00.", "details": {"conflicts": [{"who": "Giờ mở cửa studio", "kind": "hours", "date": "2026-10-25", "from": "08:00", "to": "18:00"}], "freeTime": null}}}
```

The free time, proposed:

```http
POST /api/conversations/c-linh/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": {"from": "13:00", "to": "14:00", "staffId": "u-mai"}, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "status": "Đang tư vấn", "lastMessage": {"from": "studio", "text": "Studio đề xuất ngày 24/10/2026: makeup 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B.", "at": "2026-10-20T09:42:00+07:00"}, "updatedAt": "2026-10-20T09:42:00+07:00", "bookingId": null, "messages": […]}
```

Only the Admin proposes:

```http
POST /api/conversations/c-linh/proposals
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"date": "2026-10-24", "makeup": null, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

Minh Anh's graduation conversation already has its booking, GS-1022, so it takes no new proposal:

```http
POST /api/conversations/c-customer2/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-27", "makeup": null, "shoot": {"from": "14:00", "to": "16:00", "staffId": "u-tuan", "roomId": "r-b"}}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Hội thoại này đã có booking GS-1022. Đổi giờ trong booking.", "details": {"bookingId": "GS-1022"}}}
```

A proposal for Anh's portrait, without make-up (answered below):

```http
POST /api/conversations/c-anh/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-27", "makeup": null, "shoot": {"from": "09:00", "to": "10:00", "staffId": "u-staff3", "roomId": "r-b"}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-anh", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Đang tư vấn", "lastMessage": {"from": "studio", "text": "Studio đề xuất ngày 27/10/2026: chụp 09:00–10:00 với Hoàng Gia Huy tại Phòng B.", "at": "2026-10-20T09:43:00+07:00"}, "updatedAt": "2026-10-20T09:43:00+07:00", "bookingId": null, "messages": […]}
```

## POST /api/conversations/:id/proposals/:proposalId/answer

Who: the conversation's customer (step G6, customer side). Answers the open proposal: `agree` makes the conversation *Đã chốt lịch* (the Admin may then create the booking, `05-bookings.md`); `decline` brings it back to *Đang tư vấn*. The answer becomes a message of kind `answer`. Per the product owners' answer ([follow-up answer 3](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28854602184238579)), an old proposal replaced by a newer one cannot be answered (`409` `"Đề xuất này đã được thay bằng đề xuất mới."`), distinct from one already answered (`409` `"Đề xuất này đã được trả lời."`). Nor can a proposal voided by the customer's own booking request (*A request that changes the time*, above; `409` `"Đề xuất này không còn hiệu lực vì bạn đã gửi yêu cầu đổi giờ."`, the team's wording).

Body: `answer`, string, required: `agree` or `decline`.

Success: `200` with the whole conversation.

Errors:

| Status | `code` | When | `fields` |
|---|---|---|---|
| `400` | `VALIDATION_ERROR` | `answer` is not `agree` or `decline` | `answer`: "Chọn agree hoặc decline." |
| `401` | `UNAUTHENTICATED` | no token | — |
| `403` | `FORBIDDEN` | not a customer | — |
| `404` | `NOT_FOUND` | unknown conversation or proposal, or another customer's conversation | — |
| `409` | `CONFLICT` | the proposal is no longer open: already answered (`"Đề xuất này đã được trả lời."`), replaced by a newer proposal (`"Đề xuất này đã được thay bằng đề xuất mới."`), or voided by a booking request that changed the time (`"Đề xuất này không còn hiệu lực vì bạn đã gửi yêu cầu đổi giờ."`) | — |

Anh declines; the conversation goes back to *Đang tư vấn*:

```http
POST /api/conversations/c-anh/proposals/pr-2/answer
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"answer": "decline"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-anh", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Đang tư vấn", "lastMessage": {"from": "customer", "text": "Chưa đồng ý lịch đề xuất.", "at": "2026-10-20T09:44:00+07:00"}, "updatedAt": "2026-10-20T09:44:00+07:00", "bookingId": null, "messages": […]}
```

Another customer may not answer Linh's proposal:

```http
POST /api/conversations/c-linh/proposals/pr-1/answer
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"answer": "agree"}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

An answer that is neither:

```http
POST /api/conversations/c-linh/proposals/pr-1/answer
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"answer": "maybe"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"answer": "Chọn agree hoặc decline."}}}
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

{"id": "c-linh", "customer": {"id": "u-linh", "name": "Nguyễn Thùy Linh"}, "status": "Đã chốt lịch", "lastMessage": {"from": "customer", "text": "Đồng ý lịch đề xuất.", "at": "2026-10-20T09:45:00+07:00"}, "updatedAt": "2026-10-20T09:45:00+07:00", "bookingId": null, "messages": […]}
```

The same proposal answered twice:

```http
POST /api/conversations/c-linh/proposals/pr-1/answer
Authorization: Bearer {{token:linh}}
Content-Type: application/json

{"answer": "agree"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Đề xuất này đã được trả lời."}}
```

Thảo proposes 10:00 on 27/10 for Anh (`pr-3` open):

```http
POST /api/conversations/c-anh/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-27", "makeup": null, "shoot": {"from": "10:00", "to": "11:00", "staffId": "u-staff3", "roomId": "r-b"}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-anh", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Đang tư vấn", "lastMessage": {"from": "studio", "text": "Studio đề xuất ngày 27/10/2026: chụp 10:00–11:00 với Hoàng Gia Huy tại Phòng B.", "at": "2026-10-20T09:46:00+07:00"}, "updatedAt": "2026-10-20T09:46:00+07:00", "bookingId": null, "messages": […]}
```

Thảo sends a newer proposal for 14:00 (`pr-4`), replacing `pr-3`:

```http
POST /api/conversations/c-anh/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-27", "makeup": null, "shoot": {"from": "14:00", "to": "15:00", "staffId": "u-staff3", "roomId": "r-b"}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-anh", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Đang tư vấn", "lastMessage": {"from": "studio", "text": "Studio đề xuất ngày 27/10/2026: chụp 14:00–15:00 với Hoàng Gia Huy tại Phòng B.", "at": "2026-10-20T09:47:00+07:00"}, "updatedAt": "2026-10-20T09:47:00+07:00", "bookingId": null, "messages": […]}
```

Trying to answer the replaced proposal (`pr-3`):

```http
POST /api/conversations/c-anh/proposals/pr-3/answer
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"answer": "agree"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Đề xuất này đã được thay bằng đề xuất mới."}}
```

Anh agrees to `pr-4`; `c-anh` is *Đã chốt lịch* and has no booking yet:

```http
POST /api/conversations/c-anh/proposals/pr-4/answer
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"answer": "agree"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-anh", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Đã chốt lịch", "lastMessage": {"from": "customer", "text": "Đồng ý lịch đề xuất.", "at": "2026-10-20T09:48:00+07:00"}, "updatedAt": "2026-10-20T09:48:00+07:00", "bookingId": null, "messages": […]}
```

Before creating the booking, Thảo proposes 15:00 instead (`pr-5`): the agreed `pr-4` is void and `c-anh` goes back to *Đang tư vấn*:

```http
POST /api/conversations/c-anh/proposals
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"date": "2026-10-27", "makeup": null, "shoot": {"from": "15:00", "to": "16:00", "staffId": "u-staff3", "roomId": "r-b"}}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-anh", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Đang tư vấn", "lastMessage": {"from": "studio", "text": "Studio đề xuất ngày 27/10/2026: chụp 15:00–16:00 với Hoàng Gia Huy tại Phòng B.", "at": "2026-10-20T09:49:00+07:00"}, "updatedAt": "2026-10-20T09:49:00+07:00", "bookingId": null, "messages": […]}
```

`pr-4` can no longer be answered:

```http
POST /api/conversations/c-anh/proposals/pr-4/answer
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"answer": "agree"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Đề xuất này đã được thay bằng đề xuất mới."}}
```

And the booking cannot be created from the void agreement (`05-bookings.md`):

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId": "c-anh", "serviceId": "chan-dung", "packageId": "chan-dung-cv", "people": 1, "editStaffId": "u-tuan"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Khách chưa đồng ý lịch đề xuất."}}
```

Anh agrees to `pr-5`; `c-anh` is *Đã chốt lịch* again:

```http
POST /api/conversations/c-anh/proposals/pr-5/answer
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"answer": "agree"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-anh", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Đã chốt lịch", "lastMessage": {"from": "customer", "text": "Đồng ý lịch đề xuất.", "at": …}, "updatedAt": …, "bookingId": null, "messages": […]}
```

A booking request sent without choosing a conversation is added to `c-anh`, her conversation without a booking (`200`). It keeps 15:00 on 27/10 and only adds a costume, so `pr-5` stays agreed and `c-anh` stays *Đã chốt lịch*; it is her first request here, so its service and package are not compared:

```http
POST /api/conversations
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"text": "Em giữ giờ 15:00, cho em thuê thêm áo dài trắng size M ạ.", "request": {"serviceId": "chan-dung", "packageId": "chan-dung-cv", "date": "2026-10-27", "time": "15:00", "people": 1, "extras": [{"extraId": "trang-phuc", "modelId": "ao-dai-trang", "size": "M"}]}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-anh", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Đã chốt lịch", "lastMessage": {"from": "customer", "text": "Em giữ giờ 15:00, cho em thuê thêm áo dài trắng size M ạ.", "at": …}, "updatedAt": …, "bookingId": null, "messages": […]}
```

Another booking request added to `c-anh` (`200`) asks for 14:00, not the agreed 15:00, so it voids `pr-5` and `c-anh` goes back to *Đang tư vấn*:

```http
POST /api/conversations
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"text": "Em gửi thêm yêu cầu chụp chân dung chiều 27/10 ạ.", "request": {"serviceId": "chan-dung", "packageId": "chan-dung-cv", "date": "2026-10-27", "time": "14:00", "people": 1}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-anh", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Đang tư vấn", "lastMessage": {"from": "customer", "text": "Em gửi thêm yêu cầu chụp chân dung chiều 27/10 ạ.", "at": …}, "updatedAt": …, "bookingId": null, "messages": […]}
```

The booking cannot be created while the voided `pr-5` is the latest proposal (`05-bookings.md`):

```http
POST /api/bookings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"conversationId": "c-anh", "serviceId": "chan-dung", "packageId": "chan-dung-cv", "people": 1, "editStaffId": "u-tuan"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Khách đã gửi yêu cầu đổi giờ."}}
```

And `pr-5` can no longer be answered:

```http
POST /api/conversations/c-anh/proposals/pr-5/answer
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"answer": "agree"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Đề xuất này không còn hiệu lực vì bạn đã gửi yêu cầu đổi giờ."}}
```

Anh writes in `c-customer2`, her conversation for `GS-1022`, which now has her newest message:

```http
POST /api/conversations/c-customer2/messages
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"text": "Chị ơi buổi chụp 18/10 của em có ảnh xem trước chưa ạ?"}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-customer2", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Đã chốt lịch", "lastMessage": {"from": "customer", "text": "Chị ơi buổi chụp 18/10 của em có ảnh xem trước chưa ạ?", "at": …}, "updatedAt": …, "bookingId": "GS-1022", "messages": […]}
```

A plain message sent without choosing a conversation still goes to `c-anh`, her conversation without a booking, not to `c-customer2` where her newest message is (`200`):

```http
POST /api/conversations
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"text": "Em hỏi thêm khi chọn ảnh xong thì thanh toán 70% ở mục Lịch chụp phải không ạ?"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-anh", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Đang tư vấn", "lastMessage": {"from": "customer", "text": "Em hỏi thêm khi chọn ảnh xong thì thanh toán 70% ở mục Lịch chụp phải không ạ?", "at": …}, "updatedAt": …, "bookingId": null, "messages": […]}
```

So does a new booking request: the product owners' example of a conversation A without a booking and a booked conversation B with the newest message (`200`, added to `c-anh`):

```http
POST /api/conversations
Authorization: Bearer {{token:customer2}}
Content-Type: application/json

{"text": "Em muốn đặt thêm một buổi chụp chân dung CV vào ngày 28/10 ạ.", "request": {"serviceId": "chan-dung", "packageId": "chan-dung-cv", "date": "2026-10-28", "time": "10:00", "people": 1}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "c-anh", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Đang tư vấn", "lastMessage": {"from": "customer", "text": "Em muốn đặt thêm một buổi chụp chân dung CV vào ngày 28/10 ạ.", "at": …}, "updatedAt": …, "bookingId": null, "messages": […]}
```

Thảo answers Anh's question in `c-customer2`:

```http
POST /api/conversations/c-customer2/messages
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"text": "Dạ đúng rồi bạn nhé, chọn ảnh xong bạn thanh toán 70% ngay trong mục Lịch chụp ạ."}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "c-customer2", "customer": {"id": "u-customer2", "name": "Trần Minh Anh"}, "status": "Đã chốt lịch", "lastMessage": {"from": "studio", "text": "Dạ đúng rồi bạn nhé, chọn ảnh xong bạn thanh toán 70% ngay trong mục Lịch chụp ạ.", "at": …}, "updatedAt": …, "bookingId": "GS-1022", "messages": […]}
```

## Changes

- 2026-11-20 — First version. No client code calls these endpoints yet.
- 2026-11-21 — A request's extras gain `modelName`, the costume model's name, so a screen can show "Áo cử nhân" without loading the catalogue again. No client code calls these endpoints yet.
- 2026-11-22 — `POST /api/conversations/:id/proposals` refuses a conversation that already has a booking (`409`, with `details.bookingId`); until now a new proposal could be agreed again after the booking was made. Found in Khánh's review of PR #5. No client code calls this endpoint yet.
- 2026-11-22 — `POST /api/conversations/:id/proposals` runs the clash check of `04-schedule.md`: it also refuses a time outside opening hours and costumes out of stock, takes an optional `costumes` list (entered by the Admin), and offers free time only when that time is really free; `conflicts.kind` gains `hours` and `costume`. Until now the proposal had its own check, which left out hours and stock and offered the fixed free time even once it was held. Found in Khánh's review of PR #5. No client code calls this endpoint yet.
- 2026-11-22 — `POST /api/conversations/:id/proposals` no longer takes `costumes` and no longer refuses for costume stock; `conflicts.kind` is `staff`, `room` or `hours`. The product owners decided the clash check covers people and rooms only ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798)). The earlier line of today added the costume check; this one takes it back. No client code calls this endpoint yet.
- 2026-11-27 — `POST /api/conversations` joins the customer's latest conversation (by newest message `updatedAt`) and returns `200` keeping its `status` when that conversation is not *Hoàn thành* and either has no booking or already has a booking while the body has no `request`; it opens a new conversation (`201`) when there is no conversation, the latest is *Hoàn thành*, or the latest has a booking and the body includes `request`. `POST /api/conversations/:id/proposals/:proposalId/answer` returns `409` `"Đề xuất này đã được thay bằng đề xuất mới."` for a `replaced` proposal, distinct from `"Đề xuất này đã được trả lời."`. Per the product owners' answers ([answer 5](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622), [follow-up answers 2 and 3](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28854602184238579)). Client G3 (`/tu-van`) updated after mock.
- 2026-11-28 — `POST /api/conversations` states which conversation counts as the latest when two have their newest message at the same moment: the one listed first by `GET /api/conversations`, as screen G3 already reads it (PR #8 review). No example changes: no two seed conversations tie.
- 2026-11-28 — `POST /api/conversations` follows the product owners' later answer ([part II, answer 6](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108)), which replaces the rule of 2026-11-27 for a message sent without choosing a conversation: it goes to the customer's conversation that has no booking and is not *Hoàn thành*, even a booking request; only when there is none does a request open a new conversation and plain text join the newest conversation that is not *Hoàn thành*. Two examples now answer `c-anh` (`200`) where they answered `c-customer2` and a new `c-customer2-2`. `POST /api/conversations/:id/proposals` also replaces an agreed proposal while the conversation has no booking, and the conversation goes back to *Đang tư vấn* ([part II, answer 5](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108)); four new examples on `c-anh`. Message times after the new examples are written as `…`. Client G3 (`/tu-van`) follows the mock.
- 2026-11-28 — A proposal outside opening hours is refused with the day's hours ("Chủ nhật studio mở 08:00–18:00."); the hours are per day of the week (`10-admin.md`) and binding by the product owners' decision ([part II, answer 4](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108)), no longer a team rule.
- 2026-12-01 — A booking request's costume carries `quantity` per size (1 to 200, `1` when left out): a costume may appear once per size, all with the same model, its quantities adding up to at most `people`; every other extra appears at most once and answers `quantity: 1`. New `request.extras` messages and a `400` example. The team's decision (An), not a product-owner answer; the Admin's booking still sets and may change the costumes it holds. Client code (G3, and the Admin's booking form) reads it from the commits after the mock's.
- 2026-12-14 — A `text` made only of spaces or line breaks is refused like an empty one, on `POST /api/conversations` and `POST /api/conversations/:id/messages`, with the messages already listed; the text is otherwise stored as sent. Written before the server routes and their tests; the mock already does this. The team's decision (An), not a product-owner answer. No example changes.
- 2026-12-20 — A booking request that changes the time voids the proposal in force (product owners, 2026-12-10, [round 2 answer 3](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28912925911739539&reply_comment_id=28932811376417659)): an agreed time stops counting, a *Đã chốt lịch* conversation goes back to *Đang tư vấn*, and while that proposal is the latest, `POST /api/bookings` answers `409` `"Khách đã gửi yêu cầu đổi giờ."`; an open proposal can no longer be answered (`409` `"Đề xuất này không còn hiệu lực vì bạn đã gửi yêu cầu đổi giờ."`). A request changes the time when its date, its time (the proposal's `shoot.from`) or its make-up differs from the proposal, or its service or package differs from the customer's latest earlier request in the conversation, not the first. `Proposal.status` gains `voided`. A request that only adds costumes or changes the number of people, and a plain message, change nothing. Until now a request kept the status. A request and *Tạo booking* on the same conversation at the same moment are taken one after the other. Four new examples on `c-anh` around Anh's request for 14:00, which now voids `pr-5`. The comparisons are the team's reading (An); the server, the mock and the Admin screen follow in the same pull request.
