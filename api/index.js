// The app as a Vercel function. Pages and scripts are served as plain files (see vercel.json), only /api comes here.
import { createClient } from '@libsql/client/web';
import { openShared } from '../cloud.js';
import { createApp } from '../server.js';
import { seed } from '../scripts/demo-data.js';

let app = null;
async function open(url, authToken) {
  const db = await openShared(createClient({ url, authToken }));
  // A new database starts with the demo. Set DEMO=0 to start empty and create the first organizer yourself.
  const empty = () => !db.get('SELECT 1 FROM users LIMIT 1') && !db.get('SELECT 1 FROM events LIMIT 1');
  if (process.env.DEMO !== '0' && empty()) await db.write(() => { if (empty()) seed(db); });
  return createApp(db, { trustProxy: true });
}

export default async function handler(req, res) {
  const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: key } = process.env;
  try {
    if (!url) throw Object.assign(new Error('No database is connected yet. In Vercel open this project, choose Storage, add Turso, then deploy again.'), { show: true });
    app ||= open(url, key);
    (await app).emit('request', req, res);
  } catch (e) {
    app = null; // try again with the next request
    if (!e.show) console.error(e);
    res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ error: e.show ? e.message : 'The database cannot be reached. Please try again in a moment.' }));
  }
}
