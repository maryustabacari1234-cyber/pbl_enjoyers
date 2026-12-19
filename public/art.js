// The illustrations: things a volunteer meets on the day, drawn in the language of the faces (flat soft shapes,
// two eyes, a small mouth). Pure decoration: the words are always next to them, so every one is hidden from screen readers.
import { html, raw, hash, EYES, MOUTH, face } from './lib.js';

// ---- things with a face ----
const dot = (x, y, r = 2.3) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const curve = d => `<path d="${d}" fill="none" stroke="var(--ci)" stroke-width="2.4" stroke-linecap="round"/>`;
/** Eyes and mouth around (x, y). `mood`: happy, calm (eyes closed), oops. */
const look = (x, y, mood = 'happy', gap = 7) => `<g class="eyes" fill="var(--ci)">${mood === 'calm' ? curve(`M${x - gap - 2.5} ${y}q2.5 2.4 5 0`) + curve(`M${x + gap - 2.5} ${y}q2.5 2.4 5 0`) : dot(x - gap, y) + dot(x + gap, y)}</g>${curve(mood === 'oops' ? `M${x - 3.5} ${y + 8}q3.5-3.4 7 0` : `M${x - 4} ${y + 5.5}q4 3.8 8 0`)}`;
const L = 'fill="var(--c)"', S = 'fill="var(--cs)"', W = 'fill="#fff"';
const THINGS = {
  // colour class, drawing on a 64 by 64 field
  scanner: [0, `<rect x="15" y="5" width="34" height="54" rx="9" ${S}/><rect x="19" y="11" width="26" height="40" rx="5" ${L}/>${look(32, 25)}<path d="M19 40h26" stroke="var(--cs)" stroke-width="2.6"/><path d="M4 18v-6a6 6 0 0 1 6-6M54 6a6 6 0 0 1 6 6v6M60 46v6a6 6 0 0 1-6 6M10 58a6 6 0 0 1-6-6v-6" fill="none" stroke="var(--cs)" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="55" r="1.8" ${W}/>`],
  calendar: [1, `<rect x="8" y="12" width="48" height="46" rx="10" ${L}/><path d="M8 24v-2a10 10 0 0 1 10-10h28a10 10 0 0 1 10 10v2z" ${S}/><path d="M21 7v9M43 7v9" stroke="var(--ci)" stroke-width="4" stroke-linecap="round"/>${look(32, 37)}`],
  flag: [2, `<path d="M14 6v52" stroke="var(--ci)" stroke-width="4" stroke-linecap="round"/><path d="M16 9q10-5 20 0t20 0v26q-10 5-20 0t-20 0z" ${L}/><path d="M16 9q10-5 20 0t20 0v6q-10 5-20 0t-20 0z" ${S}/>${look(36, 23)}<ellipse cx="14" cy="59" rx="9" ry="2.6" ${S} opacity=".35"/>`],
  bag: [4, `<path d="M22 16v-4a10 9 0 0 1 20 0v4" fill="none" stroke="var(--ci)" stroke-width="4"/><rect x="11" y="14" width="42" height="45" rx="15" ${L}/><path d="M11 38h42v9a12 12 0 0 1-12 12H23a12 12 0 0 1-12-12z" ${S}/><rect x="27" y="35" width="10" height="8" rx="3" ${W}/>${look(32, 25)}`],
  talk: [3, `<path d="M18 8h28a13 13 0 0 1 13 13v12a13 13 0 0 1-13 13H32L19 57V46h-1A13 13 0 0 1 5 33V21A13 13 0 0 1 18 8z" ${L}/>${look(32, 24)}<circle cx="53" cy="11" r="7" ${S}/><path d="M53 8v3.4" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="53" cy="14.4" r="1.3" ${W}/>`],
  bulb: [5, `<path d="M32 2v4M9 11l3 3M55 11l-3 3M3 31h4M57 31h4" stroke="var(--cs)" stroke-width="3" stroke-linecap="round"/><path d="M32 10a19 19 0 0 1 11 34c-2 1.600-2.500 3-2.500 5h-17c0-2-.5-3.400-2.500-5A19 19 0 0 1 32 10z" ${L}/><path d="M24 49h16v5a5 5 0 0 1-5 5h-6a5 5 0 0 1-5-5z" ${S}/>${look(32, 27)}`],
  pin: [2, `<ellipse cx="32" cy="58" rx="13" ry="3" ${S} opacity=".3"/><path d="M32 4a21 21 0 0 1 21 21c0 13-14 23-21 32C25 48 11 38 11 25A21 21 0 0 1 32 4z" ${L}/><path d="M32 4a21 21 0 0 1 21 21c0 1.500-.2 3-.5 4.500Q45 13 32 13T11.500 29.500A21 21 0 0 1 32 4z" ${S}/>${look(32, 27)}`],
  cup: [5, `<path d="M22 14q-4-4 0-8M33 14q-4-4 0-8" fill="none" stroke="var(--cs)" stroke-width="3" stroke-linecap="round" class="steam"/><path d="M45 27h5a8 8 0 0 1 0 17h-5" fill="none" stroke="var(--cs)" stroke-width="4"/><path d="M9 20h37v24a13 13 0 0 1-13 13H22A13 13 0 0 1 9 44z" ${L}/><path d="M9 20h37v6H9z" ${S}/>${look(27.5, 37, 'calm')}`],
  letter: [0, `<rect x="5" y="13" width="54" height="40" rx="10" ${L}/><path d="M7.500 18 28 32a7 7 0 0 0 8 0l20.500-14A10 10 0 0 0 49 13H15a10 10 0 0 0-7.500 5z" ${S}/>${look(32, 40)}`],
  star: [4, `<path d="M32 5l8 16.500 18 2.600-13 12.700 3 18L32 46.300 16 54.800l3-18L6 24.100l18-2.600z" ${L} stroke="var(--c)" stroke-width="6" stroke-linejoin="round"/>${look(32, 29)}<circle cx="53" cy="10" r="3" ${S}/><circle cx="9" cy="50" r="2.400" ${S}/>`],
  cone: [2, `<path d="M8 53h48" stroke="var(--cs)" stroke-width="7" stroke-linecap="round"/><path d="M26.500 9a5.500 5.500 0 0 1 11 0L48 50H16z" ${L}/><path d="M24.400 17h15.200l2 8H22.400z" ${S}/>${look(32, 34, 'oops', 6)}`],
  board: [1, `<rect x="10" y="9" width="44" height="51" rx="10" ${S}/><rect x="15" y="16" width="34" height="39" rx="5" ${L}/><rect x="23" y="4" width="18" height="11" rx="5" fill="var(--ci)"/>${look(32, 29)}<path d="M22 45h20" stroke="var(--cs)" stroke-width="3" stroke-linecap="round" opacity=".5"/>`],
  moon: [1, `<path d="M41 6a25 25 0 1 0 17 35A21 21 0 0 1 41 6z" ${L}/>${look(25, 35, 'calm', 6)}<path d="M50 14h7l-7 8h7" fill="none" stroke="var(--cs)" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/>`],
  tent: [3, `<path d="M32 4v8" stroke="var(--ci)" stroke-width="3" stroke-linecap="round"/><path d="M33 4h10l-3 3.500 3 3.500H33z" ${S}/><path d="M32 11 59 32H5z" ${S}/><path d="M9 32h46v22a5 5 0 0 1-5 5H14a5 5 0 0 1-5-5z" ${L}/>${look(32, 41)}`],
};
export const thing = (name, size = 56, cls = '') => raw(`<svg class="thing c${THINGS[name][0]} ${cls}" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true">${THINGS[name][1]}</svg>`);

