// /app/scan (change 2 ux.md Screen /app/scan, J24, J26 to J28; design.md Rules 119 to 122, 127; ticket T3 step 5).
// Run R1 slice: "Start camera" starts the camera and the decoder in parallel; a valid read stops the camera and sends
// the digits to POST /api/lookup through src/client/api.js. The typed path, the result states and "Check and add"
// come with tickets T11 to T13. Text reaches the DOM through textContent only.
import { createApi } from '../api.js';
import { mountAccountMenu, writeStatus } from '../frame.js';
import { sessionEndedPath } from '../drafts.js';
import { memberLabel } from '../../shared/people.js';
import { SCAN } from '../../shared/copy.js';
import { createCamera } from '../scan/camera.js';
import { pickDetector, loadVendored } from '../scan/detector.js';
import { createScanLoop } from '../scan/scan-loop.js';

const SELF = '/app/scan';

export async function createPage({
  doc = document,
  api = createApi(),
  navigate = (p) => doc.location.assign(p),
  timers = globalThis,
  now = () => new Date(), // part of the page signature (design.md Testability); used from ticket T11 on
  win = globalThis,
  nav = globalThis.navigator,
} = {}) {
  const $ = (id) => doc.getElementById(id);
  const h1 = $('title');
  const button = $('camera-button');
  const video = $('preview');
  const cameraMsg = $('camera-msg');
  const result = $('result');
  const status = $('status');
  const barcode = $('barcode');

  const camera = createCamera({ nav, video });
  /** null | 'starting' | 'scanning' */
  let mode = null;
  let loop = null;
  /** Bumped by every stop so a start that is still waiting does nothing when it resumes. */
  let attempt = 0;

  const announce = (text) => writeStatus(status, text);
  const setButton = (text) => { button.textContent = text; };

  /** Rule 120: stop everything at once (read, Stop, error, leaving the page). */
  function stopCamera() {
    attempt += 1;
    if (loop) loop.stop();
    loop = null;
    camera.stopAll();
    mode = null;
    setButton(SCAN.startCamera);
  }

  /** Rows 13 to 16: show, announce, stop, focus "Barcode number" (ux.md J28). */
  function cameraProblem(text) {
    stopCamera();
    cameraMsg.textContent = text;
    announce(text);
    barcode.focus();
  }

  async function onCode(digits) {
    stopCamera();
    cameraMsg.textContent = '';
    result.textContent = SCAN.lookingUp(digits);
    result.setAttribute('aria-busy', 'true');
    await meLoaded; // the CSRF token for the POST (Rule 55)
    let r = null;
    try {
      r = await api.request('POST', '/api/lookup', { barcode: digits });
    } catch { /* offline: the result states come with ticket T11 */ }
    result.removeAttribute('aria-busy');
    if (r && r.status === 401) { navigate(sessionEndedPath(SELF)); return; }
    $('barcode-line').textContent = SCAN.barcodeLine(digits);
    $('check').hidden = false;
  }

  async function startCamera() {
    const mine = attempt;
    mode = 'starting';
    cameraMsg.textContent = '';
    // Rule 119: the decoder loads in parallel with the camera request, on this press only.
    let detectorDone = false;
    const detectorReady = pickDetector({ win, loadVendored: () => loadVendored({ doc, win, timers }) })
      .catch(() => null)
      .finally(() => { detectorDone = true; });
    let decided = false;
    camera.needsPrompt().then((ask) => {
      if (ask && !decided && mine === attempt) cameraMsg.textContent = SCAN.permissionAsked;
    });
    const started = await camera.start();
    decided = true;
    if (mine !== attempt) return;
    if (!started.ok) {
      if (started.state === 'stopped') return;
      cameraProblem(SCAN.cameraError[started.state]);
      return;
    }
    // Rule 119: "Getting the scanner ready..." while the vendored load is still pending after the stream is ready.
    cameraMsg.textContent = detectorDone ? '' : SCAN.decoderLoading;
    const picked = await detectorReady;
    if (mine !== attempt) return;
    if (!picked) { cameraProblem(SCAN.decoderFailed); return; }
    cameraMsg.textContent = '';
    mode = 'scanning';
    setButton(SCAN.stopCamera);
    announce(SCAN.scanning);
    loop = createScanLoop({
      detector: picked.detector,
      video,
      timers,
      onCode: (digits) => { onCode(digits); },
      onHint: () => { cameraMsg.textContent = SCAN.nothingRead; announce(SCAN.nothingRead); },
      onFail: () => cameraProblem(SCAN.decoderFailed),
    });
    loop.start();
  }

  button.addEventListener('click', () => {
    if (mode === 'scanning') {
      stopCamera();
      cameraMsg.textContent = '';
      announce(SCAN.stopped);
      return;
    }
    if (mode === 'starting') return;
    startCamera();
  });

  // Rule 120 (privacy): leaving the page ends every track before navigation starts.
  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener('click', (e) => {
      const a = e.target && typeof e.target.closest === 'function' ? e.target.closest('a[href]') : null;
      if (a && mode !== null) stopCamera();
    }, true);
    doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'hidden' && mode !== null) stopCamera(); });
  }
  if (typeof win.addEventListener === 'function') win.addEventListener('pagehide', () => { if (mode !== null) stopCamera(); });

  if (!camera.supported) {
    // ux.md No camera at page load: button hidden, text shown, not announced, focus stays on the h1.
    button.hidden = true;
    cameraMsg.textContent = SCAN.noCamera;
  }
  h1.focus();

  const meLoaded = api.loadMe();
  const me = await meLoaded;
  if (me.status === 401) { navigate(`/signin?next=${encodeURIComponent(SELF)}`); return; }
  if (me.status !== 200) return;
  const { user, household } = me.body;
  if (!household) { navigate('/no-household'); return; }
  mountAccountMenu({
    doc,
    container: $('account'),
    label: memberLabel(user),
    onSignOut: async () => {
      try { await api.request('DELETE', '/api/session'); } catch { /* signed out locally either way */ }
      navigate('/signin?notice=signed-out');
    },
  });
}

if (typeof document !== 'undefined') createPage();
