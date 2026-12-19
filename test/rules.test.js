import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUR, MIN, shiftStatus, postStatus, buildAlerts, checkAssign, candidates, relevantAssignment } from '../shared/rules.js';

const T = 1_800_000_000_000;
const person = (id, x = {}) => ({ id, name: `P${id}`, status: 'approved', preferredPostId: null, availStart: null, availEnd: null, busy: [], ...x });
const asg = (id, shiftId, personId, x = {}) => ({ id, shiftId, personId, checkedInAt: null, checkedOutAt: null, noShow: false, ...x });
const make = (assignments = []) => ({
  event: { start: T - 10 * HOUR, end: T + 50 * HOUR }, posts: [{ id: 1, name: 'Gate' }, { id: 2, name: 'Bar' }],
  shifts: [{ id: 1, postId: 1, start: T, end: T + 4 * HOUR, needed: 4 }, { id: 2, postId: 2, start: T + 3 * HOUR, end: T + 6 * HOUR, needed: 1 }],
  people: [1, 2, 3, 4, 5].map(i => person(i)), assignments,
});
const four = (x = () => ({})) => [1, 2, 3, 4].map(i => asg(i, 1, i, x(i)));
const level = (a, now) => { const s = make(a); return shiftStatus(s.shifts[0], s.assignments, now).level; };

test('upcoming colour follows filled spots and closeness to the start', () => {
  const early = T - 5 * HOUR;
  assert.equal(level(four(), early), 'green');
  assert.equal(level(four().slice(0, 2), early), 'yellow');
  assert.equal(level(four().slice(0, 1), early), 'red');
  assert.equal(level(four().slice(0, 3), T - 2 * HOUR), 'red', 'any gap within two hours is critical');
});
test('live colour follows who is actually present after the grace period', () => {
  const here = n => four(i => (i <= n ? { checkedInAt: T } : {}));
  assert.equal(level(here(0), T + 9 * MIN), 'green');
  assert.equal(level(here(0), T + 10 * MIN), 'red');
  assert.equal(level(here(2), T + HOUR), 'yellow');
  assert.equal(level(here(4), T + HOUR), 'green');
  assert.equal(level(here(4), T + 4 * HOUR), 'none');
});
test('no-shows and early leavers open a spot', () => {
  const s = make(four(i => (i === 1 ? { noShow: true } : i === 2 ? { checkedInAt: T, checkedOutAt: T + HOUR } : { checkedInAt: T })));
  assert.equal(shiftStatus(s.shifts[0], s.assignments, T + 2 * HOUR).open, 2);
});
test('a post is as healthy as its worst shift', () => {
  const s = make([asg(1, 2, 1)]);
  assert.equal(postStatus(s.posts[0], s, T - 9 * HOUR).level, 'red');
  assert.equal(postStatus(s.posts[1], s, T - 9 * HOUR).level, 'green');
  assert.equal(postStatus({ id: 9 }, s, T).level, 'none');
});
test('alerts appear, rank by severity and clear themselves', () => {
  const s = make([...four(i => (i < 4 ? { checkedInAt: T } : {})), asg(9, 2, 5)]);
  assert.deepEqual(buildAlerts(s, T + 20 * MIN).map(a => a.type), ['late']);
  s.assignments[3].checkedInAt = T;
  assert.deepEqual(buildAlerts(s, T + 20 * MIN), []);
  s.people[0].status = 'pending'; s.assignments = [];
  const a = buildAlerts(s, T - HOUR);
  assert.equal(a[0].level, 'red');
  assert.equal(a.at(-1).type, 'pending');
});
test('someone called in mid-shift is expected, not late', () => {
  const s = make(four(i => (i < 4 ? { checkedInAt: T } : { created: T + HOUR })));
  const late = now => buildAlerts(s, now).filter(a => a.type === 'late');
  assert.equal(late(T + HOUR + 5 * MIN).length, 0);
  assert.equal(level(s.assignments, T + HOUR + 5 * MIN), 'yellow', 'the post still shows they are not here yet');
  assert.equal(late(T + HOUR + 15 * MIN)[0].minutes, 15);
});
test('forgotten check-outs are flagged after the shift', () => {
  const s = make([asg(1, 1, 1, { checkedInAt: T })]);
  assert.ok(buildAlerts(s, T + 4 * HOUR + 30 * MIN).some(a => a.type === 'forgotten'));
});
test('assignment conflicts', () => {
  const s = make([asg(1, 1, 1)]), now = T - HOUR, [gate, bar] = s.shifts;
  const blocks = (p, sh, ig) => checkAssign(s, p, sh, now, ig).blocks.length;
  assert.equal(blocks(s.people[0], bar), 1, 'overlap');
  assert.equal(blocks(s.people[0], bar, 1), 0, 'moving ignores the old slot');
  assert.equal(blocks(s.people[0], gate), 1, 'duplicate');
  assert.equal(blocks(person(8, { status: 'pending' }), gate), 1);
  assert.equal(blocks(person(8, { busy: [{ start: T, end: T + HOUR, label: 'x' }] }), gate), 1, 'other event');
  assert.equal(checkAssign(s, person(8, { availEnd: T + HOUR }), gate, now).warnings.length, 1);
  assert.equal(checkAssign(s, s.people[1], gate, T + 5 * HOUR).blocks.length, 1, 'ended');
  s.assignments.push(asg(2, 2, 2));
  assert.equal(blocks(s.people[2], bar), 1, 'full');
});
test('back-to-back shifts are not a conflict', () => {
  const s = make([asg(1, 1, 1)]);
  assert.equal(checkAssign(s, s.people[0], { ...s.shifts[1], start: T + 4 * HOUR }, T - HOUR).blocks.length, 0);
});
test('candidates rank by availability, preference, then workload', () => {
  const s = make([asg(1, 1, 1)]);
  s.people = [person(1), person(2), person(3, { preferredPostId: 2 }), person(4, { availEnd: T })];
  const late = { id: 2, postId: 2, start: T + 5 * HOUR, end: T + 6 * HOUR, needed: 2 };
  assert.deepEqual(candidates(s, late, T).map(c => c.person.id), [3, 2, 1, 4]);
});
test('the desk sees the right shift', () => {
  const s = make([asg(1, 1, 1)]);
  assert.equal(relevantAssignment(s, 1, T - 2 * HOUR), null);
  assert.equal(relevantAssignment(s, 1, T - 30 * MIN).a.id, 1);
});
