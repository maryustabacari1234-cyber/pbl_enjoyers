# Volunteer desk design system

Friendly, calm and easy to read. Tokens live at the top of `public/style.css`.

## Rules

1. **Every person has a face.** Same name, same colour, shape and eyes, on every screen (`face()` in `public/lib.js`). The face shows the state: smiling with a green tick is here, plain is expected, worried with an amber mark is late, eyes closed is gone. The words are always next to it or in its label.
2. **Every post has a wristband colour**: a solid tile with its letter, a line under its calendar column and a strip down the left of each shift. Six strong hues (`--p0` to `--p5`), never red, amber or green, and never for status.
3. **Red, amber and green only ever mean status**, always with an icon and words.
4. **A free spot is a button.** A dashed circle with a plus. Nobody should have to work out where a gap is.
5. **Show, then tell.** The schedule uses position, colour and faces. Names and details appear on hover or tap, not all at once.
6. **Order by urgency**: state of the event, then what to do next, then all posts.
7. **Now and next never mix, and a thin shift is not an alarm.** Words for now: Waiting (nobody yet), Filling up (from the first check-in), Running. Words for next: Ready, Needs people. Both use amber and green only. Red is kept for people asking for help: an urgent alert during a shift, or a problem marked "Needs help now". Filled red buttons only start a volunteer's urgent alert.
8. **The team is alive where people arrive, wait or celebrate.** On the sign-in page the faces tell the headline once (arrive, the open spot is filled, the worried face cheers up), then the whole team starts bouncing for joy and never stops: one shared beat (.66s) with squash and stretch, each face its own height and lean, phased diagonally so it moves like one team, with a ground shadow that shrinks in the air, and every couple of seconds one face leaps higher. Layers keep the motions apart: the cell enters, .jump bounces, the face itself leaps when clicked. They also blink now and then, follow the pointer with their eyes and close them while a password is typed. Clicking a face makes it jump with squash and stretch and ring its own glockenspiel note (major pentatonic, so any order sounds right); the others answer in a ripple and a note floats up. Signing in, the team cheers you in, with a chord only if sound was already started by a click. No sound ever plays without a click. Transform and opacity only, one easing curve, and the markup is the finished picture so reduced motion shows it straight away. In the app the same faces (`scene()` in `public/art.js`) have their own game on each page, always silent: on the Dashboard they keep a ball in the air while shifts run, doze while nothing does and look around worried when someone needs help; on Account teammates peek up from behind the edge; on Info and the application page the team sways and a wave runs through; on the volunteers' Check in page they walk past the scanner and come out with a tick, and dance once you are checked in; on Badges you juggle three stars; on Team the top three jump under a little confetti. On phones there are four big faces instead of six, cut off by the edge; they look where the page scrolls, and a tap sends a wave through the row. The sign-in page shows five of the team there. Real names come first. The games run on the clock of the page (`settle()`), so a refresh never restarts them. One scene per page. Lists, calendars, dialogs and the Schedule stay still.
9. **The dashboard is one screen, not a long page.** Two columns from 1181px: posts, and one list at a time (Now, Next). Below that everything is one column with three tabs (Now, Next, Posts). New sections go into a tab, never under the page. Filters with numbers (Volunteers) are one row of number over word on phones; rating is one of them, not a header button.
10. **Friendly, not silly.** Short and warm wording; no jokes where something is wrong.
11. **The app does the routine.** If the schedule and a scan already say it, no button asks for it. One main action per page; rare ones sit behind the three dots (`.pop`) or a fold (`.folds`).

## Foundations

| Item | Value |
| --- | --- |
| Typeface | Onest, served by the app (Latin, Latin Extended, Cyrillic), 16px base |
| Page and cards | paper `#f6f5f2`, white cards with a hairline (`--line`), no coloured shadows |
| Blue | `#4264b5`, tint `#e6edfa` |
| Text | `#222b3d`, secondary `#566276` |
| Status | red `#bf4a3f`, amber `#dba43a`, green `#3c7d5a` |
| Post colours | cerulean `#1d6fb0`, violet `#6a45b8`, magenta `#b0306f`, teal `#0f766e`, cocoa `#8a5230`, slate `#4a5568` (white text passes 4.5:1) |
| Face colours | sky, lilac, pink, aqua, periwinkle, sand (`.c0` to `.c5`, soft, for faces only) |
| Corners | 14px cards, 10px controls, 8px calendar blocks, 16px dialogs |
| Type | Headings 600, body 400 to 500, no tight letter spacing below 30px, tabular figures for times and counts |
| Copy | Titles name the page or the state, never a greeting. No exclamation marks, no trailing periods on headings or buttons |
| Icons | Lucide, `public/icons.js`, always with a label |

Light is the default on every device. Dark is a choice in the account menu.

## Illustrations

All in `public/art.js`, drawn like the faces: flat soft shapes in the face colours, two eyes, a small mouth, no outlines, always hidden from screen readers because the words are next to them.

- `booth()`: a post as a market booth, its wristband colour on the awning, its team behind the counter. Only on the volunteers' Info page (who works where); the dashboard uses plain post cards.
- `portrait()`: a volunteer's own character with a hat for their level. Account and the application page.
- `thing()`: objects with a face (scanner, tent, bag, cup, cone and so on) for empty states, the Info page and the volunteers' Check in page. Never inside lists, menus or next to a status; Lucide icons do that work.

## Schedule

A day calendar: time runs down, one column per post in the post's colour, a line for now. Inside a block: its time, one status chip (icon always, with the word when something is missing and the block is wide enough), one face per person, one dashed circle per free spot. Nothing else. Finished shifts keep a faint post colour so they stay readable. The legend lists the status chips and the face marks.

- "Needs people" shows only shifts with free spots, and only their posts.
- "People" opens the list to drag from; it is closed by default.
- Tapping a block opens its panel with names, check-in, replacement and the ranked list of people.
- Every block has a full spoken label, so nothing is only visual.
- A shift belongs to the day it starts on, so a night shift is drawn in one piece.

## Two roles, one look

- One sign-in with only email and password; the account decides what opens. The role is always written under the event or account name.
- Volunteers see the same calendar with three chips: Yours, Free and Swap. Shifts they cannot take keep a faint post colour without a chip, and say why when tapped.
- Never show volunteers a control they may not use.

## Recognition

- Secondary everywhere: shifts come first on Account, progress second. Nothing about XP in the calendar, at check-in or on the dashboard.
- Badges are rosettes in the soft palette with one Lucide icon. Locked ones are grey with a thin progress bar.
- One small thank-you dialog per new badge, only on Account and Badges. No streaks, reminders, confetti or lost points.
- Team starts with what everyone did together, then a podium for places 1 to 3 in muted gold, silver and bronze (used nowhere else), then everyone. Nobody is shown as last: people without points are listed by name.
- Stars are gold only when given. An unrated person is "New", never zero.

## Phones

- Bottom bar. Volunteers have a raised Check in button in the middle. Organizers have four plain places: they do not check anyone in, every open post shows its own code (`.post-code`), with a poster to show or print.
- Every panel and form is a sheet from the bottom; actions fill the width.
- The people list is hidden: tapping a block offers the same choice with one thumb.

## Minimums

Text contrast 4.5:1 (large text 3:1) in both themes, 44px touch targets on touch screens, visible focus, no sideways page scrolling at 375px, a tap alternative for every drag, no motion when reduced motion is on.
