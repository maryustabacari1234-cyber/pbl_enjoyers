# Volunteer desk design system

Friendly, calm and easy to read. Tokens live at the top of `public/style.css`.

## Rules

1. **Every person has a face.** Same name, same colour, shape and eyes, on every screen (`face()` in `public/lib.js`). The face shows the state: smiling with a green tick is here, plain is expected, worried with a red mark is late, eyes closed is gone. The words are always next to it or in its label.
2. **Every post has a colour**, used only for its tile and never for status.
3. **Red, amber and green only ever mean status**, always with an icon and words.
4. **A free spot is a button.** A dashed circle with a plus. Nobody should have to work out where a gap is.
5. **Show, then tell.** The schedule uses position, colour and faces. Names and details appear on hover or tap, not all at once.
6. **Order by urgency**: state of the event, then what to do next, then all posts.
7. **Friendly, not silly.** Short and warm wording; no jokes where something is wrong.

## Foundations

| Item | Value |
| --- | --- |
| Typeface | Onest, served by the app (Latin, Latin Extended, Cyrillic), 16px base |
| Page and cards | sky `#eaf2f9`, white cards |
| Blue | `#4264b5`, tint `#e6edfa` |
| Text | `#222b3d`, secondary `#566276` |
| Status | red `#bf4a3f`, amber `#dba43a`, green `#3c7d5a` |
| Post and face colours | sky, lilac, pink, aqua, periwinkle, sand (`.c0` to `.c5`) |
| Corners | 20px cards, 12px controls, 24px dialogs |
| Icons | Lucide, `public/icons.js`, always with a label |

Light is the default on every device. Dark is a choice in the account menu.

## Schedule

A day calendar: time runs down, one column per post in the post's colour, a line for now. Inside a block: its time, one status sign, one face per person, one dashed circle per free spot. Nothing else.

- "Needs people" shows only shifts with free spots, and only their posts.
- "People" opens the list to drag from; it is closed by default.
- Tapping a block opens its panel with names, check-in, replacement and the ranked list of people.
- Every block has a full spoken label, so nothing is only visual.
- A shift belongs to the day it starts on, so a night shift is drawn in one piece.

## Two roles, one look

- One sign-in with only email and password; the account decides what opens. The role is always written under the event or account name.
- Volunteers see the same calendar with three signs: mine, free spot, wants a replacement. Shifts they cannot take are grey, and say why when tapped.
- Never show volunteers a control they may not use.

## Recognition

- Secondary everywhere: shifts come first on Account, progress second. Nothing about XP in the calendar, at check-in or on the dashboard.
- Badges are rosettes in the soft palette with one Lucide icon. Locked ones are grey with a thin progress bar.
- One small thank-you dialog per new badge, only on Account and Badges. No streaks, reminders, confetti or lost points.
- Team starts with what everyone did together, then a podium for places 1 to 3 in muted gold, silver and bronze (used nowhere else), then everyone. Nobody is shown as last: people without points are listed by name.
- Stars are gold only when given. An unrated person is "New", never zero.

## Phones

- Bottom bar with a raised Check-in button in the middle.
- Every panel and form is a sheet from the bottom; actions fill the width.
- The people list is hidden: tapping a block offers the same choice with one thumb.

## Minimums

Text contrast 4.5:1 (large text 3:1) in both themes, 44px touch targets on touch screens, visible focus, no sideways page scrolling at 375px, a tap alternative for every drag, no motion when reduced motion is on.
