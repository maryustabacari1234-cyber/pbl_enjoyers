# Volunteer desk design system

White, quiet and minimal. Tokens live at the top of `public/style.css`.

## Rules

1. **White first.** Surfaces are white and separated by thin lines, not shadows or filled blocks.
2. **One blue.** A calm blue marks links, the current page and the main action. Small buttons in lists are tinted; only full-size main buttons are solid.
3. **Red, amber and green only ever mean status**, always muted, and always with an icon and words: Critical, At risk, On track.
4. **Every spot is a person.** Solid green: here. Outlined: expected. Red outline: late. Empty dashed circle: open.
5. **Order by urgency**: state of the event, then what to do next, then all posts.

## Foundations

| Item | Value |
| --- | --- |
| Typeface | Onest, served by the app (Latin, Latin Extended, Cyrillic), 16px base, weights 400 to 600 |
| Blue | `#3a5f9b`, tint `#eff3f9` |
| Text | `#1f2630`, secondary `#626c7a` |
| Lines | `#e8ebef` |
| Status | red `#b5483f`, amber `#d3a13f`, green `#3f7a5b` |
| Corners | 12px cards, 8px controls, 16px dialogs |
| Motion | 140ms feedback, 220ms entrances, none when reduced motion is on |
| Icons | Lucide, `public/icons.js`, 2px stroke, always with a label |

Light is the default on every device. Dark is a choice in the account menu.

## Layout

- 900px and wider: white sidebar. Narrower: slim top bar and a five-item bottom bar.
- Details open in a panel from the right. Forms open in a centred dialog and ask before discarding changes.

## Minimums

Text contrast 4.5:1 (large text 3:1) in both themes, 44px touch targets on touch screens, visible focus, no sideways page scrolling at 375px, and a tap alternative for every drag.
