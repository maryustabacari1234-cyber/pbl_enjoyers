# Volunteer desk

Event and volunteer management for organizers: posts, shifts, applications, live staffing status, alerts, QR check-in and a full history.

## Run

Needs Node 24 or newer.

    npm install
    npm run demo     # invented live event, stored in data/demo.db
    npm start        # your real, empty installation, stored in data/app.db
    npm test

Open http://localhost:3000. The first visit asks you to create the first organizer account.

| Setting | Default | Purpose |
| --- | --- | --- |
| `PORT` | 3000 | Port |
| `HOST` | 127.0.0.1 | Set to `0.0.0.0` to accept other devices. Create the first account before doing so. |
| `DB` | data/app.db | Database file. Back this file up. |

Phones need to reach the server, and the in-app camera scanner only works over https (a browser rule). Put the app behind an https proxy that passes `Host` and sets `X-Forwarded-Proto`. QR codes and shared links use the address the page was opened with.

## How the status colours work

Rules live in `shared/rules.js`, used by both the server and the browser.

| | Before the shift | From 10 minutes after it starts |
| --- | --- | --- |
| Green | Every spot filled | Everyone needed is checked in |
| Yellow | Some gaps, at least half filled | At least half are here |
| Red | Under half filled, or any gap within 2 hours of the start | Under half are here |

A post takes the colour of its worst current or upcoming shift. Alerts are calculated from the same data, so they disappear when the problem is solved.

## Importing volunteers

Volunteers > Import a list reads CSV files from Google Forms, Sheets or Excel and shows what will happen before saving. Rows without a valid email are skipped. When an email repeats, the last row is used. People already in the event are left unchanged. Availability stays in each person's own words and needs a confirmation when scheduling until you set exact times.

## Layout

- `server.js` API, sign-in, live updates. `db.js` schema and queries.
- `shared/rules.js` status, alerts, scheduling conflicts, candidate ranking.
- `public/style.css` look and feel; rules in `design-system/MASTER.md`. Light and dark follow the device, or the account menu.
- `public/app.js` organizer app. `public/volunteer.js` application form and volunteer pass.

## Deliberately left out

Chat, gamification, analytics, AI and extra roles. Every organizer account can manage every event. The app does not send email: organizers share pass links themselves.
