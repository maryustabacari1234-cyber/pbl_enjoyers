// Badges, XP, levels and rankings. Nothing here touches the event planning rules.
// Everything is calculated from verified shifts (the "contributions" table), so XP can never be
// given twice and correcting an attendance record corrects the rewards as well.
// To add a badge: add a line to BADGES. To add a new way to earn XP: add it to XP and to `progress`.

const HOUR = 3_600_000;
export const XP = { shift: 50, event: 100, first: 50, team: 30 };
export const SHIFTS_PER_DAY = 2; // more than this adds hours but no XP or points, so nobody is pushed to overdo it
export const SHOWCASE = 3;
export const STARS = 5;
export const UNRATED = 3; // a shift nobody rated counts as an average one

export const LEVELS = [
  { name: 'Newcomer', xp: 0 }, { name: 'Contributor', xp: 150 }, { name: 'Active Volunteer', xp: 500 },
  { name: 'Experienced Volunteer', xp: 1200 }, { name: 'Community Champion', xp: 2500 },
];

export const BADGES = [
  { key: 'first', icon: 'flag', name: 'First Mission', text: 'Completed a first event', of: 'events', need: 1 },
  { key: 'team', icon: 'users', name: 'Team Player', text: 'Took part in a team challenge', of: 'teams', need: 1 },
  { key: 'early', icon: 'sunrise', name: 'Early Bird', text: 'Arrived on time for 5 shifts', of: 'onTime', need: 5 },
  { key: 'rounder', icon: 'compass', name: 'All-Rounder', text: 'Worked at 5 different posts', of: 'posts', need: 5 },
  { key: 'reliable', icon: 'shield-check', name: 'Reliable Teammate', text: 'Completed 10 shifts', of: 'shifts', need: 10 },
  { key: 'hero', icon: 'star', name: 'Event Hero', text: 'Gave 50 volunteering hours', of: 'hours', need: 50 },
  { key: 'champion', icon: 'crown', name: 'Community Champion', text: 'Took part in 10 events', of: 'events', need: 10 },
  { key: 'dedicated', icon: 'heart', name: 'Dedicated Volunteer', text: 'Gave 100 volunteering hours', of: 'hours', need: 100 },
];

/** Did this person really work the shift? Checked in and out by an organizer, and there for at least half of it. */
export function verified(a, shift) {
  if (a.noShow || !a.checkedInAt || !a.checkedOutAt) return null;
  const due = Math.max(shift.start, Math.min(a.created || 0, shift.end));
  const worked = Math.min(a.checkedOutAt, shift.end) - Math.max(a.checkedInAt, shift.start);
  return worked > 0 && worked * 2 >= shift.end - due ? worked : null;
}

export function levelOf(xp) {
  const i = LEVELS.findLastIndex(l => xp >= l.xp), next = LEVELS[i + 1];
  return { number: i + 1, name: LEVELS[i].name, next: next?.name ?? null, toNext: next ? next.xp - xp : 0, share: next ? (xp - LEVELS[i].xp) / (next.xp - LEVELS[i].xp) : 1 };
}

/** Everything about one volunteer. `rows` are their verified shifts in any order. */
export function progress(rows, now) {
  rows = [...rows].sort((a, b) => a.at - b.at);
  const log = [], perDay = new Map(), events = new Map(), posts = new Set();
  const times = { shifts: [], events: [], teams: [], onTime: [], posts: [], hours: [] };
  let ms = 0, points = 0;
  const stars = rows.filter(r => r.rating).map(r => r.rating);
  for (const r of rows) {
    const about = { at: r.at, eventKey: r.eventKey, event: r.eventName };
    const day = new Date(r.start).toDateString(), n = (perDay.get(day) || 0) + 1;
    perDay.set(day, n);
    log.push({ ...about, kind: 'shift', text: `Shift at ${r.post}`, xp: n <= SHIFTS_PER_DAY ? XP.shift : 0 });
    if (n <= SHIFTS_PER_DAY) points += r.ms / HOUR * (r.rating || UNRATED);
    times.shifts.push(r.at);
    if (r.onTime) times.onTime.push(r.at);
    const post = r.post.trim().toLowerCase();
    if (!posts.has(post)) { posts.add(post); times.posts.push(r.at); }
    for (let h = Math.floor(ms / HOUR); h < Math.floor((ms + r.ms) / HOUR); h++) times.hours.push(r.at);
    ms += r.ms;
    const e = events.get(r.eventKey) || { ...about, teamed: false };
    e.end = r.eventEnd; e.at = Math.max(r.eventEnd, r.at);
    if (r.team && !e.teamed) { e.teamed = true; times.teams.push(r.at); log.push({ ...about, kind: 'team', text: 'Team challenge: full team', xp: XP.team }); }
    events.set(r.eventKey, e);
  }
  for (const e of [...events.values()].filter(x => x.end <= now).sort((a, b) => a.at - b.at)) {
    const about = { at: e.at, eventKey: e.eventKey, event: e.event };
    log.push({ ...about, kind: 'event', text: 'Event completed', xp: XP.event });
    if (!times.events.length) log.push({ ...about, kind: 'first', text: 'First event bonus', xp: XP.first });
    times.events.push(e.at);
  }
  const xp = log.reduce((s, x) => s + x.xp, 0);
  return {
    xp, level: levelOf(xp), points: Math.round(points), rating: stars.length ? Math.round(stars.reduce((a, b) => a + b, 0) / stars.length * 10) / 10 : null, hours: Math.round(ms / HOUR * 10) / 10, shifts: rows.length, events: times.events.length,
    badges: BADGES.map(b => ({ key: b.key, have: Math.min(times[b.of].length, b.need), at: times[b.of][b.need - 1] ?? null })),
    log: log.sort((a, b) => b.at - a.at),
  };
}

/** Ranked by points: the hours of each verified shift times its stars. Equal points share a place. `people` are [{ name, rows, ... }]. */
export function ranking(people, now, eventKey = null) {
  const list = people.map(({ rows, ...who }) => {
    const p = progress(rows, now), here = eventKey ? progress(rows.filter(r => r.eventKey === eventKey), now) : p;
    return { ...who, points: here.points, rating: here.rating, hours: here.hours, level: p.level.name, earned: p.badges.filter(b => b.at).map(b => b.key) };
  }).filter(x => x.points > 0).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  for (const x of list) x.place = list.findIndex(y => y.points === x.points) + 1;
  return list;
}
