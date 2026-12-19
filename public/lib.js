// Small helpers shared by the organizer app and the public volunteer pages.
export const $ = (sel, el = document) => el.querySelector(sel);

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const out = v => (v instanceof Raw ? v.s : Array.isArray(v) ? v.map(out).join('') : v === null || v === undefined || v === false ? '' : esc(v));
/** Marks trusted markup from our own files. Never pass it user content. */
export const raw = s => new Raw(s);
/** Tagged template that escapes every value unless it is itself html`` output. */
export const html = (strings, ...vals) => new Raw(strings.reduce((r, s, i) => r + out(vals[i - 1]) + s));

export async function api(method, path, body) {
  let r;
  try {
    r = await fetch(`/api${path}`, { method, headers: body || method !== 'GET' ? { 'Content-Type': 'application/json' } : {}, body: method === 'GET' ? undefined : JSON.stringify(body || {}) });
  } catch { throw new Error('No connection. Nothing was saved. Try again when you are back online.'); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Something went wrong'), { status: r.status, confirm: d.confirm });
  return d;
}

// ---- brand ----
export const mark = () => raw('<svg class="mark" viewBox="0 0 40 40" width="32" height="32" aria-hidden="true"><rect x="2" y="2" width="36" height="36" rx="14" fill="currentColor"/><g fill="#fff"><circle cx="14" cy="17" r="2.6"/><circle cx="26" cy="17" r="2.6"/></g><path d="M12 24q8 8 16 0" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>');

// ---- faces: every person gets their own colour, shape and eyes, always the same ones ----
export const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
export const EYES = ['<circle cx="14" cy="18" r="2.2"/><circle cx="26" cy="18" r="2.2"/>', '<ellipse cx="14.5" cy="17.5" rx="1.9" ry="2.9"/><ellipse cx="25.5" cy="17.5" rx="1.9" ry="2.9"/>', '<circle cx="16" cy="18" r="2"/><circle cx="24" cy="18" r="2"/>'];
export const line = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>`;
export const MOUTH = { happy: '<path d="M13 23.5h14q-1 7-7 7t-7-7z"/>', ok: line('M14.5 25q5.5 4.5 11 0'), worried: line('M15 28q5-4.5 10 0'), away: line('M16 26.5h8') };
export const face = (seed, mood = 'ok') => { const h = hash(seed); return raw(`<svg class="mug c${h % 6} k${(h >>> 5) % 3}" viewBox="0 0 40 40" aria-hidden="true"><g fill="currentColor">${mood === 'away' ? line('M12 18h4.5') + line('M23.5 18h4.5') : EYES[(h >>> 9) % 3]}${MOUTH[mood]}</g></svg>`); };
// The sign-in art tells its own headline once: the team arrives, the one open spot is filled and the worried face cheers up.
// Afterwards the faces only blink now and then, follow the pointer with their eyes and look away while a password is typed.
// The markup is the finished picture, the animations only lead up to it, so with reduced motion it simply shows.
const crew = [['Ana', 'happy'], ['Bo', 'ok'], ['Cleo', 'happy'], ['Dan', 'ok'], ['Emi', 'happy'], ['Finn', 'worried'], ['Gia', 'happy'], ['Hugo', 'ok'], ['Iris', 'happy'], ['Jon', 'happy'], ['Kai', 'ok']];
const EYE_X = [[14, 26], [14.5, 25.5], [16, 24]];
const crewFace = (seed, mood, i) => {
  const h = hash(seed), v = (h >>> 9) % 3, shut = EYE_X[v].map(x => line(`M${x - 2.6} 18.2q2.6 2.4 5.2 0`)).join('');
  const mouth = mood === 'worried' ? `<g class="was">${MOUTH.worried}</g><g class="now">${MOUTH.happy}</g>` : MOUTH[mood];
  return `<svg class="mug c${h % 6} k${(h >>> 5) % 3}" viewBox="0 0 40 40" aria-hidden="true"><g fill="currentColor"><g class="look"><g class="eyes">${EYES[v]}</g></g><g class="shut">${shut}</g>${mouth}</g></svg>`;
};
// Each face bounces to one shared beat, but with its own height and lean, and a step later the further it is from the top left,
// so the crowd moves like one happy team rather than in lockstep. Its shadow stays on the ground.
const HEIGHT = [18, 25, 15, 22, 17, 27, 20, 14, 24, 16, 21, 26], LEAN = [-3, 2, -2, 4, 3, -4, 2, -3, -2, 3, -4, 2];
const cell = (i, inner, cls = '') => `<span class="cell ${cls}" style="--i:${i};--h:${HEIGHT[i]}px;--tw:${LEAN[i]}deg;--ph:${((i % 4) + Math.floor(i / 4)) * 85 + (i * 37) % 50}ms">${inner}</span>`;
export const gateArt = (title, text) => html`<aside class="gate-art"><p class="brand">${mark()}<span>Volunteer desk</span></p><div class="crowd" aria-hidden="true">${raw(crew.map(([n, m], i) => cell(i, `<span class="jump">${crewFace(n, m, i)}</span>`)).join(''))}${raw(cell(11, `<i class="ring"></i><span class="jump"><span class="land">${crewFace('Lea', 'happy', 11)}</span></span>`, 'spot'))}</div><div><h2>${title}</h2><p>${text}</p></div></aside>`;

// The faces are a small glockenspiel: each one rings its own note of a major pentatonic scale, so any order sounds right.
const NOTES = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760];
let audio = null;
function chime(i, vol = 1, after = 0) {
  if (!audio) {
    audio = new AudioContext();
    // A soft echo through a dull filter, so the notes ring out instead of stopping dead.
    const out = audio.createGain(), echo = audio.createDelay(), back = audio.createGain(), dull = audio.createBiquadFilter();
    out.gain.value = 0.16; echo.delayTime.value = 0.19; back.gain.value = 0.3; dull.frequency.value = 2400;
    out.connect(audio.destination); out.connect(echo); echo.connect(dull); dull.connect(back); back.connect(echo); dull.connect(audio.destination);
    audio.out = out;
  }
  if (audio.state === 'suspended') audio.resume();
  const t = audio.currentTime + after;
  // A bar of a glockenspiel: the note, then two quieter overtones that fade faster.
  for (const [k, v, len] of [[1, 1, 1.8], [2.76, 0.3, 0.55], [5.4, 0.1, 0.25]]) {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = NOTES[i % NOTES.length] * k;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(audio.out); o.start(t); o.stop(t + len + 0.05);
  }
}
const NOTE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V5l12-2v13M9 9l12-2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="6" cy="18" r="3.2"/><circle cx="18" cy="16" r="3.2"/></svg>';

/** The team cheers someone in. Resolves when the wave has passed. */
export function cheer(root) {
  const crowd = root.querySelector('.crowd');
  return crowd?.cheer && crowd.getClientRects().length ? crowd.cheer() : Promise.resolve();
}

/** Brings the sign-in faces to life once they are on the page. Stops by itself when the page changes. */
export function wireCrowd(root) {
  const crowd = root.querySelector('.crowd');
  if (!crowd || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const faces = [...crowd.querySelectorAll('.mug')], at = i => [i % 4, Math.floor(i / 4)];
  let target = null, frame = 0, timer = 0, played = false;
  const hop = (f, wait = 0) => setTimeout(() => { f.classList.remove('hop'); void f.getBoundingClientRect(); f.classList.add('hop'); }, wait);
  // A wave from one face outwards: the nearer, the sooner. The clicked face rings out, the others answer softly.
  const ripple = (from, sound) => {
    const [x, y] = at(from);
    faces.forEach((f, j) => {
      const [u, v] = at(j), d = Math.hypot(u - x, v - y);
      hop(f, d * 90);
      if (sound) chime(j, j === from ? 1 : 0.2, d * 0.09);
    });
  };
  const sing = f => {
    const n = document.createElement('div'), r = f.getBoundingClientRect(), c = crowd.getBoundingClientRect();
    n.innerHTML = NOTE; n.className = 'notes'; n.style.left = `${r.left - c.left + r.width * 0.62}px`; n.style.top = `${r.top - c.top}px`;
    crowd.append(n); setTimeout(() => n.remove(), 1300);
  };
  crowd.addEventListener('pointerdown', e => {
    const f = e.target.closest('.mug');
    if (!f) return;
    played = true; ripple(faces.indexOf(f), true); sing(f);
  });
  crowd.cheer = () => new Promise(done => {
    faces.forEach((f, j) => { const [u, v] = at(j); hop(f, (u + v) * 70); });
    if (played) [2, 4, 5, 7, 9, 10].forEach((n, k) => chime(n, 0.7, k * 0.07));
    setTimeout(done, 700);
  });
  const aim = () => {
    frame = 0;
    for (const f of faces) {
      const r = f.getBoundingClientRect(), dx = target ? target.x - (r.left + r.width / 2) : 0, dy = target ? target.y - (r.top + r.height / 2) : 0, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 260);
      f.style.setProperty('--lx', `${(dx / d * 2.4 * k).toFixed(2)}px`);
      f.style.setProperty('--ly', `${(dy / d * 1.8 * k).toFixed(2)}px`);
    }
  };
  const toward = p => { target = p; frame ||= requestAnimationFrame(aim); };
  const move = e => { if (!crowd.isConnected) return stop(); toward({ x: e.clientX, y: e.clientY }); };
  const away = () => toward(null);
  const focus = e => {
    if (!crowd.isConnected) return stop();
    const el = e.target, r = el.getBoundingClientRect();
    crowd.classList.toggle('shy', el.type === 'password');
    if (el.matches('input, button')) toward({ x: r.left + Math.min(32, r.width / 2), y: r.top + r.height / 2 });
  };
  const blur = () => crowd.classList.remove('shy');
  const blink = () => {
    if (!crowd.isConnected) return stop();
    if (!document.hidden && !crowd.classList.contains('shy')) {
      const f = faces[Math.floor(Math.random() * faces.length)];
      f.classList.remove('blink'); void f.getBoundingClientRect(); f.classList.add('blink');
    }
    timer = setTimeout(blink, 1600 + Math.random() * 2800);
  };
  function stop() {
    clearTimeout(timer); cancelAnimationFrame(frame);
    document.removeEventListener('pointermove', move); document.documentElement.removeEventListener('pointerleave', away);
    document.removeEventListener('focusin', focus); document.removeEventListener('focusout', blur);
  }
  document.addEventListener('pointermove', move, { passive: true });
  document.documentElement.addEventListener('pointerleave', away);
  document.addEventListener('focusin', focus); document.addEventListener('focusout', blur);
  faces.forEach(f => f.addEventListener('animationend', e => { if (['blink', 'hop'].includes(e.animationName)) f.classList.remove(e.animationName); }));
  // The bouncing itself is CSS and starts once the open spot is filled. On top of it, now and then one face leaps for joy.
  let leaps = 0;
  const leap = () => {
    if (!crowd.isConnected) return clearTimeout(leaps);
    const f = faces[Math.floor(Math.random() * faces.length)];
    if (!document.hidden && !f.classList.contains('hop')) hop(f);
    leaps = setTimeout(leap, 1300 + Math.random() * 1700);
  };
  leaps = setTimeout(leap, 3800);
  timer = setTimeout(blink, 4400);
}

// ---- time ----
const T = new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const D = new Intl.DateTimeFormat('en', { weekday: 'short', day: 'numeric', month: 'short' });
export const clock = t => T.format(t);
export const day = t => D.format(t);
export const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const dayWord = t => (sameDay(t, Date.now()) ? 'Today' : day(t));
export const span = (s, e) => `${clock(s)}–${clock(e)}${e - s <= 864e5 ? "" : ` (${day(e)})`}`;
export const when = (s, e) => `${dayWord(s)} ${span(s, e)}`;
export function duration(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h} h${m % 60 && h < 10 ? ` ${m % 60} min` : ''}` : `${Math.round(h / 24)} days`;
}
export const toInput = t => { if (t == null) return ''; const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export const fromInput = v => (v ? new Date(v).getTime() : null);
/** Replaces [[start|end]] markers from the history with local times. */
export const withTimes = text => text.replace(/\[\[(\d+)\|(\d+)\]\]/g, (_, a, b) => `${day(+a)} ${span(+a, +b)}`);

// ---- feedback ----
let toastTimer;
export function toast(msg, bad = false) {
  const t = $('#toast');
  t.textContent = msg;
  if (bad) {
    const b = document.createElement('button');
    b.textContent = 'Dismiss';
    b.onclick = () => { t.className = ''; };
    t.append(b);
  }
  // The popover layer keeps messages visible above an open dialog.
  if (t.matches(':popover-open')) t.hidePopover();
  t.showPopover();
  t.className = `show${bad ? ' bad' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, bad ? 12000 : 4000);
}

// ---- dialogs ----
export function openDialog(content, { onClose, guard, cls = '' } = {}) {
  const d = document.createElement('dialog');
  d.className = cls;
  d.innerHTML = content;
  document.body.append(d);
  d.addEventListener('close', () => { d.remove(); onClose?.(); });
  // Closes, but asks first when there is unsaved work.
  d.leave = async () => { if (!guard?.() || await ask('Discard your changes?', 'What you entered has not been saved.', 'Discard', true)) d.close(); };
  d.addEventListener('cancel', e => { if (e.target === d && guard?.()) { e.preventDefault(); d.leave(); } });
  // Only a press that starts on the backdrop closes it, so selecting text never does.
  d.addEventListener('mousedown', e => { if (e.target === d) d.leave(); });
  d.showModal();
  return d;
}
export const ask = (title, text, yes, danger = false) => new Promise(done => {
  let ok = false;
  const d = openDialog(html`<h2>${title}</h2><p>${text}</p><div class="row end">
    <button data-no autofocus>Cancel</button><button class="${danger ? 'danger' : 'primary'}" data-yes>${yes}</button></div>`, { onClose: () => done(ok), cls: 'small' });
  d.addEventListener('click', e => {
    if (e.target.matches('[data-yes]')) ok = true;
    if (e.target.matches('button')) d.close();
  });
});
/** Wires a form: disables it while saving and shows errors next to the submit button. */
export function onSubmit(form, fn) {
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const b = $('[type=submit]', form), err = $('.error', form);
    err.textContent = '';
    b.disabled = true;
    b.classList.add('busy');
    try { await fn(Object.fromEntries(new FormData(form))); } catch (x) { err.textContent = x.message; } finally { b.disabled = false; b.classList.remove('busy'); }
  });
}

/** `fresh` is a password being chosen rather than entered. */
export const passwordField = (fresh, label = 'Password', name = 'password') => html`<div class="field"><label for="f-${name}">${label}${fresh ? html` <span class="opt">at least 8 characters</span>` : ''}</label><div class="pw"><input id="f-${name}" name="${name}" type="password" required ${fresh ? html`minlength="8" maxlength="200" autocomplete="new-password"` : html`autocomplete="current-password"`}><button type="button" data-show aria-pressed="false">Show</button></div></div>`;
export const wirePassword = el => el.querySelectorAll('[data-show]').forEach(b => { b.onclick = () => {
  const i = b.previousElementSibling, show = i.type === 'password';
  i.type = show ? 'text' : 'password'; b.textContent = show ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', show);
}; });

// ---- addresses for QR codes and shared links ----
// On localhost a link would only work on this computer, so the server tells us the address phones can reach.
let base = '';
export const setBase = b => { if (b) base = b; };
export const address = path => (base || location.origin) + path;

// ---- QR ----
let qrLoad;
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('Could not load the QR tools')); document.head.append(s); });
const qrDone = new Map(); // drawn once, so a redraw of the page does not make a code flicker
export async function drawQr(el, text) {
  if (qrDone.has(text)) { el.innerHTML = qrDone.get(text); return; }
  await (qrLoad ||= script('/vendor/qrcode.js'));
  const q = window.qrcode(0, 'M');
  q.addData(text);
  q.make();
  qrDone.set(text, q.createSvgTag({ cellSize: 4, margin: 16, scalable: true }));
  el.innerHTML = qrDone.get(text);
}
let jsqrLoad;
export const loadScanner = () => (jsqrLoad ||= script('/vendor/jsqr.js'));
export async function copy(text, label) {
  try { await navigator.clipboard.writeText(text); toast(`${label} copied`); } catch {
    openDialog(html`<h2>${label}</h2><p>Copy this link:</p><input readonly value="${text}" autofocus><form method="dialog" class="row end"><button>Close</button></form>`, { cls: 'small' });
  }
}
