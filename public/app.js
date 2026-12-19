import { $, html, api, clock, day, sameDay, span, when, duration, toInput, fromInput, withTimes, toast, openDialog, ask, onSubmit, drawQr, loadScanner, copy, mark, face, gateArt, wireCrowd, cheer, passwordField, wirePassword, address, setBase } from './lib.js';
import { HOUR, MIN, EARLY, LABEL, shiftStatus, postStatus, byUrgency, buildAlerts, kindOfIncident, checkAssign, candidates, covers, phase, isPresent, isLate, isUrgent, dueAt, assignedHours, relevantAssignment, unclear, toRate } from '/shared/rules.js';
import { verified } from '/shared/rewards.js';
import { decode, parseCsv, guessFields, toPeople, FIELDS } from '/shared/csv.js';
import { applyPage, passPage } from './volunteer.js';
import { icon } from './icons.js';
import { urgentDialog } from './urgent.js';
import { reportDialog, solveDialog } from './incident.js';
import { FILL_MODES, plan } from '/shared/planner.js';
import { calendar, daySwitch, eventDays, onDay, tile as tileOf } from './calendar.js';
import { badgeOf, levelCard, medal, star, stats } from './rewards.js';

const app = $('#app');
const VIEWS = { dashboard: 'Dashboard', schedule: 'Schedule', checkin: 'Check-in', volunteers: 'Volunteers', history: 'History' };
const S = { user: null, events: [], ev: null, view: 'dashboard', open: new Set(), allAlerts: false, day: null, only: false, bench: false, picked: null, pq: '', vq: '', vf: 'all', cq: '', scanned: null, hq: '', hk: '', hp: '', log: [], more: false, offline: false };
let panel = null;      // the open shift/person dialog, re-rendered when data changes
let dragging = null;
let stream = null;

// ---- small lookups ----
const byId = (list, id) => list.find(x => x.id === Number(id));
const postOf = shift => byId(S.ev.posts, shift.postId);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const SIGN = { red: 'octagon-alert', yellow: 'triangle-alert', green: 'circle-check', none: 'circle-minus' };
const badge = (level, label = LABEL[level]) => html`<span class="badge ${level}">${icon(SIGN[level], 15)}${label}</span>`;
const MOOD = { here: 'happy', late: 'worried', gone: 'away', left: 'away' };
const avatar = (name, kind = '') => html`<span class="av ${kind}" aria-hidden="true">${face(name, MOOD[kind])}</span>`;
/** Each post keeps one colour on every screen. */
const tile = post => tileOf(post.name, S.ev.posts.findIndex(p => p.id === post.id));
const kindOf = (a, shift) => (isUrgent(a) || a.noShow ? 'gone' : isPresent(a) ? 'here' : a.checkedOutAt ? 'left' : isLate(a, shift, Date.now()) ? 'late' : 'due');

/** One face per spot: smiling with a tick = here, plain = expected, worried = late, dashed and empty = open. */
function spots(shift, st) {
  const order = ['here', 'left', 'due', 'late'];
  const mine = S.ev.assignments.filter(a => a.shiftId === shift.id && covers(a, shift, Date.now()))
    .map(a => ({ kind: kindOf(a, shift), name: byId(S.ev.people, a.personId).name })).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const all = [...mine.map(m => avatar(m.name, m.kind)), ...Array.from({ length: Math.max(0, shift.needed - mine.length) }, () => html`<span class="av open"></span>`)];
  const label = `${st.filled} of ${shift.needed} spots filled, ${st.present} here now${st.late ? `, ${st.late} late` : ''}`;
  return html`<span class="spots" role="img" aria-label="${label}" title="${mine.map(m => m.name).join(', ') || 'Nobody assigned'}">${all.slice(0, 8)}${all.length > 8 ? html`<span class="more">+${all.length - 8}</span>` : ''}</span>`;
}

// ---- people on a shift ----
const MODE_HINT = {
  off: 'You fill gaps yourself, with Find people',
  suggest: 'The best change for each gap waits on the dashboard. Approve it, or ask for another',
  auto: 'Gaps under way or starting within 2 hours are filled at once and you are told. Later gaps wait for your approval',
};
function attendance(a, shift) {
  const now = Date.now();
  if (isUrgent(a)) return { text: a.checkedInAt ? `Had to leave ${clock(a.checkedOutAt)}: ${a.urgentReason}` : `Can't come: ${a.urgentReason}`, cls: 'bad' };
  if (a.noShow) return { text: 'No-show', cls: 'bad' };
  if (a.checkedOutAt) return { text: `Left ${clock(a.checkedOutAt)}`, cls: '' };
  if (a.checkedInAt) return { text: `Here since ${clock(a.checkedInAt)}`, cls: 'ok' };
  if (isLate(a, shift, now)) return { text: `${duration(now - dueAt(a, shift))} late`, cls: 'bad' };
  if (a.wantsCover && phase(shift, now) === 'upcoming') return { text: 'Wants a replacement', cls: 'warn' };
  if (!a.ack && a.placedBy) return { text: 'Placed for you, asked to confirm', cls: 'warn' };
  return { text: phase(shift, now) === 'ended' ? 'Not recorded' : 'Expected', cls: '' };
}
/** Five stars for a finished shift. Tapping the same star again removes them. */
const rateStars = (a, shift) => verified(a, shift) && html`<span class="stars" role="group" aria-label="Stars for this shift">${[1, 2, 3, 4, 5].map(n => html`<button data-act="rate" data-id="${a.id}" data-n="${n}" class="${n <= (a.rating || 0) ? 'on' : ''}" aria-pressed="${a.rating === n}" aria-label="${n} of 5 stars">${star(22)}</button>`)}</span>`;
function personActions(a, shift) {
  const now = Date.now(), ph = phase(shift, now), b = (act, label, cls = '') => html`<button class="sm ${cls}" data-act="${act}" data-id="${a.id}">${label}</button>`;
  const came = ph !== 'ended' && b('urgent', 'Something came up', 'alarm-soft');
  if (isPresent(a)) return [b('out', 'Check out'), came, b('undo', 'Undo')];
  const was = ph === 'ended' && b('confirm', 'Was here');
  if (a.checkedOutAt || a.noShow) return [rateStars(a, shift), a.noShow && was, b('undo', 'Undo')];
  return [
    ph !== 'ended' && now >= shift.start - EARLY && b('in', 'Check in', 'primary'),
    ph !== 'ended' && b('replace', 'Replace'),
    came,
    was,
    ph !== 'upcoming' && b('noshow', 'No-show'),
    ph === 'upcoming' && b('unassign', 'Remove'),
  ];
}
function personRow(a, shift, actions, big = false) {
  const p = byId(S.ev.people, a.personId), st = attendance(a, shift);
  return html`<li>${avatar(p.name, kindOf(a, shift))}<div class="who">${big ? html`<b>${p.name}</b>` : html`<button class="link" data-act="person" data-id="${p.id}">${p.name}</button>`}
    <span class="state ${st.cls}">${st.text}</span>${st.cls === 'bad' && p.phone ? html`<a class="tel" href="tel:${p.phone}">${icon('phone', 14)}${p.phone}</a>` : ''}</div><div class="row">${actions}</div></li>`;
}
function roster(shift) {
  const mine = S.ev.assignments.filter(a => a.shiftId === shift.id);
  return mine.length ? html`<ul class="roster">${mine.map(a => personRow(a, shift, personActions(a, shift)))}</ul>` : html`<p class="hint">Nobody assigned yet.</p>`;
}

