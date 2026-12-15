# Chronos: documentation

1. [Progress by CBL stage](#1-progress-by-cbl-stage)
2. [How the program works](#2-how-the-program-works)
3. [API reference](#3-api-reference)

Architecture decisions and the database scheme: [decisions.md](decisions.md). Diagrams: [diagrams.md](diagrams.md). Measured numbers: [nfr.md](nfr.md).

---

## 1. Progress by CBL stage

### Engage (16.11.2026)

- **Big idea:** time management.
- **Essential question:** how can technology help you stay organized and manage your time?
- **Challenge:** build a simple and powerful time planner.
- Read the whole spec (Act: Basic, Act: Creative, Document, Share) and listed what was unclear: "category" means two different things (event type vs. "work/home" filter), which holiday API to use, what happens with invites to people without an account, which rights members of a shared calendar have.

### Investigate (16.11 – 03.12.2026)

Answers to the guiding questions, in short:

- **Business logic:** the rules of the domain, independent of UI and database. Here: every user has one main calendar that can't be deleted; an event always has a title, a date and a calendar; only the creator or the calendar owner may change an event; invitations expire after 7 days.
- **Arrangement vs reminder vs task:** an arrangement is a period of time with a place and people (start + end, default 1 hour). A reminder is one moment (end = start) with an optional notification time. A task is something to get done (done flag, priority), shown on its due date.
- **Relational vs non-relational DB:** MySQL (used in Usof) stores rows in tables with a fixed schema and joins them; MongoDB stores JSON-like documents in collections, the schema is enforced in the code (Mongoose), and related data can be embedded in one document. Chronos uses references where data grows (events) and embedding where a small list is always read together (holidays of one year).
- **Docker:** an *image* is a read-only package (OS base + Node + code + dependencies) built from a Dockerfile; a *container* is a running instance of an image. Unlike installing on the PC, the container carries its own versions, so everyone runs the same environment with one command. Unlike traditional deployment, the environment is described in files (Dockerfile, docker-compose.yml) and is the same on every machine.
- **Unit tests** catch regressions right away instead of during manual clicking. In this project the backend has 25 automated tests (`backend/tests`, run with `npm test`) that start the real API on an empty test database; writing them found a bug (moving an event by its start only) before a user would.
- **Default duration in Google Calendar:** 60 minutes (can be changed in its settings; check it in your own Google Calendar before the defence). Chronos uses the same default for arrangements.
- **Week/month views with minimum effort:** FullCalendar (MIT) has year, month, week and day views, ISO week numbers, click-to-select and drag & drop built in. Writing a grid by hand was the other option ([decisions.md](decisions.md), decision 9).
- **Automatic notifications** in calendars are done by a scheduler on the server that checks upcoming reminders and sends emails/pushes. Done in Act: Creative as email reminders (see below).

Decisions made in this stage are in [decisions.md](decisions.md): one events collection with Mongoose discriminators, a separate CalendarMember collection, two roles (owner, member), holidays as a virtual cached calendar, UTC dates with all-day events at UTC midnight, FullCalendar for the UI.

### Act: Basic (03.12 – 06.12.2026)

Order of work and why:

1. **Data model and architecture first**, because the spec warns that Act: Creative needs a flexible architecture (sharing, chat, notifications). Written down in decisions.md before any code.
2. **Docker skeleton** (MongoDB, an empty API, an empty React app) so problems with Docker show up while the code is tiny.
3. **Backend, feature by feature:** auth → calendars → events → holidays → invitations. Each feature was tested with a script against the running API before moving on.
4. **Frontend** on top of a tested API: auth pages → calendar page → event editor → calendar settings and invitation page. Tested in the browser at desktop and phone width.

Problems met and how they were solved:

- **All-day events shifting by a day** in time zones behind UTC: all-day events are stored at UTC midnight and the frontend only takes the date part (`2026-12-25`), never converting it to local time.
- **No transactions** in a single MongoDB container: registration creates the user, the main calendar and the owner's member row one after another and deletes what was already created if a later step fails.
- **Holiday API can be slow or down:** holidays are cached in MongoDB per country and year (refreshed after 30 days); if the API fails, the old cache or no holidays is used, the calendar keeps working.
- **`docker compose` refused to start** because of quotes in `MAIL_FROM` inside `.env`: the value was rewritten without quotes.
- **Moving an event by sending only a new start** failed with "End must be after start", because the old end stayed. Found by the automated tests; now the event keeps its duration.
- **Shared main calendar:** a member saw two "My calendar" entries and could not hide someone else's main calendar. The API now returns `isMyMain` and the owner's login, and the rule "main calendar can't be hidden" applies only to your own.

### Act: Creative (06.12.2026 – )

**Email reminders**

- Every event has an optional `notifyBefore` (minutes before start, `null` = off). A reminder can also have an exact `remindAt` time, which wins. New reminders email at their start by default.
- Before saving, the model calculates `notifyAt`. It is recalculated only when `start`, `notifyBefore` or `remindAt` change, so renaming an event doesn't send it again, but moving it does.
- A job in the backend checks every minute (`NOTIFY_INTERVAL_MS`) for events with `notifyAt <= now` and no `notifiedAt`. It marks each one as sent and takes it **in one atomic step** (`findOneAndUpdate`), so the same email is never sent twice, even with two backend instances.
- Events that already started are marked as done right away (no emails for the past). If the reminder time has passed but the event is still ahead ("meeting in 10 min, remind 15 min before"), the email goes out on the next check.
- The email goes to the event's creator, with the time in their own time zone.
- Problem found while testing: a meeting starting in exactly 1 hour with "1 hour before" was marked as done without an email, because its reminder time was a few milliseconds in the past at creation. Fixed by skipping only events whose **start** has passed.
- Known limit: for all-day events the reminder time is counted from UTC midnight, not from the morning in the user's time zone.

**Dark theme**

- All colors are CSS variables; `<html data-theme="dark">` redefines them (including FullCalendar's own `--fc-*` variables).
- The first visit follows the system setting (`prefers-color-scheme`), the toggle in the header saves the choice in `localStorage`. The theme is applied before React renders, so there is no white flash.

**"Notebook" design** (screenshots and rules for new screens: README, section "Интерфейс")

- The whole look is in CSS. JS changed only where the markup had to change (event content, view tabs, dialog focus), and the backend API is untouched.
- All colors, fonts, textures and hand-drawn shapes are tokens in `styles/notebook-tokens.css`. The dark "chalkboard" theme only redefines those tokens.
- Hand-drawn lines are SVG shapes used as `mask-image`, so they take the theme's pencil color. The wobble comes from an SVG filter (`feTurbulence` + `feDisplacementMap`) applied only to decoration layers, never to text.
- **Problem found while testing:** clicking an empty time slot crashed the page. FullCalendar's temporary selection event has no data of ours, and the new event renderer expected it. Fixed with a separate drawing for that temporary event.
- **Problem found while testing:** the wobble filter turned a 1.5px line into dashes. A filter works only inside its element's box, so the layer was made 10px tall.
- **Accessibility:**
  - text contrast is at least 4.5:1 in both themes;
  - every drawn mark (circle, tick, strike) also has a shape or text meaning, not color alone, and a plain fallback for Windows high contrast;
  - dialogs keep and return the focus.
  - An axe-core check (WCAG 2.1 A/AA) of 15 pages in both themes found 0 violations, after fixing buttons nested in clickable rows and FullCalendar's unlabeled icons.

---

## 2. How the program works

### Big picture

```
Browser (React app) ──HTTP/JSON──> Express API ──Mongoose──> MongoDB
                                       │
                                       ├──> Nager.Date (public holidays)
                                       └──> SMTP / Ethereal (emails)
```

The frontend is a single page app. It keeps the login token in `localStorage` and sends it in the `Authorization: Bearer <token>` header. The backend is a REST API with layers: **routes → middlewares (auth, access) → controllers → services → models**.

### Registration

1. The browser checks the form (required fields, email format, password 8–20 chars, passwords match) and sends it with the browser's time zone.
2. The API checks everything again, checks that email and login are free, hashes the password (bcrypt) and creates the user.
3. It creates the main calendar and the owner's member row. If that fails, the user is deleted again.
4. It returns a JWT, so the user is logged in right away.

### Showing the calendar

1. The calendar page loads "my calendars" (`GET /api/calendars`): every CalendarMember row of the user with its calendar, plus a virtual "Holidays" calendar at the end.
2. FullCalendar asks for events of the visible range only. The page calls `GET /api/events?from=…&to=…` (+ filters).
3. The API takes the user's calendars that are not hidden, finds events that **overlap** the range (`start < to` and `end >= from`, so multi-day events are included), adds each event's color (the creator's member color, else the calendar color) and merges the holidays of the user's country for that range.
4. The frontend turns them into FullCalendar events; only events the user may change can be dragged.

### Creating an event

- **Click on an empty slot** → a small popup (title, type, calendar). A single click leaves the end empty, so the API applies the default (arrangement: +60 min, all-day: +1 day, reminder: end = start, task: end = start).
- **"+ New event" button** → the editor page with all fields of the chosen type.
- The API checks that the user is a member of the calendar, saves the event with the right discriminator (Arrangement, Reminder, Task) and validates the dates (end must not be before start). For an arrangement, every newly added invitee gets an email with the details.

### Rights

All checks happen on the server in one middleware per resource:

| Action | Owner | Member | Not a member |
|---|---|---|---|
| See calendar and its events | ✓ | ✓ | 403 |
| Create events | ✓ | ✓ | 403 |
| Edit/delete own events | ✓ | ✓ | – |
| Edit/delete others' events | ✓ | 403 | – |
| Edit/delete calendar, invite, remove members | ✓ | 403 | 403 |
| Own color, hide calendar, leave | ✓ (can't leave) | ✓ | – |

Not logged in → 401 everywhere except register, login and viewing an invitation.

### Sharing a calendar

1. The owner enters an email. The API creates an invitation with a random 64-character token (valid 7 days, deleted automatically by a MongoDB TTL index) and emails the link `/invitations/<token>`.
2. The link opens a public page that shows who invited which email to which calendar.
3. The person logs in or signs up **with that email** and accepts. The API adds them as a `member`.

### Holidays

On the first request for a country and year the API asks Nager.Date, stores the result in `HolidayYear` and serves it from MongoDB afterwards. Holidays are returned as read-only all-day events of the virtual calendar `holidays`.

---

## 3. API reference

Base URL: `http://localhost:3000/api`. All bodies are JSON. Errors look like `{ "error": "Text." }`. 🔒 = needs `Authorization: Bearer <token>`.

### Auth

| Method | URL | Body | Answer |
|---|---|---|---|
| POST | `/auth/register` | `login, email, password, password_confirmation, fullName?, country?, timezone?` | 201 `{ token, user }` |
| POST | `/auth/login` | `identifier` (login or email), `password` | `{ token, user }` |
| POST | `/auth/logout` 🔒 | – | `{ message }` |
| GET | `/auth/me` 🔒 | – | `{ user }` |

### Calendars 🔒

| Method | URL | Who | Body / answer |
|---|---|---|---|
| GET | `/calendars` | any | my calendars + virtual holidays calendar |
| POST | `/calendars` | any | `name, description?, color?` → 201 |
| GET | `/calendars/:id` | member | calendar with my `role`, `color`, `hidden` |
| PATCH | `/calendars/:id` | owner | `name?, description?, color?` |
| DELETE | `/calendars/:id` | owner | 204 (not the main calendar; deletes its events and invitations) |
| PATCH | `/calendars/:id/me` | member | `color?` (`null` = calendar color), `hidden?` |
| GET | `/calendars/:id/members` | member | `[{ user, role, color }]` |
| DELETE | `/calendars/:id/members/:userId` | owner, or the member themself | 204 |
| POST | `/calendars/:id/invitations` | owner | `email` → 201 `{ emailSent, previewUrl }` |
| GET | `/calendars/:id/invitations` | owner | pending invitations |

### Events 🔒

| Method | URL | Who | Body / answer |
|---|---|---|---|
| GET | `/events?from&to` | – | events of my visible calendars overlapping the range (max 400 days) + holidays |
| | `&calendars=id1,id2,holidays` | | only these calendars |
| | `&types=task,reminder` `&tag=work` | | filters (holidays are left out) |
| | `?q=text` | | title search, no range needed, max 50 |
| POST | `/events` | member of `calendar` | `type, calendar, title, start, end?, allDay?, description?, tag?, notifyBefore?` + type fields → 201 |
| GET | `/events/:id` | member | event + `canEdit` |
| PATCH | `/events/:id` | creator or owner | same fields as POST except `type` and `calendar` |
| DELETE | `/events/:id` | creator or owner | 204 |

Type fields: arrangement `location, invitees[]`; reminder `remindAt`; task `done, priority (low | medium | high)`.

### Invitations

| Method | URL | Who | Answer |
|---|---|---|---|
| GET | `/invitations/:token` | anyone | calendar name and color, inviter, email, status |
| POST | `/invitations/:token/accept` 🔒 | user with the invited email | `{ status, calendar }` |
| POST | `/invitations/:token/decline` 🔒 | user with the invited email | `{ status, calendar }` |

### Other

| Method | URL | Answer |
|---|---|---|
| GET | `/health` | `{ status, db, uptime }`, 503 if MongoDB is not connected |