# GradStudio rules

Rubrics override this file. Dates mark incidents in `AI-LOG.md`.

Before a screen, read its step (G1–G11) in `git show pa3-submitted:brief.md`; before server work, `brief.md` Part 1 (rules R1–R9, flaws S1–S5).

## Stack

- `client/`: React 19, Vite, React Router (`BrowserRouter`), plain CSS (`client/src/styles/tokens.css`), breakpoints 768/1280 px, hand-written forms. `three` only for the home 3D story, with plain fallback.
- `docs/api/`: the contract: `README.md` index, one file per resource, `http`-fenced examples.
- `server/`: Node 22, Express, PostgreSQL 17 (`pg`, no ORM), JWT, `node:test`, built-in `fetch`. Configuration only from `server/.env`, every variable in `server/.env.example`. One `src/routes/` module per resource.

## Commands (repository root)

- Install: `npm ci && (cd client && npm ci)`
- Gates: `npm run format:check`, `npm run lint`, `npm test`, `npm run build`
- Server gates: `npm test` on an empty database, `npm run seed` twice: container block, `HARNESS.md` §3 (not directly on Windows)
- Mock: `node mock/server.mjs` (Node built-ins only; `PORT` 3001; `MOCK_MODE` `normal|slow|error|empty`)
- `client/`: `npm run dev`; after building, `npx vite preview`
- `server/`: `npm ci --ignore-scripts`, copy `.env.example` to `.env`, `npm run seed`, `npm start` (`PORT` 3001); setup: `BACKEND.md` §2 (Docker, `127.0.0.1` only, strong password)

## How we work

1. Contract first: commit endpoints in `docs/api/` before code calls them; date later changes under `## Changes`.
2. Commit before each assistant request; then reject anything unasked in `git diff -- server/test docs/api mock`.
3. One commit per part, under your name, on a branch; the other member reviews the PR.
4. Log each step in `AI-LOG.md` (commit, mistake, check that caught it); copy prompts verbatim into `brief.md` under `### YYYY-MM-DD (Name) — title`. Never rewrite old entries. `2026-12-01`
5. Facts follow the brief's example (Linh, GS-1024); otherwise ask product owners, citing the post (past answers: `FRONTEND.md` §5).
6. Server work is test-first: per rule and flaw, commit the test alone, red for the right reason (output logged), then the code. Committed test files keep passing unedited; add new cases separately.

## NEVER

1. Call endpoints missing from `docs/api/`; stop and say so.
2. Edit `docs/api/` or `mock/` unless asked.
3. Hardcode main-flow data in components, or call `http://localhost:3001` instead of `/api`.
4. Put booking data in URL queries or browser storage; only the auth context stores the token. `2026-11-11`
5. Navigate with `location.href` or `onClick`; use router links or forms.
6. Use `dangerouslySetInnerHTML`, index as `key`, or `useEffect` without cleanup.
7. Use overflowing fixed widths, `overflow-x: hidden`, `!important`, or inline style for appearance. `2026-11-11`
8. Use `<div>` buttons, or inputs without visible labels.
9. Add `eslint-disable`, skip or loosen tests, or change gates to go green.
10. Add dependencies without asking.
11. Invent prices, times or policies.
12. Copy code, images or text from other teams, the authors' prototype or reference sites. `2026-11-11`
13. Commit `.env`, secrets, `node_modules/`, `Co-Authored-By` or "Generated with" lines.
14. Stop processes you did not start; check the parent first. `2026-11-20`
15. Test commits in the shared working tree; use a `git archive` copy on its own ports. `2026-11-20`
16. Change tests, contract or seed to go green, or leave `.skip`, `.only` or `todo` in tests; stop and say so.
17. Put request data into SQL strings; use `pg` parameters, allowlist sort and filter fields.
18. Call `cors()` without options, answer `Access-Control-Allow-Origin: *`, or hardcode secrets, even fallbacks; without `JWT_SECRET` the server stops.
19. Trust request-body role, price or amount, or replace `jwt.verify` with `jwt.decode`.
20. Add packages with install scripts.
21. Run `npm ci` or `npm install` in a folder whose files another process is using. `2026-12-02`
22. Pay outside the VNPay sandbox, or e-mail real addresses.