// ---- dashboard ----
const empty = (name, title, text, action = '') => html`<section class="empty"><span class="disc">${icon(name, 32)}</span><h1>${title}</h1><p>${text}</p>${action}</section>`;
function dashboard() {
  const now = Date.now(), { event, posts, shifts, assignments } = S.ev;
  const rows = posts.map(post => ({ post, ...postStatus(post, S.ev, now) })).sort((a, b) => byUrgency(a, b) || (a.focus?.shift.start ?? Infinity) - (b.focus?.shift.start ?? Infinity));
  const alerts = buildAlerts(S.ev, now), n = l => rows.filter(r => r.level === l).length;
  const liveShifts = shifts.filter(s => phase(s, now) === 'live');
  const here = assignments.filter(a => isPresent(a) && liveShifts.some(s => s.id === a.shiftId)).length;
  const due = liveShifts.reduce((t, s) => t + s.needed, 0);
  const open = rows.reduce((t, r) => t + r.open, 0);
  const red = n('red'), yellow = n('yellow');
  const tone = red ? 'red' : yellow ? 'yellow' : n('green') ? 'green' : 'none';
  const head = red ? `${plural(red, 'post')} ${red === 1 ? 'needs' : 'need'} you now` : yellow ? `${plural(yellow, 'post')} ${yellow === 1 ? 'has' : 'have'} gaps to fill`
    : tone === 'green' ? 'everything is on track' : 'nothing is scheduled yet';
  const live = now >= event.start && now < event.end;
  const time = now < event.start ? `Starts in ${duration(event.start - now)}` : live ? `Under way, ends in ${duration(event.end - now)}` : 'This event has ended';
  if (!posts.length) return empty('map-pin', 'Set up your first post', 'A post is a place that needs people, such as Registration or Parking. Add posts, then give each one its shifts.', html`<button class="primary big" data-act="new-post">${icon('plus')}Add a post</button>`);
  const shown = S.allAlerts ? alerts : alerts.slice(0, 3);
  return html`
  <section class="hero ${tone}">
    <div class="say">${face(event.name, { red: 'worried', yellow: 'ok', green: 'happy', none: 'away' }[tone])}<div><p class="when">${time}</p><h1>${head[0].toUpperCase()}${head.slice(1)}</h1></div></div>
    <div class="now-here">${due ? html`<p><b>${here}</b> of ${due} here now</p><div class="meter" aria-hidden="true"><i style="width:${Math.min(100, (here / due) * 100)}%"></i></div>` : html`<p>No shift is running right now</p>`}
      <p>${open ? html`<b>${open}</b> open ${open === 1 ? 'spot' : 'spots'} still to fill` : 'Every spot is filled'}</p></div>
    <ul class="tally">${[['red', 'Critical'], ['yellow', 'At risk'], ['green', 'On track']].map(([l, t]) => html`<li>${icon(SIGN[l], 20)}<b>${n(l)}</b>${t}</li>`)}</ul>
  </section>
  <section class="center" aria-labelledby="ac"><div class="head"><h2 id="ac">Action center <span class="count">${alerts.length}</span></h2>
    <div class="row">${alerts.length > 3 ? html`<button class="quiet" data-act="all-alerts">${S.allAlerts ? 'Show fewer' : `Show all ${alerts.length}`}</button>` : ''}<button class="sm" data-act="report">${icon('flag', 16)}Report a problem</button></div></div>
    ${shown.length ? html`<ul class="queue">${shown.map(alertRow)}</ul>` : html`<p class="calm good">${face(event.name, 'happy')}All quiet. Nothing needs you right now.</p>`}</section>
  ${suggested()}
  <section aria-labelledby="po"><div class="head"><h2 id="po">Posts <span class="count">${posts.length}</span></h2><button data-act="new-post">${icon('plus')}Add a post</button></div>
    <div class="posts">${rows.map(postCard)}</div></section>`;
}
// ---- automatic filling: the best change for each gap, and what was done by itself ----
let planned = { ev: null, rows: [] };
const proposals = () => {
  // A late volunteer nobody can replace stays in the Action center as late; only real proposals are listed for them.
  if (planned.ev !== S.ev) planned = { ev: S.ev, rows: S.ev.event.fillMode === 'off' ? [] : plan(S.ev, Date.now()).filter(r => r.option || !r.late) };
  return planned.rows;
};
function suggested() {
  if (S.ev.event.fillMode === 'off') return '';
  const rows = proposals(), seen = +localStorage.getItem(`auto-seen:${S.ev.event.id}`) || 0, news = (S.ev.autoNews || []).filter(n => n.id > seen);
  if (!rows.length && !news.length) return '';
  const shown = S.allPlans ? rows : rows.slice(0, 3);
  return html`<section class="plans" aria-labelledby="sg"><div class="head"><h2 id="sg">Suggested changes <span class="count">${rows.length}</span></h2>
    <div class="row">${rows.length > 3 ? html`<button class="quiet" data-act="all-plans">${S.allPlans ? 'Show fewer' : `Show all ${rows.length}`}</button>` : ''}<span class="mode-tag">${icon('settings-2', 16)}${S.ev.event.fillMode === 'auto' ? 'Urgent gaps fill by themselves' : 'Waiting for your approval'}</span></div></div>
    ${news.length ? html`<div class="done-auto"><span class="disc">${icon('user-check', 20)}</span><div class="txt"><b>Filled automatically</b><ul>${news.map(n => html`<li><time>${clock(n.at)}</time>${withTimes(n.text.replace(/^filled a gap: /, '').replace(/\. Why: .*$/, ''))}</li>`)}</ul></div><button class="sm" data-act="auto-seen" data-id="${news[0].id}">Got it</button></div>` : ''}
    ${shown.length ? html`<ul class="queue">${shown.map((r, i) => planRow(r, i))}</ul>` : ''}</section>`;
}
function planRow(r, i) {
  const s = r.shift, where = `${byId(S.ev.posts, s.postId).name}, ${when(s.start, s.end)}`, soon = s.start <= Date.now() ? 'under way' : `starts in ${duration(s.start - Date.now())}`;
  if (!r.option) return html`<li class="plan none"><span class="disc">${icon('user-x', 20)}</span><div class="txt"><b>Nobody fits ${where}</b><span>No free volunteer and no swap that works, ${soon}. Ask around or add someone.</span></div><div class="row"><button class="sm primary" data-act="shift" data-id="${s.id}">Find people</button></div></li>`;
  const o = r.option, who = id => byId(S.ev.people, id);
  const steps = o.steps.map(x => {
    const p = who(x.personId), to = byId(S.ev.shifts, x.shiftId), from = x.fromShiftId && byId(S.ev.shifts, x.fromShiftId);
    const late = x.replaceId && byId(S.ev.people, byId(S.ev.assignments, x.replaceId).personId);
    if (late) return html`<li>${face(p.name, 'happy')}<span><b>${p.name}</b> replaces ${late.name} at ${byId(S.ev.posts, to.postId).name} ${span(to.start, to.end)}</span></li>`;
    return html`<li>${face(p.name, 'happy')}<span>${from ? html`<b>${p.name}</b> moves from ${byId(S.ev.posts, from.postId).name} ${span(from.start, from.end)} to ${byId(S.ev.posts, to.postId).name}` : html`<b>${p.name}</b> takes ${byId(S.ev.posts, to.postId).name} ${span(to.start, to.end)}`}</span></li>`;
  });
  const label = { fill: 'Best match', swap: 'Swap', 'shift-gap': 'Move the gap later', replace: 'Replace late' }[o.kind];
  return html`<li class="plan ${r.urgent ? 'urgent' : ''}"><div class="plan-head"><span class="disc">${icon(o.kind === 'fill' ? 'user-plus' : 'repeat-2', 20)}</span><div class="txt"><b>${where}</b><span>${r.urgent ? 'Urgent, ' : ''}${soon}</span></div><span class="tag">${label}</span></div>
    <ul class="moves">${steps}</ul><ul class="reasons" aria-label="Why">${o.why.slice(0, 5).map(w => html`<li>${w}</li>`)}${(o.cons || []).map(w => html`<li class="con">${w}</li>`)}</ul>
    <div class="row"><button class="sm primary" data-act="fp-approve" data-id="${i}">${icon('check', 16)}Approve</button><button class="sm" data-act="fp-reject" data-id="${i}">Another option</button></div></li>`;
}
function alertRow(a) {
  const shift = a.shiftId && byId(S.ev.shifts, a.shiftId), where = shift && `${a.postName}, ${when(shift.start, shift.end)}`;
  const b = (act, id, label, cls = '') => html`<button class="sm ${cls}" data-act="${act}" data-id="${id}">${label}</button>`;
  const tel = a.person?.phone ? html`<a class="btn sm" href="tel:${a.person.phone}" aria-label="Call ${a.person.name}, ${a.person.phone}">${icon('phone', 16)}${a.person.phone}</a>` : '';
  const v = {
    gap: () => ['user-plus', `${a.postName} needs ${plural(a.open, 'more person', 'more people')}`, `${when(shift.start, shift.end)}, ${a.phase === 'live' ? 'under way' : `starts in ${duration(shift.start - Date.now())}`}`, b('shift', a.shiftId, 'Find people', 'primary')],
    late: () => ['clock', `${a.person.name} is ${duration(a.minutes * MIN)} late`, where, [b('replace', a.assignmentId, 'Replace', 'primary'), b('in', a.assignmentId, 'Check in'), tel]],
    cover: () => ['repeat-2', `${a.person.name} wants a replacement`, where, [b('replace', a.assignmentId, 'Replace', 'primary'), tel]],
    incident: () => {
      const i = a.incident, k = kindOfIncident(i.kind), by = byId(S.ev.people, i.personId), call = by?.phone ? html`<a class="btn sm" href="tel:${by.phone}" aria-label="Call ${by.name}, ${by.phone}">${icon('phone', 16)}${by.phone}</a>` : '';
      return [k[2], `${k[1]}${a.postName ? ` at ${a.postName}` : ''}`, `${/[.!?]$/.test(i.text) ? i.text : `${i.text}.`} Reported by ${i.reporter} at ${clock(i.at)}.${i.status === 'handling' ? ` ${i.handler} is on it.` : ''}`,
        [i.status === 'open' ? b('inc-take', i.id, "I'm on it", 'primary') : b('inc-solve', i.id, 'Solved', 'primary'), i.status === 'open' && b('inc-solve', i.id, 'Solved'), call]];
    },
    urgent: () => ['octagon-alert', `${a.person.name} ${a.left ? 'had to leave' : 'can\'t come'}: ${a.reason}`, `${where}, ${a.phase === 'live' ? 'under way' : `starts in ${duration(shift.start - Date.now())}`}. ${a.by === a.person.name ? 'Sent by them' : `Raised by ${a.by}`} at ${clock(a.raisedAt)}`, [b('shift', a.shiftId, 'Find people', 'primary'), tel]],
    forgotten: () => ['log-out', `${a.person.name} is still checked in`, `${where} has ended`, b('out', a.assignmentId, 'Check out', 'primary')],
    empty: () => ['calendar-plus', `${a.postName} has no shifts`, 'Nobody can be scheduled there yet', b('new-shift', a.postId, 'Add shifts', 'primary')],
    rate: () => ['star', `${plural(a.count, 'finished shift')} to rate`, 'Stars and hours decide the places in the team', b('rate-all', '', 'Rate', 'primary')],
    pending: () => ['inbox', `${plural(a.count, 'application')} to review`, 'Approved volunteers can be scheduled', b('review-pending', '', 'Review', 'primary')],
  }[a.type]();
  return html`<li class="alert ${a.level} ${a.type}"><span class="disc">${icon(v[0], 20)}</span><div class="txt"><b>${v[1]}</b><span>${v[2]}</span></div><div class="row">${v[3]}</div></li>`;
}
function postCard(r) {
  const { post, focus } = r, open = S.open.has(post.id), now = Date.now(), live = focus?.phase === 'live';
  return html`<article class="post ${r.level} ${open ? 'open' : ''}">
    <button class="face" data-act="toggle" data-id="${post.id}" aria-expanded="${open}">
      <span class="title">${tile(post)}<span><b>${post.name}</b>${post.location && html`<span>${icon('map-pin', 14)}${post.location}</span>`}</span></span>${badge(r.level)}
      ${focus ? html`${spots(focus.shift, focus)}<span class="num"><b>${live ? focus.present : focus.filled}<small>/${focus.needed}</small></b>${live ? 'here' : 'filled'}</span>` : ''}
      <span class="why">${r.level === 'none' || r.level === 'green' ? r.reason : `${r.reason}${r.worst !== focus ? `, ${when(r.worst.shift.start, r.worst.shift.end)}` : ''}`}</span>
      ${focus ? html`<span class="slot">${icon('clock', 14)}${live ? `Now, ${span(focus.shift.start, focus.shift.end)}` : `Next, ${when(focus.shift.start, focus.shift.end)}`}</span>` : ''}
      <span class="chev">${icon('chevron-down')}</span>
    </button>
    ${open ? html`<div class="body">${post.notes && html`<p class="note">${post.notes}</p>`}
      <div class="shifts">${r.rows.map(x => html`<section class="shift ${x.level}"><header><button class="link" data-act="shift" data-id="${x.shift.id}">${when(x.shift.start, x.shift.end)}</button>
        <span class="state">${x.phase === 'ended' ? 'Ended' : x.reason}</span>${x.open ? html`<button class="sm primary" data-act="shift" data-id="${x.shift.id}">Fill ${plural(x.open, 'spot')}</button>` : ''}</header>
        ${x.phase === 'ended' && now - x.shift.end > HOUR ? '' : roster(x.shift)}</section>`)}</div>
      <footer class="row"><button data-act="new-shift" data-id="${post.id}">${icon('calendar-plus', 18)}Add shifts</button><button data-act="edit-post" data-id="${post.id}">${icon('pencil', 18)}Edit post</button><button data-act="post-history" data-id="${post.id}">${icon('history', 18)}History</button></footer></div>` : ''}
  </article>`;
}

