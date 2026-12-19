// Runs the app on a throwaway database with an event that is live right now.
// All people are invented. Sign in with the accounts in DEMO-ACCOUNTS.md.
import { existsSync } from 'node:fs';
import { openDb } from '../db.js';
import { createApp, reachable } from '../server.js';
import { seed, extras } from './demo-data.js';

const file = process.env.DB || new URL('../data/demo.db', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const fresh = !existsSync(file);
const db = openDb(file);

db.tx(() => (fresh ? seed(db) : extras(db)));

const port = Number(process.env.PORT) || 3000, host = process.argv.includes('--phone') ? '0.0.0.0' : process.env.HOST || '127.0.0.1', publicUrl = reachable(host, port);
createApp(db, { publicUrl }).listen(port, host, () => console.log(`Demo running at http://localhost:${port}${publicUrl ? `\nOn phones in the same network: ${publicUrl}` : ''}`));
