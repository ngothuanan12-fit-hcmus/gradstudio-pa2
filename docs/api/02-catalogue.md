# Catalogue

What a visitor sees before signing in (step G1): the services with their packages and prices, the extras, sample photos and reviews; the studio's opening hours, which the booking form (G3) uses to offer a wished time; and the studio's date, which every calendar of the client starts from. All six endpoints are open to visitors and only read.

Prices follow the brief: Kỷ yếu lớp from 350.000đ per person, Tốt nghiệp from 1.800.000đ, Chân dung/CV from 690.000đ; Gói Tốt nghiệp Premium is 1.800.000đ for 2 hours and 30 edited photos. Per the product owners ([2026-11-27 answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622)), the brief fixes only Gói Tốt nghiệp Premium and the team sets the other packages so long as every service has at least one package with a name, duration, edited-photo count and price, and a service's "từ …đ" price (`priceFrom`) is the lowest price among its packages: the team sets Gói Kỷ yếu lớp (`ky-yeu-lop`) to 240 minutes, 60 edited photos and 350.000đ per person (booking price = per-person price × people, computed with the 30% deposit by the server, R3), and Gói Chân dung/CV (`chan-dung-cv`) to 60 minutes, 10 edited photos and 690.000đ. The product owners also decided ([2026-11-22 answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798)): an extra has no price of its own, a booking costs its package's price (GS-1024: 1.800.000đ, make-up included), and extras are recorded only so the Admin can plan people and costumes; costume stock is not checked. A package's `includes` is part of its description on the price list.

**Sample data.** The costume models and sizes (Áo cử nhân S–XL, Áo dài trắng S–L) and the reviews (names, ratings, texts, dates) in the examples below are sample data written by the team to fill the story, not facts from the brief; `mock/data/README.md` marks each value's source.

## Objects

**Service**

| Field | Type | Notes |
|---|---|---|
| `id` | string | `ky-yeu`, `tot-nghiep`, `chan-dung` |
| `name` | string | Shown on screen |
| `summary` | string | One line inviting the reader, saying who the service is for |
| `priceFrom` | integer | The lowest price among this service's packages, in đồng |
| `priceUnit` | string or `null` | `"người"` when the price is per person, otherwise `null` |
| `packages` | list of packages | At least one |

**Package**

| Field | Type | Notes |
|---|---|---|
| `id` | string | e.g. `tot-nghiep-premium` |
| `name` | string | e.g. "Gói Tốt nghiệp Premium" |
| `price` | integer | In đồng |
| `priceUnit` | string or `null` | As in the service |
| `durationMinutes` | integer | Shoot duration in minutes (`240` for `ky-yeu-lop`, `120` for `tot-nghiep-premium`, `60` for `chan-dung-cv`) |
| `editedPhotos` | integer | How many photos the customer may choose to have edited (R5: `60` for `ky-yeu-lop`, `30` for `tot-nghiep-premium`, `10` for `chan-dung-cv`) |
| `includes` | list of strings | Ids of the extras the package's description includes (shown on the price list; no extra changes a price) |

**Extra**

| Field | Type | Notes |
|---|---|---|
| `id` | string | `makeup`, `trang-phuc` |
| `name` | string | Shown on screen |
| `kind` | string | `makeup` or `costume` |
| `note` | string | What the extra is for, in Vietnamese |
| `models` | list | For a costume: `{ "id", "name", "sizes" }` with `sizes` a list of strings; empty for make-up. The models in the examples are *sample* |

**Photo**

| Field | Type | Notes |
|---|---|---|
| `id` | string | `p-…` |
| `serviceId` | string | The service the photo shows |
| `src` | string | The large file, a path served by the client: `/photos/<name>-<width>.webp` |
| `srcSmall` | string | The small file, for phones |
| `width`, `height` | integer | Of the large file, so the page keeps its place while the photo loads |
| `smallWidth` | integer | The width of the small file, so the client can offer both files to the browser (`srcset`) |
| `alt` | string | What the photo shows, in Vietnamese |
| `credit` | object | `author`, `source`, `url`, `licence`: every photo is licensed and its source named (brief, *Fix these*) |

**Review**

| Field | Type | Notes |
|---|---|---|
| `id` | string | `rv-…` |
| `customerName` | string | As the customer chose to show it |
| `serviceId` | string | The service reviewed |
| `rating` | integer | 1 to 5 |
| `text` | string | In Vietnamese |
| `date` | string | `YYYY-MM-DD` |

## GET /api/services

Who: anyone. The services, each with its packages, in the order the home page shows them.

Success: `200` with a list of services. In the mock's `empty` mode the list is `[]`.

Errors: none besides `500`.

