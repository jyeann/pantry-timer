// /app/scan (change 2 ux.md Screen /app/scan, J24 to J32; design.md Rules 104, 106, 119 to 124, 127).
// Typed path and camera path end in the same lookup flow (lookup-client.js); scan-view.js decides texts,
// announcement, focus and Rule S1 looks; this module applies them. "Add item" itself comes with ticket T12, Undo
// with T14. Text reaches the DOM through textContent only.
import { createApi } from '../api.js';
import { mountAccountMenu, writeStatus } from '../frame.js';
import { sessionEndedPath } from '../drafts.js';
import { createPoller } from '../poll.js';
import { clearFieldErrors } from '../forms.js';
import { memberLabel } from '../../shared/people.js';
import { SCAN, SYNC } from '../../shared/copy.js';
import { normaliseName } from '../../items.js';
import { createCamera } from '../scan/camera.js';
import { pickDetector, loadVendored } from '../scan/detector.js';
import { createScanLoop } from '../scan/scan-loop.js';
import { checkTyped, problemMessage, showBarcodeError, clearBarcodeError } from '../scan/barcode-field.js';
import { lookupBarcode } from '../scan/lookup-client.js';
import { scanView } from '../scan/scan-view.js';

const SELF = '/app/scan';

export async function createPage({
  doc = document,
  api = createApi(),
  navigate = (p) => doc.location.assign(p),
  timers = globalThis,
  now = () => new Date(), // part of the page signature (design.md Testability); used by tickets T12 and T14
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
  const lookUp = $('lookup');
  const check = $('check');
  const nameInput = $('name');
  const dateInput = $('date');
  const retryLookup = $('retry-lookup');

  const camera = createCamera({ nav, video });
  /** null | 'starting' | 'scanning' */
  let mode = null;
  let loop = null;
  /** Bumped by every stop so a start that is still waiting does nothing when it resumes. */
  let attempt = 0;

  // ---------- lookup state (Rule 124 and its AMEND) ----------
  /** Bumped by every new lookup, Cancel and leaving; an answer for an older value is ignored. */
  let lookupSeq = 0;
  /** Digits of the running lookup, or null. A Look up press while a lookup runs is ignored. */
  let running = null;
  /** Digits and source of the result shown in "Check and add" (or of the running lookup). */
  let current = { digits: null, source: 'typed' };
  let left = false;

  const announce = (text) => writeStatus(status, text);
  const setButton = (text) => { button.textContent = text; };

  /** Apply a scanView result (texts, classes, sections, announcement, focus). */
  function show(state) {
    const v = scanView({ cameraOn: mode === 'scanning', cameraSupported: camera.supported, source: current.source, ...state });
    result.textContent = v.result;
    if (v.busy) result.setAttribute('aria-busy', 'true');
    else result.removeAttribute('aria-busy');
    lookUp.className = v.lookUpClass;
    button.className = v.cameraClass;
    check.hidden = !v.checkOpen;
    if (v.checkOpen) $('barcode-line').textContent = v.barcodeLine;
    if (retryLookup) retryLookup.hidden = !v.retryShown;
    if (v.readOnlyShown) {
      $('read-only').hidden = false;
      $('typed').hidden = true;
      $('camera').hidden = true;
    }
    if (v.fieldError !== null) showBarcodeError(doc, v.fieldError);
    if (v.announce !== null) announce(v.announce);
    if (v.focus) $(v.focus)?.focus();
  }

  /** Empty Name and Expiry date and their errors (a new code with different digits, Cancel; Rule 124). */
  function clearCheck() {
    nameInput.value = '';
    dateInput.value = '';
    clearFieldErrors(doc, ['name', 'date']);
    const alert = $('form-alert');
    if (alert) alert.textContent = '';
  }

  /** Forget any running lookup: its answer will change nothing (Rule 124 AMEND). */
  function dropLookup() {
    lookupSeq += 1;
    running = null;
  }

  /**
   * The one lookup flow for the typed number, the camera and "Try the lookup again".
   * @param {string} digits stripped and checked; sent as they are (the server pads 12 to 13, design.md API)
   * @param {'typed'|'camera'} source
   */
  async function runLookup(digits, source) {
    const mine = ++lookupSeq;
    running = digits;
    if (current.digits !== digits) clearCheck();
    current = { digits, source };
    show({ phase: 'looking_up', digits });
    await meLoaded; // the CSRF token for the POST (Rule 55)
    const out = await lookupBarcode({ api, digits });
    if (mine !== lookupSeq || left) return; // stale: Cancel, another lookup started, or the page was left
    running = null;
    if (out.kind === 'offline') poller.reportOffline();
    else poller.reportOnline();
    switch (out.kind) {
      case 'found': {
        // ux.md J31: fill Name only if it is still empty; the Found line shows either way.
        if (nameInput.value.trim() === '') nameInput.value = normaliseName(out.name);
        show({ phase: 'found', digits, name: out.name });
        return;
      }
      case 'unknown':
      case 'failed':
      case 'offline':
      case 'rate_limited':
        show({ phase: out.kind, digits });
        return;
      case 'invalid':
        show({ phase: 'field_error', fieldError: problemMessage(out.problem) });
        return;
      case 'session':
        navigate(sessionEndedPath(SELF));
        return;
      case 'no_household':
        navigate('/no-household');
        return;
      case 'read_only':
        stopCamera();
        show({ phase: 'read_only' });
        return;
      default:
        show({ phase: 'failed', digits });
    }
  }

  /** "Look up" and Enter in the field (ux.md J25). */
  function onLookUp() {
    if (running !== null) return; // Rule 124: a press while a lookup runs is ignored
    const typed = checkTyped(barcode.value);
    if (!typed.ok) {
      show({ phase: 'field_error', fieldError: typed.message });
      return;
    }
    clearBarcodeError(doc);
    runLookup(typed.digits, 'typed');
  }

  lookUp.addEventListener('click', onLookUp);
  barcode.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    onLookUp();
  });
  if (retryLookup) {
    retryLookup.addEventListener('click', () => {
      if (running !== null || !current.digits) return;
      runLookup(current.digits, current.source);
    });
  }
  $('cancel').addEventListener('click', () => {
    dropLookup();
    clearCheck();
    $('barcode-line').textContent = '';
    const source = current.source;
    current = { digits: null, source };
    show({ phase: 'cancelled', source });
  });
  // "Add item" is ticket T12; the form must never submit natively (CSP form-action 'none').
  $('check-form').addEventListener('submit', (e) => { e.preventDefault(); });

  // ---------- camera (Rules 119 to 121) ----------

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

  function onCode(digits) {
    stopCamera();
    cameraMsg.textContent = '';
    if (running === digits) return; // the same code is already being looked up
    runLookup(digits, 'camera');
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
  if (typeof win.addEventListener === 'function') {
    win.addEventListener('pagehide', () => {
      if (mode !== null) stopCamera();
      left = true; // Rule 124 AMEND: an answer arriving after leaving changes nothing
      dropLookup();
    });
    win.addEventListener('pageshow', (e) => { if (e && e.persisted) left = false; });
  }

  // ---------- offline banner and adding paused (change 1 Rules 76, 77; ux.md "Our server down") ----------
  const offline = $('offline');
  const offlineText = $('offline-text');
  const setPaused = (paused) => {
    $('add-button').disabled = paused;
    $('add-paused').hidden = !paused;
  };
  async function pollOnce() {
    let r;
    try {
      r = await api.request('GET', '/api/items');
    } catch {
      return false;
    }
    if (r.status === 401) navigate(sessionEndedPath(SELF));
    else if (r.status === 403 && r.body?.error?.code === 'no_household') navigate('/no-household');
    return true;
  }
  const poller = createPoller({
    timers,
    doc,
    poll: pollOnce,
    onOffline: () => {
      offlineText.textContent = SYNC.offline;
      offline.hidden = false;
      setPaused(true);
    },
    onExhausted: () => { offlineText.textContent = SYNC.stillOffline; },
    onOnline: () => {
      offline.hidden = true;
      setPaused(false);
    },
  });
  $('retry').addEventListener('click', () => {
    offlineText.textContent = SYNC.offline;
    poller.retryNow();
  });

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
  poller.start();
}

if (typeof document !== 'undefined') createPage();