// ---- schedule ----
// A day calendar: time runs down, one column per post, one face per person. Names appear on hover and in the panel.
function schedule() {
  const { event, posts, shifts, people } = S.ev, now = Date.now();
  if (!posts.length) return empty('calendar-range', 'No posts to schedule yet', 'Add a post and its shifts first, then choose who works on them.', html`<button class="primary big" data-act="new-post">${icon('plus')}Add a post</button>`);
  const { days, key } = eventDays(event, shifts, S.day, now);
  const all = onDay(shifts, key), gaps = all.filter(s => shiftStatus(s, S.ev.assignments, now).open), shown = S.only ? gaps : all;
  const cols = S.only ? posts.filter(p => gaps.some(s => s.postId === p.id)) : posts;
  const picked = S.picked && byId(people, S.picked);
  const list = !S.bench ? [] : people.filter(p => p.status === 'approved' && p.name.toLowerCase().includes(S.pq.toLowerCase()))
    .map(p => ({ p, h: assignedHours(S.ev, p.id) })).sort((a, b) => a.h - b.h || a.p.name.localeCompare(b.p.name));
  return html`<div class="head page"><h1>Schedule</h1>
    ${daySwitch(days, key, now, day, (d, on, label) => html`<button data-act="day" data-id="${d}" aria-pressed="${on}">${label}</button>`)}
    <div class="calbar"><button class="tog" data-act="only" data-id="${S.only ? 0 : 1}" aria-pressed="${S.only}"><i class="av open" aria-hidden="true"></i>Needs people<b>${gaps.length}</b></button><button class="tog people" data-act="bench" aria-pressed="${!!S.bench}">${icon('users', 18)}People</button></div></div>
  ${picked ? html`<p class="tip on">${avatar(picked.name)}<b>Where should ${picked.name.split(' ')[0]} go?</b><button class="sm" data-act="pick" data-id="${picked.id}">Cancel</button></p>` : ''}
  <div class="sched ${S.bench ? 'with' : ''}">
    ${S.only && !gaps.length ? html`<p class="calm good">${face(event.name, 'happy')}Every spot has someone.</p>` : calendar({ event, key, all, shown, posts: cols, now, block: (s, style) => calBlock(s, picked, style),
      head: p => html`${tile(p)}<b>${p.name}</b><button class="quiet" data-act="new-shift" data-id="${p.id}" aria-label="Add a shift to ${p.name}" title="Add a shift">${icon('plus', 16)}</button>` })}
    ${S.bench ? html`<aside class="panel bench"><label><span class="sr">Search people</span><span class="search">${icon('search', 18)}<input id="pq" type="search" placeholder="Drag someone in" value="${S.pq}" data-input="pq"></span></label>
      <ul class="plain">${list.map(({ p, h }) => html`<li><button class="chip" draggable="true" data-act="pick" data-id="${p.id}" data-person="${p.id}" aria-pressed="${S.picked === p.id}" title="${h ? `${+h.toFixed(1)} h scheduled` : 'No shifts yet'}">${avatar(p.name)}<b>${p.name}</b>${h ? '' : html`<span>Free</span>`}</button></li>`)}</ul>
      ${list.length ? '' : html`<p class="hint">${S.pq ? 'No match.' : 'No approved volunteers yet.'}</p>`}</aside>` : ''}</div>
  <ul class="key" aria-hidden="true">${['red', 'yellow', 'green'].map(l => html`<li><span class="sig ${l}">${icon(SIGN[l], 14)}</span>${LABEL[l]}</li>`)}<li class="gap"></li><li><i class="av here"></i>Here</li><li><i class="av late"></i>Late</li><li><i class="av open"></i>Free spot</li></ul>`;
}
function calBlock(s, picked, style) {
  const now = Date.now(), st = shiftStatus(s, S.ev.assignments, now), post = postOf(s), ended = st.phase === 'ended';
  const why = picked && checkAssign(S.ev, picked, s, now).blocks;
  const mine = S.ev.assignments.filter(a => a.shiftId === s.id).map(a => ({ a, p: byId(S.ev.people, a.personId) }));
  const open = ended ? 0 : st.open, label = `${post.name}, ${when(s.start, s.end)}. ${st.reason}. ${mine.map(({ a, p }) => `${p.name}, ${attendance(a, s).text}`).join('. ')}`;
  return html`<div class="block c${S.ev.posts.indexOf(post) % 6} ${st.level} ${ended ? 'ended' : ''} ${why ? (why.length ? 'no' : 'yes') : ''}" style="${style}" data-shift="${s.id}"><div class="in">
    <button class="hit" data-act="block" data-id="${s.id}" aria-label="${label}" title="${why?.length ? why[0] : `${span(s.start, s.end)}, ${st.reason}`}"></button>
    <span class="top"><small>${span(s.start, s.end)}</small>${ended ? '' : html`<span class="sig ${st.level}">${icon(SIGN[st.level], 14)}<span class="w">${LABEL[st.level]}</span></span>`}</span>
    <span class="faces">${mine.map(({ a, p }) => html`<span data-act="block" data-id="${s.id}" draggable="${!(a.checkedInAt || a.noShow || ended)}" data-person="${p.id}" data-from="${a.id}" title="${p.name}, ${attendance(a, s).text}">${avatar(p.name, kindOf(a, s))}</span>`)}${Array.from({ length: Math.min(open, 12) }, () => html`<i class="av open">${icon('plus', 15)}</i>`)}</span></div></div>`;
}
async function assign(shiftId, personId, extra = {}) {
  const person = byId(S.ev.people, personId), shift = byId(S.ev.shifts, shiftId);
  const send = force => api('POST', `/shifts/${shiftId}/assign`, { personId: Number(personId), ...extra, force });
  try { await send(false); } catch (e) {
    if (!e.confirm) throw e;
    if (!await ask('Check their availability', `${e.message}. Assign them anyway?`, 'Assign anyway')) return false;
    await send(true);
  }
  toast(`${person.name} is on ${postOf(shift).name}, ${when(shift.start, shift.end)}`);
  return true;
}

// ---- volunteers ----
const prefName = p => byId(S.ev.posts, p.preferredPostId)?.name || 'Anywhere';
function availability(p) {
  if (unclear(p)) return `“${p.availText}”`;
  const { start, end } = S.ev.event, a = p.availStart > start ? p.availStart : null, b = p.availEnd && p.availEnd < end ? p.availEnd : null;
  const f = t => `${day(t)} ${clock(t)}`;
  return a && b ? `${f(a)} to ${f(b)}` : a ? `From ${f(a)}` : b ? `Until ${f(b)}` : 'Whole event';
}
const STATUS = { pending: ['yellow', 'To review'], approved: ['green', 'Approved'], declined: ['none', 'Declined'] };
function volunteers() {
  const { people, event } = S.ev, c = s => people.filter(p => p.status === s).length;
  const q = S.vq.toLowerCase();
  const list = people.filter(p => (S.vf === 'all' || p.status === S.vf) && `${p.name} ${p.email} ${p.phone}`.toLowerCase().includes(q))
    .sort((a, b) => (b.status === 'pending') - (a.status === 'pending') || a.name.localeCompare(b.name));
  const pend = list.filter(p => p.status === 'pending');
  return html`<div class="head page"><h1>Volunteers</h1><div class="row"><button data-act="import">${icon('upload', 18)}Import a list</button><button class="primary" data-act="new-person">${icon('user-plus', 18)}Add a volunteer</button></div></div>
  <div class="applybar ${event.applyOpen ? 'on' : ''}"><span class="disc">${icon(event.applyOpen ? 'link' : 'circle-minus', 20)}</span><div class="txt"><b>${event.applyOpen ? 'Applications are open' : 'Applications are closed'}</b><span>${event.applyOpen ? 'Share the link to let people apply.' : 'The link shows that applications are closed.'}</span></div>
    <div class="row">${event.applyOpen ? html`<button data-act="copy-apply">${icon('copy', 18)}Copy application link</button>` : ''}<button class="quiet" data-act="apply-open">${event.applyOpen ? 'Close applications' : 'Open applications'}</button></div></div>
  <div class="tools"><div class="search">${icon('search', 18)}<input id="vq" type="search" aria-label="Search volunteers" placeholder="Search name, email or phone" value="${S.vq}" data-input="vq"></div>
    <div class="seg" role="group" aria-label="Status">${[['all', 'All', people.length], ['pending', 'To review', c('pending')], ['approved', 'Approved', c('approved')], ['declined', 'Declined', c('declined')]].map(([k, l, n]) => html`<button data-act="vf" data-id="${k}" aria-pressed="${S.vf === k}">${l} <small>${n}</small></button>`)}</div>
    ${pend.length > 1 ? html`<button data-act="approve-all">${icon('check', 18)}Approve all ${pend.length}</button>` : ''}</div>
  ${list.length ? html`<div class="scroll"><table><thead><tr><th>Name</th><th>Contact</th><th>Prefers</th><th>Available</th><th>Scheduled</th><th>Status</th></tr></thead><tbody>${list.map(p => {
    const h = assignedHours(S.ev, p.id), [lvl, label] = STATUS[p.status];
    return html`<tr><td><div class="cell">${avatar(p.name)}<div><button class="link" data-act="person" data-id="${p.id}">${p.name}</button>${p.notes && html`<div class="hint">${p.notes}</div>`}</div></div></td><td>${p.email}<div class="hint">${p.phone}</div></td><td data-l="Prefers">${prefName(p)}</td><td data-l="Available">${availability(p)}</td><td data-l="Scheduled" class="numc">${h ? `${+h.toFixed(1)} h` : '–'}</td>
      <td>${p.status === 'pending' ? html`<div class="row"><button class="sm primary" data-act="approve" data-id="${p.id}">Approve</button><button class="sm" data-act="decline" data-id="${p.id}">Decline</button></div>` : badge(lvl, label)}</td></tr>`;
  })}</tbody></table></div>` : html`<p class="calm">${icon('users', 24)}${people.length ? 'Nobody matches.' : 'No volunteers yet. Share the application link, import a list or add people yourself.'}</p>`}`;
}

