# Chronos: diagrams

The diagrams are written in [Mermaid](https://mermaid.js.org/), GitHub draws them automatically. To export a picture for slides, paste a block into [mermaid.live](https://mermaid.live) and download PNG/SVG.

The database scheme (ER diagram) is in [decisions.md](decisions.md#db-scheme).

## Use case diagram

Mermaid has no UML use-case type, so actors are drawn as boxes and use cases as rounded shapes.

```mermaid
flowchart LR
    guest[/"Guest"/]
    user[/"User"/]
    owner[/"Calendar owner"/]
    member[/"Calendar member"/]
    invitee[/"Invitee (email only)"/]
    holidays[("Nager.Date API")]

    subgraph Chronos
        uc1([Register / log in])
        uc2([View invitation])
        uc3([View calendar: year, month, week, day])
        uc4([Create event: quick popup or full form])
        uc5([Edit / move / delete own event])
        uc6([Search and filter events])
        uc7([Create calendar])
        uc8([Choose own color, hide calendar])
        uc9([Edit / delete calendar])
        uc10([Invite to calendar by email])
        uc11([Remove member])
        uc12([Edit / delete any event in calendar])
        uc13([Accept / decline invitation])
        uc14([Leave calendar])
        uc15([See public holidays])
        uc16([Receive event invitation email])
    end

    guest --> uc1
    guest --> uc2
    user --> uc3
    user --> uc4
    user --> uc5
    user --> uc6
    user --> uc7
    user --> uc8
    user --> uc13
    user --> uc15
    owner --> uc9
    owner --> uc10
    owner --> uc11
    owner --> uc12
    member --> uc14
    invitee --> uc16
    uc15 -.-> holidays
    owner -. is a .-> user
    member -. is a .-> user
```

## Component diagram

Backend layers: a request goes **route → middleware → controller → service → model**.

```mermaid
flowchart TB
    subgraph Frontend["Frontend (React SPA)"]
        pages["pages/<br/>CalendarPage, EventEditor,<br/>CalendarSettings, InvitationPage,<br/>Login, Register"]
        comps["components/<br/>CalendarSidebar, QuickCreate,<br/>EventPreview, SearchBar, Modal"]
        store["store/ (Redux Toolkit)<br/>authSlice, calendarsSlice"]
        apiClient["api/ (axios)<br/>client, auth, calendars,<br/>events, invitations"]
        fc["FullCalendar"]
        pages --> comps
        pages --> store
        pages --> fc
        comps --> apiClient
        store --> apiClient
        pages --> apiClient
    end

    subgraph Backend["Backend (Express REST API)"]
        routes["routes/<br/>auth, calendar, event,<br/>invitation, health"]
        mw["middlewares/<br/>authenticate (JWT),<br/>requireCalendarRole, requireEventAccess"]
        ctrl["controllers/<br/>auth, calendar, event, invitation"]
        svc["services/<br/>calendar, event, holiday, invitation"]
        models["models/ (Mongoose)<br/>User, Calendar, CalendarMember,<br/>Event + Arrangement/Reminder/Task,<br/>Invitation, HolidayYear"]
        utils["utils/<br/>password (bcrypt), token (JWT), email"]
        routes --> mw --> ctrl
        ctrl --> svc
        ctrl --> models
        svc --> models
        ctrl --> utils
        svc --> utils
    end

    db[("MongoDB")]
    nager["Nager.Date API"]
    smtp["SMTP / Ethereal"]

    apiClient -- "HTTP/JSON, Bearer token" --> routes
    models --> db
    svc -- "HTTPS (holidays)" --> nager
    utils -- "SMTP (emails)" --> smtp
```

## Deployment diagram

```mermaid
flowchart LR
    subgraph client["User's device"]
        browser["Web browser<br/>(React app, token in localStorage)"]
    end

    subgraph host["Docker host (docker compose)"]
        subgraph fe["container: frontend<br/>nginx 1.29 (alpine)"]
            static["static files from vite build<br/>port 80 → host 5173"]
        end
        subgraph be["container: backend<br/>node 24 (alpine), user node"]
            api["Express API<br/>port 3000 → host 3000"]
        end
        subgraph mg["container: mongo<br/>mongo 8"]
            mongod["mongod<br/>port 27017"]
        end
        vol[("volume mongo-data<br/>/data/db")]
    end

    nager["date.nager.at<br/>(internet)"]
    mail["smtp.ethereal.email<br/>or real SMTP"]

    browser -- "HTTP GET :5173 (html, js, css)" --> static
    browser -- "HTTP REST :3000" --> api
    api -- "mongodb://mongo:27017<br/>(compose network)" --> mongod
    mongod --- vol
    api -- "HTTPS" --> nager
    api -- "SMTP :587" --> mail
```

Start order: `mongo` (healthcheck: `ping`) → `backend` (starts only when mongo is healthy, restarts on failure) → `frontend`.

## Sequence: create an event by clicking on the calendar

```mermaid
sequenceDiagram
    actor U as User
    participant FC as FullCalendar
    participant QC as QuickCreate popup
    participant API as Express API
    participant DB as MongoDB

    U->>FC: click empty slot (Wed 10:30)
    FC->>QC: select(start, end, allDay)
    U->>QC: type title, press Save
    QC->>API: POST /api/events {type, calendar, title, start}
    API->>API: authenticate (JWT)
    API->>DB: find CalendarMember(calendar, user)
    alt not a member
        API-->>QC: 403
    else member
        API->>API: pre validate: end = start + 60 min
        API->>DB: insert event (type: arrangement)
        API-->>QC: 201 event with color
        QC->>FC: refetchEvents()
        FC->>API: GET /api/events?from&to
        API-->>FC: events + holidays
    end
```

## Sequence: share a calendar

```mermaid
sequenceDiagram
    actor O as Owner
    actor G as Guest
    participant API as Express API
    participant DB as MongoDB
    participant M as Email (SMTP)

    O->>API: POST /calendars/:id/invitations {email}
    API->>DB: create Invitation (token, expires in 7 days)
    API->>M: email with link /invitations/:token
    M-->>G: email
    G->>API: GET /invitations/:token (no login)
    API-->>G: calendar name, inviter
    G->>API: register / login with the invited email
    G->>API: POST /invitations/:token/accept
    API->>DB: create CalendarMember (role: member)
    API-->>G: accepted
```