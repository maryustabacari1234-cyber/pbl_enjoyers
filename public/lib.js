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
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
const EYES = ['<circle cx="14" cy="18" r="2.2"/><circle cx="26" cy="18" r="2.2"/>', '<ellipse cx="14.5" cy="17.5" rx="1.9" ry="2.9"/><ellipse cx="25.5" cy="17.5" rx="1.9" ry="2.9"/>', '<circle cx="16" cy="18" r="2"/><circle cx="24" cy="18" r="2"/>'];
const line = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>`;
const MOUTH = { happy: '<path d="M13 23.5h14q-1 7-7 7t-7-7z"/>', ok: line('M14.5 25q5.5 4.5 11 0'), worried: line('M15 28q5-4.5 10 0'), away: line('M16 26.5h8') };
export const face = (seed, mood = 'ok') => { const h = hash(seed); return raw(`<svg class="mug c${h % 6} k${(h >>> 5) % 3}" viewBox="0 0 40 40" aria-hidden="true"><g fill="currentColor">${mood === 'away' ? line('M12 18h4.5') + line('M23.5 18h4.5') : EYES[(h >>> 9) % 3]}${MOUTH[mood]}</g></svg>`); };
const crew = [['Ana', 'happy'], ['Bo', 'ok'], ['Cleo', 'happy'], ['Dan', 'ok'], ['Emi', 'happy'], ['Finn', 'worried'], ['Gia', 'happy'], ['Hugo', 'ok'], ['Iris', 'happy'], ['Jon', 'happy'], ['Kai', 'ok']];
export const gateArt = (title, text) => html`<aside class="gate-art"><p class="brand">${mark()}<span>Volunteer desk</span></p><div class="crowd" aria-hidden="true">${crew.map(([n, m]) => face(n, m))}<i class="open"></i></div><div><h2>${title}</h2><p>${text}</p></div></aside>`;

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
export async function drawQr(el, text) {
  await (qrLoad ||= script('/vendor/qrcode.js'));
  const q = window.qrcode(0, 'M');
  q.addData(text);
  q.make();
  el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
}
let jsqrLoad;
export const loadScanner = () => (jsqrLoad ||= script('/vendor/jsqr.js'));
export async function copy(text, label) {
  try { await navigator.clipboard.writeText(text); toast(`${label} copied`); } catch {
    openDialog(html`<h2>${label}</h2><p>Copy this link:</p><input readonly value="${text}" autofocus><form method="dialog" class="row end"><button>Close</button></form>`, { cls: 'small' });
  }
}