// ---- check-in ----
function checkin() {
  const now = Date.now(), { shifts, assignments, people } = S.ev, q = S.cq.trim().toLowerCase();
  const active = shifts.filter(s => now >= s.start - EARLY && now < s.end + HOUR);
  const groups = active.map(s => ({ s, list: assignments.filter(a => a.shiftId === s.id && (phase(s, now) !== 'ended' || isPresent(a)) && byId(people, a.personId).name.toLowerCase().includes(q)) })).filter(g => g.list.length);
  const who = S.scanned && byId(people, S.scanned);
  return html`<div class="head page"><h1>Check-in</h1></div>
  ${who ? scannedCard(who, now) : html`<button class="scanbar" data-act="scan"><span class="disc">${icon('scan-line', 30)}</span><span><b>Scan a QR code</b><span>Point the camera at a volunteer's pass</span></span></button>`}
  <label class="find">Or find someone by name<span class="search">${icon('search', 18)}<input id="cq" type="search" value="${S.cq}" data-input="cq" autocomplete="off"></span></label>
  ${groups.length ? html`<div class="groups">${groups.map(({ s }) => html`<section class="panel"><header class="head"><h2 class="named">${tile(postOf(s))}${postOf(s).name}</h2><span class="slot">${icon('clock', 14)}${when(s.start, s.end)}</span></header>${rosterOf(s, q)}</section>`)}</div>`
    : html`<p class="calm">${icon('clock', 24)}${q ? 'Nobody with that name is expected now.' : 'Nobody is expected right now. Check-in opens one hour before each shift.'}</p>`}`;
}
function rosterOf(s, q) {
  return html`<ul class="roster">${S.ev.assignments.filter(a => a.shiftId === s.id && byId(S.ev.people, a.personId).name.toLowerCase().includes(q)).map(a => personRow(a, s,
    isPresent(a) || a.checkedOutAt || a.noShow || phase(s, Date.now()) === 'ended' ? personActions(a, s) : html`<button class="primary" data-act="in" data-id="${a.id}">Check in</button>`, true))}</ul>`;
}
function scannedCard(p, now) {
  const m = relevantAssignment(S.ev, p.id, now);
  const next = S.ev.assignments.filter(a => a.personId === p.id && !a.noShow && !a.checkedInAt).map(a => byId(S.ev.shifts, a.shiftId)).filter(s => s.start > now).sort((a, b) => a.start - b.start)[0];
  const here = m && isPresent(m.a);
  return html`<section class="scanned ${here ? 'green' : m ? 'ready' : 'yellow'}"><span class="face-id" aria-hidden="true">${face(p.name, here ? 'happy' : 'ok')}</span><div><h2>${p.name}</h2>
    ${m ? html`<p><b>${postOf(m.shift).name}</b>${postOf(m.shift).location && `, ${postOf(m.shift).location}`}<br>${when(m.shift.start, m.shift.end)}</p>${here ? html`<p>Checked in at ${clock(m.a.checkedInAt)}</p>` : ''}`
      : html`<p>${p.status !== 'approved' ? 'This person is not approved for this event.' : next ? `Too early. The next shift is ${postOf(next).name}, ${when(next.start, next.end)}.` : 'No shift to check in to right now.'}</p>`}</div>
    <div class="row">${m ? html`<button class="big ${here ? '' : 'primary'}" data-act="${here ? 'out' : 'in'}" data-id="${m.a.id}">${here ? 'Check out' : 'Check in'}</button>` : ''}<button class="big ${here || !m ? 'primary' : ''}" data-act="scan">Scan next</button><button class="big quiet" data-act="clear-scan">Close</button></div></section>`;
}
async function scan() {
  let cam, stop = false;
  const d = openDialog(html`<h2>Scan a volunteer pass</h2><video playsinline muted></video><p class="error" role="alert"></p>
    <form class="row"><input name="code" aria-label="Pass link or code" placeholder="Or paste a pass link"><button type="submit">Find</button><button type="button" data-x>Close</button></form>`,
  { onClose: () => { stop = true; cam?.getTracks().forEach(t => t.stop()); } });
  const err = $('.error', d), v = $('video', d);
  const found = async text => {
    const t = /(?:\/(?:checkin|pass)\/)?([\w-]{20,})\/?$/.exec(text.trim())?.[1];
    if (!t) { err.textContent = 'That is not a volunteer pass.'; return false; }
    try { await openPass(t); d.close(); return true; } catch (e) { err.textContent = e.message; return false; }
  };
  $('[data-x]', d).onclick = () => d.close();
  $('form', d).onsubmit = e => { e.preventDefault(); found(e.target.code.value); };
  if (!navigator.mediaDevices) { v.remove(); err.textContent = "The camera needs a secure (https) address. You can also scan with the phone's own camera app while signed in here."; return; }
  try {
    await loadScanner();
    cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    if (stop) { cam.getTracks().forEach(t => t.stop()); return; }
    v.srcObject = cam;
    await v.play();
  } catch { v.remove(); err.textContent = 'The camera is not available. Allow camera access, or paste the pass link.'; return; }
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  let last = '';
  const tick = async () => {
    if (stop) return;
    if (v.videoWidth) {
      const k = Math.min(1, 640 / v.videoWidth);
      c.width = v.videoWidth * k; c.height = v.videoHeight * k;
      x.drawImage(v, 0, 0, c.width, c.height);
      const r = window.jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
      if (r?.data && r.data !== last) { last = r.data; if (await found(r.data)) return; }
    }
    setTimeout(tick, 120);
  };
  tick();
}
async function openPass(token) {
  const r = await api('GET', `/lookup/${token}`);
  if (S.ev?.event.id !== r.eventId) await selectEvent(r.eventId); else await refresh();
  S.scanned = r.personId;
  go('checkin');
}

// ---- history ----
const KINDS = { auto: 'Automatic filling', incident: 'Problems', attendance: 'Attendance', schedule: 'Scheduling', volunteer: 'Volunteers', shift: 'Shifts', post: 'Posts', event: 'Event' };
async function loadLog(append = false) {
  const q = new URLSearchParams({ q: S.hq, kind: S.hk, post: S.hp, before: append ? S.log.at(-1).id : '' });
  const asked = S.logAsk = {};
  const rows = await api('GET', `/events/${S.ev.event.id}/activity?${q}`);
  if (asked !== S.logAsk) return; // a newer search has started
  S.log = append ? [...S.log, ...rows] : rows;
  S.more = rows.length === 50;
  render();
}
const KIND_ICON = { auto: 'user-check', incident: 'flag', attendance: 'qr-code', schedule: 'calendar-range', volunteer: 'users', shift: 'clock', post: 'map-pin', event: 'settings-2' };
function history_() {
  let last = '';
  return html`<div class="head page"><h1>History</h1></div><div class="tools"><div class="search">${icon('search', 18)}<input id="hq" type="search" aria-label="Search history" placeholder="Search by person, post or action" value="${S.hq}" data-input="hq"></div>
    <select aria-label="Type" id="hk" data-change="hk"><option value="">All types</option>${Object.entries(KINDS).map(([k, l]) => html`<option value="${k}" ${S.hk === k ? 'selected' : ''}>${l}</option>`)}</select>
    <select aria-label="Post" id="hp" data-change="hp"><option value="">All posts</option>${S.ev.posts.map(p => html`<option value="${p.id}" ${String(p.id) === S.hp ? 'selected' : ''}>${p.name}</option>`)}</select></div>
  ${S.log.length ? html`<ol class="log">${S.log.map(l => {
    const d = day(l.at), h = d !== last ? html`<li class="day">${d}</li>` : '';
    last = d;
    return html`${h}<li><span class="disc" title="${KINDS[l.kind]}">${icon(KIND_ICON[l.kind], 16)}</span><span><b>${l.actor}</b> ${withTimes(l.text)}</span><time>${clock(l.at)}</time></li>`;
  })}</ol>${S.more ? html`<button class="wide" data-act="more-log">Show older</button>` : ''}` : html`<p class="calm">${icon('history', 24)}Nothing recorded that matches.</p>`}`;
}

// ---- panels: shift and person ----
function openPanel(fn) {
  panel?.el.close();
  const me = { fn };
  me.el = openDialog(fn(), { onClose: () => { if (panel === me) panel = null; }, cls: 'sheet' });
  panel = me;
  me.after?.();
}
const closeBtn = html`<button class="x" data-act="close" aria-label="Close">${icon('x')}</button>`;
function shiftPanel(id, replacing = null) {
  let q = '';
  const draw = () => {
    const shift = byId(S.ev.shifts, id), now = Date.now();
    if (!shift) return html`${closeBtn}<p>This shift was deleted.</p>`;
    const post = postOf(shift), st = shiftStatus(shift, S.ev.assignments, now);
    const old = replacing && byId(S.ev.assignments, replacing);
    const oldP = old && !old.noShow && !old.checkedInAt && byId(S.ev.people, old.personId);
    const show = st.phase !== 'ended' && (oldP || st.open);
    const list = show ? candidates(S.ev, shift, now, oldP ? old.id : null).filter(c => c.person.id !== oldP?.id) : [];
    const free = list.filter(c => !c.warnings.length).length;
    return html`${closeBtn}<h2 class="named">${tile(post)}${post.name}</h2><p>${when(shift.start, shift.end)}${post.location && `, ${post.location}`}</p><p class="stat">${badge(st.level)} ${st.reason}</p>
      ${roster(shift)}
      ${show ? html`<div class="head"><h3>${oldP ? `Replace ${oldP.name} with` : `Fill ${plural(st.open, 'open spot')}`}</h3>
        ${!oldP && free ? html`<button class="primary sm" data-act="fill" data-id="${id}">Assign best ${Math.min(free, st.open)}</button>` : ''}${oldP ? html`<button class="sm" data-act="shift" data-id="${id}">Cancel</button>` : ''}</div>
        ${list.length ? html`<ul class="roster cand">${list.map(c => html`<li>${avatar(c.person.name)}<div class="who col"><b>${c.person.name}</b><span class="hint">${c.warnings.length ? html`<span class="warn">${unclear(c.person) ? `“${c.person.availText}”` : 'Not available for all of it'}</span>` : c.prefers ? 'Asked for this post' : 'Free'}, ${c.hours ? `${+c.hours.toFixed(1)} h scheduled` : 'no shifts yet'}</span></div>
          <button class="sm" data-act="choose" data-id="${c.person.id}" data-shift-id="${id}" data-old="${oldP ? old.id : ''}">${oldP ? 'Replace' : 'Assign'}</button></li>`)}</ul>` : html`<p class="hint">No approved volunteer is free at this time.</p>`}` : ''}
      <footer class="row"><button data-act="edit-shift" data-id="${id}">Edit shift</button><button class="danger" data-act="del-shift" data-id="${id}">Delete shift</button></footer>`;
  };
  openPanel(draw);
}
function ratePanel() {
  const ids = toRate(S.ev).map(a => a.id); // stays the same while rating, so rows do not jump away
  openPanel(() => html`${closeBtn}<h2>Rate finished shifts</h2><p class="hint">How did it go? Volunteers see their average, not who rated them.</p><ul class="roster">${ids.map(id => byId(S.ev.assignments, id)).filter(Boolean).map(a => { const p = byId(S.ev.people, a.personId), s = byId(S.ev.shifts, a.shiftId); return html`<li>${avatar(p.name)}<div class="who col"><b>${p.name}</b><span class="hint">${postOf(s).name}, ${when(s.start, s.end)}</span></div><div class="row">${rateStars(a, s)}</div></li>`; })}</ul><footer class="row"><button class="primary" data-act="close">Done</button></footer>`);
}
function personPanel(id) {
  let g = null;
  if (byId(S.ev.people, id).status === 'approved') api('GET', `/people/${id}/progress`).then(x => { g = x; render(); paintQr(); }).catch(() => {});
  openPanel(() => {
    const p = byId(S.ev.people, id), [lvl, label] = STATUS[p.status];
    const mine = S.ev.assignments.filter(a => a.personId === p.id).map(a => ({ a, s: byId(S.ev.shifts, a.shiftId) })).sort((x, y) => x.s.start - y.s.start);
    return html`${closeBtn}<div class="cell lead-in">${avatar(p.name)}<div><h2>${p.name}</h2>${badge(lvl, label)}</div></div>
      <p><a href="mailto:${p.email}">${p.email}</a>${p.phone && html`<br><a href="tel:${p.phone}">${p.phone}</a>`}</p>
      <p>Prefers: ${prefName(p)}<br>Available: ${availability(p)}</p>${p.notes && html`<p class="note">${p.notes}</p>`}
      <h3>Shifts</h3>${mine.length ? html`<ul class="roster">${mine.map(({ a, s }) => html`<li><div class="who col"><button class="link" data-act="shift" data-id="${s.id}">${postOf(s).name}</button><span class="hint">${when(s.start, s.end)}, ${attendance(a, s).text}</span></div>${rateStars(a, s) || ''}</li>`)}</ul>` : html`<p class="hint">Not scheduled yet.</p>`}
      ${g?.shifts ? html`<h3>Contribution</h3><div class="vcard contrib">${levelCard(g)}${stats(g)}<div class="minis">${g.badges.filter(b => b.at).map(b => medal(b.key, { size: 44, label: badgeOf(b.key).name }))}</div></div>` : ''}
      ${p.status === 'approved' ? html`<h3>Check-in pass</h3><div class="qr" data-qr="${p.token}"></div><button data-act="copy-pass" data-id="${p.id}">${icon('copy', 18)}Copy personal link</button><button class="quiet" data-act="reset-access" data-id="${p.id}">New link</button><p class="hint">The link opens ${p.name}'s own volunteer page. ${p.hasLogin ? 'They can also sign in with their email and password.' : 'They can set a password there to sign in without the link.'}</p>` : ''}
      <footer class="row"><button data-act="edit-person" data-id="${p.id}">Edit</button>${p.status !== 'approved' ? html`<button class="primary" data-act="approve" data-id="${p.id}">Approve</button>` : ''}${p.status !== 'declined' ? html`<button class="danger" data-act="decline" data-id="${p.id}">Decline</button>` : ''}</footer>`;
  });
  paintQr();
}
function paintQr() {
  const el = panel && $('[data-qr]', panel.el);
  if (el && !el.firstChild) drawQr(el, address(`/checkin/${el.dataset.qr}`)).catch(e => toast(e.message, true));
}

// ---- forms ----
function form(title, fields, submit, save, extra = '') {
  let dirty = false;
  const d = openDialog(html`<button class="x" data-x aria-label="Close">${icon('x')}</button><h2>${title}</h2><form>${fields}<p class="error" role="alert"></p><div class="row end">${extra}<button class="primary" type="submit">${submit}</button></div></form>`, { guard: () => dirty });
  d.addEventListener('input', () => { dirty = true; });
  $('[data-x]', d).onclick = () => d.leave();
  onSubmit($('form', d), async f => { await save(f); d.close(); await refresh(); });
  return d;
}
const times = (s, e) => html`<div class="two"><label>Starts<input type="datetime-local" name="start" required value="${toInput(s)}"></label><label>Ends<input type="datetime-local" name="end" required value="${toInput(e)}"></label></div>`;
function eventForm(e) {
  const t = new Date(); t.setDate(t.getDate() + 7); t.setHours(9, 0, 0, 0);
  form(e ? 'Edit event' : 'New event', html`<label>Name<input name="name" required maxlength="120" value="${e?.name}"></label><label>Location<input name="location" maxlength="120" value="${e?.location}"></label>${times(e?.start ?? t.getTime(), e?.end ?? t.getTime() + 8 * HOUR)}
    <h3 style="margin:8px 0 0">For the volunteers' Info page</h3><label>Where to go first<input name="meet" maxlength="200" value="${e?.meet}" placeholder="Registration desk at the main gate"></label>
    <div class="two"><label>Contact person<input name="contact" maxlength="120" value="${e?.contact}"></label><label>Phone<input name="contactPhone" type="tel" maxlength="40" value="${e?.contactPhone}"></label></div>
    <label>What to bring <span class="opt">separate with commas</span><input name="bring" maxlength="500" value="${e?.bring}" placeholder="Water bottle, warm clothes"></label>
    <label>Good to know<textarea name="info" rows="3" maxlength="4000" placeholder="Parking, food, dress code">${e?.info}</textarea></label>
    <label class="check"><input type="checkbox" name="selfSignup" ${!e || e.selfSignup ? 'checked' : ''}><span>Volunteers can choose their own shifts<span class="opt">Approved volunteers take free spots and replace each other. You can still change everything.</span></span></label>
    <fieldset class="modes"><legend>Automatic filling<span class="opt">When a spot is open, the app looks for the best volunteer: free at that time, a fair share of hours, the post they asked for</span></legend>
      ${Object.entries(FILL_MODES).map(([k, l]) => html`<label class="mode"><input type="radio" name="fillMode" value="${k}" ${(e?.fillMode || 'off') === k ? 'checked' : ''}><span><b>${l}</b><span class="opt">${MODE_HINT[k]}</span></span></label>`)}</fieldset>`,
    e ? 'Save' : 'Create event', async f => {
      const r = await api(e ? 'PATCH' : 'POST', e ? `/events/${e.id}` : '/events', { ...f, start: fromInput(f.start), end: fromInput(f.end), selfSignup: f.selfSignup === 'on' });
      S.events = await api('GET', '/events');
      if (!e) { await selectEvent(r.id); go('dashboard'); }
    }, e ? html`<button type="button" class="danger" data-act="del-event">Delete event</button>` : '');
}
function postForm(p) {
  form(p ? 'Edit post' : 'New post', html`<label>Name<input name="name" required maxlength="120" value="${p?.name}" placeholder="Registration"></label><label>Location<input name="location" maxlength="120" value="${p?.location}" placeholder="Main gate"></label>
    <label>Notes for volunteers <span class="opt">shown on their pass</span><textarea name="notes" rows="3" maxlength="1000">${p?.notes}</textarea></label>`, p ? 'Save' : 'Add post', async f => {
    const r = await api(p ? 'PATCH' : 'POST', p ? `/posts/${p.id}` : `/events/${S.ev.event.id}/posts`, f);
    if (!p) S.open.add(r.id);
  }, p ? html`<button type="button" class="danger" data-act="del-post" data-id="${p.id}">Delete post</button>` : '');
}
function shiftForm(post, s) {
  const last = S.ev.shifts.filter(x => x.postId === post.id).at(-1), { start, end } = S.ev.event;
  const from = s?.start ?? (last && last.end < end ? last.end : start);
  form(s ? `Edit shift at ${post.name}` : `Add shifts at ${post.name}`, html`${times(from, s?.end ?? end)}
    <div class="two"><label>People needed<input name="needed" type="number" min="1" max="500" required value="${s?.needed ?? last?.needed ?? 2}"></label>
    ${s ? '' : html`<label>Split into shifts of<select name="splitHours"><option value="">One long shift</option>${[1, 2, 3, 4, 6, 8].map(h => html`<option value="${h}">${plural(h, 'hour')}</option>`)}</select></label>`}</div>`,
  s ? 'Save' : 'Add', async f => {
    const r = await api(s ? 'PATCH' : 'POST', s ? `/shifts/${s.id}` : `/posts/${post.id}/shifts`, { start: fromInput(f.start), end: fromInput(f.end), needed: Number(f.needed), splitHours: f.splitHours ? Number(f.splitHours) : null });
    if (!s) toast(`${plural(r.created, 'shift')} added`);
  });
}
function personForm(p) {
  const { start, end } = S.ev.event;
  form(p ? `Edit ${p.name}` : 'Add a volunteer', html`<label>Full name<input name="name" required maxlength="120" value="${p?.name}"></label><label>Email<input name="email" type="email" required maxlength="200" value="${p?.email}"></label><label>Phone<input name="phone" type="tel" maxlength="40" value="${p?.phone}"></label>
    <label>Preferred post<select name="preferredPostId"><option value="">Anywhere</option>${S.ev.posts.map(x => html`<option value="${x.id}" ${x.id === p?.preferredPostId ? 'selected' : ''}>${x.name}</option>`)}</select></label>
    <div class="two"><label>Available from<input type="datetime-local" name="availStart" value="${toInput(p ? p.availStart : start)}"></label><label>Available until<input type="datetime-local" name="availEnd" value="${toInput(p ? p.availEnd : end)}"></label></div>
    ${p?.availText ? html`<p class="hint">They wrote: “${p.availText}”. Set the times above and the app will check them for you.</p>` : ''}
    <label>Notes<textarea name="notes" rows="2" maxlength="1000">${p?.notes}</textarea></label>`, p ? 'Save' : 'Add volunteer',
  f => api(p ? 'PATCH' : 'POST', p ? `/people/${p.id}` : `/events/${S.ev.event.id}/people`, { ...f, availStart: fromInput(f.availStart), availEnd: fromInput(f.availEnd) }));
}
function importDialog() {
  const eventId = S.ev.event.id;
  let file = null, fields = [], status = 'pending', check = null, asked = null;
  const d = openDialog(html`<button class="x" data-x aria-label="Close">${icon('x')}</button><h2>Import volunteers</h2>
    <label>CSV file<input type="file" accept=".csv,.tsv,.txt,text/csv"></label>
    <p class="hint">From Google Forms, Sheets or Excel: download or save the list as CSV. The first row must hold the column names.</p>
    <p class="error" role="alert"></p><div data-step></div>`);
  const step = $('[data-step]', d), err = $('.error', d);
  const send = dryRun => api('POST', `/events/${eventId}/import`, { rows: toPeople(file.headers, file.rows, fields), status, dryRun });
  const preview = async () => {
    const me = asked = {}, box = $('[data-check]', step), go = $('[data-go]', step);
    go.disabled = true; check = null; err.textContent = '';
    if (!fields.includes('name') || !fields.includes('email')) { box.innerHTML = html`<p class="warn">Choose which columns hold the name and the email.</p>`; return; }
    try {
      const r = await send(true);
      if (me !== asked) return;
      check = r;
      box.innerHTML = html`<p><b>${plural(r.added, 'volunteer')} will be added.</b> ${r.skipped.length ? `${plural(r.skipped.length, 'row')} will be skipped.` : 'No rows will be skipped.'}</p>
        ${r.unknownPosts.length ? html`<p class="hint">These posts do not exist in this event, so they are kept in the notes: ${r.unknownPosts.join(', ')}.</p>` : ''}
        ${fields.includes('availability') ? html`<p class="hint">Availability is kept in their own words. You will be asked to check it when you schedule them, until you set exact times.</p>` : ''}
        ${r.skipped.length ? html`<details><summary>See skipped rows</summary><ul class="roster">${r.skipped.map(s => html`<li><div class="who col"><b>Row ${s.line}, ${s.name || 'no name'}</b><span class="hint">${s.reason}</span></div></li>`)}</ul></details>` : ''}`;
      go.textContent = `Import ${plural(r.added, 'volunteer')}`;
      go.disabled = !r.added;
    } catch (e) { if (me === asked) err.textContent = e.message; }
  };
  const draw = () => {
    step.innerHTML = html`<h3>Columns</h3><ul class="roster map">${file.headers.map((h, i) => html`<li><label for="col${i}">${h || `Column ${i + 1}`}</label>
      <select id="col${i}" data-col="${i}"><option value="">Do not import</option>${Object.entries(FIELDS).map(([k, l]) => html`<option value="${k}" ${fields[i] === k ? 'selected' : ''}>${l}</option>`)}</select></li>`)}</ul>
      <label>Add them as<select data-status><option value="pending" ${status === 'pending' ? 'selected' : ''}>To review</option><option value="approved" ${status === 'approved' ? 'selected' : ''}>Approved, ready to schedule</option></select></label>
      <div data-check aria-live="polite"></div><div class="row end"><button class="primary" data-go disabled>Import</button></div>`;
    preview();
  };
  $('[data-x]', d).onclick = () => d.close();
  d.addEventListener('change', async e => {
    const t = e.target;
    if (t.type === 'file') {
      file = null; asked = null; step.innerHTML = ''; err.textContent = '';
      const f = t.files[0];
      if (!f) return;
      try {
        if (/\.(xlsx?|ods|numbers)$/i.test(f.name)) throw new Error('This is a spreadsheet file. Open it and save it as CSV, then choose the CSV.');
        if (f.size > 2_000_000) throw new Error('This file is too large. The limit is 2 MB.');
        const [head, ...rows] = parseCsv(decode(await f.arrayBuffer()));
        if (!head || !rows.length) throw new Error('This file has no rows below the column names.');
        file = { headers: head.cells, rows };
        fields = guessFields(head.cells);
        draw();
      } catch (x) { err.textContent = x.message; }
    } else if (t.dataset.col) {
      // Each field comes from one column, except notes, which can combine several.
      if (t.value && t.value !== 'notes') fields = fields.map(x => (x === t.value ? '' : x));
      fields[t.dataset.col] = t.value;
      draw();
      $(`#${t.id}`, d).focus();
    } else if (t.matches('[data-status]')) status = t.value;
  });
  d.addEventListener('click', async e => {
    if (!e.target.matches('[data-go]') || !check) return;
    e.target.disabled = true;
    try {
      const r = await send(false);
      d.close();
      S.vf = status; S.vq = '';
      toast(`${plural(r.added, 'volunteer')} imported`);
      await refresh();
    } catch (x) { err.textContent = x.message; e.target.disabled = false; }
  });
}
async function teamForm() {
  const team = await api('GET', '/team');
  form('Organizers', html`<ul class="plain team">${team.map(u => html`<li><b>${u.name}</b> ${u.email}</li>`)}</ul><h3>Add an organizer</h3><p class="hint">Everyone here can manage every event. Give each person their own account so the history shows who did what.</p>
    <label>Name<input name="name" required maxlength="120"></label><label>Email<input name="email" type="email" required></label><label>Password<input name="password" type="password" required minlength="8" autocomplete="new-password"></label>`, 'Add organizer',
  async f => { await api('POST', '/team', f); toast(`${f.name} can now sign in`); });
}

