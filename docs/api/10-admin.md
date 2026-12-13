# Admin accounts and settings

What only the Superadmin does (step G11): list and create Admin accounts, and set the system-wide settings: the studio's opening hours and how long before a shoot reminders go out. Every endpoint here answers `403` to any other role, and `401` without a token.

**Sample data.** The brief sets reminders at 24 hours before the earliest milestone, so `reminderHoursBefore` starts at `24`. It gives no opening hours: `08:00`–`18:00` every day is a sample, the hours of the PA#2 schedule (Mai's day starts at 08:00). The new Admin in the examples (Phan Thị Ngọc) is a sample too.

## Objects

**Admin account**

| Field | Type | Notes |
|---|---|---|
| `id` | string | `u-…` |
| `name` | string | Shown on screen |
| `email` | string | The sign-in e-mail |

The password is never in an answer.

**Settings**

| Field | Type | Notes |
|---|---|---|
| `openingHours` | object | One key per day of the week, `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun`; each `{ "open", "close" }` in `HH:MM`, or `null` when the studio is closed that day every week. The product owners ([part II, answer 4](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108)) set the hours as weekdays (Monday to Friday) and weekends (Saturday and Sunday); hours per day are the team's decision (An, 2026-12-02) and hold that case too: the same hours on Monday to Friday and on Saturday and Sunday are those two groups. A proposal, a new booking and a reschedule must sit inside the hours of their date (`04-schedule.md`); a customer's wished time is not checked, and changing the hours leaves existing bookings as they are (same answer). The sample values, `08:00`–`18:00` every day, are the team's and cover GS-1024 (Saturday 24/10/2026, 09:00–16:00) as the answer asks |
| `exceptions` | list | Dated exceptions, by date: `{ "date", "name", "closed": true }` (closed all day) or `{ "date", "name", "closed": false, "open", "close" }` (one window that replaces that date's weekly hours). `date` is `YYYY-MM-DD`, at most one exception a date; `name` 1 to 100 characters, e.g. "Tết Dương lịch". At most 100. The team's decision (An, 2026-12-02); the product owners have not ruled on it. A closed date refuses proposals, new bookings and reschedules like hours do, and bookings already on it stay. The sample has none |
| `reminderHoursBefore` | integer | How many hours before the earliest milestone of a booking its reminder goes out (R4) |

**Holiday suggestion** (read only, `GET /api/settings`)

| Field | Type | Notes |
|---|---|---|
| `monthDay` | string | `MM-DD` |
| `name` | string | The holiday's name |

The four public holidays of the Labour Code 2019 (Bộ luật Lao động, 45/2019/QH14), article 112, that fall on the same solar date every year: 01-01 Tết Dương lịch, 04-30 Ngày Chiến thắng, 05-01 Ngày Quốc tế lao động, 09-02 Quốc khánh. The Lunar New Year, the Hùng Kings' day and the second day of the National Day move from year to year and are left out. A suggestion closes nothing: the screen offers it, and only an exception the Superadmin saves counts.

## GET /api/admins

Who: the Superadmin. Every Admin account, in the order they were created.

Success: `200` with a list of Admin accounts.

Errors: `401` without a token; `403` for any other role.

```http
GET /api/admins
Authorization: Bearer {{token:superadmin}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "u-thao", "name": "Thảo", "email": "thao@gradstudio.test"}]
```

No token:

```http
GET /api/admins
```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"error": {"code": "UNAUTHENTICATED", "message": "Bạn cần đăng nhập."}}
```

## POST /api/admins

Who: the Superadmin. Creates an Admin account, who can then sign in with that e-mail and password.

Body:

| Field | Type | Required | Limits |
|---|---|---|---|
| `name` | string | yes | 1 to 100 characters |
| `email` | string | yes | an e-mail address, at most 254 characters, not used by any account |
| `password` | string | yes | 8 to 128 characters |

Success: `201` with the new Admin account.

Errors:

| Status | `code` | When | `fields` |
|---|---|---|---|
| `400` | `VALIDATION_ERROR` | a field missing or outside its limits | `name`: "Nhập họ tên." or "Họ tên tối đa 100 ký tự."; `email`: "Nhập e-mail." or "E-mail chưa đúng định dạng."; `password`: "Mật khẩu từ 8 đến 128 ký tự." |
| `401` | `UNAUTHENTICATED` | no token | — |
| `403` | `FORBIDDEN` | not the Superadmin | — |
| `409` | `CONFLICT` | the e-mail already has an account | — |

A new Admin:

```http
POST /api/admins
Authorization: Bearer {{token:superadmin}}
Content-Type: application/json

