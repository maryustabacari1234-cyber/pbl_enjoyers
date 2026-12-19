// The single source of truth for staffing status, alerts and scheduling
// conflicts. Imported by BOTH the server and the browser. All times are epoch ms.

import { verified } from './rewards.js';

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const GRACE = 10 * MIN;        // how late someone may be before we flag it
export const SOON = 2 * HOUR;         // any gap this close to the start is critical
export const EARLY = HOUR;            // how early check-in opens
export const FORGOTTEN = 30 * MIN;    // still checked in this long after the end

const RANK = { red: 3, yellow: 2, green: 1, none: 0 };
export const LABEL = { red: 'Critical', yellow: 'At risk', green: 'On track', none: 'Nothing scheduled' };

export const overlaps = (a, b) => a.start < b.end && b.start < a.end;

export function phase(shift, now) {
  if (now >= shift.end) return 'ended';
  return now >= shift.start ? 'live' : 'upcoming';
}

/** Does this assignment still fill a spot? No-shows and people who left early do not. */
export function covers(a, shift, now) {
  if (a.noShow) return false;
  return !(a.checkedOutAt && now < shift.end);
}

export const isPresent = a => !!a.checkedInAt && !a.checkedOutAt && !a.noShow;

/** Reasons offered when something comes up. Shown to organizers only, never to other volunteers. */
export const URGENT_REASONS = ['I am ill', 'Family emergency', 'Transport problem', 'Something else'];
/** Problems on site that an organizer has to solve. [key, label, icon] */
export const INCIDENT_KINDS = [
  ['injury', 'Injury or first aid', 'heart'], ['safety', 'Safety risk', 'triangle-alert'], ['supplies', 'Supplies running out', 'inbox'],
  ['broken', 'Something broken', 'settings-2'], ['lost', 'Lost person or item', 'search'], ['other', 'Something else', 'flag'],
];
export const kindOfIncident = key => INCIDENT_KINDS.find(k => k[0] === key) || INCIDENT_KINDS.at(-1);

/** Someone raised an urgent alert for this assignment, so its spot is open again. */
export const isUrgent = a => !!a.urgentAt;
/** Shifts that need someone because of an urgent alert: not ended and still short. */
export function urgentShifts(state, now) {
  return state.shifts.filter(s => phase(s, now) !== 'ended' && state.assignments.some(a => a.shiftId === s.id && isUrgent(a)) && shiftStatus(s, state.assignments, now).open > 0);
}

/** When this person should have arrived. Someone called in mid-shift is not late from the start. */
export const dueAt = (a, shift) => Math.max(shift.start, a.created || 0);

export function isLate(a, shift, now) {
  return !a.checkedInAt && !a.noShow && phase(shift, now) === 'live' && now >= dueAt(a, shift) + GRACE;
}

const spots = n => `${n} open ${n === 1 ? 'spot' : 'spots'}`;

export function shiftStatus(shift, assignments, now) {
  const mine = assignments.filter(a => a.shiftId === shift.id);
  const filled = mine.filter(a => covers(a, shift, now)).length;
  const present = mine.filter(isPresent).length;
  const late = mine.filter(a => isLate(a, shift, now)).length;
  const open = Math.max(0, shift.needed - filled);
  const ph = phase(shift, now);
  const out = { phase: ph, needed: shift.needed, filled, present, late, open };
  if (ph === 'ended') return { ...out, open: 0, level: 'none', reason: 'Ended' };

  if (ph === 'live' && now >= shift.start + GRACE) {
    const missing = shift.needed - present;
    if (missing <= 0) return { ...out, level: 'green', reason: 'Everyone is here' };
    return {
      ...out,
      level: present * 2 < shift.needed ? 'red' : 'yellow',
      reason: `${present} of ${shift.needed} here now`,
    };
  }
  if (!open) return { ...out, level: 'green', reason: ph === 'live' ? 'Starting, fully staffed' : 'Fully staffed' };
  const urgent = shift.start - now <= SOON;
  return {
    ...out,
    level: urgent || filled * 2 < shift.needed ? 'red' : 'yellow',
    reason: spots(open) + (ph === 'live' ? ', starting now' : urgent ? ', starts soon' : ''),
  };
}