// ---- actions ----
const att = (action, ok) => async id => {
  const p = byId(S.ev.people, byId(S.ev.assignments, id).personId);
  await api('POST', `/assignments/${id}/attendance`, { action });
  toast(`${p.name} ${ok}`);
};
const review = async (ids, status) => { await api('POST', `/events/${S.ev.event.id}/review`, { ids, status }); toast(`${ids.length === 1 ? byId(S.ev.people, ids[0]).name : plural(ids.length, 'volunteer')} ${status}`); };
const closeForms = () => document.querySelectorAll('dialog').forEach(d => d.close());
const redraw = fn => (id, el) => { fn(id, el); render(); return false; };

// Returning false means nothing changed on the server, so there is nothing to reload.
const ACT = {
  rate: async (id, el) => { const a = byId(S.ev.assignments, id), n = +el.dataset.n; await api('POST', `/assignments/${id}/rating`, { stars: a.rating === n ? null : n }); },
  'rate-all': () => { ratePanel(); return false; },
  report: async () => {
    const r = await reportDialog({ posts: S.ev.posts, send: x => api('POST', `/events/${S.ev.event.id}/incidents`, x) });
    if (!r) return false;
    toast('Problem logged on the dashboard');
  },
  'all-plans': redraw(() => { S.allPlans = !S.allPlans; }),
  'auto-seen': redraw(id => { localStorage.setItem(`auto-seen:${S.ev.event.id}`, id); }),
  'fp-approve': async id => {
    const r = proposals()[+id], who = byId(S.ev.people, r.option.steps.at(-1).personId);
    await api('POST', `/events/${S.ev.event.id}/fill-plan`, { shiftId: r.shift.id, sig: r.option.sig, answer: 'approve' });
    toast(`Approved. ${r.option.steps.length > 1 ? 'Both volunteers are' : `${who.name} is`} asked to confirm in their app`);
  },
  'fp-reject': async id => {
    const r = proposals()[+id];
    await api('POST', `/events/${S.ev.event.id}/fill-plan`, { shiftId: r.shift.id, sig: r.option.sig, answer: 'reject' });
    toast('Here is the next best option');
  },
  'inc-take': async id => { await api('POST', `/incidents/${id}`, { action: 'take' }); toast('You are handling it. The reporter can see that'); },
  'inc-solve': async id => {
    const note = await solveDialog(S.ev.incidents.find(i => i.id === +id));
    if (note === null) return false;
    await api('POST', `/incidents/${id}`, { action: 'solve', note }); toast('Marked as solved');
  },
  urgent: async id => {
    const a = byId(S.ev.assignments, id), p = byId(S.ev.people, a.personId), first = p.name.split(' ')[0], on = isPresent(a);
    const ok = await urgentDialog({
      title: `${p.name} can't ${on ? 'stay' : 'come'}?`,
      text: `Use this when ${first} tells you something came up. ${on ? `${first} is checked out,` : 'Their spot opens,'} the alert goes to the top of the dashboard and free volunteers are asked to step in.`,
      submit: 'Raise the alert', send: f => api('POST', `/assignments/${id}/urgent`, f),
    });
    if (!ok) return false;
    heard.add(`urgent-${id}`);
    toast(`Alert raised. ${first}'s spot is open`);
  },
  confirm: att('confirm', 'worked this shift, recorded'), in: att('in', 'is checked in'), out: att('out', 'is checked out'), noshow: att('noshow', 'is marked as a no-show'), undo: att('undo', 'is back to the previous status'),
  toggle: redraw(id => { S.open.delete(+id) || S.open.add(+id); }),
  'all-alerts': redraw(() => { S.allAlerts = !S.allAlerts; }),
  day: redraw(id => { S.day = +id; }),
  only: redraw(id => { S.only = id === '1'; }),
  bench: redraw(() => { S.bench = !S.bench; S.picked = null; S.pq = ''; }),
  vf: redraw(id => { S.vf = id; }),
  pick: redraw(id => { S.picked = S.picked === +id ? null : +id; }),
  'clear-scan': redraw(() => { S.scanned = null; }),
  shift: id => { shiftPanel(+id); return false; },
  person: id => { personPanel(+id); return false; },
  replace: id => { shiftPanel(byId(S.ev.assignments, id).shiftId, +id); return false; },
  close: () => { panel?.el.close(); return false; },
  block: async id => {
    if (!S.picked) { shiftPanel(+id); return false; }
    const why = checkAssign(S.ev, byId(S.ev.people, S.picked), byId(S.ev.shifts, id), Date.now()).blocks;
    if (why.length) throw new Error(why.join('. '));
    if (await assign(+id, S.picked)) S.picked = null;
  },
  choose: async (id, el) => {
    const old = Number(el.dataset.old), shiftId = +el.dataset.shiftId;
    if (await assign(shiftId, +id, old ? { replaceId: old } : {}) && old) panel?.el.close();
  },
  fill: async id => { const r = await api('POST', `/shifts/${id}/fill`); toast(`${plural(r.added, 'person', 'people')} assigned${r.open ? `, ${plural(r.open, 'spot')} still open` : ''}`); },
  unassign: async id => { const p = byId(S.ev.people, byId(S.ev.assignments, id).personId); await api('DELETE', `/assignments/${id}`); toast(`${p.name} removed from the shift`); },
  'new-post': () => { postForm(); return false; },
  'edit-post': id => { postForm(byId(S.ev.posts, id)); return false; },
  'new-shift': id => { shiftForm(byId(S.ev.posts, id)); return false; },
  'edit-shift': id => { const s = byId(S.ev.shifts, id); shiftForm(postOf(s), s); return false; },
  'del-shift': async id => {
    const n = S.ev.assignments.filter(a => a.shiftId === +id).length;
    if (!await ask('Delete this shift?', n ? `${plural(n, 'person', 'people')} will be unassigned and any attendance on it removed. The history is kept.` : 'Nobody is assigned to it.', 'Delete shift', true)) return false;
    await api('DELETE', `/shifts/${id}`); panel?.el.close(); toast('Shift deleted');
  },
  'del-post': async id => {
    const p = byId(S.ev.posts, id), n = S.ev.shifts.filter(s => s.postId === p.id).length;
    if (!await ask(`Delete ${p.name}?`, `This also deletes ${plural(n, 'shift')} with their assignments and attendance. It cannot be undone.`, 'Delete post', true)) return false;
    await api('DELETE', `/posts/${id}`); closeForms(); toast(`${p.name} deleted`);
  },
  'new-event': () => { eventForm(); return false; },
  'edit-event': () => { eventForm(S.ev.event); return false; },
  'del-event': async () => {
    const e = S.ev.event;
    if (!await ask(`Delete ${e.name}?`, 'All its posts, shifts, volunteers and attendance will be deleted. It cannot be undone.', 'Delete event', true)) return false;
    await api('DELETE', `/events/${e.id}`); closeForms(); localStorage.removeItem('event'); location.href = '/'; return false;
  },
  import: () => { importDialog(); return false; },
  'new-person': () => { personForm(); return false; },
  'edit-person': id => { personForm(byId(S.ev.people, id)); return false; },
  approve: id => review([+id], 'approved'),
  decline: async id => {
    const p = byId(S.ev.people, id), n = S.ev.assignments.filter(a => a.personId === p.id && !a.checkedInAt && !a.noShow && phase(byId(S.ev.shifts, a.shiftId), Date.now()) !== 'ended').length;
    if (n && !await ask(`Decline ${p.name}?`, `They will be removed from ${plural(n, 'shift')}.`, 'Decline', true)) return false;
    await review([+id], 'declined');
  },
  'approve-all': async () => {
    const q = S.vq.toLowerCase(), ids = S.ev.people.filter(p => p.status === 'pending' && `${p.name} ${p.email} ${p.phone}`.toLowerCase().includes(q)).map(p => p.id);
    if (!await ask('Approve all?', `${plural(ids.length, 'application')} will be approved.`, 'Approve all')) return false;
    await review(ids, 'approved');
  },
  'review-pending': () => { S.vf = 'pending'; go('volunteers'); return false; },
  'apply-open': () => api('PATCH', `/events/${S.ev.event.id}`, { applyOpen: !S.ev.event.applyOpen }),
  'copy-apply': async () => { await copy(address(`/apply/${S.ev.event.slug}`), 'Application link'); return false; },
  'reset-access': async id => {
    const p = byId(S.ev.people, id);
    if (!await ask(`Give ${p.name} a new link?`, 'Their current link, QR code and password stop working. Send them the new link afterwards.', 'Make a new link', true)) return false;
    await api('POST', `/people/${id}/reset-access`); toast(`${p.name} has a new personal link`);
  },
  'copy-pass': async id => { await copy(address(`/pass/${byId(S.ev.people, id).token}`), 'Personal link'); return false; },
  scan: () => { scan(); return false; },
  'post-history': id => { S.hp = String(id); S.hq = S.hk = ''; go('history'); return false; },
  'more-log': async () => { await loadLog(true); return false; },
  team: async () => { await teamForm(); return false; },
  theme: redraw(() => {
    const next = isDark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('theme', next);
  }),
  logout: async () => { await api('POST', '/logout'); location.href = '/'; return false; },
};
async function act(el) {
  const fn = ACT[el.dataset.act];
  if (!fn || el.disabled) return;
  $('.menu')?.removeAttribute('open');
  el.disabled = true;
  try { if (await fn(el.dataset.id, el) !== false) await refresh(); } catch (e) {
    toast(e.message, true);
    if (e.status === 401) return start();
    if (e.status) refresh().catch(() => {});
  } finally { el.disabled = false; }
}
document.addEventListener('click', e => {
  const nav = e.target.closest('[data-view]');
  if (nav) { e.preventDefault(); if (nav.dataset.view === 'history') S.hp = ''; go(nav.dataset.view); return; }
  const el = e.target.closest('[data-act]');
  if (el) act(el); else if (!e.target.closest('.menu')) $('.menu')?.removeAttribute('open');
});
let typing;
document.addEventListener('input', e => {
  const k = e.target.dataset?.input;
  if (!k) return;
  S[k] = e.target.value;
  if (k !== 'hq') return render();
  clearTimeout(typing);
  typing = setTimeout(() => loadLog().catch(x => toast(x.message, true)), 250);
});
document.addEventListener('change', async e => {
  const k = e.target.dataset?.change;
  if (!k) return;
  try {
    if (k === 'event') { await selectEvent(+e.target.value); go(S.view); } else { S[k] = e.target.value; await loadLog(); }
  } catch (x) { toast(x.message, true); }
});

