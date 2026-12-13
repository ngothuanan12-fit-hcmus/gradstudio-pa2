# Reminders

What a customer sees in their account (`Lịch chụp của tôi`, step G7): reminders scheduled automatically once a booking's 30% deposit succeeds (`06-payments.md`, *Đã đặt lịch*). No endpoint creates or edits reminders directly; this file only reads them.

**Rules (R4 and `10-admin.md`):**
1. When a booking moves to *Đã đặt lịch*, one reminder is created with `dueAt` set `settings.reminderHoursBefore` hours (`24` at start) before the booking's earliest milestone (`makeup.from` if present, otherwise `shoot.from`). For `GS-1024` (`24/10/2026`, make-up starting at `13:00`), `dueAt` is `2026-10-23T13:00:00+07:00`.
2. Changing `reminderHoursBefore` in `10-admin.md` applies only to reminders created after the change (R4).
3. Per the product owners ([2026-11-28 parts III–IV](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858454523853345)), non-schedule booking edits (`people`, `sessionType`, `extras`) leave reminders unchanged. When rescheduling (`date`, `makeup`, `shoot`) a booking in *Đã đặt lịch*:
   - If an unsent reminder (`emailStatus === "pending"`) exists, it is replaced/updated (`dueAt` and `message` updated in place; team reading: keeping that pending reminder's original `hoursBefore`).
   - If its previous reminder(s) already have `emailStatus === "sent"` or `"failed"`, those historical records stay untouched and a new `"pending"` reminder (`emailSentAt: null`, `hoursBefore` taken from the current `settings.reminderHoursBefore`) is created for the new slot.
4. Cancelling a booking removes its reminders.

**Product owner decisions.** Per the product owners' 2026-11-28 answers ([parts III–IV](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858454523853345)), reminders carry delivery channels (`inApp`, `email`) and e-mail status `pending` (*Chờ gửi*), `sent` (*Đã gửi*), or `failed` (*Gửi lỗi*). Per the product owners' 2026-11-29 decision ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28889064580792339&reply_comment_id=28891001313931999)), the current reminder message text (booking code, date, make-up and shoot times, assigned staff, and room) is enough, requiring the earliest milestone and its time, and the e-mail may use the same text.

## Objects

**Reminder**

| Field | Type | Notes |
|---|---|---|
| `id` | string | `rem-…`, e.g. `rem-gs-1024` |
| `bookingId` | string | e.g. `GS-1024` |
| `customerId` | string | Owner of the booking |
| `dueAt` | string | ISO 8601 with offset (`+07:00`) |
| `hoursBefore` | integer | Snapshot of `reminderHoursBefore` when created |
| `channels` | list of strings | `["inApp", "email"]` |
| `emailStatus` | string | `pending` (*Chờ gửi*), `sent` (*Đã gửi*), or `failed` (*Gửi lỗi*) |
| `emailSentAt` | string or `null` | ISO 8601 with offset when `sent`, otherwise `null` |
| `message` | string | Vietnamese reminder text shown in the customer's account |

## GET /api/reminders

Who: a customer (their own reminders) or the Admin (all reminders). Ordered by `dueAt` descending (newest/upcoming first).

Query:

