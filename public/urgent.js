// The "Something came up" form, the same for volunteers and for organizers taking a phone call.
// Sending it opens the spot at once, puts a red alert at the top of the organizer dashboard and asks other volunteers to step in.
import { $, html, openDialog, onSubmit } from './lib.js';
import { icon } from './icons.js';
import { URGENT_REASONS } from '/shared/rules.js';

/** Asks what happened, then calls `send({ reason, note })`. Resolves true once it was sent, false when closed. */
export function urgentDialog({ title, text, extra = '', submit, send }) {
  return new Promise(done => {
    let sent = false;
    const d = openDialog(html`<button class="x" data-x aria-label="Close">${icon('x')}</button><h2>${title}</h2><p>${text}</p>
      <form class="urgent-form"><fieldset><legend>What happened?</legend>${URGENT_REASONS.map((r, i) => html`<label class="choice"><input type="radio" name="reason" value="${r}" required ${i ? '' : 'checked'}><span>${r}</span></label>`)}</fieldset>
      <label>Anything the organizers should know <span class="opt">Optional, only organizers see it</span><textarea name="note" rows="2" maxlength="200"></textarea></label>
      ${extra}<p class="error" role="alert"></p><button class="alarm big" type="submit">${icon('octagon-alert', 20)}${submit}</button></form>`, { onClose: () => done(sent), cls: 'small' });
    d.addEventListener('click', e => { if (e.target.closest('[data-x]')) d.close(); });
    onSubmit($('form', d), async f => { await send(f); sent = true; d.close(); });
  });
}