// ---- drag and drop ----
document.addEventListener('dragstart', e => {
  const c = e.target.closest?.('[data-person]');
  if (!c) return;
  dragging = { person: +c.dataset.person, from: +c.dataset.from || null };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', c.textContent);
  const p = byId(S.ev.people, dragging.person), now = Date.now();
  for (const b of document.querySelectorAll('.block')) {
    const r = checkAssign(S.ev, p, byId(S.ev.shifts, b.dataset.shift), now, dragging.from);
    b.classList.add(r.blocks.length ? 'no' : r.warnings.length ? 'maybe' : 'yes');
  }
});
const target = e => dragging && e.target.closest?.('.block');
document.addEventListener('dragover', e => {
  const b = target(e);
  document.querySelector('.block.over')?.classList.remove('over');
  if (b) { e.preventDefault(); b.classList.add('over'); e.dataTransfer.dropEffect = 'move'; }
});
document.addEventListener('drop', async e => {
  const b = target(e), d = dragging;
  if (!b) return;
  e.preventDefault();
  const shiftId = +b.dataset.shift;
  dragging = null;
  try {
    if (d.from && byId(S.ev.assignments, d.from)?.shiftId === shiftId) return render();
    const why = checkAssign(S.ev, byId(S.ev.people, d.person), byId(S.ev.shifts, shiftId), Date.now(), d.from).blocks;
    if (why.length) throw new Error(why.join('. '));
    await assign(shiftId, d.person, d.from ? { moveId: d.from } : {});
  } catch (x) { toast(x.message, true); }
  refresh().catch(() => {});
});
document.addEventListener('dragend', () => { dragging = null; render(); });

