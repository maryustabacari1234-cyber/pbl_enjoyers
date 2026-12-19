// The two pages volunteers see. No account needed.
import { $, html, api, when, toInput, fromInput, onSubmit, ask, toast, drawQr, copy, mark, face } from './lib.js';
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
      <p class="hint">The organizers use these details only to plan and run this event.</p>
      <p class="error" role="alert"></p>
      <button class="primary big" type="submit">Send application</button>
    </form></main>`;
  onSubmit($('form'), async f => {
    const r = await api('POST', `/public/apply/${slug}`, { ...f, availStart: fromInput(f.availStart), availEnd: fromInput(f.availEnd) });
    location.href = `/pass/${r.token}`;
  });
}

export async function passPage(token) {
  let p;
  const load = async () => {
    p = await api('GET', `/public/pass/${token}`);
    const next = p.shifts.filter(s => s.end > Date.now() && !s.out);
    app.innerHTML = html`${p.status === 'approved' ? '' : top_(p.event.name, where(p.event))}<main class="narrow ${p.status === 'approved' ? 'has-pass' : ''}">
      ${p.status === 'pending' ? html`<div class="panel notice">${face(p.name, 'happy')}<h2>Thank you, we got your application</h2><p>The organizers will review it. Save this page: your shifts and your check-in code will appear here.</p></div>` : ''}
      ${p.status === 'declined' ? html`<div class="panel"><h2>Not needed this time</h2><p>The organizers could not place you at this event. Thank you for offering to help.</p></div>` : ''}
      ${p.status === 'approved' ? html`<section class="pass"><i class="hole" aria-hidden="true"></i><p class="pass-ev">${p.event.name}</p>${face(p.name, 'happy')}<h1>${p.name}</h1><p class="pass-at">${where(p.event)}</p><div id="qr" role="img" aria-label="Your check-in QR code"></div><p><b>Show this code when you arrive</b></p></section>
        <h2>Your shifts</h2>
        ${next.length ? html`<ul class="plain">${next.map(s => html`<li class="panel stub"><b class="big-post">${s.post}</b>
          <p class="slot">${icon('clock', 16)}${when(s.start, s.end)}</p>${s.location && html`<p class="slot">${icon('map-pin', 16)}${s.location}</p>`}${s.notes && html`<p class="hint">${s.notes}</p>`}
          ${s.in ? html`<p class="ok-text">${icon('circle-check', 18)}You are checked in</p>` : s.start > Date.now() ? html`<button data-cancel="${s.id}">I can't make it</button>` : ''}</li>`)}</ul>`
          : html`<p>No upcoming shifts yet. They will appear here once the organizers assign you.</p>`}` : ''}
      <button data-copy>${icon('copy', 18)}Copy the link to this page</button></main>`;
    if (p.status === 'approved') drawQr($('#qr'), `${location.origin}/checkin/${token}`).catch(x => toast(x.message, true));
  };
  app.addEventListener('click', async e => {
    if (e.target.matches('[data-copy]')) copy(location.href, 'Link');
    const id = Number(e.target.dataset?.cancel);
    if (!id) return;
    if (!await ask("Can't make this shift?", 'The organizers will see straight away that they need someone else.', 'Give up this shift', true)) return;
    try { await api('POST', `/public/pass/${token}/cancel`, { id }); toast('Thanks for letting us know'); } catch (x) { toast(x.message, true); }
    load().catch(() => {});
  });
  try { await load(); } catch (x) { return problem(x.message); }
  document.title = `${p.name}, ${p.event.name}`;
  setInterval(() => { if (!document.hidden && !$('dialog')) load().catch(() => {}); }, 30_000);
}
