# Staff jobs and preview uploads

What assigned staff see and update (step G8): their assigned jobs (`when`, `where`, `what`), updating a job's status, uploading preview photos to the booking (`multipart/form-data`), and serving each preview image file through `GET /api/previews/:id` so JSON stays lightweight without embedding large base64 data URLs. Because `GET /api/previews/:id` requires `Authorization: Bearer <token>`, a bare `<img src="/api/previews/...">` does not carry the header and receives `401`; the client fetches each preview image with the token and renders it in `<img>` using an object URL. Reading the list and selecting previews is in `09-gallery.md`.

Jobs exist for bookings in *Đã đặt lịch*: per the product owners ([2026-11-28 parts III–IV](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858454523853345)), when a booking moves to *Đã đặt lịch* (30% deposit succeeds on a free slot, or a deposit-paid *Chờ cọc 30%* booking moves to a free slot via `PATCH /api/bookings/:id`), the system automatically creates `makeup` (if `booking.makeup !== null`), `shoot`, and `edit` (for `booking.edit.staffId`, `roomName: null`, initial status *Chưa bắt đầu*; team/mock choice for the `edit` job's display slot: `shoot.to` + 2 hours). If `booking.makeup` is `null`, only `shoot` and `edit` are created.

**Product owner decisions, assumption, and sample data.** Per the product owners' decisions ([2026-11-22 answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798) and [2026-11-28 parts III–IV](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858454523853345)), job statuses are *Chưa bắt đầu*, *Đang làm*, and *Hoàn thành*; changing a job's status never alters the booking's status; staff transition freely between the three statuses subject to the booking/payment/file-link locks below; and cancelled bookings retain their existing jobs (locked, not removed). Preview upload rules (accepting `image/jpeg`, `image/png`, and `image/webp` up to `20 MB` per file) stay a team assumption.

## Statuses

| Status | Meaning |
|---|---|
| `Chưa bắt đầu` | Assigned job has not started yet |
| `Đang làm` | Staff member is performing the work |
| `Hoàn thành` | Assigned job is finished |

## Objects

**Job**

| Field | Type | Notes |
|---|---|---|
| `id` | string | `job-…`, e.g. `job-gs-1022-shoot` |
| `bookingId` | string | e.g. `GS-1024` |
| `staffId`, `staffName` | string | Assigned staff member (`u-mai`, `u-tuan`, `u-staff3`) |
| `role` | string | `makeup`, `shoot`, or `edit` |
| `title` | string | Vietnamese summary of what the job is |
| `customerName` | string | Customer's name |
| `serviceName`, `packageName` | string | Service and package |
| `date` | string | `YYYY-MM-DD` |
| `from`, `to` | string | `HH:MM` |
| `roomName` | string or `null` | `Phòng B` for shoots, `null` for make-up or editing |
| `people` | integer | Confirmed head count |
| `extras` | list | Booking extras (`{ "extraId", "name", "modelId", "modelName", "size", "quantity" }`) |
| `status` | string | One of the three statuses above |
| `bookingStatus` | string | Current status of the booking (`Chờ cọc 30%`, `Đã đặt lịch`, `Hoàn thành`, or `Đã hủy`) |
| `canUpdate` | boolean | `true` if staff/Admin can update this job's status right now; `false` when locked |
| `lockReason` | string or `null` | Vietnamese lock reason when `canUpdate` is `false`, otherwise `null` |

**Preview**

| Field | Type | Notes |
|---|---|---|
| `id` | string | `prv-…` |
| `bookingId` | string | e.g. `GS-1024` |
| `filename` | string | Uploaded file name |
| `mimeType` | string | `image/jpeg`, `image/png`, or `image/webp` |
| `size` | integer | File size in bytes |
| `url` | string | Path to fetch the image bytes with the Bearer token via `GET /api/previews/:id` (e.g. `"/api/previews/prv-1"`) |
| `uploadedBy` | object | `{ "id", "name" }` |
| `uploadedAt` | string | ISO 8601 with offset |

## GET /api/jobs

Who: `staff` (only jobs assigned to the signed-in staff member) or `admin` (all jobs). Ordered by `date` descending, then `from` ascending. Cancelled bookings keep their existing jobs in this list with `bookingStatus: "Đã hủy"` and `canUpdate: false` (while `busy` blocks are released).

Query:

| Parameter | Type | Required | Limits |
|---|---|---|---|
| `status` | string | no | one of the three job statuses |
| `bookingId` | string | no | filter by booking id |

Success: `200` with a list of job objects. In `empty` mode, returns `[]`.

Errors: `400` (`status`: `"Trạng thái công việc không hợp lệ."`), `401` without a token, `403` for customer or Superadmin.

Mai reads her assigned make-up jobs:

```http
GET /api/jobs
Authorization: Bearer {{token:mai}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "job-gs-1023-makeup", "bookingId": "GS-1023", "staffId": "u-mai", "staffName": "Mai", "role": "makeup", "title": "Makeup · Gói Kỷ yếu lớp", "customerName": "Võ Đăng Khoa", "serviceName": "Kỷ yếu lớp", "packageName": "Gói Kỷ yếu lớp", "date": "2026-10-24", "from": "08:00", "to": "12:00", "roomName": null, "people": 20, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "status": "Chưa bắt đầu", "bookingStatus": "Đã đặt lịch", "canUpdate": true, "lockReason": null}, {"id": "job-gs-1022-makeup", "bookingId": "GS-1022", "staffId": "u-mai", "staffName": "Mai", "role": "makeup", "title": "Makeup · Gói Tốt nghiệp Premium", "customerName": "Trần Minh Anh", "serviceName": "Tốt nghiệp", "packageName": "Gói Tốt nghiệp Premium", "date": "2026-10-18", "from": "13:00", "to": "14:00", "roomName": null, "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "status": "Hoàn thành", "bookingStatus": "Đã đặt lịch", "canUpdate": true, "lockReason": null}, {"id": "job-gs-1020-makeup", "bookingId": "GS-1020", "staffId": "u-mai", "staffName": "Mai", "role": "makeup", "title": "Makeup · Gói Tốt nghiệp Premium", "customerName": "Trần Minh Anh", "serviceName": "Tốt nghiệp", "packageName": "Gói Tốt nghiệp Premium", "date": "2026-10-17", "from": "13:00", "to": "14:00", "roomName": null, "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "status": "Hoàn thành", "bookingStatus": "Đã đặt lịch", "canUpdate": true, "lockReason": null}, {"id": "job-gs-1019-makeup", "bookingId": "GS-1019", "staffId": "u-mai", "staffName": "Mai", "role": "makeup", "title": "Makeup · Gói Tốt nghiệp Premium", "customerName": "Trần Minh Anh", "serviceName": "Tốt nghiệp", "packageName": "Gói Tốt nghiệp Premium", "date": "2026-10-16", "from": "13:00", "to": "14:00", "roomName": null, "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "status": "Hoàn thành", "bookingStatus": "Đã đặt lịch", "canUpdate": false, "lockReason": "Khách đã thanh toán 70%, công việc này đã khóa."}, {"id": "job-gs-1021-makeup", "bookingId": "GS-1021", "staffId": "u-mai", "staffName": "Mai", "role": "makeup", "title": "Makeup · Gói Tốt nghiệp Premium", "customerName": "Lê Gia Bảo", "serviceName": "Tốt nghiệp", "packageName": "Gói Tốt nghiệp Premium", "date": "2026-10-10", "from": "09:00", "to": "10:00", "roomName": null, "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "status": "Hoàn thành", "bookingStatus": "Hoàn thành", "canUpdate": false, "lockReason": "Khách đã thanh toán 70%, công việc này đã khóa."}]
```

Tuấn reads his assigned shoot jobs:

```http
GET /api/jobs
Authorization: Bearer {{token:tuan}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "job-gs-1022-shoot", "bookingId": "GS-1022", "staffId": "u-tuan", "staffName": "Tuấn", "role": "shoot", "title": "Chụp · Gói Tốt nghiệp Premium", "customerName": "Trần Minh Anh", "serviceName": "Tốt nghiệp", "packageName": "Gói Tốt nghiệp Premium", "date": "2026-10-18", "from": "14:00", "to": "16:00", "roomName": "Phòng B", "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "status": "Hoàn thành", "bookingStatus": "Đã đặt lịch", "canUpdate": true, "lockReason": null}, {"id": "job-gs-1020-shoot", "bookingId": "GS-1020", "staffId": "u-tuan", "staffName": "Tuấn", "role": "shoot", "title": "Chụp · Gói Tốt nghiệp Premium", "customerName": "Trần Minh Anh", "serviceName": "Tốt nghiệp", "packageName": "Gói Tốt nghiệp Premium", "date": "2026-10-17", "from": "14:00", "to": "16:00", "roomName": "Phòng B", "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "status": "Hoàn thành", "bookingStatus": "Đã đặt lịch", "canUpdate": true, "lockReason": null}, {"id": "job-gs-1019-shoot", "bookingId": "GS-1019", "staffId": "u-tuan", "staffName": "Tuấn", "role": "shoot", "title": "Chụp · Gói Tốt nghiệp Premium", "customerName": "Trần Minh Anh", "serviceName": "Tốt nghiệp", "packageName": "Gói Tốt nghiệp Premium", "date": "2026-10-16", "from": "14:00", "to": "16:00", "roomName": "Phòng B", "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "status": "Hoàn thành", "bookingStatus": "Đã đặt lịch", "canUpdate": false, "lockReason": "Khách đã thanh toán 70%, công việc này đã khóa."}, {"id": "job-gs-1021-shoot", "bookingId": "GS-1021", "staffId": "u-tuan", "staffName": "Tuấn", "role": "shoot", "title": "Chụp · Gói Tốt nghiệp Premium", "customerName": "Lê Gia Bảo", "serviceName": "Tốt nghiệp", "packageName": "Gói Tốt nghiệp Premium", "date": "2026-10-10", "from": "10:00", "to": "12:00", "roomName": "Phòng B", "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "status": "Hoàn thành", "bookingStatus": "Hoàn thành", "canUpdate": false, "lockReason": "Khách đã thanh toán 70%, công việc này đã khóa."}]
```

`staff3` (Hoàng Gia Huy) sees his editing jobs:

```http
GET /api/jobs
Authorization: Bearer {{token:staff3}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

[{"id": "job-gs-1022-edit", "bookingId": "GS-1022", "staffId": "u-staff3", "staffName": "Hoàng Gia Huy", "role": "edit", "title": "Chỉnh ảnh · Gói Tốt nghiệp Premium", "customerName": "Trần Minh Anh", "serviceName": "Tốt nghiệp", "packageName": "Gói Tốt nghiệp Premium", "date": "2026-10-18", "from": "16:00", "to": "18:00", "roomName": null, "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "status": "Chưa bắt đầu", "bookingStatus": "Đã đặt lịch", "canUpdate": false, "lockReason": "Chỉ bắt đầu chỉnh ảnh sau khi khách thanh toán 70%."}, {"id": "job-gs-1019-edit", "bookingId": "GS-1019", "staffId": "u-staff3", "staffName": "Hoàng Gia Huy", "role": "edit", "title": "Chỉnh ảnh · Gói Tốt nghiệp Premium", "customerName": "Trần Minh Anh", "serviceName": "Tốt nghiệp", "packageName": "Gói Tốt nghiệp Premium", "date": "2026-10-16", "from": "16:00", "to": "18:00", "roomName": null, "people": 1, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "status": "Chưa bắt đầu", "bookingStatus": "Đã đặt lịch", "canUpdate": true, "lockReason": null}]
```

A customer cannot read staff jobs:

```http
GET /api/jobs
Authorization: Bearer {{token:linh}}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

No token:

```http
GET /api/jobs
```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"error": {"code": "UNAUTHENTICATED", "message": "Bạn cần đăng nhập."}}
```

## PATCH /api/jobs/:id

Who: the assigned `staff` member (or `admin`). Per the product owners ([2026-11-28 parts III–IV](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858454523853345)), transitions freely between `Chưa bắt đầu`, `Đang làm`, and `Hoàn thành` in any order (including backwards) without changing the booking's status, subject to three locks (`409 CONFLICT`):
1. **Cancelled booking (`booking.status === "Đã hủy"`):** all jobs of the booking are locked (`"Booking đã hủy, không thể cập nhật trạng thái công việc."`).
2. **`makeup` and `shoot` jobs:** locked once the customer has paid the remaining 70% (`booking.payment.remainderStatus === "paid"`, `"Khách đã thanh toán 70%, công việc này đã khóa."`), and also locked while the booking has an active unexpired `pending` 70% remainder payment (`expires_at > now()`, `"Khách đang thanh toán 70%, không thể cập nhật đến HH:MM."`; once expired, the overdue payment becomes `failed` and transitions are allowed again — per the product owners [2026-12-13](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28912925911739539&reply_comment_id=28932811376417659) and [2026-12-17](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=29072477725784356&reply_comment_id=29073701312328664), Issue #47 items 4 & 6).
3. **`edit` jobs:** cannot be updated until the customer pays the remaining 70% (`booking.payment.remainderStatus !== "paid"`, `"Chỉ bắt đầu chỉnh ảnh sau khi khách thanh toán 70%."`), and locked once the booking has a final file link (`Boolean(booking.fileLink)`, `"Booking đã có link ảnh cuối, công việc chỉnh ảnh đã khóa."`).

Another staff member not assigned to this job answers `403`.

Body:

| Field | Type | Required | Limits |
|---|---|---|---|
| `status` | string | yes | `Chưa bắt đầu`, `Đang làm`, or `Hoàn thành` |

Success: `200` with the updated job object.

Errors: `400` (`status`: `"Trạng thái công việc không hợp lệ."`), `401`, `403` (wrong role or unassigned staff), `404` (unknown job id), `409` (job locked by booking cancellation, 70% remainder status, or final file link).

Mai updates her GS-1023 make-up job to *Đang làm*:

```http
PATCH /api/jobs/job-gs-1023-makeup
Authorization: Bearer {{token:mai}}
Content-Type: application/json

{"status": "Đang làm"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "job-gs-1023-makeup", "bookingId": "GS-1023", "staffId": "u-mai", "staffName": "Mai", "role": "makeup", "title": "Makeup · Gói Kỷ yếu lớp", "customerName": "Võ Đăng Khoa", "serviceName": "Kỷ yếu lớp", "packageName": "Gói Kỷ yếu lớp", "date": "2026-10-24", "from": "08:00", "to": "12:00", "roomName": null, "people": 20, "extras": [{"extraId": "makeup", "name": "Makeup", "modelId": null, "modelName": null, "size": null, "quantity": 1}], "status": "Đang làm", "bookingStatus": "Đã đặt lịch", "canUpdate": true, "lockReason": null}
```

`staff3` cannot start editing GS-1022 before the customer pays the remaining 70% (`409`):

```http
PATCH /api/jobs/job-gs-1022-edit
Authorization: Bearer {{token:staff3}}
Content-Type: application/json

{"status": "Đang làm"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "Chỉ bắt đầu chỉnh ảnh sau khi khách thanh toán 70%."}}
```

`staff3` (not assigned to GS-1024) cannot update Tuấn's job:

```http
PATCH /api/jobs/job-gs-1023-makeup
Authorization: Bearer {{token:staff3}}
Content-Type: application/json

{"status": "Hoàn thành"}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

Invalid job status:

```http
PATCH /api/jobs/job-gs-1023-makeup
Authorization: Bearer {{token:tuan}}
Content-Type: application/json

{"status": "Xong"}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

## POST /api/bookings/:id/previews

Who: a `staff` member assigned to this booking (or `admin`). Uploads one preview photo for a booking in *Đã đặt lịch* using `multipart/form-data` with field name `file`.

Request (`multipart/form-data`):

| Field | Type | Required | Limits |
|---|---|---|---|
| `file` | binary file | yes | `image/jpeg`, `image/png`, or `image/webp`; size `> 0` and at most `20 MB` (`20971520` bytes) |

Success: `201` with the created preview object.

Errors:

| Status | `code` | When | `fields` |
|---|---|---|---|
| `400` | `VALIDATION_ERROR` | missing `file`, empty file, or unsupported MIME type | `file`: "Chọn ảnh xem trước." or "Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP." |
| `401` | `UNAUTHENTICATED` | no token | — |
| `403` | `FORBIDDEN` | not `staff`/`admin`, or staff member not assigned to this booking | — |
| `404` | `NOT_FOUND` | unknown booking | — |
| `409` | `CONFLICT` | booking is *Chờ cọc 30%*, *Hoàn thành* or *Đã hủy* | — |
| `413` | `PAYLOAD_TOO_LARGE` | file over `20 MB` | — |

Mai uploads a preview photo to GS-1023:

```sh
curl -X POST /api/bookings/GS-1023/previews \
  -H "Authorization: Bearer {{token:mai}}" \
  -F "file=@{{file:gs-1023-1.png:100KB}};type=image/png"
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"id": "prv-1", "bookingId": "GS-1023", "filename": "gs-1023-1.png", "mimeType": "image/png", "size": 102400, "url": "/api/previews/prv-1", "uploadedBy": {"id": "u-mai", "name": "Mai"}, "uploadedAt": …}
```

Tuấn (not assigned to GS-1023) cannot upload a preview to GS-1023:

```sh
curl -X POST /api/bookings/GS-1023/previews \
  -H "Authorization: Bearer {{token:tuan}}" \
  -F "file=@{{file:gs-1023-2.png:100KB}};type=image/png"
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

Wrong file type (`text/plain`):

```sh
curl -X POST /api/bookings/GS-1023/previews \
  -H "Authorization: Bearer {{token:mai}}" \
  -F "file=@{{file:notes.txt:1KB}};type=text/plain"
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"file": "Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP."}}}
```

File over the 20 MB limit (`21 MB` -> `413`):

```sh
curl -X POST /api/bookings/GS-1023/previews \
  -H "Authorization: Bearer {{token:mai}}" \
  -F "file=@{{file:huge.png:21MB}};type=image/png"
