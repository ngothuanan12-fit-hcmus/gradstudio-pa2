# BACKEND — GradStudio (PA#4)

The Express server in `server/`, implementing the contract in `docs/api/` on PostgreSQL. Sections follow the PA#4 rubric. Rows marked *to do* are filled by the pull request that builds that part.

## 1. Team

- Ngô Thuận An, 23120206
- Nguyễn Hữu Khánh, 24120340

## 2. How to run it

PostgreSQL 17. Locally we run it in Docker, reachable only from this machine, with a long random password:

```sh
docker run -d --name gradstudio-pg -e POSTGRES_USER=gradstudio -e POSTGRES_PASSWORD=<long random password> \
  -e POSTGRES_DB=gradstudio -p 127.0.0.1:5433:5432 -v gradstudio-pg-data:/var/lib/postgresql/data postgres:17
```

Then, in `server/`:

```sh
npm ci --ignore-scripts
cp .env.example .env   # then set DATABASE_URL and a long random JWT_SECRET
npm run seed           # makes the tables and loads the story; same state every time
npm start              # http://localhost:3001/api
npm test               # offline, on the database in DATABASE_URL (each test file seeds it first)
```

| Variable | What it is |
|---|---|
| `PORT` | Port the API listens on, every interface (3001; the client's Vite proxy forwards `/api` here) |
| `DATABASE_URL` | PostgreSQL connection string, the only way the server finds its database |
| `JWT_SECRET` | Signs the JWTs; the server stops with a message without it |
| `APP_NOW` | "Now" for every date comparison, so the brief's October 2026 story still works (`2026-10-23T14:00:00+07:00`) |
| `CORS_ORIGIN` | An origin allowed to call the API from a browser; empty means no CORS header at all |
| `UPLOAD_DIR` | Folder of uploaded preview photos, relative to `server/`, outside `src/`, never committed |

## 3. Demo accounts

| Name in examples | Role | E-mail | Password |
|---|---|---|---|
| `linh` | customer | `linh@gradstudio.test` | `linh-demo` |
| `customer2` | customer | `customer2@gradstudio.test` | `customer2-demo` |
| `thao` | admin | `thao@gradstudio.test` | `thao-demo` |
| `mai` | staff | `mai@gradstudio.test` | `mai-demo` |
| `tuan` | staff | `tuan@gradstudio.test` | `tuan-demo` |
| `staff3` | staff | `staff3@gradstudio.test` | `staff3-demo` |
| `superadmin` | superadmin | `superadmin@gradstudio.test` | `superadmin-demo` |

Stored hashed with Node's `crypto.scrypt` (`server/src/auth/password.js`); the users table holds no password as text.

## 4. Data model

The schema is `server/src/db/schema.sql`; the seed (`server/src/db/seed.js`, data in `server/src/db/seed-data/`, the PA#3 mock's starting data) drops and makes every table, so it gives the same state on an empty and on a seeded database.

| Table | Main fields | Links |
|---|---|---|
| `users` | `id`, `name`, `email` (unique, any case), `password_hash`, `role` | — |
| `staff` | `specialty` (`makeup`, `photographer`) | `user_id` → `users` |
| `rooms` | `id`, `name` | — |
| `services`, `packages` | name, prices in đồng, `duration_minutes`, `edited_photos`, `includes` | `packages.service_id` → `services` |
| `extras`, `photos`, `reviews`, `holidays` | the catalogue and sample content | `service_id` → `services` |
| `settings` | one row: `opening_hours` per day, `exceptions`, `reminder_hours_before` | — |
| `conversations`, `messages`, `proposals` | status, messages in order, proposed times (`open`, `agreed`, `declined`, `replaced`) | → `users`, → `conversations`; `messages.proposal_id` → `proposals` |
| `bookings` | status, date, make-up and shoot slots (`*_from`, `*_to`, `*_staff_id`), `room_id`, payment states, `file_link`; price, deposit and remainder computed, not stored (R3) | → `conversations`, `users`, `packages`, `rooms` |
| `payments` | `kind` (`deposit`, `remainder`), `amount`, `status`, times | → `bookings`, `users` |
| `reminders` | `due_at`, `hours_before`, `channels`, `email_status` | → `bookings`, `users` |
| `jobs` | `role` (`makeup`, `shoot`, `edit`), date and times, `status` | → `bookings`, `users` |
| `previews`, `selections` | file name sent, `stored_name` made by the server, size, type; the customer's choice | → `bookings`, `previews` |

## 5. Rules and checks

Each row: where the server enforces it, the test that proves it (named with its id first, in `server/test/`), and the requests that show it. Owner in brackets until the row is filled.

| Id | Enforced in | Test | Requests that show it |
|---|---|---|---|
| R1 | *to do (Khánh)* | | |
| R2 | *to do (Khánh)* | | |
| R3 | *to do (Khánh)* | | |
| R4 | *to do (Khánh)* | | |
| R5 | *to do (An)* | | |
| R6 | *to do (An)* | | |
| R7 | *to do (Khánh)* | | |
| R8 | *to do (An)* | | |
| R9 | *to do (Khánh)* | | |
| S1 | sign-in done (`server/src/db/users.js`, parameters only); every search, filter and sort parameter *to do (An)* | `S1 SQL injection in the sign-in fields fails and nothing answers 500` (`server/test/auth.test.js`) | `POST /api/auth/login` with `{"email": "' OR '1'='1", "password": "' OR '1'='1"}` → `400`; with `{"email": "linh@gradstudio.test", "password": "'; DROP TABLE users; --"}` → `401` |
| S2 | `server/src/config.js` (no fallback; `loadConfig` throws), `server/src/server.js` (stops with the message) | `S2 without JWT_SECRET the server stops with a message; with it, it starts and answers`, `S2 no secret value or fallback in server/src` (`server/test/s2-secrets.test.js`) | the history search and the start without the secret, below |
| S3 | *to do (An)* | | |
| S4 | *to do (An and Khánh, each on their files)* | | |
| S5 | *to do (Khánh)* | | |

S2, by hand:

```sh
git log --all -p | grep -nE "JWT_SECRET=|postgres(ql)?://[^:@/ ]+:[^@ ]+@" | grep -v "change-me\|USER:PASSWORD\|<long random"
cd server && env -u JWT_SECRET node src/server.js   # prints "GradStudio server: set JWT_SECRET in server/.env …" and exits 1
```

## 6. Uploads

*To do (Khánh, with S5).*

## 7. Sign-in

- `POST /api/auth/login` checks the e-mail (without case) and the password against the `crypto.scrypt` hash, and answers a JWT: HS256, signed with `JWT_SECRET`, valid 8 hours, holding only the user's id (`sub`) and role (`server/src/auth/tokens.js`). A wrong password, an unknown e-mail and an account with no password get the same `401` "E-mail hoặc mật khẩu không đúng.", after the same hash work (`server/src/routes/auth.js`).
- Every `/api` request passes `attachUser` (`server/src/middleware/auth.js`): a `Bearer` token is verified with HS256 only, so another secret, `alg: none`, an expired token and an edited payload are refused; the account must still exist. The role is the token's, never the body's or the URL's. Routes say what they need with `requireSignIn` (`401`) or `requireRole(...)` (`401` without a token, `403` for another role).
- `POST /api/auth/register` makes a `customer` whatever the body says; a used e-mail (any case) is `409`.
- **Where the front end keeps the token, and why:** `client/src/auth/AuthContext.jsx` keeps the token alone in `localStorage` under `gradstudio.token`, so a route opened directly or after a reload stays signed in (PA#3 rubric, criterion 2); the user and role are always read again from `GET /api/auth/me`, never from storage. Signing out removes it; any `401` (an expired token, a server restarted with another `JWT_SECRET`) removes it too and the protected route sends the user to sign-in. The token is never put in a URL. The trade-off: script running in the page could read `localStorage`, so the client renders no HTML from data (`dangerouslySetInnerHTML` is forbidden, CLAUDE.md NEVER 6) and the token expires after 8 hours.
- Tests: `server/test/auth.test.js` (the `Auth …` tests and `S1 SQL injection in the sign-in fields …`), and `Contract 01-auth.md: every example gets the answer it shows`.

## 8. Payments and reminders

*To do (An for VNPay, R8; Khánh for reminders, R9).*

## 9. Product owner decisions

The decisions the server relies on are those of `FRONTEND.md` section 5, with a link to each post. *Rows added as each rule is built.*

## 10. Not done

Built: the foundation (schema, seed, error shape, S2) and `01-auth.md` (sign-in, sign-up, the signed-in user). Everything else is still to build, in the split of pull request #45.
