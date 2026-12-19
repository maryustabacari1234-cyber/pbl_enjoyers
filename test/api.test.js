import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../db.js';
import { createApp } from '../server.js';
import { HOUR, MIN } from '../shared/rules.js';

let base, server, db, cookie = '', ev, post, shift, seq = 0;
const now = Date.now();
async function call(method, path, body, anon = false) {
  const r = await fetch(base + path, {
    method, headers: { 'content-type': 'application/json', ...(anon ? {} : { cookie }) },
    body: method === 'GET' ? undefined : JSON.stringify(body || {}),
  });
  const c = r.headers.get('set-cookie');
  if (c && !anon) cookie = c.split(';')[0];
  const d = await r.json();
  return Array.isArray(d) ? { code: r.status, list: d } : { ...d, code: r.status };
}
const state = () => call('GET', `/api/events/${ev}/state`);
const add = async (x = {}) => (await call('POST', `/api/events/${ev}/people`, { name: `Person ${++seq}`, email: `p${seq}@example.test`, ...x })).id;
const mkShift = async (start, end, needed) => {
  assert.equal((await call('POST', `/api/posts/${post}/shifts`, { start, end, needed })).code, 200);
  return Math.max(...(await state()).shifts.map(s => s.id));
};
const assign = (s, personId, x) => call('POST', `/api/shifts/${s}/assign`, { personId, ...x });

before(async () => {
  db = openDb(':memory:');
  server = createApp(db);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await call('GET', '/api/me')).needsSetup, true);
  assert.equal((await call('POST', '/api/setup', { name: 'Olga', email: 'o@example.test', password: 'test-only-pass' })).code, 200);
  ev = (await call('POST', '/api/events', { name: 'Fair', start: now - 5 * HOUR, end: now + 48 * HOUR })).id;
  post = (await call('POST', `/api/events/${ev}/posts`, { name: 'Gate' })).id;
  shift = await mkShift(now - 30 * MIN, now + 3 * HOUR, 2);
});
after(() => { server.closeAllConnections(); server.close(); db.close(); });

