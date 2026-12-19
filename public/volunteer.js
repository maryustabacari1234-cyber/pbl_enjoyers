// Everything volunteers see: the application form and their own small app.
// What they may do is decided by the server (see "volunteers" in server.js); this file only shows it.
import { $, html, api, when, toInput, fromInput, onSubmit, ask, toast, drawQr, copy, mark, face, clock, day, span, duration, openDialog, passwordField, wirePassword } from './lib.js';
import { calendar, daySwitch, eventDays, onDay, tile } from './calendar.js';
import { icon } from './icons.js';

const app = $('#app');
const top_ = (title, text) => html`<header class="band"><div><p class="brand">${mark()}<span>Volunteer desk</span></p><h1>${title}</h1>${text ? html`<p>${text}</p>` : ''}</div><p class="wave" aria-hidden="true">${face('Ana', 'happy')}${face('Iris')}${face('Hugo', 'happy')}</p></header>`;
const where = e => html`${icon('clock', 18)}${when(e.start, e.end)}${e.location && html`<br>${icon('map-pin', 18)}${e.location}`}`;
const problem = msg => { app.innerHTML = html`${top_('This page is not available')}<main class="narrow"><p class="panel">${msg}</p></main>`; };

export async function applyPage(slug) {
  let e;
  try { e = await api('GET', `/public/apply/${slug}`); } catch (x) { return problem(x.message); }
  document.title = `Volunteer at ${e.name}`;
  if (!e.open) return problem(`Applications for ${e.name} are closed.`);
  app.innerHTML = html`${top_(`Volunteer at ${e.name}`, where(e))}<main class="narrow">
    <form class="panel">
      <label>Full name<input name="name" required maxlength="120" autocomplete="name"></label>
      <label>Email<input name="email" type="email" required maxlength="200" autocomplete="email"></label>
      <label>Phone <span class="opt">so we can reach you on the day</span><input name="phone" type="tel" maxlength="40" autocomplete="tel"></label>
      ${e.posts.length ? html`<label>Where would you like to help?<select name="preferredPostId"><option value="">Anywhere</option>
        ${e.posts.map(p => html`<option value="${p.id}">${p.name}${p.location && ` (${p.location})`}</option>`)}</select></label>` : ''}
      <div class="two">
        <label>Available from<input type="datetime-local" name="availStart" value="${toInput(e.start)}"></label>
        <label>Available until<input type="datetime-local" name="availEnd" value="${toInput(e.end)}"></label>
      </div>
      <label>Anything we should know? <span class="opt">optional</span><textarea name="notes" maxlength="1000" rows="3"></textarea></label>
      ${passwordField(true, 'Choose a password')}
      <p class="hint">You will use your email and this password to sign in and see your shifts.</p>
      <p class="hint">The organizers use these details only to plan and run this event.</p>
      <p class="error" role="alert"></p>
      <button class="primary big" type="submit">Send application</button>
    </form></main>`;
  wirePassword(app);
  onSubmit($('form'), async f => {
    const r = await api('POST', `/public/apply/${slug}`, { ...f, availStart: fromInput(f.availStart), availEnd: fromInput(f.availEnd) });
    location.href = `/pass/${r.token}`;
  });
}

// ---- the volunteer app ----
const TABS = { home: ['house', 'My shifts'], calendar: ['calendar-range', 'Calendar'], code: ['qr-code', 'My code'], info: ['info', 'Info'], me: ['user', 'Me'] };

