// The day calendar, shared by organizers and volunteers: time runs down, one column per post.
import { html, clock, sameDay } from './lib.js';
import { HOUR } from '/shared/rules.js';

const startOf = t => new Date(t).setHours(0, 0, 0, 0);
export const tile = (name, i) => html`<span class="tile c${i % 6}" aria-hidden="true">${[...name.trim()][0].toUpperCase()}</span>`;

/** A shift belongs to the day it starts on, so a night shift is drawn in one piece. */
export const onDay = (shifts, key) => shifts.filter(s => startOf(s.start) === key);
export function eventDays(event, shifts, chosen, now) {
  const days = [];
  for (const d = new Date(startOf(event.start)); d.getTime() < event.end; d.setDate(d.getDate() + 1)) days.push(d.getTime());
  // Skip a last "day" that is only the end of the night before.
  const last = days.at(-1);
  if (days.length > 1 && event.end - last <= 6 * HOUR && !onDay(shifts, last).length) days.pop();
  return { days, key: days.includes(chosen) ? chosen : days.filter(d => d <= now).at(-1) ?? days[0] };
}

/** `all` sets the hours shown, `shown` is what is drawn. `head(post)` and `block(shift, style)` draw the parts. */
export function calendar({ event, key, all, shown, posts, now, head, block }) {
  const lo = all.length ? Math.min(...all.map(s => s.start)) : Math.max(key, event.start), hi = all.length ? Math.max(...all.map(s => s.end)) : lo + 8 * HOUR;
  const from = Math.floor(lo / HOUR) * HOUR, hours = Math.max(1, Math.ceil((hi - from) / HOUR)), at = t => ((t - from) / HOUR).toFixed(3);
  const live = now > from && now < from + hours * HOUR;
  return html`<div class="cal" id="board" tabindex="0" aria-label="Calendar" style="--n:${posts.length};--hours:${hours}">
    <div class="corner"></div>${posts.map(p => html`<div class="colhead">${head(p)}</div>`)}
    <div class="axis" aria-hidden="true">${Array.from({ length: hours }, (_, i) => html`<span style="top:calc(${i} * var(--hh))">${clock(from + i * HOUR)}</span>`)}${live ? html`<em style="top:calc(${at(now)} * var(--hh))">${clock(now)}</em>` : ''}</div>
    ${posts.map(p => {
      const ends = []; // side by side when shifts of one post overlap
      const mine = shown.filter(s => s.postId === p.id).map(s => { let l = ends.findIndex(e => e <= s.start); if (l < 0) l = ends.length; ends[l] = s.end; return { s, l }; });
      return html`<div class="col">${mine.map(({ s, l }) => block(s, `top:calc(${at(s.start)} * var(--hh));height:calc(${((s.end - s.start) / HOUR).toFixed(3)} * var(--hh));left:${(l / ends.length) * 100}%;width:${100 / ends.length}%`))}</div>`;
    })}
    ${live ? html`<i class="now" style="top:calc(var(--headh) + ${at(now)} * var(--hh))"></i>` : ''}</div>`;
}
export const daySwitch = (days, key, now, label, button) => (days.length > 1 ? html`<div class="seg" role="group" aria-label="Day">${days.map(d => button(d, d === key, sameDay(d, now) ? 'Today' : label(d)))}</div>` : html`<span class="lead">${sameDay(key, now) ? 'Today' : label(key)}</span>`);