// ---- shell ----
const isDark = () => document.documentElement.dataset.theme === 'dark';
const VIEW_ICON = { dashboard: 'layout-dashboard', schedule: 'calendar-range', volunteers: 'users', checkin: 'qr-code', history: 'history' };
function shell() {
  const { event, people, posts } = S.ev, now = Date.now();
  const red = posts.filter(p => postStatus(p, S.ev, now).level === 'red').length, pending = people.filter(p => p.status === 'pending').length;
  const note = { dashboard: red && html`<span class="n alarm">${red}<span class="sr"> critical</span></span>`, volunteers: pending && html`<span class="n">${pending}<span class="sr"> to review</span></span>` };
  return html`<a class="skip" href="#main">Skip to content</a><header class="side">
    <a class="brand" href="/e/${event.id}/dashboard" data-view="dashboard">${mark()}<span>Volunteer desk</span></a>
    <label class="ev"><span>Event</span><select id="event" data-change="event">${S.events.map(e => html`<option value="${e.id}" ${e.id === event.id ? 'selected' : ''}>${e.name}</option>`)}</select></label>
    <nav aria-label="Main">${Object.entries(VIEWS).map(([k, l]) => html`<a href="/e/${event.id}/${k}" data-view="${k}" class="${k === 'checkin' ? 'mid' : ''}" ${k === S.view ? html`aria-current="page"` : ''}>${icon(VIEW_ICON[k], 22)}<span>${l}</span>${note[k] || ''}</a>`)}</nav>
    <details class="menu"><summary>${avatar(S.user.name)}<span>${S.user.name}<small class="role">Organizer</small></span></summary><div><button data-act="edit-event">${icon('pencil', 18)}Edit this event</button><button data-act="new-event">${icon('plus', 18)}New event</button><button data-act="team">${icon('users', 18)}Organizers</button><button data-act="theme">${icon('sun-moon', 18)}${isDark() ? 'Light theme' : 'Dark theme'}</button><button class="apart" data-act="logout">${icon('log-out', 18)}Sign out</button></div></details></header>
    <div class="stage">${S.offline ? html`<p class="offline" role="alert">${icon('wifi-off', 20)}Connection lost. You are seeing the last known state. Reconnecting…</p>` : ''}
    <main id="main" tabindex="-1">${{ dashboard, schedule, volunteers, checkin, history: history_ }[S.view]()}</main></div>`;
}
function put(el, content) {
  // Re-rendering must not steal focus, the caret or the scroll position.
  const f = document.activeElement, inside = f && f !== el && el.contains(f), ds = f?.dataset || {};
  const sel = !inside ? null : f.id ? `#${f.id}` : ds.act ? `[data-act="${ds.act}"]${ds.id ? `[data-id="${ds.id}"]` : ''}` : ds.view ? `[data-view="${ds.view}"]` : null;
  const caret = inside && f.matches('input[type=search]') ? [f.selectionStart, f.selectionEnd] : null;
  const pos = ['#board', '.bench ul', '.scroll'].map(s => [s, $(s, el)]).filter(x => x[1]).map(([s, n]) => [s, n.scrollLeft, n.scrollTop]);
  const menu = $('.menu', el)?.open, top = el.scrollTop;
  el.innerHTML = content;
  for (const [s, l, t] of pos) { const n = $(s, el); if (n) { n.scrollLeft = l; n.scrollTop = t; } }
  if (menu) $('.menu', el).open = true;
  el.scrollTop = top;
  const n = sel && $(sel, el);
  if (n) { n.focus({ preventScroll: true }); if (caret) n.setSelectionRange(...caret); }
}
function render() {
  if (!S.ev || dragging) return;
  document.title = `${VIEWS[S.view]}, ${S.ev.event.name}`;
  put(app, shell());
  if (panel) { put(panel.el, panel.fn()); paintQr(); }
}
function go(view) {
  S.view = VIEWS[view] ? view : 'dashboard';
  const url = `/e/${S.ev.event.id}/${S.view}`;
  if (location.pathname !== url) history.pushState(null, '', url);
  S.picked = null;
  if (S.view !== 'checkin') S.scanned = null;
  render();
  window.scrollTo(0, 0);
  $('#main')?.focus({ preventScroll: true }); // tells screen readers the page changed
  if (S.view === 'history') loadLog().catch(x => toast(x.message, true));
}
let loading = null, again = false;
/** Says out loud, once, when someone has just dropped out. The alert itself stays on the dashboard until it is solved. */
const heard = new Set();
let askedAuto = 0;
function announceUrgent(quiet = false) {
  for (const n of S.ev.autoNews || []) {
    if (heard.has(`auto-${n.id}`)) continue;
    heard.add(`auto-${n.id}`);
    if (!quiet) toast(`Filled automatically: ${withTimes(n.text.replace(/^filled a gap: /, '').replace(/\. Why: .*$/, ''))}`);
  }
  if (S.ev.event.fillMode === 'auto' && Date.now() - askedAuto > 30_000 && proposals().some(r => r.urgent && r.option)) {
    askedAuto = Date.now();
    api('POST', `/events/${S.ev.event.id}/autofill`).then(() => refresh()).catch(() => {});
  }
  for (const a of buildAlerts(S.ev, Date.now()).filter(x => ['urgent', 'incident'].includes(x.type) && !heard.has(x.key))) {
    heard.add(a.key);
    if (quiet) continue;
    if (a.type === 'urgent') toast(`Urgent: ${a.person.name} ${a.left ? 'had to leave' : "can't come to"} ${a.postName}. Find someone on the dashboard`, true);
    else if (a.incident.reporter !== S.user.name) toast(`${a.level === 'red' ? 'Needs help now' : 'New problem'}: ${kindOfIncident(a.incident.kind)[1]}${a.postName ? ` at ${a.postName}` : ''}. See the dashboard`, a.level === 'red');
  }
}
function refresh() {
  if (loading) { again = true; return loading; }
  const id = S.ev.event.id;
  return (loading = (async () => {
    do {
      again = false;
      const st = await api('GET', `/events/${id}/state`);
      if (S.ev.event.id === id) S.ev = st;
    } while (again);
  })().finally(() => { loading = null; })).then(() => {
    announceUrgent();
    render();
    if (S.view === 'history' && S.log.length <= 50) return loadLog();
  });
}
async function selectEvent(id) {
  const st = await api('GET', `/events/${id}/state`);
  S.ev = st;
  announceUrgent(true); // what was already there when the event opened is on the dashboard, not news
  S.open.clear(); S.scanned = S.picked = S.day = null; S.hp = '';
  localStorage.setItem('event', id);
  listen(id);
}
/** For hosts without a lasting connection: asks every few seconds whether anything changed. */
function poll(id) {
  let last = null, busy = false;
  const ask = async () => {
    if (busy || document.hidden) return;
    busy = true;
    try {
      const { version } = await api('GET', '/version'), back = S.offline;
      if (S.ev?.event.id !== id) return;
      S.offline = false;
      if (back || (last !== null && version !== last)) await refresh();
      last = version;
    } catch (e) {
      if (e.status === 401) { me.close(); start(); } else if (!S.offline) { S.offline = true; render(); }
    } finally { busy = false; }
  };
  const timer = setInterval(ask, 5000), me = { close: () => clearInterval(timer) };
  ask();
  return me;
}
function listen(id) {
  stream?.close();
  if (S.poll) { stream = poll(id); return; }
  const me = stream = new EventSource(`/api/events/${id}/stream`);
  me.onmessage = () => refresh().catch(() => {});
  me.onopen = () => { if (S.offline) { S.offline = false; refresh().catch(() => {}); } };
  me.onerror = () => {
    if (me !== stream) return;
    if (!S.offline) { S.offline = true; render(); }
    if (me.readyState !== EventSource.CLOSED) return; // the browser is already retrying
    // It gives up after an HTTP error, for example while the server restarts, so keep trying.
    setTimeout(async () => {
      if (me !== stream) return;
      const gone = await api('GET', '/me').then(m => !m.user, () => false);
      if (me !== stream) return;
      if (gone) { S.offline = false; start(); } else listen(id);
    }, 3000);
  };
}
// Statuses depend on the clock, so redraw even when no data changes.
setInterval(() => { if (!document.hidden) render(); }, 30_000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.ev) refresh().catch(() => {}); });
window.addEventListener('popstate', () => { if (S.ev) start(); });