```

```http
HTTP/1.1 413 Payload Too Large
Content-Type: application/json

{"error": {"code": "PAYLOAD_TOO_LARGE", "message": "Ảnh xem trước tối đa 20 MB."}}
```

## GET /api/previews/:id

Who: the booking's `customer`, a `staff` member assigned to this booking, or `admin`. Returns the image file bytes directly so JSON responses do not embed up to 20 MB base64 data URLs. Because this endpoint requires `Authorization: Bearer <token>`, a bare `<img src>` omits the header and gets `401`; the client fetches the bytes with the token and renders an object URL in `<img>`. Seed previews serve existing sample photos from `client/public/photos/`.

Success: `200` with the binary image body and `Content-Type` matching the preview's `mimeType` (`image/jpeg`, `image/png`, or `image/webp`). Because `contract-check` parses JSON responses only, the `200` binary response is verified in `test/mock.test.mjs`, while the JSON error responses are tested below.

Errors: `401` without a token; `403` for unassigned staff or Superadmin; `404` for an unknown preview id or another customer's booking preview.

No token (`401`):

```http
GET /api/previews/prv-1
```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"error": {"code": "UNAUTHENTICATED", "message": "Bạn cần đăng nhập."}}
```

Unknown preview id (`404`):

```http
GET /api/previews/prv-999
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

Another customer cannot read GS-1023's preview (`customer2`, `404`; the booking is another customer's):

```http
GET /api/previews/prv-1
Authorization: Bearer {{token:customer2}}
```

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{"error": {"code": "NOT_FOUND", "message": "Không tìm thấy."}}
```

