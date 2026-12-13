# Auth

Sign-in with a demo account, sign-up for a customer, and the signed-in user. The client keeps the token from `POST /api/auth/login` and sends it as `Authorization: Bearer <token>` on every later request; signing out only forgets it on the client.

## The user object

| Field | Type | Notes |
|---|---|---|
| `id` | string | `u-<name>`, e.g. `u-linh` |
| `name` | string | Shown on screen |
| `email` | string | The sign-in e-mail |
| `role` | string | `customer`, `admin`, `staff` or `superadmin`. The client sends each role to its own home |

Demo accounts (password `<name>-demo`, e.g. `linh-demo`):

| Name in examples | E-mail | Role | `name` |
|---|---|---|---|
| `linh` | `linh@gradstudio.test` | `customer` | Nguyễn Thùy Linh |
| `customer2` | `customer2@gradstudio.test` | `customer` | Trần Minh Anh |
| `thao` | `thao@gradstudio.test` | `admin` | Thảo |
| `mai` | `mai@gradstudio.test` | `staff` | Mai |
| `tuan` | `tuan@gradstudio.test` | `staff` | Tuấn |
| `staff3` | `staff3@gradstudio.test` | `staff` | Hoàng Gia Huy |
| `superadmin` | `superadmin@gradstudio.test` | `superadmin` | Quản trị hệ thống |

## POST /api/auth/login

Who: anyone; no token needed. Works in every mock mode, `error` included.

Body:

| Field | Type | Required | Limits |
|---|---|---|---|
| `email` | string | yes | an e-mail address, at most 254 characters; compared without case, as at sign-up |
| `password` | string | yes | 1 to 128 characters |

Success: `200` with `token` (string) and `user` (the user object).

Errors:

| Status | `code` | When | `fields` |
|---|---|---|---|
| `400` | `VALIDATION_ERROR` | a field is missing, not a string, or outside its limits | `email`: "Nhập e-mail." or "E-mail chưa đúng định dạng."; `password`: "Nhập mật khẩu." or "Mật khẩu tối đa 128 ký tự." |
| `401` | `UNAUTHENTICATED` | no account with this e-mail and password; the message does not say which one is wrong | — |

A sign-in as Linh:

```http
POST /api/auth/login
Content-Type: application/json

{"email": "linh@gradstudio.test", "password": "linh-demo"}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"token": "…", "user": {"id": "u-linh", "name": "Nguyễn Thùy Linh", "email": "linh@gradstudio.test", "role": "customer"}}
```

A wrong password:

```http
POST /api/auth/login
Content-Type: application/json

{"email": "linh@gradstudio.test", "password": "sai-mat-khau"}
```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"error": {"code": "UNAUTHENTICATED", "message": "E-mail hoặc mật khẩu không đúng."}}
```

Empty fields:

```http
POST /api/auth/login
Content-Type: application/json

{"email": "", "password": ""}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"email": "Nhập e-mail.", "password": "Nhập mật khẩu."}}}
```

## POST /api/auth/register

Who: anyone; no token needed. A visitor creates a customer account and is signed in by the answer, as with `POST /api/auth/login`. The account always has the role `customer`: Admin accounts come from `POST /api/admins` (`10-admin.md`), staff are sample data. In the mock's `error` mode it answers `500` like the other endpoints; only `POST /api/auth/login` is exempt. *Assumption* (the brief and the product owners' answers do not cover sign-up; the product owners' sequence diagram starts with "Đăng ký hoặc đăng nhập"): the limits are those of `POST /api/admins`; there is no e-mail check and no password reset in PA#3. The mock keeps a new account only until it restarts.

Body:

| Field | Type | Required | Limits |
|---|---|---|---|
| `name` | string | yes | 1 to 100 characters |
| `email` | string | yes | an e-mail address, at most 254 characters, not used by any account (compared without case) |
| `password` | string | yes | 8 to 128 characters |

Success: `201` with `token` (string) and `user` (the user object, `role` `customer`).

Errors:

| Status | `code` | When | `fields` |
|---|---|---|---|
| `400` | `VALIDATION_ERROR` | a field is missing, not a string, or outside its limits | `name`: "Nhập họ tên." or "Họ tên tối đa 100 ký tự."; `email`: "Nhập e-mail." or "E-mail chưa đúng định dạng."; `password`: "Mật khẩu từ 8 đến 128 ký tự." |
| `409` | `CONFLICT` | the e-mail already has an account; the message says so | — |

A new customer:

```http
POST /api/auth/register
Content-Type: application/json

{"name": "Đỗ Quỳnh Anh", "email": "quynhanh@gradstudio.test", "password": "quynhanh-2026"}
```

```http
HTTP/1.1 201 Created
Content-Type: application/json

{"token": "…", "user": {"id": "u-quynhanh", "name": "Đỗ Quỳnh Anh", "email": "quynhanh@gradstudio.test", "role": "customer"}}
```

An e-mail that already has an account:

```http
POST /api/auth/register
Content-Type: application/json

{"name": "Nguyễn Thùy Linh", "email": "linh@gradstudio.test", "password": "linh-demo-2026"}
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/json

{"error": {"code": "CONFLICT", "message": "E-mail này đã có tài khoản."}}
```

Fields left empty or too short:

```http
POST /api/auth/register
Content-Type: application/json

{"name": "", "email": "quynhanh", "password": "123"}
```

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error": {"code": "VALIDATION_ERROR", "message": "Thông tin chưa hợp lệ.", "fields": {"name": "Nhập họ tên.", "email": "E-mail chưa đúng định dạng.", "password": "Mật khẩu từ 8 đến 128 ký tự."}}}
```

## GET /api/auth/me

Who: any signed-in user. The client calls it when the app starts with a stored token, to check that the token still works and to read the role.

Success: `200` with the user object.

Errors:

| Status | `code` | When |
|---|---|---|
| `401` | `UNAUTHENTICATED` | no token, or a token the API does not accept; the client forgets the token and shows sign-in |

The signed-in admin:

```http
GET /api/auth/me
Authorization: Bearer {{token:thao}}
```

```http
HTTP/1.1 200 OK
Content-Type: application/json

{"id": "u-thao", "name": "Thảo", "email": "thao@gradstudio.test", "role": "admin"}
```

No token:

```http
GET /api/auth/me
```

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"error": {"code": "UNAUTHENTICATED", "message": "Bạn cần đăng nhập."}}
```

## Changes

- 2026-11-19 — First version. No client code calls these endpoints yet.
- 2026-11-20 — A password over 128 characters gets its own message, "Mật khẩu tối đa 128 ký tự.", instead of "Nhập mật khẩu.". No client code calls these endpoints yet.
- 2026-12-01 — Add `POST /api/auth/register`: a visitor creates a customer account and is signed in. A team assumption, marked in the section, until the product owners answer (sign-up is the first step of their sequence diagram, not in the brief). No client code calls it yet.
- 2026-12-02 — Called by the client: `/dang-ky` (step G2), and the link to it on `/dang-nhap`. No change to the endpoint.
- 2026-12-13 — `POST /api/auth/login` says that the e-mail is compared without case, as `POST /api/auth/register` already did: `LINH@gradstudio.test` signs in as Linh. The server and `server/test/auth.test.js` already did so; this writes it down. No client change.