{"name": "Phan Thị Ngọc", "email": "ngoc@gradstudio.test", "password": "ngoc-demo-2026"}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "u-ngoc", "name": "Phan Thị Ngọc", "email": "ngoc@gradstudio.test"}
```

The same e-mail again:

```http
POST /api/admins
Authorization: Bearer {{token:superadmin}}
Content-Type: application/json

{"name": "Phan Thị Ngọc", "email": "ngoc@gradstudio.test", "password": "ngoc-demo-2026"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "E-mail này đã có tài khoản."}}
```

Fields left empty or too short:

```http
POST /api/admins
Authorization: Bearer {{token:superadmin}}
Content-Type: application/json

{"name": "", "email": "ngoc", "password": "123"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"name": "Nhập họ tên.", "email": "E-mail chưa đúng định dạng.", "password": "Mật khẩu từ 8 đến 128 ký tự."}}}
```

An Admin may not create Admins:

```http
POST /api/admins
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"name": "Lý Văn Tâm", "email": "tam@gradstudio.test", "password": "tam-demo-2026"}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

## GET /api/settings

Who: the Superadmin.

Success: `200` with the settings and `holidaySuggestions`, a list of holiday suggestions.

Errors: `401` without a token; `403` for any other role.

```http
GET /api/settings
Authorization: Bearer {{token:superadmin}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"openingHours": {"mon": {"open": "08:00", "close": "18:00"}, "tue": {"open": "08:00", "close": "18:00"}, "wed": {"open": "08:00", "close": "18:00"}, "thu": {"open": "08:00", "close": "18:00"}, "fri": {"open": "08:00", "close": "18:00"}, "sat": {"open": "08:00", "close": "18:00"}, "sun": {"open": "08:00", "close": "18:00"}}, "exceptions": [], "reminderHoursBefore": 24, "holidaySuggestions": [{"monthDay": "01-01", "name": "Tết Dương lịch"}, {"monthDay": "04-30", "name": "Ngày Chiến thắng"}, {"monthDay": "05-01", "name": "Ngày Quốc tế lao động"}, {"monthDay": "09-02", "name": "Quốc khánh"}]}
```

A customer may not read them:

```http
GET /api/settings
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

## PUT /api/settings

Who: the Superadmin. Replaces the settings: every field is sent every time (`holidaySuggestions` is not part of them and is ignored). A new `reminderHoursBefore` applies to reminders set after the change (R4). New hours and exceptions change no booking: the answer lists, in `outsideHours`, the bookings in *Chờ cọc 30%* or *Đã đặt lịch* that now fall outside the hours of their date, so the screen can warn; a later reschedule of one of them must fit the new hours (`05-bookings.md`).

Body:

| Field | Type | Required | Limits |
|---|---|---|---|
| `openingHours.mon` … `openingHours.sun` | object or `null` | yes | `null`: closed that day every week |
| `openingHours.<day>.open` | string | when the day is not `null` | `HH:MM` |
| `openingHours.<day>.close` | string | when the day is not `null` | `HH:MM`, after `open` |
| `exceptions` | list | yes (may be empty) | at most 100 |
| `exceptions[i].date` | string | yes | `YYYY-MM-DD`, not twice in the list |
| `exceptions[i].name` | string | yes | 1 to 100 characters |
| `exceptions[i].closed` | boolean | yes | `true`: closed all day |
| `exceptions[i].open`, `exceptions[i].close` | string | when `closed` is `false` | `HH:MM`, `close` after `open` |
| `reminderHoursBefore` | integer | yes | 1 to 168 (one week) |

Success: `200` with the new settings (exceptions by date) and `outsideHours`: a list of `{ "bookingId", "date", "from", "to", "reason" }`, by date, where `from` is the booking's earliest slot start, `to` its latest slot end and `reason` the same words as the clash check's refusal for that date (`04-schedule.md`); empty when none.

Errors:

| Status | `code` | When | `fields` |
|---|---|---|---|
| `400` | `VALIDATION_ERROR` | a field missing or outside its limits | `openingHours.<day>.open`: "Giờ theo dạng HH:MM."; `openingHours.<day>.close`: "Giờ theo dạng HH:MM." or "Giờ đóng cửa phải sau giờ mở cửa."; `exceptions`: "Danh sách ngày ngoại lệ không hợp lệ." or "Tối đa 100 ngày ngoại lệ."; `exceptions.<i>.date`: "Ngày theo dạng YYYY-MM-DD." or "Ngày này đã có ngoại lệ."; `exceptions.<i>.name`: "Nhập tên ngày." or "Tên tối đa 100 ký tự."; `exceptions.<i>.closed`: "Chọn nghỉ cả ngày hoặc một khung giờ."; `exceptions.<i>.open`, `exceptions.<i>.close`: as for a day; `reminderHoursBefore`: "Số giờ từ 1 đến 168." |
| `401` | `UNAUTHENTICATED` | no token | — |
| `403` | `FORBIDDEN` | not the Superadmin | — |

Reminders two days ahead, the hours unchanged:

```http
PUT /api/settings
Authorization: Bearer {{token:superadmin}}
Content-Type: application/json

{"openingHours": {"mon": {"open": "08:00", "close": "18:00"}, "tue": {"open": "08:00", "close": "18:00"}, "wed": {"open": "08:00", "close": "18:00"}, "thu": {"open": "08:00", "close": "18:00"}, "fri": {"open": "08:00", "close": "18:00"}, "sat": {"open": "08:00", "close": "18:00"}, "sun": {"open": "08:00", "close": "18:00"}}, "exceptions": [], "reminderHoursBefore": 48}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"openingHours": {"mon": {"open": "08:00", "close": "18:00"}, "tue": {"open": "08:00", "close": "18:00"}, "wed": {"open": "08:00", "close": "18:00"}, "thu": {"open": "08:00", "close": "18:00"}, "fri": {"open": "08:00", "close": "18:00"}, "sat": {"open": "08:00", "close": "18:00"}, "sun": {"open": "08:00", "close": "18:00"}}, "exceptions": [], "reminderHoursBefore": 48, "outsideHours": []}
```

Saturdays until noon, closed on Sundays, and closed on 1 January 2027. GS-1020 and GS-1024 (Saturdays, until 16:00) and GS-1022 (a Sunday) stay booked, listed in `outsideHours`; GS-1023 (Saturday 08:00–12:00) fits:

```http
PUT /api/settings
Authorization: Bearer {{token:superadmin}}
Content-Type: application/json

{"openingHours": {"mon": {"open": "08:00", "close": "18:00"}, "tue": {"open": "08:00", "close": "18:00"}, "wed": {"open": "08:00", "close": "18:00"}, "thu": {"open": "08:00", "close": "18:00"}, "fri": {"open": "08:00", "close": "18:00"}, "sat": {"open": "08:00", "close": "12:00"}, "sun": null}, "exceptions": [{"date": "2027-01-01", "name": "Tết Dương lịch", "closed": true}], "reminderHoursBefore": 24}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"openingHours": {"mon": {"open": "08:00", "close": "18:00"}, "tue": {"open": "08:00", "close": "18:00"}, "wed": {"open": "08:00", "close": "18:00"}, "thu": {"open": "08:00", "close": "18:00"}, "fri": {"open": "08:00", "close": "18:00"}, "sat": {"open": "08:00", "close": "12:00"}, "sun": null}, "exceptions": [{"date": "2027-01-01", "name": "Tết Dương lịch", "closed": true}], "reminderHoursBefore": 24, "outsideHours": [{"bookingId": "GS-1020", "date": "2026-10-17", "from": "13:00", "to": "16:00", "reason": "Thứ Bảy studio mở 08:00–12:00."}, {"bookingId": "GS-1022", "date": "2026-10-18", "from": "13:00", "to": "16:00", "reason": "Chủ nhật studio nghỉ."}, {"bookingId": "GS-1024", "date": "2026-10-24", "from": "13:00", "to": "16:00", "reason": "Thứ Bảy studio mở 08:00–12:00."}]}
```

Saturday closing before opening, an exception date given twice, and no reminder time:

```http
PUT /api/settings
Authorization: Bearer {{token:superadmin}}
Content-Type: application/json