```http
GET /api/services
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "ky-yeu", "name": "Kỷ yếu lớp", "summary": "Đặt lịch cho cả lớp ngay để lưu lại những khoảnh khắc đáng nhớ cùng nhau.", "priceFrom": 350000, "priceUnit": "người", "packages": [{"id": "ky-yeu-lop", "name": "Gói Kỷ yếu lớp", "price": 350000, "priceUnit": "người", "durationMinutes": 240, "editedPhotos": 60, "includes": []}]}, {"id": "tot-nghiep", "name": "Tốt nghiệp", "summary": "Chụp ảnh tốt nghiệp cho riêng bạn hoặc nhóm bạn thân, để nhớ mãi ngày ra trường.", "priceFrom": 1800000, "priceUnit": null, "packages": [{"id": "tot-nghiep-premium", "name": "Gói Tốt nghiệp Premium", "price": 1800000, "priceUnit": null, "durationMinutes": 120, "editedPhotos": 30, "includes": ["makeup"]}]}, {"id": "chan-dung", "name": "Chân dung/CV", "summary": "Đặt lịch chụp chân dung chỉn chu cho CV và hồ sơ xin việc của bạn.", "priceFrom": 690000, "priceUnit": null, "packages": [{"id": "chan-dung-cv", "name": "Gói Chân dung/CV", "price": 690000, "priceUnit": null, "durationMinutes": 60, "editedPhotos": 10, "includes": []}]}]
```

## GET /api/extras

Who: anyone. The extras a customer may add to a booking request (step G3).

Success: `200` with a list of extras.

Errors: none besides `500`.

```http
GET /api/extras
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "makeup", "name": "Makeup", "kind": "makeup", "note": "Ghi vào yêu cầu để studio xếp thợ makeup. Không tính thêm tiền: giá booking là giá gói.", "models": []}, {"id": "trang-phuc", "name": "Thuê trang phục", "kind": "costume", "note": "Chọn mẫu và size để studio chuẩn bị trang phục. Không tính thêm tiền: giá booking là giá gói.", "models": [{"id": "ao-cu-nhan", "name": "Áo cử nhân", "sizes": ["S", "M", "L", "XL"]}, {"id": "ao-dai-trang", "name": "Áo dài trắng", "sizes": ["S", "M", "L"]}]}]
```

## GET /api/photos

Who: anyone. Sample photos, all or those of one service.

Query:

| Parameter | Type | Required | Limits |
|---|---|---|---|
| `serviceId` | string | no | one of the services' ids |

Success: `200` with a list of photos.

Errors:

| Status | `code` | When | `fields` |
|---|---|---|---|
| `400` | `VALIDATION_ERROR` | `serviceId` is not a service | `serviceId`: "Không có dịch vụ này." |

All photos:

```http
GET /api/photos
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "p-ky-yeu", "serviceId": "ky-yeu", "src": "/photos/ky-yeu-1350.webp", "srcSmall": "/photos/ky-yeu-640.webp", "smallWidth": 640, "width": 1350, "height": 900, "alt": "Cả lớp áo trắng giơ máy bay giấy trước bàn trong phòng học treo bóng bay", "credit": {"author": "Nguyễn Tiến Thịnh", "source": "Pexels", "url": "https://www.pexels.com/photo/36985960/", "licence": "Pexels License"}}, …]
```

The photos of one service:

```http
GET /api/photos?serviceId=tot-nghiep
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "p-tot-nghiep", "serviceId": "tot-nghiep", "src": "/photos/tot-nghiep-900.webp", "srcSmall": "/photos/tot-nghiep-480.webp", "smallWidth": 480, "width": 900, "height": 1350, "alt": "Nữ sinh mặc áo cử nhân ôm bó hoa trước bậc thềm sân trường", "credit": {"author": "Hưng Nguyễn", "source": "Unsplash", "url": "https://unsplash.com/photos/ILJfgW9YbcI", "licence": "Unsplash License"}}]
```

A service that does not exist:

```http
GET /api/photos?serviceId=dam-cuoi
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"serviceId": "Không có dịch vụ này."}}}
```

## GET /api/reviews

Who: anyone. Reviews by earlier customers, newest first; reviews of the same `date` keep the order of the studio’s data. The reviews in the example and in the mock are *sample* data.

Success: `200` with a list of reviews.

Errors: none besides `500`.

```http
GET /api/reviews
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "rv-1", "customerName": "Lê Gia Bảo", "serviceId": "tot-nghiep", "rating": 5, "text": "Ảnh chỉnh kỹ, nhận file đúng hẹn. Studio báo lịch rõ ràng từ đầu.", "date": "2026-10-16"}, …]
```

## GET /api/opening-hours

