# Volunteer desk

Event and volunteer management for organizers: posts, shifts, applications, live staffing status, alerts, QR check-in and a full history.

## Run

Needs Node 24 or newer.

    npm install
    npm run demo     # invented live event, stored in data/demo.db
    npm run demo:phone  # the same, also open to phones on your network
    npm start        # your real, empty installation, stored in data/app.db
    npm test

Open http://localhost:3000. The demo has ready accounts for organizers and volunteers: see [DEMO-ACCOUNTS.md](DEMO-ACCOUNTS.md). With `npm start` the first visit asks you to create the first organizer account.

| Setting | Default | Purpose |
| --- | --- | --- |
| `PORT` | 3000 | Port |
| `HOST` | 127.0.0.1 | Set to `0.0.0.0` to accept other devices. Create the first account before doing so. |
| `DB` | data/app.db | Database file. Back this file up. |
| `TRUST_PROXY` | | Set to `1` only behind a host's proxy, so limits count visitors and not the proxy. |
| `PUBLIC_URL` | | Address to put in QR codes and links when you open the app on localhost. With `HOST=0.0.0.0` this computer's network address is used by itself. |

Phones need to reach the server, and the in-app camera scanner only works over https (a browser rule). Put the app behind an https proxy that passes `Host` and sets `X-Forwarded-Proto`. QR codes and shared links use the address the page was opened with, or the one above on localhost. A code that says localhost cannot be opened on a phone.

## Put it online

The app is one server that keeps running and one database file, so it needs a host that offers both. Vercel and Netlify run short-lived functions without permanent files; the app cannot work there.

`render.yaml` is ready for [Render](https://render.com): New > Blueprint > choose this repository. It starts the public demo on the free plan, which sleeps when unused and then loses all changes. Everyone who can read this repository knows the demo passwords, so never enter real people there.

For a real event: a plan with a persistent disk, `npm start`, `DB` pointing to that disk, `HOST=0.0.0.0` and `TRUST_PROXY=1`. Create the first organizer account right after it starts, because the first visitor can.

## Two roles

| | Organizer | Volunteer |
| --- | --- | --- |
| Signs in with | Email and password | Email and password, or a personal link |
| Events, posts, shifts, approvals, check-in, history | Yes | No |
| Calendar | Everything, with all names | Everything, teammates by first name and initial |
| Shifts | Assign, move, replace anyone | Take a free spot, give up their own before it starts |
| Replacement | Replace anyone at any time | Ask for one, or take over from someone who asked |
| Contact details and notes | Yes | Only their own name |

The server enforces this: volunteers never get an organizer session, and every volunteer request is limited to the person who owns the personal link. Whoever asked for a replacement stays responsible until someone takes over. Organizers can switch off "Volunteers can choose their own shifts" per event (Edit event), and write the information volunteers see there. If a personal link leaks or a password is forgotten, use New link on the volunteer.

## Stars, places, badges and XP

A quiet second layer for volunteers; it never affects planning. Rules live in `shared/rewards.js`.

- **What counts:** a shift where an organizer checked the person in and out and they stayed at least half of it. Accepting a shift, or repeated check-ins, earn nothing.
- **XP:** 50 per shift (up to 2 a day), 100 per completed event, 50 more for the first event, 30 once per event for the team challenge (everyone needed on a shift of two or more came). Five levels, at 0, 150, 500, 1200 and 2500 XP.
- **No double or lost XP:** only verified shifts are stored; XP, badges and places are calculated from them. Correcting attendance corrects the XP. Deleting a shift or event later takes nothing away.
- **Corrections:** open an ended shift and use Was here, No-show or Undo.
- **Stars:** after a finished shift an organizer gives 1 to 5 stars (Dashboard > Rate, or in the shift). Volunteers see averages, not who rated.
- **Places:** points are the hours of each shift times its stars; a shift without stars counts as 3, and a third shift on one day adds no points. Per event and over all events.
- **Team page:** lists every approved volunteer by first name and initial. Who turns off Show my place appears by name only.

Badges count across events by email address. To add one, add a line to `BADGES`.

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
- `public/style.css` look and feel; rules in `design-system/MASTER.md`. Light by default; dark is in the account menu.
- `public/app.js` organizer app. `public/volunteer.js` application form and volunteer app. `public/calendar.js` the calendar both use. `public/rewards.js` how badges and progress look.

## Deliberately left out

Chat, analytics, AI and roles beyond these two. Every organizer account can manage every event. The app does not send email: organizers share personal links themselves.