Unassigned staff cannot read GS-1023's preview (Tuấn, `403`):

```http
GET /api/previews/prv-1
Authorization: Bearer {{token:tuan}}
```

```http
HTTP/1.1 403 Forbidden
Content-Type: application/json

{"error": {"code": "FORBIDDEN", "message": "Bạn không có quyền làm việc này."}}
```

## Changes

- 2026-11-21 — First version. No client code calls these endpoints yet.
- 2026-11-22 — Replace base64 preview `url` values with `GET /api/previews/:id` serving the binary image file directly (JSON `401`/`403`/`404` examples here, `200` binary verified in `test/mock.test.mjs`; seed previews may use sample photos in `client/public/photos/`). No client code calls these endpoints yet.
- 2026-11-22 — Rename job status *Đang thực hiện* to *Đang làm* and state that job status never alters booking status per the product owners' decision ([answer](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28787637377601727&reply_comment_id=28808596665505798)); fix the preview-loading explanation (`GET /api/previews/:id` requires a Bearer token, so browsers fetch it with the header into an object URL for `<img>` instead of `<img src>`). Client: `PreviewImage` (`client/src/components/PreviewImage.jsx`, step G9) already fetches previews with the token.
- 2026-11-28 — Allow free status transitions (including backwards) on `PATCH /api/jobs/:id` subject to locks (`Đã hủy`, `makeup`/`shoot` locked after 70% paid, `edit` locked before 70% paid and after `fileLink` is set), keep cancelled bookings' jobs visible in `GET /api/jobs`, add `bookingStatus`/`canUpdate`/`lockReason` to `Job`, and align `job-gs-1022-edit` seed status to *Chưa bắt đầu*.
- 2026-11-28 — Cite product owners' [2026-11-28 parts III–IV](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858454523853345) for free job transitions, the three locks, and retaining cancelled bookings' jobs (PR #10 review).
- 2026-11-29 — State that moving a booking to *Đã đặt lịch* automatically creates `makeup` (when `booking.makeup !== null`), `shoot`, and `edit` (`booking.edit.staffId`, `roomName: null`, initial status *Chưa bắt đầu*) per [2026-11-28 parts III–IV](https://www.facebook.com/groups/wad.fit.hcmus/posts/28572365245795609/?comment_id=28855460470819417&reply_comment_id=28858454523853345), noting the `edit` job's slot (`shoot` end + 2 hours) as the team's choice.
- 2026-12-02 — Raise preview photo upload limit from 5 MB to 20 MB per file (`20971520` bytes) per user request.
- 2026-12-13 — PA#4: a payment can no longer be finished by an unsigned result (`06-payments.md`, R8), so the examples use seeded jobs (GS-1023) instead of GS-1024's, previews are uploaded to GS-1023 by Mai, and the seed gains GS-1019's three jobs. No change to the endpoints.
- 2026-12-15 — The `409` row of `POST /api/bookings/:id/previews` also names *Hoàn thành*, as line 226 and the mock already say. Clarification only, no behaviour change.
- 2026-12-17 — Lock `makeup` and `shoot` jobs (`409 CONFLICT` stating the `HH:MM` expiry, and `canUpdate: false` in `GET /api/jobs`) while the booking has an active unexpired `pending` 70% remainder payment, per the product owners' answers (Issue #47 items 4 & 6). No change to existing examples.