Who: anyone. The studio's opening hours: the same values the Superadmin reads and sets with `GET` and `PUT /api/settings` (`10-admin.md`): `days`, one key per day of the week (`mon` … `sun`), each `{ "open", "close" }` in `HH:MM` or `null` for a day closed every week, and `exceptions`, the dated exceptions by date (`{ "date", "name", "closed" }`, with `open` and `close` when not closed). The customer's booking form offers a wished time inside the hours of the chosen date and shows a closed date as closed. The API still does not check a customer's wished time against them, as the product owners decided ([part II, answer 4](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858450227187108)); a proposal, a new booking and a reschedule must sit inside them (`04-schedule.md`). Showing the hours to visitors is the team's decision, not a product-owner answer. The values in the example, `08:00`–`18:00`, are the team's sample (`10-admin.md`).

Success: `200` with `{ "days": { "mon": …, "sun": … }, "exceptions": [ … ] }`.

Errors: none besides `500`.

```http
GET /api/opening-hours
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"days": {"mon": {"open": "08:00", "close": "18:00"}, "tue": {"open": "08:00", "close": "18:00"}, "wed": {"open": "08:00", "close": "18:00"}, "thu": {"open": "08:00", "close": "18:00"}, "fri": {"open": "08:00", "close": "18:00"}, "sat": {"open": "08:00", "close": "18:00"}, "sun": {"open": "08:00", "close": "18:00"}}, "exceptions": []}
```

## GET /api/clock

Who: anyone. The moment the server takes as now, and its date. `now` is `APP_NOW` when it is set, the clock otherwise, written in Vietnam's time (`+07:00`); `today` is the date of `now` in Vietnam (`YYYY-MM-DD`). The brief's story is in October 2026, which is in the past when the course marks, so the client takes its today from here and not from the browser's clock. The booking form's days (G3) start at `today` and a time already past on `today` is off; the Admin's and the Superadmin's calendars open on `today`. The team's decision, not a product-owner answer.

Success: `200` with `{ "now", "today" }`.

Errors: none besides `500`.

With `APP_NOW=2026-10-23T14:00:00+07:00` (`server/.env.example`):

```http
GET /api/clock
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"now": "2026-10-23T14:00:00+07:00", "today": "2026-10-23"}
```

## Changes

- 2026-11-20 — First version. No client code calls these endpoints yet.
- 2026-11-20 — Sample values marked as such (costume models and sizes, reviews); the one-line summaries rewritten as invitations. No client code calls these endpoints yet.
- 2026-11-21 — Photos gain `smallWidth`, the width of the small file, so the client can give the browser both files in `srcset`. No client code calls these endpoints yet.
- 2026-11-22 — Extras lose `price` and `priceUnit`, and their `note` says what they are for, not how they are charged; `includes` is described as part of the package's description. The product owners decided an extra has no price of its own and a booking costs its package's price ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798)). Client: the home page's *Dịch vụ thêm* section (step G1), changed after the mock.
- 2026-11-27 — Every package now has integer `durationMinutes` and `editedPhotos` (never `null`), and `Service.priceFrom` is stated as the lowest price among that service's packages: `ky-yeu-lop` gets `240` minutes and `60` edited photos (`350000` per person), `chan-dung-cv` gets `60` minutes and `10` edited photos (`690000`), and `tot-nghiep-premium` stays `120` minutes and `30` edited photos (`1800000`). The product owners confirmed ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28852226657809465&reply_comment_id=28852825087749622)) that the brief fixes only Gói Tốt nghiệp Premium while teams set the remaining packages with name, duration, edited-photo count and price. Client: `Home.jsx` (`/` step G1) already reads `durationMinutes` and `editedPhotos` from `GET /api/services`.
- 2026-12-01 — New `GET /api/opening-hours`, open to visitors: the opening hours kept in the settings (`10-admin.md`), so the customer's booking form (G3) offers a wished time inside the hours of the chosen day instead of every hour of the day. The team's decision (An); the API still does not check a customer's wished time. No client code calls it yet.
- 2026-12-02 — `GET /api/opening-hours` answers `{ "days", "exceptions" }`: the hours of each day of the week (`mon` … `sun`, `null` when closed) and the dated exceptions, as `10-admin.md` now keeps them. The team's decision (An). Client: the booking form (step G3), after the mock.
- 2026-12-14 — `GET /api/reviews`: reviews of the same `date` keep the order of the studio’s data, so the answer is the same every time. The mock already answers this way. No client change.
- 2026-12-21 — New `GET /api/clock`, open to visitors: `now` (`APP_NOW`, else the clock) and `today`, its date in Vietnam. On the marking day the browser's today is after the story's 24/10/2026, so the booking form could not offer that day; the client now takes its today from the server. `GET /api/opening-hours` keeps its answer. The team's decision (An). Client: the booking form (`/tu-van/moi`, G3), the Admin's date picker (`/quan-ly`, G4–G6 and G10) and `/quan-tri/gio-nhac-lich` (G11), after the mock.
