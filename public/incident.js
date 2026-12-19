// Reporting a problem on site, and closing one. Shared by volunteers and organizers.
// A report goes straight to the organizer dashboard; "Needs help now" puts it first, in red.
import { $, html, openDialog, onSubmit } from './lib.js';
import { icon } from './icons.js';
import { INCIDENT_KINDS, kindOfIncident } from '/shared/rules.js';

/** The form. `posts` are the event's posts, `postId` the one to suggest. Calls `send(report)`, resolves with the report once sent, or null. */
export function reportDialog({ posts, postId = null, send }) {
  return new Promise(done => {
    let sent = null;
    const d = openDialog(html`<button class="x" data-x aria-label="Close">${icon('x')}</button><h2>Report a problem</h2><p>The organizers see it on their dashboard straight away.</p>
      <form class="report-form"><fieldset><legend>What is it?</legend><div class="kinds">${INCIDENT_KINDS.map(([k, l, i]) => html`<label class="kind"><input type="radio" name="kind" value="${k}" required><span>${icon(i, 20)}${l}</span></label>`)}</div></fieldset>
      <label>Where<select name="postId"><option value="">Not at a post, or not sure</option>${posts.map(p => html`<option value="${p.id}" ${p.id === postId ? 'selected' : ''}>${p.name}${p.location ? `, ${p.location}` : ''}</option>`)}</select></label>
      <label>What is going on<textarea name="text" rows="3" maxlength="500" required minlength="3" placeholder="For example: the water tank at the gate is empty"></textarea></label>
      <label class="check asap"><input type="checkbox" name="urgent"><span>Needs help now<span class="opt">Someone could get hurt, or it cannot wait. It goes first, in red.</span></span></label>
      <p class="error" role="alert"></p><button class="primary big" type="submit">${icon('flag', 20)}Send to the organizers</button></form>`, { onClose: () => done(sent), cls: 'small' });
    d.addEventListener('click', e => { if (e.target.closest('[data-x]')) d.close(); });
    onSubmit($('form', d), async f => { const r = { kind: f.kind, postId: f.postId ? Number(f.postId) : null, text: f.text, urgent: f.urgent === 'on' }; await send(r); sent = r; d.close(); });
  });
}

/** Asks what was done, which the reporter will see. Resolves with the note, or null when closed. */
export function solveDialog(incident) {
  return new Promise(done => {
    let note = null;
    const d = openDialog(html`<h2>Mark as solved</h2><p>${kindOfIncident(incident.kind)[1]}: ${incident.text}</p>
      <form><label>What was done <span class="opt">Optional. ${incident.reporter} will see it</span><textarea name="note" rows="2" maxlength="300"></textarea></label>
      <p class="error" role="alert"></p><div class="row end"><button type="button" data-x>Cancel</button><button class="primary" type="submit">${icon('check', 18)}Solved</button></div></form>`, { onClose: () => done(note), cls: 'small' });
    d.addEventListener('click', e => { if (e.target.closest('[data-x]')) d.close(); });
    onSubmit($('form', d), async f => { note = f.note; d.close(); });
  });
}

/** Where a report stands, in the words a reporter reads. */
export const reportState = r => (r.status === 'solved' ? ['circle-check', `Solved${r.handler ? ` by ${r.handler}` : ''}${r.solution ? `: ${r.solution}` : ''}`, 'ok']
  : r.status === 'handling' ? ['user-check', `${r.handler || 'An organizer'} is on it`, 'busy'] : ['clock', 'Sent, waiting for an organizer', 'wait']);