test('everything but the public pages needs a session; setup only works once', async () => {
  for (const p of ['/api/events', `/api/events/${ev}/state`, '/api/team', '/api/lookup/x', `/api/events/${ev}/stream`]) {
    assert.equal((await call('GET', p, null, true)).code, 401, p);
  }
  assert.equal((await call('POST', '/api/setup', { name: 'X', email: 'x@example.test', password: 'test-only-pass' }, true)).code, 403);
  assert.equal((await call('POST', '/api/login', { email: 'o@example.test', password: 'wrong' }, true)).code, 401);
  assert.equal((await call('POST', '/api/login', { email: 'o@example.test', password: 'test-only-pass' }, true)).code, 200);
});
test('non-JSON writes are refused', async () => {
  const r = await fetch(`${base}/api/events`, { method: 'POST', headers: { cookie, 'content-type': 'text/plain' }, body: '{}' });
  assert.equal(r.status, 415);
});
test('static files cannot escape the public folders', async () => {
  for (const p of ['/..%2fserver.js', '/shared/..%2fdb.js', '/%2e%2e%2fpackage.json', '/..%5cserver.js', '/shared/..%5cdb.js']) {
    const r = await fetch(base + p), t = await r.text();
    assert.ok(!t.includes('node:') && !t.includes('"dependencies"'), p);
  }
});
test('apply, approve, schedule, pass, cancel', async () => {
  const { slug } = (await state()).event;
  const a = await call('POST', `/api/public/apply/${slug}`, { name: 'Ana', email: 'ANA@example.test', preferredPostId: post }, true);
  assert.equal(a.code, 200);
  assert.equal((await call('POST', `/api/public/apply/${slug}`, { name: 'Ana', email: 'ana@example.test' }, true)).code, 409);
  const ana = (await state()).people.find(p => p.name === 'Ana');
  const s = await mkShift(now + 10 * HOUR, now + 12 * HOUR, 1);
  assert.equal((await assign(s, ana.id)).code, 409, 'pending people cannot be scheduled');
  await call('POST', `/api/events/${ev}/review`, { ids: [ana.id], status: 'approved' });
  assert.equal((await assign(s, ana.id)).code, 200);
  const pass = await call('GET', `/api/public/pass/${a.token}`, null, true);
  assert.equal(pass.shifts.length, 1);
  assert.equal(pass.email, undefined);
  assert.equal((await call('POST', `/api/public/pass/${a.token}/cancel`, { id: pass.shifts[0].id }, true)).code, 200);
  assert.ok(!(await state()).assignments.some(x => x.personId === ana.id));
  await call('PATCH', `/api/events/${ev}`, { applyOpen: false });
  assert.equal((await call('POST', `/api/public/apply/${slug}`, { name: 'B', email: 'b@example.test' }, true)).code, 403);
});
test('a pass cannot cancel somebody else', async () => {
  const p = await add(), q = await add(), s = await mkShift(now + 20 * HOUR, now + 21 * HOUR, 1);
  const { id } = await assign(s, p);
  const tok = (await state()).people.find(x => x.id === q).token;
  assert.equal((await call('POST', `/api/public/pass/${tok}/cancel`, { id }, true)).code, 404);
});
test('conflicts are refused and warnings need confirmation', async () => {
  const p = await add({ availStart: now, availEnd: now + 31 * HOUR });
  const a = await mkShift(now + 30 * HOUR, now + 32 * HOUR, 1), b = await mkShift(now + 31 * HOUR, now + 33 * HOUR, 1);
  const w = await assign(a, p);
  assert.equal(w.code, 409);
  assert.equal(w.confirm, true);
  assert.equal((await assign(a, p, { force: true })).code, 200);
  const c = await assign(b, p, { force: true });
  assert.equal(c.code, 409);
  assert.equal(c.confirm, undefined);
  assert.equal((await assign(a, await add())).code, 409, 'full');
  const later = await mkShift(now + 33 * HOUR, now + 34 * HOUR, 1), q = await add();
  assert.equal((await assign(b, q)).code, 200);
  assert.equal((await assign(later, q)).code, 200);
  assert.equal((await call('PATCH', `/api/shifts/${later}`, { start: now + 32 * HOUR, end: now + 34 * HOUR, needed: 1 })).code, 409);
});
test('moving frees the old spot', async () => {
  const p = await add(), a = await mkShift(now + 22 * HOUR, now + 24 * HOUR, 1), b = await mkShift(now + 23 * HOUR, now + 25 * HOUR, 1);
  const { id } = await assign(a, p);
  assert.equal((await assign(b, p, { moveId: id })).code, 200);
  const mine = (await state()).assignments.filter(x => x.personId === p);
  assert.deepEqual(mine.map(x => x.shiftId), [b]);
});
test('double bookings are caught across events', async () => {
  const p = await add(), s = await mkShift(now + 40 * HOUR, now + 41 * HOUR, 1);
  await assign(s, p);
  const mail = (await state()).people.find(x => x.id === p).email;
  const e2 = (await call('POST', '/api/events', { name: 'Other', start: now, end: now + 48 * HOUR })).id;
  const p2 = (await call('POST', `/api/events/${e2}/posts`, { name: 'Door' })).id;
  await call('POST', `/api/posts/${p2}/shifts`, { start: now + 40 * HOUR, end: now + 42 * HOUR, needed: 1 });
  const who = (await call('POST', `/api/events/${e2}/people`, { name: 'Same', email: mail })).id;
  const st = await call('GET', `/api/events/${e2}/state`);
  assert.equal((await assign(st.shifts[0].id, who)).code, 409);
});
test('attendance, live replacement and history', async () => {
  const p = await add({ name: 'Late Leo' }), q = await add(), r = await add({ name: 'Rita' });
  const a = (await assign(shift, p)).id, b = (await assign(shift, q)).id;
  const att = (id, action) => call('POST', `/api/assignments/${id}/attendance`, { action });
  assert.equal((await att(b, 'in')).code, 200);
  assert.equal((await att(b, 'in')).code, 409);
  assert.equal((await call('DELETE', `/api/assignments/${b}`)).code, 409);
  assert.equal((await assign(shift, r, { replaceId: a })).code, 200);
  assert.equal((await state()).assignments.find(x => x.id === a).noShow, true, 'the absence stays on record');
  assert.equal((await att(b, 'out')).code, 200);
  assert.equal((await att(b, 'undo')).code, 200);
  const h = (await call('GET', `/api/events/${ev}/activity?q=Rita&post=${post}`)).list;
  assert.match(h[0].text, /^replaced Late Leo with Rita at Gate/);
  assert.equal(h[0].actor, 'Olga');
});
test('fill uses free people and shifts can be split', async () => {
  const before = (await state()).shifts.length;
  const made = await call('POST', `/api/posts/${post}/shifts`, { start: now + 42 * HOUR, end: now + 47 * HOUR, needed: 2, splitHours: 2 });
  assert.equal(made.created, 3);
  await add(); await add();
  const st = await state();
  assert.equal(st.shifts.length, before + 3);
  const f = await call('POST', `/api/shifts/${st.shifts.at(-1).id}/fill`);
  assert.equal(f.added, 2);
  assert.equal(f.open, 0);
});
test('shifts stay inside the event', async () => {
  assert.equal((await call('POST', `/api/posts/${post}/shifts`, { start: now, end: now + 99 * HOUR, needed: 1 })).code, 400);
  assert.equal((await call('PATCH', `/api/events/${ev}`, { name: 'Fair', start: now, end: now + HOUR })).code, 409);
});
test('the audit trail cannot be rewritten', () => {
  assert.throws(() => db.run('DELETE FROM activity'), /append-only/);
  assert.throws(() => db.run("UPDATE activity SET text = 'x'"), /append-only/);
});
test('import previews, skips bad rows and keeps availability wording', async () => {
  const rows = [
    { line: 2, name: 'Old Entry', email: 'imp1@example.test' }, { line: 3, name: 'No Mail', email: '' },
    { line: 4, name: 'Știrbu Test', email: 'IMP1@example.test', post: 'gate', availability: 'sâmbătă 8-12' },
    { line: 5, name: 'Other Test', email: 'imp2@example.test', post: 'Nowhere' }];
  const go = dryRun => call('POST', `/api/events/${ev}/import`, { rows, status: 'approved', dryRun });
  const n = (await state()).people.length, dry = await go(true);
  assert.equal(dry.added, 2);
  assert.deepEqual(dry.skipped.map(s => s.line), [2, 3]);
  assert.deepEqual(dry.unknownPosts, ['Nowhere']);
  assert.equal((await state()).people.length, n, 'a preview saves nothing');
  assert.equal((await go(false)).added, 2);
  const p = (await state()).people.find(x => x.email === 'imp1@example.test');
  assert.equal(p.name, 'Știrbu Test');
  assert.equal(p.preferredPostId, post);
  const s = await mkShift(now + 26 * HOUR, now + 27 * HOUR, 1), r = await assign(s, p.id);
  assert.equal(r.confirm, true);
  assert.match(r.error, /sâmbătă 8-12/);
  const again = await go(false);
  assert.equal(again.code, 409, 'importing the same file twice adds nobody');
});