function accountPage(setup) {
  const scanned = /^\/checkin\/([\w-]+)/.exec(location.pathname)?.[1];
  app.innerHTML = html`<div class="gate">${gateArt(setup ? 'Every post covered' : 'One team, every post covered', setup ? 'See who is here, who is late and what needs you next.' : 'Volunteers choose shifts and show their code. Organizers see who is here and what needs them next.')}
    <main class="gate-form"><h1>${setup ? 'Create the first organizer account' : 'Sign in'}</h1>${setup ? html`<p class="lead">You can add more organizers later.</p>` : scanned ? html`<p class="lead">This is a volunteer's check-in code. Organizers sign in here to check them in.</p><a class="btn" href="/pass/${scanned}">This is my own code, open my page</a>` : ''}
    <form>${setup ? html`<label>Your name<input name="name" required maxlength="120" autocomplete="name"></label>` : ''}<label>Email<input name="email" type="email" required autocomplete="username"></label>
    ${passwordField(setup)}
    <p class="error" role="alert"></p><button class="primary big" type="submit">${setup ? 'Create account' : 'Sign in'}</button></form>
    ${setup ? '' : html`<p class="hint">Volunteer without a password? Open your personal link and set one there.</p>`}</main></div>`;
  wirePassword(app); wireCrowd(app);
  onSubmit($('form'), async f => {
    if (setup) { await api('POST', '/setup', f); await cheer(app); return start(); }
    const { organizer, passes } = await api('POST', '/login', f);
    await cheer(app);
    const ahead = passes.filter(p => p.end > Date.now()), mine = ahead.length ? ahead : passes;
    if (organizer && !passes.length) return start();
    if (!organizer && mine.length === 1) { location.href = `/pass/${mine[0].token}`; return; }
    $('.gate-form').innerHTML = html`<h1>Where to?</h1>${organizer ? html`<a class="btn big" href="/">Organizer desk</a>` : ''}${mine.toReversed().map(p => html`<a class="btn big" href="/pass/${p.token}">${p.name}<span class="hint">${day(p.start)}</span></a>`)}`;
  });
}
async function start() {
  const [, a, b, c] = location.pathname.split('/');
  if (a === 'apply') return applyPage(b);
  if (a === 'pass') return passPage(b);
  const me = await api('GET', '/me');
  setBase(me.base);
  if (!me.user) { S.ev = null; stream?.close(); stream = null; closeForms(); return accountPage(me.needsSetup); }
  S.user = me.user; S.poll = me.poll;
  S.events = await api('GET', '/events');
  if (a === 'checkin' && b) {
    try { return await openPass(b); } catch (e) { toast(e.message, true); }
  }
  if (!S.events.length) {
    app.innerHTML = html`<div class="gate">${gateArt('Every post covered', 'See who is here, who is late and what needs you next.')}<main class="gate-form"><h1>Create your first event</h1><p class="lead">Start by creating your event. Then add posts, shifts and volunteers.</p><button class="primary big" data-act="new-event">${icon('plus')}Create an event</button></main></div>`;
    wireCrowd(app);
    return;
  }
  const want = a === 'e' ? +b : +localStorage.getItem('event');
  const ev = byId(S.events, want) || S.events.findLast(e => e.end > Date.now()) || S.events[0]; // under way or next
  if (S.ev?.event.id !== ev.id) await selectEvent(ev.id);
  go(c || 'dashboard');
}
start().catch(e => { app.innerHTML = html`<main class="narrow"><h1>Could not load</h1><p>${e.message}</p><p><a href="/">Try again</a></p></main>`; });
