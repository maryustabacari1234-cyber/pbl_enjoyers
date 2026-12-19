// How badges, levels and progress look. The rules are in shared/rewards.js.
import { html, raw } from './lib.js';
import { icon } from './icons.js';
import { BADGES, SHOWCASE } from '/shared/rewards.js';

// A soft twelve-sided rosette, drawn once.
const ROSETTE = Array.from({ length: 181 }, (_, i) => { const a = i / 180 * 2 * Math.PI, r = 46.5 + 1.8 * Math.cos(a * 12); return `${i ? 'L' : 'M'}${(50 + r * Math.sin(a)).toFixed(1)} ${(50 - r * Math.cos(a)).toFixed(1)}`; }).join('') + 'Z';
export const badgeOf = key => BADGES.find(b => b.key === key);
export function medal(key, { locked = false, size = 72, label = '' } = {}) {
  const i = BADGES.findIndex(b => b.key === key);
  return html`<span class="medal c${i % 6} ${locked ? 'locked' : ''}" style="--m:${size}px" ${label ? html`role="img" aria-label="${label}" title="${label}"` : html`aria-hidden="true"`}>${raw(`<svg viewBox="0 0 100 100"><path d="${ROSETTE}"/><circle cx="50" cy="50" r="36"/></svg>`)}${icon(BADGES[i].icon, Math.round(size * .4))}</span>`;
}
const D = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' });
export const date = t => D.format(t);
export const bar = (share, label) => html`<span class="xpbar" role="img" aria-label="${label}"><i style="width:${Math.round(share * 100)}%"></i></span>`;
/** The badges someone chose to show, filled up with the newest they earned. */
export const shown = p => [...new Set([...p.showcase, ...p.badges.filter(b => b.at).sort((a, b) => b.at - a.at).map(b => b.key)])].slice(0, SHOWCASE);
export const levelCard = p => html`<div class="lvl"><div><b>${p.level.name}</b><span class="hint">Level ${p.level.number} of 5</span></div><b class="xp">${p.xp} XP</b></div>
  ${bar(p.level.share, p.level.next ? `${p.level.toNext} XP to ${p.level.next}` : 'Highest level')}<p class="hint">${p.level.next ? `${p.level.toNext} XP to ${p.level.next}` : 'You reached the highest level. Thank you.'}</p>`;
export const star = (size = 16) => raw(`<svg class="i st" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="M11.5 2.3a.5.5 0 0 1 1 0l2.3 4.7a2 2 0 0 0 1.6 1.1l5.1.8a.5.5 0 0 1 .3.9l-3.7 3.6a2 2 0 0 0-.6 1.9l.8 5.1a.5.5 0 0 1-.7.6l-4.6-2.4a2 2 0 0 0-2 0L6.4 21a.5.5 0 0 1-.8-.6l.9-5.1a2 2 0 0 0-.6-1.9L2.2 9.8a.5.5 0 0 1 .3-.9l5.1-.8a2 2 0 0 0 1.6-1.1z"/></svg>`);
export const stars = n => html`<span class="rate" title="Average stars from organizers">${star()}${n ? n.toFixed(1) : 'New'}</span>`;
export const stats = p => html`<ul class="stats">${[[p.hours, p.hours === 1 ? 'hour' : 'hours'], [p.shifts, p.shifts === 1 ? 'shift' : 'shifts'], [p.events, p.events === 1 ? 'event' : 'events'], ...(p.rating ? [[html`${p.rating.toFixed(1)}${star(18)}`, 'stars']] : [])].map(([n, l]) => html`<li><b>${n}</b><span>${l}</span></li>`)}</ul>`;
