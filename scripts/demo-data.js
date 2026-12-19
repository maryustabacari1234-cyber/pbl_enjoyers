// The demo: invented people, one event under way and one ahead. 24 approved volunteers have accounts, three applicants wait for review.
import { readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { hashPass } from '../server.js';
import { HOUR, MIN } from '../shared/rules.js';

const tok = () => randomBytes(18).toString('base64url');

/** Fills an empty database with the demo. Call it inside a transaction. */
export function seed(db) {
  const base = Math.floor(Date.now() / HOUR) * HOUR;
  const now = Date.now(), t = h => base + h * HOUR;
  const ev = db.insert('INSERT INTO events (name, location, start, end, slug) VALUES (?,?,?,?,?)', 'Riverside Winter Fair', 'Riverside Park', t(-3), t(9), tok().slice(0, 12));
  db.log(ev, 'Demo data', 'event', 'created the event Riverside Winter Fair');
  const post = (n, l, notes = '') => db.insert('INSERT INTO posts (event_id, name, location, notes) VALUES (?,?,?,?)', ev, n, l, notes);
  const shift = (p, a, b, n) => db.insert('INSERT INTO shifts (post_id, start, end, needed) VALUES (?,?,?,?)', p, t(a), t(b), n);
  const reg = post('Registration', 'Main gate', 'Wristbands are in the blue crate.');
  const food = post('Food tent', 'North lawn', 'Gloves and aprons on the first table.');
  const aid = post('First aid', 'Next to the stage'), kids = post('Kids area', 'Playground'), park = post('Parking', 'South lot');
  const r1 = shift(reg, -1, 3, 3), r2 = shift(reg, 3, 7, 3), f1 = shift(food, -1, 3, 4), f2 = shift(food, 3, 7, 4);
  const a1 = shift(aid, -1, 4, 2), a2 = shift(aid, 4, 9, 2), k1 = shift(kids, 4, 8, 4), p1 = shift(park, -2, 2, 2), p2 = shift(park, 2, 6, 2);
  const names = ['Amara Osei', 'Ben Holt', 'Chiara Conti', 'Daniel Reyes', 'Elif Kaya', 'Farah Aziz', 'Goran Ilić', 'Hana Mori', 'Ivo Petrov', 'Julia Brandt', 'Kofi Mensah', 'Lena Vogel',
    'Mateo Cruz', 'Nina Lund', 'Omar Said', 'Priya Nair', 'Quinn Doyle', 'Rosa Marin', 'Sven Dahl', 'Tara Singh', 'Uma Rao', 'Viktor Hale', 'Wanda Krol', 'Yusuf Demir', 'Adam Novak', 'Xenia Popa', 'Zoe Marsh'];
  const P = names.map((n, i) => db.insert(`INSERT INTO people (event_id, name, email, phone, status, preferred_post_id, avail_start, avail_end, notes, token, created) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    ev, n, `${n.split(' ')[0].toLowerCase()}@example.test`, `555-01${String(i).padStart(2, '0')}`, i < 24 ? 'approved' : 'pending', [reg, food, aid, kids, park][i % 5],
    i % 7 === 6 ? t(3) : null, i % 8 === 7 ? t(4) : null, i === 2 ? 'Trained first aider' : '', tok(), now - i * HOUR));
  const put = (s, who, here = []) => who.forEach(i => db.run('INSERT INTO assignments (shift_id, person_id, checked_in_at, created) VALUES (?,?,?,?)', s, P[i], here.includes(i) ? now - 40 * MIN : null, now - 24 * HOUR));
  put(r1, [0, 5, 10], [0, 5, 10]); put(f1, [1, 11, 16], [1]); put(a1, [2, 7], [2, 7]); put(p1, [4, 9], [4]);
  put(r2, [15, 20]); put(f2, [6, 13, 18]); put(a2, [12, 17]); put(k1, [3]); put(p2, [14, 19]);
  const accounts = JSON.parse(readFileSync(new URL('./demo-accounts.json', import.meta.url), 'utf8'));
  for (const a of accounts.organizers) db.run('INSERT INTO users (name, email, pass) VALUES (?,?,?)', a.name, a.email, hashPass(a.password));
  for (const a of accounts.volunteers) db.run('UPDATE people SET pass = ? WHERE email = ?', hashPass(a.password), a.email);
  db.log(ev, 'Demo data', 'schedule', 'prepared 5 posts, 9 shifts and 27 invented volunteers');

  // A second event that is still ahead, so there are free shifts to choose for a while.
  const at = (d, h) => base + d * 24 * HOUR + h * HOUR;
  const run = db.insert('INSERT INTO events (name, location, start, end, slug) VALUES (?,?,?,?,?)', 'City Run', 'Old Town Square', at(14, 0), at(14, 10), tok().slice(0, 12));
  db.log(run, 'Demo data', 'event', 'created the event City Run');
  for (const [name, where, needed] of [['Start line', 'Old Town Square', 4], ['Water point', 'Bridge', 3], ['Finish line', 'City Park', 4]]) {
    const p = db.insert('INSERT INTO posts (event_id, name, location) VALUES (?,?,?)', run, name, where);
    for (const h of [0, 5]) db.run('INSERT INTO shifts (post_id, start, end, needed) VALUES (?,?,?,?)', p, at(14, h), at(14, h + 5), needed);
  }
  for (const p of db.all("SELECT * FROM people WHERE event_id = ? AND status = 'approved'", ev)) db.run('INSERT INTO people (event_id, name, email, phone, status, notes, token, created, pass) VALUES (?,?,?,?,?,?,?,?,?)', run, p.name, p.email, p.phone, p.status, p.notes, tok(), p.created, p.pass);
  extras(db);
}

// Invented past events, so badges, levels and the ranking have something to show. Only verified shifts are added, no extra events.
export function extras(db) {
  if (!db.get("SELECT 1 FROM contributions WHERE event_key LIKE 'demo-%'")) {
    const DAY = 24 * HOUR, places = ['Gate', 'Kitchen', 'Info desk', 'Parking', 'Stage'];
    const who = db.all("SELECT DISTINCT name, email FROM people WHERE status = 'approved' AND email LIKE '%@example.test' ORDER BY name LIMIT 14");
    if (who.length) [['Spring Run', 200], ['Book Fair', 150], ['Food Drive', 90], ['City Clean-up', 40]].forEach(([event, ago], e) => [0, 1].forEach(d => places.forEach((post, i) => [0, 1].forEach(j => {
      const start = Math.floor(Date.now() / DAY) * DAY - (ago - d) * DAY + 9 * HOUR, p = who[(i * 2 + j + e * (j + 1) + d) % Math.min(who.length, i % 2 ? 9 : 14)];
      db.run('INSERT OR IGNORE INTO contributions (key, email, name, event_key, event_name, event_end, shift_key, post, start, ms, on_time, team, at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
        `demo-${e}-${d}-${i}-${j}`, p.email, p.name, `demo-${e}`, event, start + (2 - d) * DAY, `demo-${e}-${d}-${i}`, post, start, 5 * HOUR, (i + j + d) % 3 ? 1 : 0, i % 2, start + 5 * HOUR);
    }))));
  }

  // Early shifts at the live event that are already finished and rated, so the "This event" leaderboard
  // on the volunteer Team page has places from the start. Added once, also to an existing demo database.
  const live = db.get("SELECT id, start FROM events WHERE name = 'Riverside Winter Fair'");
  if (live && live.start + 2 * HOUR <= Date.now() && !db.get(`SELECT 1 FROM assignments a JOIN shifts s ON s.id = a.shift_id JOIN posts p ON p.id = s.post_id
    WHERE p.event_id = ? AND a.checked_out_at IS NOT NULL`, live.id)) {
    // [post, hours, [volunteer, stars]]: points are hours times stars, so places come out spread over the podium.
    const early = [['Registration', 2, [['amara', 5], ['farah', 4], ['kofi', 3]]], ['Food tent', 1.5, [['ben', 4], ['lena', 3], ['quinn', 4], ['goran', 2]]],
      ['First aid', 1.8, [['chiara', 5], ['hana', 4]]], ['Parking', 1, [['elif', 4], ['julia', 5]]]];
    for (const [name, hours, crew] of early) {
      const postId = db.get('SELECT id FROM posts WHERE event_id = ? AND name = ?', live.id, name)?.id;
      if (!postId) continue;
      const end = live.start + hours * HOUR, s = db.insert('INSERT INTO shifts (post_id, start, end, needed) VALUES (?,?,?,?)', postId, live.start, end, crew.length);
      for (const [first, stars] of crew) {
        const personId = db.get("SELECT id FROM people WHERE event_id = ? AND email = ? AND status = 'approved'", live.id, `${first}@example.test`)?.id;
        if (!personId) continue;
        db.record(db.insert('INSERT INTO assignments (shift_id, person_id, checked_in_at, checked_out_at, rating, created) VALUES (?,?,?,?,?,?)',
          s, personId, live.start - 5 * MIN, end, stars, live.start - 24 * HOUR));
      }
    }
    db.log(live.id, 'Demo data', 'schedule', 'added finished early shifts with stars');
  }

  // Sample stars and Info page texts, only where nothing was written yet.
  db.run("UPDATE contributions SET rating = 3 + (length(name) + start / 3600000 + length(post)) % 3 WHERE event_key LIKE 'demo-%' AND rating IS NULL");
  db.run(`UPDATE events SET meet = ?, contact = ?, contact_phone = ?, bring = ?, info = ? WHERE name = 'Riverside Winter Fair' AND meet = '' AND contact = '' AND contact_phone = '' AND bring = '' AND info = ''`,
  'Registration desk at the main gate', 'Olga, volunteer lead', '555-0100', 'Water bottle, Warm clothes, Comfortable shoes', 'Volunteers park behind the south lot.\nThere is hot food for volunteers in the food tent.');
}