export async function passPage(token) {
  let p, raw = '', chosenDay = null, onlyFree = false, sheet = null;
  const tab = () => (TABS[location.hash.slice(1)] ? location.hash.slice(1) : 'home');
  const send = (path, body) => api('POST', `/public/pass/${token}/${path}`, body);
  const first = () => p.name.split(/\s+/)[0];
  const postAt = id => p.posts.findIndex(x => x.id === id);
  const named = id => html`<span class="named">${tile(p.posts[postAt(id)].name, postAt(id))}${p.posts[postAt(id)].name}</span>`;

  /** How one shift looks to this volunteer. */
  function view(s) {
    const me = s.team.find(x => x.me), swap = !me && s.team.find(x => x.cover && !x.why);
    return { me, swap, kind: me ? 'mine' : swap ? 'swap' : s.open && !s.why ? 'free' : 'other' };
  }
  const helpable = () => p.calendar.filter(s => view(s).kind === 'swap');
  const ownActions = x => (x.in || x.start <= Date.now() ? '' : html`<div class="row">${x.cover ? html`<button data-do="uncover" data-id="${x.id}">Stop looking</button>` : html`<button data-do="cover" data-id="${x.id}">${icon('repeat-2', 18)}Find a replacement</button>`}<button class="danger" data-do="cancel" data-id="${x.id}">I can't come</button></div>`);
  const ownState = x => (x.in ? html`<p class="ok-text">${icon('circle-check', 18)}You are checked in</p>` : x.cover ? html`<p class="warn">Looking for a replacement. The shift is yours until someone takes it.</p>` : '');

  const pages = {
    home() {
      const now = Date.now(), next = p.shifts.filter(s => s.end > now && !s.out), n = next[0], help = helpable();
      const free = p.calendar.some(s => view(s).kind === 'free');
      const pick = html`<a class="btn ${n ? '' : 'primary'}" href="#calendar">${icon('calendar-plus', 18)}${free ? 'Choose a shift' : 'Open the calendar'}</a>`;
      return html`<section class="hero"><div class="say">${face(p.name, 'happy')}<div><p class="when">Hi ${first()}</p><h1>${!n ? 'You have no shifts yet' : n.in ? `You are at ${n.post}` : n.start <= now ? `${n.post} is waiting for you` : `${n.post} in ${duration(n.start - now)}`}</h1></div></div>${pick}</section>
        ${next.length ? html`<section><h2>My shifts</h2><div class="cards">${next.map(x => html`<article class="panel vcard"><h3 class="named" style="margin:0">${named(x.postId)}</h3><p class="slot">${icon('clock', 16)}${when(x.start, x.end)}</p>${x.location && html`<p class="slot">${icon('map-pin', 16)}${x.location}</p>`}${x.notes && html`<p class="hint">${x.notes}</p>`}${ownState(x)}${ownActions(x)}</article>`)}</div></section>` : ''}
        ${help.length ? html`<section><h2>Can you help someone?</h2><div class="cards">${help.slice(0, 4).map(s => html`<article class="panel vcard"><h3 class="named" style="margin:0">${named(s.postId)}</h3><p class="slot">${icon('clock', 16)}${when(s.start, s.end)}</p><div class="row"><button class="primary" data-do="open" data-id="${s.id}">Take over from ${view(s).swap.name}</button></div></article>`)}</div></section>` : ''}`;
    },
    calendar() {
      const now = Date.now(), { days, key } = eventDays(p.event, p.calendar, chosenDay, now), all = onDay(p.calendar, key);
      const good = all.filter(s => ['free', 'swap'].includes(view(s).kind)), shown = onlyFree ? good : all;
      const cols = onlyFree ? p.posts.filter(x => good.some(s => s.postId === x.id)) : p.posts;
      return html`<div class="head page" style="margin:0"><h1>Calendar</h1>${daySwitch(days, key, now, day, (d, on, label) => html`<button data-do="day" data-id="${d}" aria-pressed="${on}">${label}</button>`)}
          ${p.event.selfSignup ? html`<div class="calbar"><button class="tog" data-do="free" aria-pressed="${onlyFree}"><i class="av open" aria-hidden="true"></i>Free for me<b>${good.length}</b></button></div>` : ''}</div>
        <div>${!p.posts.length || !all.length ? html`<p class="calm">${face(p.name)}No shifts are planned for this day yet.</p>` : onlyFree && !good.length ? html`<p class="calm">${face(p.name, 'happy')}Nothing is free for you on this day.</p>`
          : calendar({ event: p.event, key, all, shown, posts: cols, now, block, head: x => html`${tile(x.name, postAt(x.id))}<b>${x.name}</b>` })}
        <ul class="key" aria-hidden="true"><li><span class="sig mine">${icon('check', 14)}</span>Mine</li>${p.event.selfSignup ? html`<li><i class="av open"></i>Free spot</li><li><span class="sig swap">${icon('repeat-2', 14)}</span>Wants a replacement</li>` : ''}</ul></div>`;
    },
    code: () => html`<div class="narrowcol"><section class="pass"><i class="hole" aria-hidden="true"></i><p class="pass-ev">${p.event.name}</p>${face(p.name, 'happy')}<h1>${p.name}</h1><p class="pass-at">${where(p.event)}</p><div id="qr" role="img" aria-label="Your check-in QR code"></div><p><b>Show this code when you arrive</b></p></section></div>`,
    info: () => html`<h1>${p.event.name}</h1><section class="panel vcard"><p class="pass-at">${where(p.event)}</p>${p.event.info ? html`<p class="info-text">${p.event.info}</p>` : html`<p class="hint">The organizers have not added more information yet.</p>`}</section>
      ${p.posts.length ? html`<section><h2>Where things are</h2><div class="cards">${p.posts.map(x => html`<article class="panel vcard"><h3 style="margin:0">${named(x.id)}</h3>${x.location && html`<p class="slot">${icon('map-pin', 16)}${x.location}</p>`}${x.notes && html`<p class="hint info-text">${x.notes}</p>`}</article>`)}</div></section>` : ''}`,
    me: () => html`<div class="narrowcol"><div class="cell lead-in" style="margin:0">${html`<span class="av">${face(p.name, 'happy')}</span>`}<div><h1>${p.name}</h1><p class="hint">Volunteer at ${p.event.name}</p></div></div>
      <section class="panel"><h2>What you can do</h2><ul class="rights">${[p.event.selfSignup && 'Choose free shifts in the calendar', p.event.selfSignup ? 'Find a replacement, or take over from someone' : 'Ask for a replacement', 'Give up a shift before it starts', 'Read the information for volunteers'].filter(Boolean).map(x => html`<li>${icon('check', 18)}${x}</li>`)}</ul><p class="hint" style="margin-top:12px">${p.event.selfSignup ? 'Organizers plan the event, approve people and check everyone in.' : 'For this event the organizers decide who works where.'}</p></section>
      <form class="panel" id="pwform"><h2 style="margin:0">${p.hasLogin ? 'Change your password' : 'Set a password'}</h2>${p.hasLogin ? '' : html`<p class="hint">Then you can sign in with your email instead of your personal link.</p>`}
        ${p.hasLogin ? passwordField(false, 'Current password', 'current') : ''}${passwordField(true, p.hasLogin ? 'New password' : 'Password')}<p class="error" role="alert"></p><button class="primary" type="submit">Save password</button></form>
      <div class="row"><button data-do="copy">${icon('copy', 18)}Copy my personal link</button><a class="btn" href="/">${icon('log-out', 18)}Sign out</a></div><p class="hint">Your link and your code open your page. Keep them to yourself.</p></div>`,
  };
  function block(s, style) {
    const { me, kind } = view(s), x = p.posts[postAt(s.postId)], ended = s.end <= Date.now();
    const says = { mine: 'This is your shift', swap: 'Someone wants a replacement', free: 'Free spot for you', other: s.why || '' }[kind];
    return html`<div class="block c${postAt(s.postId) % 6} ${kind} ${ended ? 'ended' : ''}" style="${style}"><div class="in"><button class="hit" data-do="open" data-id="${s.id}" aria-label="${x.name}, ${when(s.start, s.end)}. ${says}" title="${says}"></button>
      <span class="top"><small>${span(s.start, s.end)}</small>${kind === 'mine' ? html`<span class="sig mine">${icon('check', 15)}</span>` : kind === 'swap' ? html`<span class="sig swap">${icon('repeat-2', 15)}</span>` : ''}</span>
      <span class="faces">${s.team.map(m => html`<span class="av ${m.here ? 'here' : ''}" title="${m.me ? 'You' : m.name}">${face(m.name, m.here ? 'happy' : 'ok')}</span>`)}${ended || (!me && s.why) || me ? '' : Array.from({ length: Math.min(s.open, 12) }, () => html`<i class="av open">${icon('plus', 15)}</i>`)}</span></div></div>`;
  }
  function openShift(id) {
    const s = p.calendar.find(x => x.id === id), x = s && p.posts[postAt(s.postId)];
    if (!s) return;
    const { kind, swap } = view(s), own = p.shifts.find(y => y.shiftId === id);
    sheet = openDialog(html`<button class="x" data-do="close" aria-label="Close">${icon('x')}</button><h2>${named(s.postId)}</h2><p class="slot">${icon('clock', 16)}${when(s.start, s.end)}</p>${x.location && html`<p class="slot">${icon('map-pin', 16)}${x.location}</p>`}${x.notes && html`<p class="note info-text">${x.notes}</p>`}
      ${s.team.length ? html`<ul class="mates">${s.team.map(m => html`<li><span class="av ${m.here ? 'here' : ''}">${face(m.name, m.here ? 'happy' : 'ok')}</span>${m.me ? 'You' : m.name}</li>`)}</ul>` : html`<p class="hint">Nobody is here yet. Be the first.</p>`}
      ${kind === 'mine' && own ? html`${ownState(own)}${ownActions(own)}` : kind === 'swap' ? html`<p>${swap.name} would like someone to take over this shift.</p><button class="primary big" data-do="takeover" data-id="${swap.cover}">Take over from ${swap.name}</button>`
        : kind === 'free' ? html`<button class="primary big" data-do="take" data-id="${s.id}">Take this shift</button>` : html`<p class="hint">${s.why || 'This shift is full'}</p>`}`, { onClose: () => { sheet = null; } });
    sheet.addEventListener('click', click);
  }

  function draw() {
    const now = tab();
    document.title = `${p.status === 'approved' ? TABS[now][1] : p.name}, ${p.event.name}`;
    if (p.status !== 'approved') {
      app.innerHTML = html`${top_(p.event.name, where(p.event))}<main class="narrow">${p.status === 'pending' ? html`<div class="panel notice">${face(p.name, 'happy')}<h2>Thank you, we got your application</h2><p>Once the organizers approve it, you can choose shifts in the calendar and see all the information here.</p></div>` : html`<div class="panel"><h2>Not needed this time</h2><p>The organizers could not place you at this event. Thank you for offering to help.</p></div>`}
        <button data-do="copy">${icon('copy', 18)}Copy the link to this page</button></main>`;
      return;
    }
    const b = $('#board'), pos = b && [b.scrollLeft, b.scrollTop], focus = document.activeElement?.dataset, again = focus?.do && `[data-do="${focus.do}"]${focus.id ? `[data-id="${focus.id}"]` : ''}`;
    app.innerHTML = html`<a class="skip" href="#main" data-do="skip">Skip to content</a><header class="side"><a class="brand" href="#home">${mark()}<span>Volunteer desk</span></a><p class="evname"><b>${p.event.name}</b><small class="role">Volunteer</small></p>
      <nav aria-label="Main">${Object.entries(TABS).map(([k, [i, l]]) => html`<a href="#${k}" class="${k === 'code' ? 'mid' : ''}" ${k === now ? html`aria-current="page"` : ''}>${icon(i, 22)}<span>${l}</span></a>`)}</nav></header>
      <div class="stage"><main id="main" tabindex="-1" class="vol ${now === 'calendar' ? 'wide-cal' : ''}">${pages[now]()}</main></div>`;
    if (pos && $('#board')) [$('#board').scrollLeft, $('#board').scrollTop] = pos;
    if (again) $(again)?.focus({ preventScroll: true });
    if (now === 'code') drawQr($('#qr'), `${location.origin}/checkin/${token}`).catch(x => toast(x.message, true));
    if (now === 'me') {
      wirePassword(app);
      onSubmit($('#pwform'), async f => { await send('password', f); toast('Password saved'); await load(true); });
    }
  }
  async function load(force) {
    p = await api('GET', `/public/pass/${token}`);
    const s = JSON.stringify(p), fresh = s !== raw;
    raw = s;
    // Never redraw under someone who is typing a password.
    if (force || (fresh && !$('#pwform')?.contains(document.activeElement))) draw();
  }
  const DO = {
    open: id => openShift(id), close: () => sheet?.close(), skip: () => $('#main').focus(), copy: () => copy(`${location.origin}/pass/${token}`, 'Link'),
    day: id => { chosenDay = id; draw(); }, free: () => { onlyFree = !onlyFree; draw(); },
    take: async id => { await send('take', { shiftId: id }); return 'The shift is yours'; },
    takeover: async id => { await send('take', { takeOver: id }); return 'Thank you, the shift is now yours'; },
    cover: async id => { await send('cover', { id, want: true }); return 'Other volunteers can now take over this shift'; },
    uncover: async id => { await send('cover', { id, want: false }); return 'You are keeping this shift'; },
    cancel: async id => {
      if (!await ask("Can't come to this shift?", 'You give it up straight away, even if nobody has replaced you. To keep it covered, choose Find a replacement instead.', 'Give up this shift', true)) return '';
      await send('cancel', { id }); return 'Thanks for letting us know';
    },
  };
  async function click(e) {
    const el = e.target.closest('[data-do]');
    if (!el) return;
    if (el.dataset.do === 'skip') e.preventDefault();
    const result = DO[el.dataset.do](Number(el.dataset.id));
    if (!(result instanceof Promise)) return;
    el.disabled = true;
    try {
      const said = await result;
      if (said) { sheet?.close(); toast(said); }
    } catch (x) { toast(x.message, true); }
    el.disabled = false;
    if (['copy'].includes(el.dataset.do)) return;
    load(true).catch(() => {}); // after a refusal too: the spot may just have gone
  }
  app.addEventListener('click', click);
  window.addEventListener('hashchange', () => { draw(); window.scrollTo(0, 0); $('#main')?.focus({ preventScroll: true }); });
  try { await load(true); } catch (x) { return problem(x.message); }
  const tick = () => { if (!document.hidden && !$('dialog')) load().catch(() => {}); };
  setInterval(tick, 15_000);
  document.addEventListener('visibilitychange', tick);
}
