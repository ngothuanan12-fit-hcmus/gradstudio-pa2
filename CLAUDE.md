# GradStudio team rules (CSC13008)

For every member and assistant. A rubric wins over this file. `IN`: added after an incident in `AI-LOG.md`. Screen requirements: `brief.md`.

## Stack

- `client/`: React 19, Vite, React Router (`BrowserRouter`), plain CSS with `client/src/styles/tokens.css`, breakpoints 768 and 1280 px, forms by hand. `three` only for the home page's 3D story, with a plain fallback.
- `mock/server.mjs`: Node built-ins only; `PORT` (3001); `MOCK_MODE`: `normal`, `slow`, `error`, `empty`; data in `mock/data/`.
- `docs/api/`: the contract: `README.md`, one numbered file per resource, examples fenced as `http`, `## Changes`.
- `server/`: Node 22, Express, PostgreSQL 17 through `pg` (no ORM), JWT, `node:test`, built-in `fetch`; own `package.json`, committed lockfile. Listens on `PORT` (3001) under `/api`. Configuration only from `server/.env`, every variable in `server/.env.example`. `src/app.js` builds, `src/server.js` listens; one `src/routes/` module per resource; `src/middleware/`; `src/db/`. Local database: Docker, `127.0.0.1` only, strong password.

## Commands (repository root)

- Install: `npm ci && (cd client && npm ci)`
- Gates: `npm run format:check`, `npm run lint`, `npm test`, `npm run build`
- Mock: `node mock/server.mjs`
- In `client/`: `npm run dev`, or `npx vite preview` after a build
- In `server/`: `npm ci --ignore-scripts`, copy `.env.example` to `.env`, `npm run seed`, `npm start`
- Server gates (`npm test` on an empty database, `npm run seed && npm run seed`): container block, `HARNESS.md` section 3

CI runs all gates on every push.

## How we work

1. Contract first: commit an endpoint in `docs/api/` before code calls it; later changes get a dated line in `## Changes`.
2. Commit before each request to the assistant; then read `git diff -- docs/api mock` and reject what was not asked.
3. One commit per part, under your own name, on a branch; the other member reviews the pull request.
4. Log each step in `AI-LOG.md` (commit, what went wrong, which check caught it); put prompts into `brief.md` as given. Never rewrite old entries. Head new `brief.md` sections `### YYYY-MM-DD (Name) — title`; old numbers stay. `IN 2026-12-01`
5. Facts follow the brief's example (Linh, GS-1024); where silent, ask the product owners and cite the post.
6. Server work is test first: for each rule R1–R9 and flaw S1–S5, commit only the test, seen failing for the right reason (output in `AI-LOG.md`), then the code. Rule 2's diff also covers `server/test`. A committed test file keeps passing in its first form: new cases are added, never edited in.

## NEVER

1. Call an endpoint missing from `docs/api/`: stop and say so.
2. Edit `docs/api/` or `mock/` unless asked.
3. Hardcode main-flow data in components, or call `http://localhost:3001` instead of `/api`.
4. Put booking data in the URL query or browser storage; only the auth context stores the token. `IN 2026-11-11`
5. Navigate with `location.href` or `onClick`; use router links or forms.
6. Use `dangerouslySetInnerHTML`, an index as `key`, or `useEffect` without cleanup.
7. Use overflowing fixed widths, `overflow-x: hidden`, `!important`, or inline style for appearance. `IN 2026-11-11`
8. Use a `<div>` as a button, or inputs without visible labels.
9. Add `eslint-disable`, skip or loosen tests, or change gates to go green.
10. Add dependencies without asking.
11. Invent prices, times or policies.
12. Copy code, images or text from other teams, the authors' prototype or reference sites. `IN 2026-11-11`
13. Commit `.env`, secrets, `node_modules/`, `Co-Authored-By` or "Generated with" lines.
14. Stop a process you did not start; check its parent first. `IN 2026-11-20`
15. Test a commit in the shared working tree; use a `git archive` copy on its own ports. `IN 2026-11-20`
16. Change tests, contract or seed to make something pass: stop and say so. Leave `.skip`, `.only` or `todo` in tests.
17. Put request data into SQL strings; use `pg` parameters, and check sort and filter fields against a list.
18. Put secrets or fallback secrets in code; without `JWT_SECRET` the server stops. Call `cors()` without options or answer `Access-Control-Allow-Origin: *`.
19. Trust the request body's role, price or amount; use `jwt.decode` where `jwt.verify` is needed.
20. Add packages with install scripts (`bcrypt`, `sharp`).
21. Run `npm ci` or `npm install` in a folder whose files another process (a dev server) is using. `IN 2026-12-02`