// ---- a person, waving: their own face with a crew shirt, a pass and the hat of their level ----
const HATS = [
  '',
  '<path d="M32 44q2-24 38-24t38 24z" fill="var(--cs)"/><path d="M30 44h62q18 0 22 8H30z" fill="var(--cs)" stroke="#0002" stroke-width="0"/><path d="M34 44h72" stroke="#ffffff80" stroke-width="3"/>',
  '<path d="M33 46q0-30 37-30t37 30z" fill="var(--cs)"/><rect x="29" y="40" width="82" height="12" rx="6" fill="#fff"/><circle cx="70" cy="14" r="8" fill="#fff"/>',
  '<path d="M31 62q-2-40 39-40t39 40" fill="none" stroke="var(--cs)" stroke-width="7"/><rect x="22" y="54" width="14" height="24" rx="7" fill="var(--cs)"/><rect x="104" y="54" width="14" height="24" rx="7" fill="var(--cs)"/><path d="M29 78q2 17 24 17" fill="none" stroke="var(--cs)" stroke-width="3.500"/><circle cx="55" cy="95" r="4" fill="var(--cs)"/>',
  '<path d="M38 44 34 18l18 12 18-20 18 20 18-12-4 26z" fill="#e0b665" stroke="#e0b665" stroke-width="4" stroke-linejoin="round"/><circle cx="70" cy="33" r="4.500" fill="#fff"/><circle cx="51" cy="37" r="3" fill="#fff"/><circle cx="89" cy="37" r="3" fill="#fff"/>',
];
const SHAPE = ['<circle cx="20" cy="20" r="20"/>', '<rect width="40" height="40" rx="16"/>', '<path d="M22 0c11 0 18 9 18 20s-8 20-19 20S0 32 0 20 10 0 22 0z"/>'];
export function portrait(name, level = 1, mood = 'happy') {
  const h = hash(name), v = (h >>> 9) % 3;
  return raw(`<svg class="portrait c${h % 6}" viewBox="0 0 140 140" aria-hidden="true"><circle cx="70" cy="70" r="70" fill="var(--c)" opacity=".5"/><g clip-path="circle(70px at 70px 70px)">
    <g class="wave-arm"><path d="M104 132q16-10 18-30" fill="none" stroke="var(--cs)" stroke-width="15" stroke-linecap="round"/><circle cx="123" cy="93" r="9.500" fill="var(--c)"/></g>
    <path d="M22 146q0-42 34-42h28q34 0 34 42z" fill="var(--cs)"/><path d="M54 104 68 126M86 104 72 126" stroke="#fff" stroke-width="3.500"/><rect x="58" y="122" width="24" height="26" rx="4" fill="#fff"/><path d="M63 130h14" stroke="var(--ci)" stroke-width="3" stroke-linecap="round"/></g>
    <g transform="translate(34 36) scale(1.8)"><g fill="var(--c)">${SHAPE[(h >>> 5) % 3]}</g><g fill="var(--ci)" style="color:var(--ci)"><g class="eyes">${EYES[v]}</g>${MOUTH[mood]}</g></g>${HATS[Math.min(level, HATS.length) - 1]}</svg>`);
}

