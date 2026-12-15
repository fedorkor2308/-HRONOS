# Chronos: architecture decisions

## 1. Event storage

One `events` collection with Mongoose discriminators (`type`: `arrangement`, `reminder`, `task`).

- The base schema has the fields every event has: title, start, end, allDay, description, calendar, creator.
- Each type adds only its own fields.
- Calendar views load all events in a date range with one query, and each type still gets its own validation.

Rejected:
- One plain schema: no validation per type.
- Three collections: the week view would need 3 queries and a merge.

## 2. Calendar members

A separate `CalendarMember` collection: `{calendar, user, role, color, hidden}`.

- There is a unique index on (calendar, user).
- The owner is also stored as a member (`role: owner`), so "my calendars" is one query.

Rejected: an embedded `members` array. The join-table model is more familiar (Usof), and each member is easier to update.

## 3. Roles and rights

Two roles: `owner` and `member`. Roles are per calendar, not global.

| Action | owner | member |
|---|---|---|
| View events | yes | yes |
| Create events | yes | yes |
| Edit/delete own events | yes | yes |
| Edit/delete others' events | yes | no |
| Edit calendar settings, invite, remove members | yes | no |
| Delete calendar | yes (not main) | no |
| Set own color, hide calendar | yes | yes |

- Not logged in → 401.
- Logged in without the needed role → 403.
- The main calendar cannot be deleted or hidden.
- The holidays calendar is read-only.
- Rights are checked in one middleware/service function.

## 4. Holidays

A virtual calendar, not stored per user.

- The user has a `country` field (ISO code, e.g. `UA`), set at registration and editable in the profile.
- Holidays come from Nager.Date (`date.nager.at`, free, no key) and are cached in `HolidayYear`: one document per country + year with the holidays embedded (small list, always read together). The cache is refreshed after 30 days.
- `GET /api/calendars` lists a virtual `holidays` calendar; `GET /api/events` merges holidays into range views (not into search or type/tag filters).
- If the API is down or the country is unknown, the calendar works without holidays (old cache is used if there is one).
- Checked on 2026-12-06: the UA 2026 list has 11 holidays incl. Christmas on 25 Dec, Statehood Day 15 Jul, Defenders Day 1 Oct (post-2023 dates).

## 5. Dates and time zones

- Timed events: `start`/`end` stored as `Date` (UTC). The frontend shows local time.
- All-day events: `allDay: true`, stored at UTC midnight, always read as UTC on the frontend (otherwise the day shifts).
- The user has a `timezone` field (e.g. `Europe/Kyiv`), taken from the browser at registration. It is needed for email reminders.
- Frontend library: Day.js.
- Week numbers: ISO 8601 (weeks start on Monday).
- Default arrangement duration: 60 min. (Assumed to match Google Calendar; to check.)
- No recurring events (not required).

## 6. Event color

Not stored on the event. Display color = creator's `CalendarMember.color`, falling back to `Calendar.color`.

## 7. Registration consistency

User + main calendar + owner member row are created in sequence. If a later step fails, the created user is deleted (compensating action). Reason: local Mongo without a replica set has no transactions.

## 8. Event tag

Optional `tag` on every event (e.g. `work`, `home`, stored lowercase). The calendar can be filtered by type (arrangement / reminder / task), by tag and by calendar.

## 9. Calendar UI

FullCalendar 6 (MIT, packages `@fullcalendar/react`, `daygrid`, `timegrid`, `multimonth`, `interaction`).

- Gives year/month/week/day views, ISO week numbers, click-to-select and drag & drop.
- Events are loaded per visible range through a function (`events={loadEvents}`), so only the needed dates come from the API.

Rejected: own grid with Day.js (3–4 extra days, overlapping events and durations are hard to lay out), react-big-calendar (no year view).

## 10. Startup checks

The server refuses to start without `MONGO_URI` or with a weak `JWT_SECRET` (missing, shorter than 32 chars or the example value from `.env.example`). Reason: anyone who knows the secret can sign a token for any user id, and the example value is public in git.

## 11. Rate limits on auth

Own in-memory middleware (`rateLimit.middleware.js`), no extra package. Over the limit: `429` + `Retry-After`.

| Route | Key | Limit |
|---|---|---|
| `POST /auth/login` | IP + login/email | 10 per 15 min |
| `POST /auth/register` | IP | 10 per hour |
| `POST /auth/resend-verification` | email / IP | 3 / 10 per hour |

Login is limited per IP + account: one attacker can't guess one account's password, and can't lock other users out.

Limits: counters live in one process (reset on restart, not shared between instances). Behind Docker/Colima the backend may see one gateway IP for all clients, so per-IP limits act like global ones. Enough for one container; for several instances the counters would move to Mongo or Redis.

## 12. Email reminder retries

The job marks an event as taken (`notifiedAt`) in the same atomic `findOneAndUpdate`, so two instances never send one reminder twice. If the email fails, the mark is taken back and the next attempt is planned after 1, 5, 15, 60 min (`notifyRetryAt`, `notifyAttempts`); after 5 attempts the job gives up and the reminder stays not sent. Moving the event resets the attempts. Users who turned emails off are skipped without retries.

## DB scheme

| Collection | Fields | Indexes |
|---|---|---|
| User | email, passwordHash, login, country, timezone, createdAt | unique email |
| Calendar | name, description, color, isMain, owner | partial unique (owner) where isMain = true |
| CalendarMember | calendar, user, role, color, hidden | unique (calendar, user); user |
| Event (base) | type, title, start, end, allDay, description, calendar, creator | (calendar, start); text (title, description) |
| Event: arrangement | location, invitees [email] | |
| Event: reminder | remindAt | |
| Event: task | done, priority | |
| Invitation | email, calendar or event, token, status, invitedBy, expiresAt | unique token; TTL (expiresAt) |
| HolidayYear | country, year, holidays [{date, name, localName}], fetchedAt | unique (country, year) |

```mermaid
erDiagram
    USER ||--o{ CALENDAR : owns
    USER ||--o{ CALENDAR_MEMBER : "is member"
    CALENDAR ||--o{ CALENDAR_MEMBER : has
    CALENDAR ||--o{ EVENT : contains
    USER ||--o{ EVENT : creates
    USER ||--o{ INVITATION : sends
    CALENDAR ||--o{ INVITATION : "invites to"
    EVENT ||--o{ INVITATION : "invites to"

    USER {
        ObjectId _id
        string email
        string passwordHash
        string login
        string country
        string timezone
    }
    CALENDAR {
        ObjectId _id
        string name
        string description
        string color
        boolean isMain
        ObjectId owner
    }
    CALENDAR_MEMBER {
        ObjectId calendar
        ObjectId user
        string role
        string color
        boolean hidden
    }
    EVENT {
        ObjectId _id
        string type
        string title
        date start
        date end
        boolean allDay
        ObjectId calendar
        ObjectId creator
    }
    INVITATION {
        string email
        ObjectId target
        string token
        string status
        date expiresAt
    }
    HOLIDAY_YEAR {
        string country
        int year
        array holidays
        date fetchedAt
    }
```
