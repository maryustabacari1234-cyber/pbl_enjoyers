# Volunteer desk design system

Built with the `ui-ux-pro-max` skill (event management, operations app shell, scheduling palette, Outfit), adapted to this product. Tokens live at the top of `public/style.css`.

## Rules

1. **Red, yellow and green only ever mean status.** Cobalt is the brand and every ordinary action. Never use a status colour for decoration.
2. **Status is never colour alone.** Always add its icon and words: Critical, At risk, On track.
3. **Every spot is a person.** Solid green: here. Outlined: expected. Striped red: late. Empty dashed circle: open.
4. **One bold block per screen**: the status hero, the scan button or the volunteer badge. Everything around it stays quiet.
5. **Order by urgency**: state of the event, then what to do next, then all posts.

## Foundations

| Item | Value |
| --- | --- |
| Typeface | Outfit, served by the app, 16px base |
| Brand | `#2340d6` light, `#2a45c9` dark |
| Status | red `#cf2a1e`, yellow `#ffc21a`, green `#0f7b45` |
| Corners | 18px cards, 11px controls, 24px hero |
| Motion | 140ms feedback, 240ms entrances, none when reduced motion is on |
| Icons | Lucide, `public/icons.js`, 2px stroke, always with a label |

## Layout

- 900px and wider: cobalt sidebar. Narrower: slim top bar and a five-item bottom bar.
- Details open in a panel from the right. Forms open in a centred dialog and ask before discarding changes.

## Minimums

Text contrast 4.5:1 (large text 3:1) in both themes, 44px touch targets on touch screens, visible focus, no sideways page scrolling at 375px, and a tap alternative for every drag.

## Rejected from the skill's suggestions

Cyan page with orange actions (orange reads as a warning), Playfair Display body text (hard to read in dense lists), scroll animations (slow down event-day work).
