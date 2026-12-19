import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@libsql/client';
import { openShared } from '../cloud.js';
import { createApp } from '../server.js';
import { seed } from '../scripts/demo-data.js';

const dir = mkdtempSync(join(tmpdir(), 'desk-')), url = n => pathToFileURL(join(dir, n)).href;
after(() => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows may still hold the file */ } });

const TABLES = ['users', 'sessions', 'events', 'posts', 'shifts', 'people', 'assignments', 'activity', 'contributions', 'profiles'];
async function matches(db, client) {
  await db.sync();
  for (const t of TABLES) assert.deepEqual(JSON.parse(JSON.stringify((await client.execute(`SELECT * FROM ${t} ORDER BY 1`)).rows.map(r => ({ ...r })))), JSON.parse(JSON.stringify(db.all(`SELECT * FROM ${t} ORDER BY 1`).map(r => ({ ...r })))), t);
}

test('two running copies share one database: last spot, limits, deletions and restarts', async () => {
  const c = createClient({ url: url('two.db') }), a = await openShared(createClient({ url: url('two.db') })), b = await openShared(createClient({ url: url('two.db') }));
  await a.write(() => seed(a));
  const servers = [a, b].map(db => createApp(db)), bases = [];
  for (const s of servers) { await new Promise(r => s.listen(0, '127.0.0.1', r)); bases.push(`http://127.0.0.1:${s.address().port}`); }
  const post = (i, path, body) => fetch(bases[i] + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  await b.sync();
  assert.equal(b.all('SELECT * FROM people').length, 51);

  // ten people, one free spot, two copies at once
  const run = b.get("SELECT id FROM events WHERE name = 'City Run'").id, spot = b.get('SELECT s.id FROM shifts s JOIN posts p ON p.id = s.post_id WHERE p.event_id = ?', run).id;
  await b.write(() => b.run('UPDATE shifts SET needed = 1 WHERE id = ?', spot));
  const ten = b.all('SELECT token FROM people WHERE event_id = ? LIMIT 10', run);
  const codes = await Promise.all(ten.map((p, i) => post(i % 2, `/api/public/pass/${p.token}/take`, { shiftId: spot }).then(r => r.status)));
  assert.deepEqual(codes.sort(), [200, ...Array(9).fill(409)]);
  await matches(a, c); await matches(b, c);

  // wrong passwords are counted for both copies together
  const tries = [];
  for (let i = 0; i < 12; i++) tries.push((await post(i % 2, '/api/login', { email: 'ivo@example.test', password: 'wrong' })).status);
  assert.deepEqual(tries, [...Array(10).fill(401), 429, 429]);

  // deleting an event removes what belongs to it online too, and a new copy loads the same data
  await a.write(() => a.run('DELETE FROM events WHERE id = ?', run));
  await matches(a, c); await matches(b, c);
  const late = await openShared(createClient({ url: url('two.db') }));
  await matches(late, c);
  assert.equal(late.all('SELECT * FROM people').length, 27);

  // a copy that slept through many changes catches up
  for (let i = 0; i < 305; i++) await a.write(() => a.log(1, 'Test', 'event', `n${i}`));
  await matches(late, c);
  for (const s of servers) { s.closeAllConnections(); s.close(); }
  for (const x of [a, b, late]) x.close();
  c.close();
});
