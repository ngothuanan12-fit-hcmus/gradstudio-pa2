# HARNESS — GradStudio

How our assistant works inside a harness: the rules file it reads, the gates that run without us, and the log. Started on 2026-11-19 and kept up to date as the project goes (PA#5 hands it in with the final build). Every commit and run named here exists; `git show <hash>` shows it.

## 1. Team

| Member | Student ID | Parts of GradStudio |
|---|---|---|
| Ngô Thuận An | 23120206 | PA#2: rules file, landing page with the 3D story, the rebuilt `quan-ly` and `lich-chup` pages, checks and hand-in. PA#3: rules file and brief, `client/` move, gates and CI, contract README, FRONTEND.md, contract-check in the tests, the mock's seed and skeleton, auth, catalogue, conversations (customer side), gallery, Superadmin |
| Nguyễn Hữu Khánh | 24120340 | PA#2: first versions of `quan-ly` and `lich-chup` (PR #1–#3). PA#3: conversations (Admin side), clash check, booking creation, *Lịch chụp của tôi* with the test payment and reminders, staff jobs and preview upload, booking management |

## 2. The gates

| Gate | What it checks | Tool | Command (root) | Where it runs | Added in | Went red |
|---|---|---|---|---|---|---|
| Format | Code style of JS, JSX, CSS, HTML, JSON, YAML (Markdown left out: the log keeps its wording) | Prettier 3.10.1 | `npm run format:check` | local, CI | `c74cbb4` (CI from `5b4f37d`) | Locally on 35 files at `c74cbb4`, before `1ce8ae8` formatted them (AI-LOG 2026-11-19); locally on `mock/server.mjs` at `99fa53d` (incident 5); in CI on probe `d16f643` (unmerged branch `probe/format-red`, [51017588611](https://github.com/ngothuanan12-fit-hcmus/gradstudio-pa2/actions/runs/51017588611), `gates` → Format check) |
| Lint | React and JavaScript rules in `client/`; JavaScript rules for the Node code at the root (`mock/`, `server/` from PA#4); 0 warnings allowed | ESLint 9 (`client/eslint.config.js`, root `eslint.config.js`) | `npm run lint` | local, CI | `b5b8362` (client); root script `c74cbb4`; extended to `mock/` in `b816479` | Locally on a real draft in `08-đợt 2` (`no-useless-escape` on `replaceAll('\^@', '')` in `server/src/routes/jobs.js`, AI-LOG 2026-12-15 `"[08-đợt 2] step 4 code checked; a stored-name test for M3"`, fixed before commit `c7d8352`); in CI on probe `447da01` (unmerged branch `probe/lint-red`, [51017588248](https://github.com/ngothuanan12-fit-hcmus/gradstudio-pa2/actions/runs/51017588248), `gates` → Lint); earlier local probe with an unused variable failed as expected (AI-LOG 2026-11-20) |
| Tests | `test/mock.test.mjs`: every example in `docs/api/` gets its answer, each file from its own fresh mock (the course's `tools/contract-check.mjs --only`, as the PA#4 marking runs each file on a fresh seed), and every row of the README table has an example; error mode; slow mode; the token after a restart | `node --test` | `npm test` | local, CI | script `c74cbb4`; tests in `a47d1a0` | In CI twice, each time a contract change pushed before its mock: `1b8b199` (43/45 examples, [44930700371](https://github.com/ngothuanan12-fit-hcmus/gradstudio-pa2/actions/runs/44930700371)), fixed by `1be6474` ([44930772438](https://github.com/ngothuanan12-fit-hcmus/gradstudio-pa2/actions/runs/44930772438)); `0a0c98b` (97/132, [45009556484](https://github.com/ngothuanan12-fit-hcmus/gradstudio-pa2/actions/runs/45009556484)), fixed by `1e07c34` ([45009659241](https://github.com/ngothuanan12-fit-hcmus/gradstudio-pa2/actions/runs/45009659241)). Earlier, a probe with one example changed from `200` to `201` (a copy of `docs/api/`, outside the repository) made contract-check exit 1 (AI-LOG 2026-11-20) |
| Build | The client builds | Vite | `npm run build` | local, CI | root script `c74cbb4` | In CI on probe `855387c` (unmerged branch `probe/build-red`, [51017588787](https://github.com/ngothuanan12-fit-hcmus/gradstudio-pa2/actions/runs/51017588787), `gates` → Build, after Format check, Lint, and Tests passed) |
| Server tests | Express API routes, business rules R1–R9, security flaws S1–S5, and concurrency tests against an empty PostgreSQL 17 database | `node --test` | `cd server && npm test` | local, CI (`server` job) | `d378fa7` | In CI on test-first commits before implementation: `c3649b4` ([49559636210](https://github.com/ngothuanan12-fit-hcmus/gradstudio-pa2/actions/runs/49559636210)), green at `aee7d46` ([49567548523](https://github.com/ngothuanan12-fit-hcmus/gradstudio-pa2/actions/runs/49567548523)); `e93c93e` ([49570185314](https://github.com/ngothuanan12-fit-hcmus/gradstudio-pa2/actions/runs/49570185314)), green at `19ec3a8` ([49592496420](https://github.com/ngothuanan12-fit-hcmus/gradstudio-pa2/actions/runs/49592496420)) |
| Seed twice | Database seed is idempotent: running the seed twice on PostgreSQL 17 exits 0 and ends in the same state | Node (`server/src/db/seed.js`) | `cd server && npm run seed && npm run seed` | local, CI (`server` job) | `d378fa7` | In CI on probe `d19cc4d` (unmerged branch `probe/seed-twice-red`, [51017588643](https://github.com/ngothuanan12-fit-hcmus/gradstudio-pa2/actions/runs/51017588643), `server` → Seed twice, after all 4 `gates` steps and `Tests on the empty database` passed) |
| CI | Two jobs (`gates` for Format/Lint/Tests/Build and `server` for Server tests + Seed twice on PostgreSQL 17), on every push and pull request, Node 22 | GitHub Actions, `.github/workflows/ci.yml` | — | GitHub | `5b4f37d` (`gates`); `d378fa7` (`server`) | First run green: [44462292455](https://github.com/ngothuanan12-fit-hcmus/gradstudio-pa2/actions/runs/44462292455). Red on PA#3 Tests (`1b8b199`, `0a0c98b`), PA#4 Server tests (`c3649b4`, `e93c93e`), and the four unmerged red probes (`d16f643`, `447da01`, `855387c`, `d19cc4d`); see each gate's row |

Gate changes: 2026-11-20, the README's endpoint table lists only endpoints that have examples, the rest under *Planned*, so contract-check runs in full and goes red only on a real mismatch (instead of red on every push until the contract is complete). 2026-11-20, the lint gate was extended to the root's Node code (stricter, not weaker), so the mock is checked too. `tools/contract-check.mjs` comes from the course and is left out of lint, never edited. 2026-12-09 (`d378fa7`), added the `server` CI job on an empty PostgreSQL 17 service container (`npm ci --ignore-scripts`, `npm test`, and `npm run seed && npm run seed`). 2026-12-13 (`9fbe858`), added throwaway VNPay environment variables (`VNP_TMN_CODE`, `VNP_HASH_SECRET`) to CI and `server/.env.example` so R8 payment tests run in CI (note: this commit mixed the CI update with payment feature code). 2026-12-15 (`9e96399`), added `--test-timeout=60000 --test-force-exit` to `server/package.json` so a hanging run fails red instead of hanging indefinitely; no assertion or test was removed or weakened. 2026-12-21, contract-check runs once per file of `docs/api/`, each on its own fresh mock, instead of once over every file: the PA#4 marking reseeds before each file, so `05-bookings.md`, `06-payments.md` and `09-gallery.md` now begin with the requests that make the state they need, and those would repeat on one mock. The check that every README row has an example is kept, from the files' reports put together.

Line endings: `.gitattributes` (`56b88ca`) keeps LF on every checkout, so the format check gives the same answer on Windows and in CI.

## 3. How to run them

From a fresh copy (root and client):

```sh
npm ci
cd client && npm ci && cd ..
npm run format:check
npm run lint
npm test
npm run build
```

For the PA#4 server, start an empty PostgreSQL 17 database in Docker bound to `127.0.0.1` only, copy `server/.env.example` to `server/.env`, and fill in `DATABASE_URL` and `JWT_SECRET` (`VNP_TMN_CODE` and `VNP_HASH_SECRET` can be throwaway values as in `.github/workflows/ci.yml`; keep `APP_NOW=2026-10-23T14:00:00+07:00` and `UPLOAD_DIR=uploads`):

```sh
docker run -d --name gradstudio-pg -p 127.0.0.1:5432:5432 \
  -e POSTGRES_USER=gradstudio \
  -e POSTGRES_PASSWORD=replace-with-a-strong-password \
  -e POSTGRES_DB=gradstudio \
  postgres:17
cd server
npm ci --ignore-scripts
cp .env.example .env
npm test
npm run seed && npm run seed
```

Platform note (Windows): on Windows, four server test files (`admin-order`, `conc-jobs`, `conc-jobs-lock-order`, `clock`) terminate with a libuv `UV_HANDLE_CLOSING` assertion **after every test case in them has passed** (caused by `--test-force-exit` while sockets are closing). On Linux and in CI (`ubuntu-latest`, Node 22), all server tests pass cleanly with exit 0 (PA#4 `SELF_ASSESSMENT_REPORT.md` and AI-LOG 2026-12-21).

Actions page: <https://github.com/ngothuanan12-fit-hcmus/gradstudio-pa2/actions>

## 4. Rules file timeline

`CLAUDE.md`, from its first commit. `git log --follow -p -- CLAUDE.md` shows each change.

| Date | Commit | Change | What made us change it |
|---|---|---|---|
| 2026-11-07 | `798a111` | Created: rules for static pages, from the exercises and the lecturer's feedback | Start of PA#2 |
| 2026-11-07 | `0eebd2b` | Rewritten for React | The lecturer's announcement allowed React for PA#2 |
| 2026-11-07 | `6e0a811` | Added: Slow 4G rules; separate customer and management layouts | The lecturer's remarks in class |
| 2026-11-07 | `242169a` | Added: the title and body fonts | Team decision (AI-LOG 2026-11-07, choosing fonts) |
| 2026-11-07 | `8c5529c` | Added: `AGENTS.md` and the requirements for Khánh's pages | Team decision |
| 2026-11-07 | `ab53af3` | Changed: the management page named `quan-ly.html` | Team decision |
| 2026-11-07 | `0d1384e` | Added: `three` allowed for the landing page only, with a fallback | Team decision on the 3D story |
| 2026-11-07 | `3b043d3` | Changed: Gambetta replaced by Newsreader; a font must contain all 134 Vietnamese letters, a test string is not enough | Incident: Gambetta lacked Vietnamese letters, hidden by browser fallback fonts |
| 2026-11-08 | `4e1c2b2` | Rewritten for the updated PA#2 rubric and the GradStudio brief | The updated rubric |
| 2026-11-08 | `57c3c58` | Added: seven writing rules for the pages | Team decision after reading seven studio sites |
| 2026-11-08 | `fe5663b` | Added: review before merge; shared files listed in pull requests | Team decision while reviewing PR #2 |
| 2026-11-18 | `cb7f34f` | Rewritten for PA#3: `client/`, contract first, mock modes, gates; NEVER 4, 7 and 12 tagged with PA#2 incidents | The PA#3–PA#5 rubrics |
| 2026-11-18 | `ca218e1` | Cut to 464 words; screen rules moved to `brief.md` | The PA#5 rubric asks for a two-minute read |
| 2026-11-21 | the commit after `22148ff` | Added NEVER 14 (stop only a process you started, after checking its parent) and NEVER 15 (test a commit on a `git archive` copy with its own ports) | Incidents 8 and 9 in section 5; proposed by the G2 review, approved by An |
| 2026-11-21 | `0404bda` | Updated `AGENTS.md` with CodeGraph and `ast-grep` analysis guidance (and `.gitignore` for `.codegraph/`) | Khánh's local code-analysis setup; future machine-only settings stay in `.gitignore` without committing |

## 5. Self-review: what the harness caught

| # | Milestone | What the assistant produced | Check that caught it | Fix | Rule afterwards |
|---|---|---|---|---|---|
| 1 | PA#2 | The booking card's fields kept their `name`, so submitting carried the booking into the address (`lich-chup.html?customer=…&start=14:00…`) | The Playwright flow check printed the URL after *Tạo booking* | `099e406` | NEVER 4 in `CLAUDE.md` (`cb7f34f`) |
| 2 | PA#2 | The day timelines set `left` and `width` in inline `style` | A search of `src/` against the NEVER list | `8a74ea3` | NEVER 7 in `CLAUDE.md` (`cb7f34f`) |
| 3 | PA#2 | The filter tabs slid sideways from 768 px, where the list spans the screen, so tabs stuck out past the right edge | The rubric's overflow line in our check script: FAILURES: 1 at 768 px | `64119d9` (sliding from 1280 px only; the first try was never committed) | None needed: the overflow rule already existed |
| 4 | PA#3 | Prettier added with its default LF line endings while Git on Windows checks out CRLF: a Windows clone would fail the format check on every file | Git's own warnings during the commit, then a check of the files' line endings | `56b88ca` | None: `.gitattributes` now enforces it |
| 5 | PA#3 | `mock/server.mjs` committed in `99fa53d` with a line over Prettier's 120 characters (the assistant's test run, which included the format check, had been refused, and the commit went ahead without it) | The format gate, `npm run format:check`, run locally before pushing: `mock/server.mjs` failed. `99fa53d` was never pushed, so CI did not see it | the commit after `99fa53d` | None new: *Done means* in the brief already asks for the gates before a push; the miss was skipping them |
| 6 | PA#3 | *Đăng xuất* moved to the home page with `navigate('/')` inside an `onClick` | Reading the new code against `CLAUDE.md`'s NEVER list (NEVER 5) before committing | `7ae3f89` (a router link that also signs out; the first try was never committed) | None new: NEVER 5 already said it |
| 7 | PA#3 | Signing out on a protected screen landed on `/dang-nhap` instead of `/`: the screen saw "signed out" before the link moved | The Playwright run on the built client (`check_auth`) | `7ae3f89` (the sign-out runs in a transition with the router's navigation) | None: a behaviour bug, now covered by the sign-out check |
| 8 | PA#3 | While checking G2, the assistant stopped a node process on port 3001 (PID 17852), taking it for a leftover of its own run, without checking its parent process. It was An's mock, started by hand | An was told in the session; recorded in AI-LOG 2026-11-20, step G2 | No code change. The check script now goes on only when its own mock prints that it is listening, and stops only the mocks it started (AI-LOG, step G2) | NEVER 14 in `CLAUDE.md` (2026-11-21) |
| 9 | PA#3 | Two assistant sessions worked in the same working tree. One rebuilt `client/dist` from uncommitted sign-in work while the other was testing `7ae3f89` from that folder | `git status` and the file times after the run (AI-LOG 2026-11-20, the front-end base tested by hand) | No code change. The run was repeated on a `git archive` copy of the commit, with its own ports (4180, 3101); the G2 review used the same method | NEVER 15 in `CLAUDE.md` (2026-11-21) |
| 10 | PA#3 | After a sign-in that came with a way back (`/dang-nhap` opened from the home page's chat with `from: '/tu-van'`), the user landed on their role's home: the sign-in screen's own "already signed in" redirect went to the home, and it could land after the submit's router move, which runs as a transition | The Playwright check of G3 on a `git archive` copy of `2711d52` (step 1), reading `history.state` after the click | the commit after `2711d52` (both moves now go to `from` or the home) | None: a race in one screen, covered by the G3 check |
| 11 | PA#3 | `POST /api/conversations/:id/proposals` in the mock (the assistant's, `2026-11-20`) still accepted a proposal on a conversation that already had a booking, so a time could be agreed again after the booking was made; the contract said nothing about it | Khánh's review of the mock while writing `05-bookings.md` (PR #5 comment, 2026-11-21) | `1b8b199` (contract) and the commit after it (mock): `409` with `details.bookingId` | None: one endpoint's rule, now in the contract and checked by contract-check |
| 12 | PA#3 | The repository had two clash checks with different rules: the proposal endpoint (the assistant's mock, `2026-11-20`) left out opening hours and costume stock, and offered the fixed free time of `freeTimes.json` even after that time was held by a booking; `POST /api/schedule/check` (Khánh's, PR #5) covered all of it | Khánh's review of `mock/routes/conversations.mjs` while writing `04-schedule.md` (PR #5 comment, 2026-11-21) | `0a0c98b` (contract) and the commit after it (mock): the proposal calls `checkSchedule` | None: one shared function now, the contract of 03 points to the rules of 04 |
| 13 | PA#3 | For the strict contract-check of PR #5, the assistant wrote a command ending in `pkill -f "mock/server.mjs"`, which would have stopped every mock on the machine, An's included, against NEVER 14 | A hook held the command back before it ran (2026-11-22); recorded in AI-LOG, second review of PR #5 | No code change. The run was redone with a script that starts its own mock on its own port and stops only that one (`quan-ly-rieng/checks` method) | None: NEVER 14 already covers it; the hook was the layer that caught it |


## 6. Human gates

Steps not handed to the assistant, and who ran them:

| Step | Who | Recorded in |
|---|---|---|
| Merging a pull request (never your own; PR #4 was a recorded exception) | An, Khánh | GitHub pull requests; AI-LOG 2026-11-11 |
| Making the repository public, tagging `pa2-submitted`, pushing tags | An | AI-LOG 2026-11-11 and 2026-11-18 |
| Pasting each rendered page into the W3C checker | An | `checks/`; AI-LOG 2026-11-11 |
| Approving each UI change and every rule change | An | AI-LOG, *Kept* and *Rejected* lines |
| Handing in the zip | An | Classroom |

## 7. What we would change

To be written at the end of the project.