/** A post is as healthy as its worst live or upcoming shift. */
export function postStatus(post, state, now) {
  const shifts = state.shifts.filter(s => s.postId === post.id).sort((a, b) => a.start - b.start);
  const rows = shifts.map(shift => ({ shift, ...shiftStatus(shift, state.assignments, now) }));
  const active = rows.filter(r => r.phase !== 'ended');
  if (!active.length) {
    return { level: 'none', reason: shifts.length ? 'All shifts have ended' : 'No shifts yet', rows, focus: null, open: 0 };
  }
  // On ties the earliest shift wins, because it needs attention first.
  const worst = active.reduce((w, r) => (RANK[r.level] > RANK[w.level] ? r : w));
  const live = active.filter(r => r.phase === 'live');
  const focus = live.length ? live.reduce((w, r) => (RANK[r.level] > RANK[w.level] ? r : w)) : active[0];
  return {
    level: worst.level,
    reason: worst.level === 'green' ? 'Fully staffed' : worst.reason,
    worst, rows, focus,
    open: active.reduce((n, r) => n + r.open, 0),
  };
}

export const byUrgency = (a, b) => RANK[b.level] - RANK[a.level];

/** Finished shifts that still need stars from an organizer, oldest first. */
export const toRate = state => state.assignments.filter(a => !a.rating && a.checkedOutAt && verified(a, state.shifts.find(s => s.id === a.shiftId))).sort((a, b) => a.checkedOutAt - b.checkedOutAt);

/** Alerts are derived, never stored, so each one clears itself once the problem is fixed. */
export function buildAlerts(state, now) {
  const out = [];
  const person = new Map(state.people.map(p => [p.id, p]));
  const post = new Map(state.posts.map(p => [p.id, p]));
  for (const shift of state.shifts) {
    const st = shiftStatus(shift, state.assignments, now);
    const base = { shiftId: shift.id, postId: shift.postId, postName: post.get(shift.postId)?.name, at: shift.start };
    // An urgent alert stands in for the gap it opened, until the spot is filled again or the shift ends.
    const urgent = st.open && st.phase !== 'ended' ? state.assignments.filter(x => x.shiftId === shift.id && isUrgent(x)) : [];
    if (st.open && !urgent.length) out.push({ ...base, key: `gap-${shift.id}`, type: 'gap', level: st.level === 'green' ? 'yellow' : st.level, open: st.open, phase: st.phase });
    for (const a of state.assignments.filter(x => x.shiftId === shift.id)) {
      const p = person.get(a.personId);
      if (urgent.includes(a)) {
        out.push({ ...base, key: `urgent-${a.id}`, type: 'urgent', level: 'red', assignmentId: a.id, person: p, reason: a.urgentReason, by: a.urgentBy, raisedAt: a.urgentAt, left: !!a.checkedInAt, open: st.open, phase: st.phase });
      }
      if (isLate(a, shift, now)) {
        out.push({ ...base, key: `late-${a.id}`, type: 'late', level: st.level === 'red' ? 'red' : 'yellow', assignmentId: a.id, person: p, minutes: Math.floor((now - dueAt(a, shift)) / MIN) });
      }
      if (a.wantsCover && !a.checkedInAt && !a.noShow && st.phase === 'upcoming') {
        out.push({ ...base, key: `cover-${a.id}`, type: 'cover', level: 'yellow', assignmentId: a.id, person: p });
      }
      if (isPresent(a) && now >= shift.end + FORGOTTEN) {
        out.push({ ...base, key: `out-${a.id}`, type: 'forgotten', level: 'none', assignmentId: a.id, person: p });
      }
    }
  }
  // Reported problems stay until an organizer marks them solved. "Needs help now" is red.
  for (const i of state.incidents || []) {
    if (i.status === 'solved') continue;
    out.push({ key: `incident-${i.id}`, type: 'incident', level: i.urgent ? 'red' : 'yellow', incident: i, postId: i.postId, postName: state.posts.find(p => p.id === i.postId)?.name, at: i.at });
  }
  if (now < state.event.end) {
    for (const p of state.posts) {
      if (!state.shifts.some(s => s.postId === p.id)) {
        out.push({ key: `empty-${p.id}`, type: 'empty', level: 'yellow', postId: p.id, postName: p.name, at: state.event.start });
      }
    }
    const pending = state.people.filter(p => p.status === 'pending').length;
    if (pending) out.push({ key: 'pending', type: 'pending', level: 'none', count: pending, at: Infinity });
  }
  const unrated = toRate(state).length;
  if (unrated) out.push({ key: 'rate', type: 'rate', level: 'none', count: unrated, at: Infinity });
  // What needs someone right now comes first: a person who just dropped out, or a problem marked "needs help now".
  const now_ = a => a.type === 'urgent' || (a.type === 'incident' && a.level === 'red');
  return out.sort((a, b) => now_(b) - now_(a) || byUrgency(a, b) || a.at - b.at);
}

