import test from 'node:test';
import assert from 'node:assert/strict';
import { progress, ranking, verified, levelOf, LEVELS } from '../shared/rewards.js';

const H = 3_600_000, D = 24 * H, t0 = new Date(2026, 0, 5, 9).getTime();
const row = (d, x = {}) => ({ eventKey: 'a', eventName: 'A', eventEnd: t0 + 100 * D, post: 'Gate', start: t0 + d * D, ms: 4 * H, onTime: 1, team: 0, at: t0 + d * D + 4 * H, ...x });
const got = p => p.badges.filter(b => b.at).map(b => b.key);

test('only shifts that were really worked count', () => {
  const s = { start: 0, end: 4 * H }, a = { created: 0, noShow: false, checkedInAt: 1, checkedOutAt: 4 * H };
  assert.ok(verified(a, s));
  assert.equal(verified({ ...a, checkedOutAt: null }, s), null);
  assert.equal(verified({ ...a, noShow: true }, s), null);
  assert.equal(verified({ ...a, checkedOutAt: H }, s), null);                       // left early
  assert.equal(verified({ ...a, checkedInAt: -H, checkedOutAt: 9 * H }, s), 4 * H); // early arrival and a late check-out add nothing
  assert.ok(verified({ ...a, created: 2 * H, checkedInAt: 2 * H }, s));             // called in halfway
});
test('XP: shifts, one team bonus per event, events once they end, one first-event bonus', () => {
  const rows = [row(0, { team: 1 }), row(1, { team: 1 })];
  assert.equal(progress(rows, t0 + 5 * D).xp, 50 + 50 + 30);
  assert.equal(progress(rows, t0 + 101 * D).xp, 130 + 100 + 50);
  assert.equal(progress([...rows, row(2, { eventKey: 'b' })], t0 + 101 * D).xp, 280 + 50 + 100);
});
test('a third shift on one day counts as hours, not XP', () => {
  const p = progress([0, 1, 2].map(i => row(0, { start: t0 + i * H, ms: H, at: t0 + i * H + H })), t0 + D);
  assert.equal(p.xp, 100);
  assert.equal(p.hours, 3);
});
test('badges unlock at the right moment and keep that date', () => {
  const rows = Array.from({ length: 10 }, (_, i) => row(i, { post: 'Post ' + (i % 5), onTime: i % 2, ms: 5 * H }));
  const p = progress(rows, t0 + 20 * D), at = k => p.badges.find(b => b.key === k).at;
  assert.deepEqual(got(p).sort(), ['early', 'hero', 'reliable', 'rounder']);
  assert.equal(at('rounder'), rows[4].at);
  assert.equal(at('early'), rows[9].at);
  assert.equal(progress(rows.slice(0, 9), t0 + 20 * D).badges.find(b => b.key === 'reliable').have, 9);
});
test('levels', () => {
  assert.equal(levelOf(0).name, 'Newcomer');
  assert.equal(levelOf(149).toNext, 1);
  for (const l of LEVELS) assert.equal(levelOf(l.xp).name, l.name);
  assert.equal(levelOf(99999).next, null);
});
test('points are hours times stars; unrated shifts count as average', () => {
  const p = progress([row(0, { rating: 5 }), row(1, { rating: 4 }), row(2)], t0 + 5 * D);
  assert.equal(p.points, 4 * 5 + 4 * 4 + 4 * 3);
  assert.equal(p.rating, 4.5);
  assert.equal(progress([row(0)], t0 + D).rating, null);
});
test('equal points share a place and an event ranking only counts that event', () => {
  const P = (name, ...rows) => ({ name, rows });
  const people = [P('A', row(0)), P('B', row(0)), P('C', row(0), row(1), row(2, { eventKey: 'b' })), P('D')];
  const r = ranking(people, t0 + 5 * D, 'a');
  assert.deepEqual(r.map(x => [x.name, x.place, x.points]), [['C', 1, 24], ['A', 2, 12], ['B', 2, 12]]);
  assert.equal(ranking(people, t0 + 5 * D)[0].points, 36);
});
