// Collects everything the browser loads in dist/, for hosts that serve files themselves.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VENDOR } from '../server.js';

const root = fileURLToPath(new URL('..', import.meta.url)), dist = join(root, 'dist');
rmSync(dist, { recursive: true, force: true });
cpSync(join(root, 'public'), dist, { recursive: true });
cpSync(join(root, 'shared'), join(dist, 'shared'), { recursive: true });
for (const [to, from] of Object.entries(VENDOR)) { mkdirSync(dirname(join(dist, to)), { recursive: true }); cpSync(join(root, from), join(dist, to)); }