/**
 * Can `person` work `shift`? `blocks` can never be overridden, `warnings` need a confirmation.
 * `ignoreId` is an assignment being moved or replaced by this one.
 */
export function checkAssign(state, person, shift, now, ignoreId = null) {
  const blocks = [], warnings = [];
  const others = state.assignments.filter(a => a.id !== ignoreId);
  if (person.status !== 'approved') blocks.push(`${person.name} is not approved yet`);
  if (phase(shift, now) === 'ended') blocks.push('This shift has ended');
  if (others.some(a => a.shiftId === shift.id && a.personId === person.id)) {
    blocks.push(`${person.name} is already on this shift`);
  } else {
    const clash = findClash(state, person, shift, now, ignoreId);
    if (clash) blocks.push(`${person.name} is already at ${clash} at that time`);
  }
  if (others.filter(a => a.shiftId === shift.id && covers(a, shift, now)).length >= shift.needed) {
    blocks.push('This shift is already full');
  }
  if (!available(person, shift)) warnings.push(`${person.name} said they are not available for this whole shift`);
  else if (unclear(person)) warnings.push(`${person.name} wrote “${person.availText}” about when they are available`);
  return { blocks, warnings };
}

/** Imported availability is in the person's own words, so someone has to read it until times are set. */
export const unclear = p => !!p.availText && p.availStart == null && p.availEnd == null;

export function findClash(state, person, shift, now, ignoreId = null) {
  for (const a of state.assignments) {
    if (a.personId !== person.id || a.id === ignoreId || a.shiftId === shift.id) continue;
    const s = state.shifts.find(x => x.id === a.shiftId);
    if (s && covers(a, s, now) && overlaps(s, shift)) return state.posts.find(p => p.id === s.postId).name;
  }
  return (person.busy || []).find(b => overlaps(b, shift))?.label || null;
}

export const available = (p, shift) =>
  (p.availStart == null || p.availStart <= shift.start) && (p.availEnd == null || p.availEnd >= shift.end);

export function assignedHours(state, personId) {
  return state.assignments
    .filter(a => a.personId === personId && !a.noShow)
    .reduce((h, a) => {
      const s = state.shifts.find(x => x.id === a.shiftId);
      return h + (s ? (s.end - s.start) / HOUR : 0);
    }, 0);
}

/** People who could take this shift: available first, then those who asked for this post, then least loaded. */
export function candidates(state, shift, now, ignoreId = null) {
  return state.people
    .map(person => ({
      person,
      ...checkAssign(state, person, shift, now, ignoreId),
      prefers: person.preferredPostId === shift.postId,
      hours: assignedHours(state, person.id),
    }))
    .filter(c => !c.blocks.length)
    .sort((a, b) => a.warnings.length - b.warnings.length || b.prefers - a.prefers || a.hours - b.hours || a.person.name.localeCompare(b.person.name));
}

/** The shift a person standing at the desk is here for. */
export function relevantAssignment(state, personId, now) {
  const mine = state.assignments
    .filter(a => a.personId === personId && !a.noShow)
    .map(a => ({ a, shift: state.shifts.find(s => s.id === a.shiftId) }))
    .sort((x, y) => x.shift.start - y.shift.start);
  return mine.find(m => isPresent(m.a))
    || mine.find(m => !m.a.checkedInAt && now >= m.shift.start - EARLY && now < m.shift.end)
    || null;
}
