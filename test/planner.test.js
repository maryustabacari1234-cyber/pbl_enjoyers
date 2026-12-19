import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUR } from '../shared/rules.js';
import { plan, options, fit, gaps, signature, pairKey } from '../shared/planner.js';

const now = Date.UTC(2026, 5, 6, 12);
const at = h => now + h * HOUR;
/** A small event: two posts, people with defaults that make everyone eligible. */
function event({ shifts, people, assignments = [], rejections = [] }) {
  return {
    event: { id: 1, start: at(-10), end: at(40) },
    posts: [{ id: 1, name: 'Gate' }, { id: 2, name: 'Bar' }],
    shifts: shifts.map((s, i) => ({ id: i + 1, needed: 1, ...s })),
    people: people.map((p, i) => ({ id: i + 1, status: 'approved', availStart: null, availEnd: null, busy: [], ...p })),
    assignments: assignments.map((a, i) => ({ id: 100 + i, noShow: false, created: at(-24), ...a })),
    fillRejections: rejections,
  };
}

test('a gap goes to the volunteer who asked for that post, and the reasons say so', () => {
  const st = event({ shifts: [{ postId: 1, start: at(1), end: at(3) }], people: [{ name: 'Ann' }, { name: 'Ben', preferredPostId: 1 }] });
  const [row] = plan(st, now);
  assert.equal(row.urgent, true);
  assert.equal(row.option.steps[0].personId, 2);
  assert.ok(row.option.why.includes('Asked for Gate'));
});

test('hard constraints: clashes, availability and people who said no are never proposed', () => {
  const st = event({
    shifts: [{ postId: 1, start: at(5), end: at(8) }, { postId: 2, start: at(4), end: at(6), needed: 1 }],
    people: [{ name: 'Busy' }, { name: 'Gone', availEnd: at(6) }, { name: 'Said no' }, { name: 'Free' }],
    assignments: [{ shiftId: 2, personId: 1 }],
    rejections: [pairKey(3, 1)],
  });
  assert.deepEqual(options(st, st.shifts[0], now).map(o => o.steps[0].personId), [4]);
});

test('fairness and rest: fewer hours first, and no one is pushed past a long stretch', () => {
  const st = event({
    shifts: [{ postId: 1, start: at(2), end: at(8) }, { postId: 1, start: at(8), end: at(12) }],
    people: [{ name: 'Worked' }, { name: 'Fresh' }],
    assignments: [{ shiftId: 1, personId: 1 }],
  });
  const worked = fit(st, st.people[0], st.shifts[1], now), fresh = fit(st, st.people[1], st.shifts[1], now);
  assert.ok(fresh.score > worked.score);
  assert.ok(worked.cons.some(w => w.includes('in a row')));
});

test('the solver fills several gaps together and never promises one person twice', () => {
  // Two overlapping gaps. Ann fits both, Ben only the first: the best plan gives the second to Ann, the first to Ben.
  const st = event({
    shifts: [{ postId: 1, start: at(1), end: at(3) }, { postId: 2, start: at(2), end: at(4) }],
    people: [{ name: 'Ann', preferredPostId: 1 }, { name: 'Ben', availEnd: at(3) }],
  });
  const rows = plan(st, now);
  assert.deepEqual(rows.map(r => r.option?.steps[0].personId), [2, 1]);
  // Greedy would have given Ann the first gap (she asked for it) and left the second empty.
});

test('rejecting the best change offers the next one', () => {
  const st = event({ shifts: [{ postId: 1, start: at(1), end: at(3) }], people: [{ name: 'Ann', preferredPostId: 1 }, { name: 'Ben' }] });
  const first = plan(st, now)[0].option;
  const next = plan({ ...st, fillRejections: [first.sig] }, now)[0].option;
  assert.equal(first.steps[0].personId, 1);
  assert.equal(next.steps[0].personId, 2);
});

test('with nobody free, a swap fills an urgent gap: someone moves over and a free volunteer takes their later shift', () => {
  // Dan's later shift overlaps the gap, so he cannot do both. Cat only comes in the evening, too late for the gap itself.
  const st = event({
    shifts: [{ postId: 1, start: at(1), end: at(6) }, { postId: 2, start: at(4), end: at(8) }],
    people: [{ name: 'Dan' }, { name: 'Cat', availStart: at(3.5) }],
    assignments: [{ shiftId: 2, personId: 1 }],
  });
  const [row] = plan(st, now, { urgentOnly: true });
  assert.equal(row.option.kind, 'swap');
  assert.deepEqual(row.option.steps.map(s => [s.kind, s.personId, s.shiftId]), [['move', 1, 1], ['add', 2, 2]]);
  assert.equal(row.option.sig, signature(row.option.steps));
});

test('if nobody can take the later shift either, the gap moves there only when that leaves hours to fill it', () => {
  const later = event({ shifts: [{ postId: 1, start: at(1), end: at(6) }, { postId: 2, start: at(4), end: at(8) }], people: [{ name: 'Dan' }], assignments: [{ shiftId: 2, personId: 1 }] });
  const row = plan(later, now).find(r => r.shift.id === 1);
  assert.equal(row.option.kind, 'shift-gap');
  assert.ok(row.option.cons.some(w => w.startsWith('Leaves Bar open')));
  const soon = event({ shifts: [{ postId: 1, start: at(1), end: at(4) }, { postId: 2, start: at(2.5), end: at(5) }], people: [{ name: 'Dan' }], assignments: [{ shiftId: 2, personId: 1 }] });
  assert.equal(plan(soon, now).find(r => r.shift.id === 1).option, null);
});

test('nothing to do when every spot is filled, and gaps lists urgent ones first', () => {
  const st = event({ shifts: [{ postId: 1, start: at(20), end: at(22) }, { postId: 1, start: at(1), end: at(2) }], people: [] });
  assert.deepEqual(gaps(st, now).map(g => [g.shift.id, g.urgent]), [[2, true], [1, false]]);
  const full = event({ shifts: [{ postId: 1, start: at(1), end: at(2) }], people: [{ name: 'Ann' }], assignments: [{ shiftId: 1, personId: 1 }] });
  assert.deepEqual(plan(full, now), []);
});

test('the search stays fast on a large event', () => {
  const shifts = Array.from({ length: 40 }, (_, i) => ({ postId: 1 + (i % 2), start: at(1 + (i % 10)), end: at(3 + (i % 10)), needed: 2 }));
  const people = Array.from({ length: 120 }, (_, i) => ({ name: `P${i}`, preferredPostId: 1 + (i % 2) }));
  const t = performance.now(), rows = plan(event({ shifts, people }), now);
  assert.equal(rows.length, 80);
  assert.ok(rows.every(r => r.option));
  assert.ok(performance.now() - t < 3000, `took ${Math.round(performance.now() - t)} ms`);
});

test('someone more than half an hour late can be replaced, by anyone but themselves', () => {
  const st = event({
    shifts: [{ postId: 1, start: at(-1), end: at(3), needed: 1 }],
    people: [{ name: 'Late' }, { name: 'Free' }],
    assignments: [{ shiftId: 1, personId: 1, created: at(-30) }],
  });
  const [row] = plan(st, now);
  assert.equal(row.late.personId, 1);
  assert.deepEqual(row.option.steps, [{ kind: 'replace', personId: 2, shiftId: 1, replaceId: 100 }]);
  assert.ok(row.option.why[0].startsWith('Late is 60 min late'));
  // Only ten minutes late: still expected, nothing to do.
  assert.deepEqual(plan({ ...st, shifts: [{ ...st.shifts[0], start: now - 12 * 60_000 }] }, now), []);
});