// ---- a post as a booth: its wristband colour on the awning, its team behind the counter ----
const AWNING = raw(`<svg class="awning" viewBox="0 0 240 30" preserveAspectRatio="none" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<path d="M${i * 20} 0h20v20a10 10 0 0 1-20 0z" fill="${i % 2 ? 'var(--stripe)' : 'var(--cs)'}"/>`).join('')}</svg>`);
const MOOD = { here: 'happy', late: 'worried', due: 'ok', left: 'away', gone: 'away' };
/**
 * `team`: [{ name, kind }] with kind here, late, due. `open`: free spots. `head` and `foot` are the sign on the counter.
 * `attrs` makes it a button.
 */
export function booth({ colour, team, open = 0, head, foot, cls = '', attrs, max = 4 }) {
  const n = team.length > max ? max - 1 : max, free = Math.min(open, Math.max(0, max - team.length));
  return html`<button class="booth c${colour % 6} ${cls}" ${attrs}>${AWNING}<span class="stand" aria-hidden="true">${team.slice(0, n).map((p, i) => html`<span class="av ${p.kind}" style="--i:${i}">${face(p.name, MOOD[p.kind])}</span>`)}${team.length > n ? html`<span class="more">+${team.length - n}</span>` : ''}${Array.from({ length: free }, () => html`<i class="av open"></i>`)}</span><span class="counter">${head}${foot}</span></button>`;
}

// ---- the team at play: the sign-in faces, at work in the app. Every place has its own game ----
const NAMES = ['Ana', 'Emi', 'Hugo', 'Iris', 'Bo', 'Cleo'], EYE_X = [[14, 26], [14.5, 25.5], [16, 24]];
const arc = (x, y) => `<path d="M${x - 2.6} ${y}q2.6 2.4 5.2 0" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>`;
function player(name, mood) {
  const h = hash(name), v = (h >>> 9) % 3;
  return `<svg class="mug c${h % 6} k${(h >>> 5) % 3}" viewBox="0 0 40 40"><g fill="currentColor"><g class="look"><g class="gaze"><g class="eyes">${EYES[v]}</g></g></g><g class="shut">${EYE_X[v].map(x => arc(x, 18.2)).join('')}</g>${MOUTH[mood]}</g></svg>`;
}
const BALL = '<i class="ball"><i><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#fff"/><path d="M12 0a12 12 0 0 1 10.400 6Q12 12 1.600 6A12 12 0 0 1 12 0z" fill="#f3c969"/><path d="M1.600 18Q12 12 22.400 18A12 12 0 0 1 1.600 18z" fill="#e58fb4"/></svg></i></i>';
const ZZZ = '<i class="zzz"><b>z</b><b>z</b><b>z</b></i>';
const STAR = c => `<svg viewBox="0 0 24 24"><path d="M12 2.500l2.900 6 6.600.900-4.800 4.600 1.200 6.500-5.900-3.200-5.900 3.200 1.200-6.500-4.800-4.600 6.600-.900z" fill="${c}" stroke="${c}" stroke-width="2.500" stroke-linejoin="round"/></svg>`;
const STARS = ['#f3c969', '#f2a9c6', '#9adfd6'].map((c, i) => `<i class="orb" style="--i:${i}"><i>${STAR(c)}</i></i>`).join('');
const MOODS = { juggle: 'happy', arrive: 'ok', ball: 'happy', sway: 'happy', peek: 'happy', wait: 'worried', doze: 'away' };
/**
 * Six faces: `names` first (the people who are really here), the sign-in team fills up.
 * ball: they keep a ball in the air. peek: they pop up from behind the edge. sway: they dance, and a wave runs through.
 * wait: worried, looking around. doze: asleep until there is something to do. arrive: one after the other they walk
 * past the scanner and come out with a tick. juggle: one face alone, with three stars.
 */
export const scene = (kind, names = []) => raw(`<div class="scene ${kind}" aria-hidden="true">${[...names, ...NAMES.filter(n => !names.includes(n))].slice(0, kind === 'juggle' ? 1 : 6).map((n, i) => `<span class="act" style="--i:${i}"><span>${player(n, MOODS[kind])}</span></span>`).join('')}${{ ball: BALL, doze: ZZZ, juggle: STARS, arrive: thing('scanner', 112, 'beam') }[kind] || ''}</div>`);

/** A little paper falling over the winners. */
export const confetti = raw(`<div class="confetti" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<i class="c${i % 6}" style="--i:${i};--x:${(i * 37) % 100}%"></i>`).join('')}</div>`);

