// The camera scanner volunteers use to check themselves in.
import { $, html, openDialog, loadScanner } from './lib.js';
import { icon } from './icons.js';
import { scene } from './art.js';

const CODE = /\/here\/([\w-]{20,})\/(\d+)\/?$/;
/** Opens the camera. `onCode` gets the secret and the post from the check-in code; once it has gone through, the scanner closes. A refusal is shown and the camera stays on. */
export async function scanCode(onCode) {
  let cam, stop = false, last = '', busy = false;
  const d = openDialog(html`<button class="x" data-x aria-label="Close">${icon('x')}</button><h2>Scan the check-in code</h2><div class="cam"><video playsinline muted></video><i aria-hidden="true"></i></div><p class="hint">Point your phone at the code at your post.</p><p class="error" role="alert"></p>`,
    { onClose: () => { stop = true; cam?.getTracks().forEach(t => t.stop()); }, cls: 'small' });
  const err = $('.error', d), v = $('video', d);
  const noCam = () => { if (!stop) { $('.cam', d).outerHTML = scene('peek'); $('.hint', d).textContent = "The camera can't be used here. Open your phone's own camera app, point it at the code and tap the link. It does the same."; } };
  $('[data-x]', d).onclick = () => d.close();
  if (!navigator.mediaDevices) return noCam(); // browsers allow the camera only on https addresses
  try {
    await loadScanner();
    cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    if (stop) { cam.getTracks().forEach(t => t.stop()); return; }
    v.srcObject = cam;
    await v.play();
  } catch { return noCam(); }
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  const tick = async () => {
    if (stop) return;
    if (v.videoWidth && !busy) {
      const k = Math.min(1, 640 / v.videoWidth);
      c.width = v.videoWidth * k; c.height = v.videoHeight * k;
      x.drawImage(v, 0, 0, c.width, c.height);
      const r = window.jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
      if (r?.data && r.data !== last) { // the same code is not read twice in a row
        last = r.data; busy = true; err.textContent = '';
        try {
          const [, code, post] = CODE.exec(r.data.trim()) || [];
          if (!code) throw new Error('That is not a check-in code.');
          await onCode(code, post);
          d.close();
        } catch (e) { err.textContent = e.message; setTimeout(() => { last = ''; }, 2500); }
        busy = false;
      }
    }
    setTimeout(tick, 120);
  };
  tick();
}
