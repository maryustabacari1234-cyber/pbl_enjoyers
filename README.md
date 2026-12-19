# Volunteer desk

Event and volunteer management for organizers: posts, shifts, applications, live staffing status, alerts, self check-in by QR code and a full history.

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

**Vercel.** The repository is ready (`vercel.json`). It keeps no files, so the data lives in a Turso database:

1. In Vercel import this repository, or open the project you already have.
2. Open **Storage**, add **Turso** and connect it to the project. This sets `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` by itself.
3. Open **Deployments** and redeploy the newest one. The first visit fills the empty database with the demo.

Everyone who can read this repository knows the demo passwords, so never enter real people next to them. For a real event set `DEMO=0` before the first visit, with an empty database, and create the first organizer account right away, because the first visitor can.

Open pages ask for changes every 5 seconds there instead of getting them at once. Every request brings the copy that answers it up to date first, and a change is only saved if nobody else saved in between (`cloud.js`).

**Any host with a lasting server and disk.** `npm start` with `DB` on that disk, `HOST=0.0.0.0` and `TRUST_PROXY=1`. `render.yaml` starts the demo on [Render](https://render.com); its free plan loses all changes when it sleeps.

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

## Attendance runs by itself

| When | What happens |
| --- | --- |
| A volunteer arrives | They scan the code at their post themselves, with Check in on their page or with the phone's own camera. That one scan finds their shift and checks them in. At the wrong post it tells them where to go. Check-in opens one hour before a shift. Organizers find each code by opening the post on the dashboard, to show or print. |
| They do not arrive | Ten minutes after the start they are marked late on the dashboard, with a Replace button and their phone number. |
| They leave early | Schedule, open the shift, Remove. The spot opens again. If they come back, an organizer presses Put back. Scanning the code again does not overrule an organizer. |
| The shift ends | Everyone still there is checked out at the scheduled end and their hours are recorded. If their next shift starts within 15 minutes, they are checked in there without a second scan. Whoever never checked in is shown as "Did not check in". |
| It runs longer | Schedule, open the shift, Runs longer. Check-out moves along, also for up to an hour after the end. |

A phone without battery: open the post on the dashboard (or the shift in the Schedule), the three dots next to the name, Check in by hand.

**About the check-in codes.** Every post has its own. It says where someone is, and the personal link remembered on their phone says who they are. On a new phone they sign in once. Volunteers only get a code by scanning it, but it can be photographed: if someone checks in without being there, press Remove next to their name, and New codes makes every earlier print or photo useless, for all posts.

The dashboard fits about one screen: the posts, and next to them one list at a time, Now or Next (on a phone and a tablet the posts are the third tab). **Now** lists what needs attention now, and the post cards show who is here. **Next** shows what is planned and where people are missing. A shift that is short is never an alarm: it says Waiting, then Filling up from the first check-in, then Running. Red is kept for people asking for help: an urgent alert during a shift, or a reported problem marked "Needs help now".

## Stars, places, badges and XP

A quiet second layer for volunteers; it never affects planning. Rules live in `shared/rewards.js`.

- **What counts:** a shift where the person checked in and stayed at least half of it. Check-out is automatic. Accepting a shift, or repeated scans, earn nothing.
- **XP:** 50 per shift (up to 2 a day), 100 per completed event, 50 more for the first event, 30 once per event for the team challenge (everyone needed on a shift of two or more came). Five levels, at 0, 150, 500, 1200 and 2500 XP.
- **No double or lost XP:** only verified shifts are stored; XP, badges and places are calculated from them. Correcting attendance corrects the XP. Deleting a shift or event later takes nothing away.
- **Corrections:** open an ended shift and use Was here, or Was not here under the three dots.
- **Stars:** after a finished shift an organizer gives 1 to 5 stars (Volunteers > To rate, or in the shift). Volunteers see averages, not who rated.
- **Places:** points are the hours of each shift times its stars; a shift without stars counts as 3, and a third shift on one day adds no points. Per event and over all events.
- **Team page:** lists every approved volunteer by first name and initial. Who turns off Show my place appears by name only.

Badges count across events by email address. To add one, add a line to `BADGES`.

## When something comes up

A volunteer who suddenly cannot come or has to leave presses "Something came up" on their shift. If they phone instead, an organizer opens the shift on the Schedule and presses Remove: no reason needed, and the spot opens at once.

- Their spot opens at once. Someone already at work is checked out. Nothing counts against them.
- Organizers see the alert first on the dashboard, with the reason and a Find people button, and a pop-up on whatever page they have open. It is red when the shift is under way, and a warning when it is still ahead.
- Approved volunteers who are free see "needs someone now" with an I can go button on Account and Calendar, and the shift is marked Urgent in the calendar. They never see the reason.
- The alert clears by itself once the spot is filled or the shift ends. Undo next to the person takes back an alert raised by mistake.
- Within 2 hours of the start, or once the shift has begun, a quiet "I can't come" is no longer possible: the volunteer has to raise the alert, so a gap never goes unnoticed.

## Automatic filling

Each event can fill open spots by itself. Under Edit event, Automatic filling, choose:

- **Off**: you fill gaps yourself.
- **Suggest changes for me to approve**: the dashboard shows the best volunteer for every open spot, with the reasons. Approve it, or press Another option for the next best.
- **Fill urgent gaps by itself, suggest the rest**: gaps under way or starting within 2 hours are filled at once and you are told. Later gaps wait for your approval.

Someone more than 30 minutes late to a shift under way counts as a spot to fill too: they are replaced, and Undo restores them if they still turn up. When nobody is free, it proposes swaps: someone planned for a later shift moves over and a free volunteer takes their place. Placed volunteers confirm in their app or say they can't, and then the next best is found. How the algorithm works, and why it is built as a constraint programming search, is in [docs/automatic-filling.md](docs/automatic-filling.md).

## Reporting a problem

Volunteers press Report a problem on their Account page, organizers the same button under Now on the dashboard. They choose a kind (injury or first aid, safety risk, supplies running out, something broken, lost person or item, something else), the post, a short description, and whether it needs help now.

- It appears under Now on the dashboard at once, with a pop-up for the organizers on any page. "Needs help now" is red and comes first, next to urgent staffing alerts.
- An organizer presses I'm on it, then Solved with a note of what was done. The reporter follows each step under Problems you reported, including the note.
- Solved problems leave the dashboard and stay in History under Problems. Volunteers only ever see their own reports.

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