/** Pages are redrawn whenever data changes. All games run on the clock of the page, so they carry on instead of starting over. */
export function settle(root) {
  for (const s of root.querySelectorAll('.scene, .podium')) for (const a of s.getAnimations({ subtree: true })) a.startTime = 0;
}
// Their eyes follow the pointer, or the page while a phone is scrolled. A face that is tapped jumps for joy and the others
// answer in a wave. One listener for all of them.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  let frame = 0, to = null, seen = 0, rest = 0;
  const aim = () => {
    frame = 0;
    for (const f of document.querySelectorAll('.scene:not(.ball, .doze) .mug')) {
      const r = f.getBoundingClientRect(), x = to.x - r.left - r.width / 2, y = to.y - r.top - r.height / 2, d = Math.hypot(x, y) || 1, k = Math.min(1, d / 260);
      f.style.setProperty('--lx', `${(x / d * 2.4 * k).toFixed(2)}px`); f.style.setProperty('--ly', `${(y / d * 1.8 * k).toFixed(2)}px`);
    }
  };
  addEventListener('pointermove', e => { to = { x: e.clientX, y: e.clientY }; frame ||= requestAnimationFrame(aim); }, { passive: true });
  addEventListener('pointerdown', e => {
    const f = e.target.closest?.('.scene .mug');
    if (!f) return;
    const all = [...f.closest('.scene').querySelectorAll('.mug')], from = all.indexOf(f);
    all.forEach((m, i) => setTimeout(() => { m.classList.remove('hop'); void m.getBoundingClientRect(); m.classList.add('hop'); }, Math.abs(i - from) * 90));
  });
  if (matchMedia('(pointer: coarse)').matches) addEventListener('scroll', () => {
    const y = scrollY, way = Math.sign(y - seen); seen = y;
    const set = v => document.querySelectorAll('.scene:not(.ball, .doze) .mug').forEach(f => f.style.setProperty('--ly', v));
    if (way) set(`${way * 1.8}px`);
    clearTimeout(rest); rest = setTimeout(set, 500, '0px');
  }, { passive: true });
}