{"openingHours": {"mon": {"open": "08:00", "close": "18:00"}, "tue": {"open": "08:00", "close": "18:00"}, "wed": {"open": "08:00", "close": "18:00"}, "thu": {"open": "08:00", "close": "18:00"}, "fri": {"open": "08:00", "close": "18:00"}, "sat": {"open": "18:00", "close": "08:00"}, "sun": null}, "exceptions": [{"date": "2027-01-01", "name": "Tết Dương lịch", "closed": true}, {"date": "2027-01-01", "name": "Nghỉ thêm", "closed": true}]}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"openingHours.sat.close": "Giờ đóng cửa phải sau giờ mở cửa.", "exceptions.1.date": "Ngày này đã có ngoại lệ.", "reminderHoursBefore": "Số giờ từ 1 đến 168."}}}
```

An Admin may not change them:

```http
PUT /api/settings
Authorization: Bearer {{token:thao}}
Content-Type: application/json

{"openingHours": {"mon": {"open": "07:00", "close": "18:00"}, "tue": {"open": "07:00", "close": "18:00"}, "wed": {"open": "07:00", "close": "18:00"}, "thu": {"open": "07:00", "close": "18:00"}, "fri": {"open": "07:00", "close": "18:00"}, "sat": {"open": "07:00", "close": "18:00"}, "sun": {"open": "07:00", "close": "18:00"}}, "exceptions": [], "reminderHoursBefore": 24}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

## Changes

- 2026-11-20 — First version. No client code calls these endpoints yet.
- 2026-11-21 — Called by the client: `/quan-tri` (step G11). No change to the endpoints.
- 2026-11-28 — `openingHours` has `weekday` (Monday to Friday) and `weekend` (Saturday and Sunday) hours, each `open` and `close`, set by the Superadmin; `PUT /api/settings` checks the four times (`openingHours.weekday.open`, …). The product owners decided the hours bind proposals, new bookings and reschedules by the day of the week ([part II, answer 4](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108)). Sample values stay `08:00`–`18:00` for both (the team's; no time invented). Called by `/quan-tri` (step G11), updated after the mock.
- 2026-12-02 — `openingHours` has one key per day of the week (`mon` … `sun`), each `{ "open", "close" }` or `null` for a day closed every week, in place of `weekday` and `weekend`; new `exceptions` (dated: closed all day, or one window replacing that date's hours); `GET /api/settings` adds the read-only `holidaySuggestions` (the four fixed-date public holidays of the Labour Code 2019, article 112); `PUT /api/settings` checks the seven days and the exceptions (`openingHours.<day>.open`, `exceptions.<i>.date`, …) and answers with `outsideHours`, the standing bookings that now fall outside, changing none of them. The team's decision (An); the product owners' weekday and weekend hours ([part II, answer 4](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108)) are the case of equal hours on Monday to Friday and on Saturday and Sunday. Samples: `08:00`–`18:00` every day, no exception. Client: `/quan-tri/gio-nhac-lich` (step G11) and the booking form (step G3), to be updated after the mock.
- 2026-12-13 — `outsideHours` in the `PUT /api/settings` example follows the seeded bookings (GS-1022's Sunday); GS-1024 is still *Chờ cọc 30%* at that point. No change to the endpoint.