| Parameter | Type | Required | Limits |
|---|---|---|---|
| `bookingId` | string | no | filter to one booking (`404` if unknown or another customer's booking) |

Success: `200` with a list of reminder objects. In `empty` mode, returns `[]`.

Errors: `401` without a token; `403` for staff or Superadmin; `404` when `bookingId` is unknown or belongs to another customer.

Minh Anh reads her reminders, newest due first (seeded bookings, whose deposits are paid):

```http
GET /api/reminders
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "rem-gs-1022", "bookingId": "GS-1022", "customerId": "u-customer2", "dueAt": "2026-10-17T13:00:00+07:00", "hoursBefore": 24, "channels": ["inApp", "email"], "emailStatus": "sent", "emailSentAt": …, "message": "Nhắc lịch GS-1022 ngày 18/10/2026: makeup 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B."}, {"id": "rem-gs-1020", "bookingId": "GS-1020", "customerId": "u-customer2", "dueAt": "2026-10-16T13:00:00+07:00", "hoursBefore": 24, "channels": ["inApp", "email"], "emailStatus": "sent", "emailSentAt": …, "message": "Nhắc lịch GS-1020 ngày 17/10/2026: makeup 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B."}, {"id": "rem-gs-1019", "bookingId": "GS-1019", "customerId": "u-customer2", "dueAt": "2026-10-15T13:00:00+07:00", "hoursBefore": 24, "channels": ["inApp", "email"], "emailStatus": "sent", "emailSentAt": …, "message": "Nhắc lịch GS-1019 ngày 16/10/2026: makeup 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B."}]
```

Thảo filters reminders by booking (`GS-1022`):

```http
GET /api/reminders?bookingId=GS-1022
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "rem-gs-1022", "bookingId": "GS-1022", "customerId": "u-customer2", "dueAt": "2026-10-17T13:00:00+07:00", "hoursBefore": 24, "channels": ["inApp", "email"], "emailStatus": "sent", "emailSentAt": …, "message": "Nhắc lịch GS-1022 ngày 18/10/2026: makeup 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B."}]
```

Thảo lists all reminders across booked sessions:

```http
GET /api/reminders
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "rem-gs-1023", "bookingId": "GS-1023", "customerId": "u-khoa", "dueAt": "2026-10-23T08:00:00+07:00", "hoursBefore": 24, "channels": ["inApp", "email"], "emailStatus": "pending", "emailSentAt": null, "message": "Nhắc lịch GS-1023 ngày 24/10/2026: makeup 08:00–12:00 với Mai, chụp 08:00–12:00 với Mai tại Phòng A."}, {"id": "rem-gs-1022", "bookingId": "GS-1022", "customerId": "u-customer2", "dueAt": "2026-10-17T13:00:00+07:00", "hoursBefore": 24, "channels": ["inApp", "email"], "emailStatus": "sent", "emailSentAt": …, "message": "Nhắc lịch GS-1022 ngày 18/10/2026: makeup 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B."}, {"id": "rem-gs-1020", "bookingId": "GS-1020", "customerId": "u-customer2", "dueAt": "2026-10-16T13:00:00+07:00", "hoursBefore": 24, "channels": ["inApp", "email"], "emailStatus": "sent", "emailSentAt": …, "message": "Nhắc lịch GS-1020 ngày 17/10/2026: makeup 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B."}, {"id": "rem-gs-1019", "bookingId": "GS-1019", "customerId": "u-customer2", "dueAt": "2026-10-15T13:00:00+07:00", "hoursBefore": 24, "channels": ["inApp", "email"], "emailStatus": "sent", "emailSentAt": …, "message": "Nhắc lịch GS-1019 ngày 16/10/2026: makeup 13:00–14:00 với Mai, chụp 14:00–16:00 với Tuấn tại Phòng B."}, {"id": "rem-gs-1021", "bookingId": "GS-1021", "customerId": "u-bao", "dueAt": "2026-10-09T09:00:00+07:00", "hoursBefore": 24, "channels": ["inApp", "email"], "emailStatus": "sent", "emailSentAt": …, "message": "Nhắc lịch GS-1021 ngày 10/10/2026: makeup 09:00–10:00 với Mai, chụp 10:00–12:00 với Tuấn tại Phòng B."}]
```

Another customer's booking answers `404` (`linh` asking for `GS-1022`):

```http
GET /api/reminders?bookingId=GS-1022
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

Staff cannot read customer reminders through this endpoint:

```http
GET /api/reminders
Authorization: Bearer {{token:mai}}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

No token:

```http
GET /api/reminders
```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"error": {"code": "UNAUTHENTICATED", "message": "Bạn cần đăng nhập."}}
```

## Changes

- 2026-11-21 — First version. No client code calls this endpoint yet.
- 2026-11-28 — Add `emailStatus: "failed"` (*Gửi lỗi*) alongside `pending` and `sent`, clarify that non-schedule `PATCH` edits leave reminders untouched, and specify reschedule history rules: `pending` reminders update in place keeping their `hoursBefore`, while `sent` or `failed` reminders stay in history and a new `pending` reminder is created using the current `reminderHoursBefore`.
- 2026-11-28 — Cite product owners' [2026-11-28 parts III–IV](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858454523853345) for `emailStatus: "failed"` and reschedule reminder behavior, drop the outdated assumption note on failed status, and note as the team's reading that updating a `pending` reminder in place keeps its original `hoursBefore` (PR #10 review).
- 2026-11-29 — Close the open reminder-text question per the product owners' [2026-11-29 answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28889064580792339&reply_comment_id=28891001313931999): current reminder text is enough (earliest milestone and its time required; e-mail may use the same text).
- 2026-12-13 — PA#4: a payment can no longer be finished by an unsigned result (`06-payments.md`, R8), so the examples read the reminders of seeded bookings (GS-1022 and others) instead of GS-1024; the seed gains GS-1019 with its reminder. No change to the endpoint.
