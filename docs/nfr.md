# Chronos: non-functional requirements

Every number below says whether it was **measured** (with how) or is an **assumption/target** that was not tested.

## Test environment (for all measured numbers)

- PC: AMD Ryzen 7 7700 (8 cores), 32 GB RAM, Windows 11 Pro, Docker Desktop (WSL 2 backend)
- All three containers on the same machine (`docker compose up`), API called from the same machine with Node.js `fetch`
- Database: one user with **1000 events** spread over 2026 (about 19 per week), MongoDB 8 in Docker
- Date: 06.12.2026. One run, so the numbers are a rough picture, not a lab benchmark.

## Performance

| Requirement | Target | Result | How |
|---|---|---|---|
| Load events for the week view | < 200 ms | **p50 15.5 ms, p95 17.0 ms** (19 events) | measured, 200 sequential requests |
| Load events for the month view (6 weeks) | < 200 ms | **p50 15.6 ms, p95 22.2 ms** (117 events) | measured, 200 requests |
| Load events for the year view | < 500 ms | **p50 46.2 ms, p95 60.1 ms** (1010 events incl. holidays) | measured, 50 requests |
| Search by title | < 200 ms | **p50 15.5 ms, p95 16.7 ms** | measured, 200 requests, regex search over 1000 events |
| Create an event | < 200 ms | **p50 15.4 ms, p95 17.0 ms** | measured, 1000 requests |
| 50 users load a week at the same moment | all succeed, < 1 s | **50/50 OK, all done in 201 ms** (p95 194.6 ms) | measured, 50 parallel requests |
| Login | < 500 ms | **p50 62.5 ms, p95 68.4 ms** | measured, 20 requests (bcrypt with 10 rounds is slow on purpose) |
| Holidays, first request for a country/year | < 2 s | **186 ms** | measured once (Nager.Date + cache write) |
| Holidays, from cache | < 50 ms | **7 ms** | measured once |
| Holiday API down | calendar still works | **200 OK without holidays**, error in the log | tested with an unreachable API address |

Why it's fast: the main query uses the index `{ calendar: 1, start: 1 }` and only asks for the visible range; holidays are cached in MongoDB.

Not measured: response times over a real network, with many users in many calendars, or on a slower machine.

## Size and resources

| Item | Value | How |
|---|---|---|
| Frontend JS bundle | **647 kB (201 kB gzipped)** | measured, `vite build` output |
| Frontend CSS | **6.9 kB (2.1 kB gzipped)** | measured, `vite build` output |
| Docker image frontend (nginx + static files) | **93.5 MB** | measured, `docker image ls` |
| Docker image backend (node 24 alpine + deps) | **280 MB** | measured, `docker image ls` |
| Docker image mongo:8 | **1.17 GB** | measured, `docker image ls` |
| Memory while idle after the benchmark | frontend **13 MiB**, backend **192 MiB**, mongo **231 MiB** | measured, `docker stats --no-stream` |
| Fresh clone → working app (`cp backend/.env.example backend/.env` + `docker compose up -d --build`) | **18 s** until the API answers, with base images already downloaded; a first-ever run also downloads ~1.5 GB of images (not measured) | measured once, 06.12.2026 |
| Source code | about **3300 lines** of JS/JSX (backend + frontend, without CSS) | measured, `wc -l` |

## Reliability and security

| Requirement | Status |
|---|---|
| Automated tests | **25 tests, all pass, ~6.5 s** (`npm test` in backend: auth, calendars and rights, events, reminders) — measured 06.12.2026 |
| The server must not crash on bad input | Tested: broken JSON → 400, invalid ids → 400, wrong types (e.g. `{"login": {"$ne": ""}}`) → 400, unknown routes → 404. A central error handler answers JSON for everything else. No crash in all test runs. |
| Passwords are never stored or returned in plain text | bcrypt hash; the field is excluded from all answers (`select: false`). Checked in the DB. |
| Users only see their own and shared calendars | Tested with 3 users: other users get 403 / an empty list. |
| Only creator or owner can change an event | Tested via API (403) and in the UI (buttons hidden, drag disabled). |
| Invitation links can't be guessed and expire | 64 random hex characters, 7 days, MongoDB TTL index deletes them. Accepting needs the invited email. |
| HTML injection through event titles in emails | User text is escaped before it is put into email HTML. Code-reviewed, **not** checked in a rendered email. |
| Secrets not in git | `.env` files are in `.gitignore`, only `.env.example` with fake values is committed. |
| API containers start in the right order | mongo healthcheck; backend waits for `service_healthy` and restarts on failure. |
| Known weakness | The JWT is stored in `localStorage`, so it can be read by injected scripts (XSS). Chosen on purpose for simplicity (same as Usof); an httpOnly cookie would be safer. |

## Compatibility

| Item | Status |
|---|---|
| Chromium-based browser (used for all UI tests) | **tested** |
| Phone width 375 px, desktop 1024–1280 px | **tested** (no horizontal scroll, phone starts in day view) |
| Firefox, Safari, real phones | **not tested** (assumed to work: React 19, FullCalendar 6 and the CSS used support current versions) |
| Time zones | All dates stored in UTC; all-day events stored at UTC midnight and shown by date only, so they don't move between time zones. Tested in one time zone only. |
| Countries for holidays | 28 in the sign-up list; Nager.Date supports 204. Unknown country → no holidays, no error (tested with `XX`). |

## Usability

- Two ways to create an event: 3-field popup on click (no page change) or a full form.
- Only the fields of the chosen type are shown in the editor.
- Forms check input in the browser first and show the server's message if the server rejects it.
- These are design choices, **not** tested with real users.