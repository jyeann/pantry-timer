// /app/scan (change 2 ux.md Screen /app/scan, J24 to J32; design.md Rules 104, 106, 119 to 124, 127).
// Typed path and camera path end in the same lookup flow (lookup-client.js); scan-view.js decides texts,
// announcement, focus and Rule S1 looks; this module applies them. "Add item" (ticket T12) goes through the shared
// submitItem (add-item.js, ADR-0016); Undo after add (T14, Rule 125) reuses createUndo (undo.js) for the timing only.
// Camera texts, announcements and focus come from cameraView (T13). Text reaches the DOM through textContent only.
import { createApi } from '../api.js';
import { mountAccountMenu, writeStatus } from '../frame.js';
import { sessionEndedPath } from '../drafts.js';
import { createPoller } from '../poll.js';
import { setFieldError, clearFieldErrors } from '../forms.js';
import { submitItem } from '../add-item.js';
import { rowPhrase } from '../list-view.js';
import { memberLabel } from '../../shared/people.js';
import { SCAN, SYNC, ITEMS, errorMessage } from '../../shared/copy.js';
import { counterText, limitSuffix, limitWarning, PLANS } from '../../shared/plans.js';
import { todayIso } from '../../dates.js';
import { normaliseName, NAME_ERROR, DATE_ERROR } from '../../items.js';
import { createCamera } from '../scan/camera.js';
import { pickDetector, loadVendored } from '../scan/detector.js';
import { createScanLoop } from '../scan/scan-loop.js';
import { checkTyped, problemMessage, showBarcodeError, clearBarcodeError } from '../scan/barcode-field.js';
import { lookupBarcode } from '../scan/lookup-client.js';
import { scanView, cameraView, findDuplicate, openState } from '../scan/scan-view.js';
import { createUndo, isTextField, isUndoKey } from '../undo.js';

const SELF = '/app/scan';
const ADD_FIELDS = ['name', 'date'];

export async function createPage({
  doc = document,
  api = createApi(),
  navigate = (p) => doc.location.assign(p),
  timers = globalThis,
  now = () => new Date(), // today for the day phrases (duplicate note, Added)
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
  const formAlert = $('form-alert');
  const dupNote = $('dup-note');
  const toast = $('toast');
  const undoAlert = $('undo-alert');
  const addButton = $('add-button');

  const camera = createCamera({ nav, video });
  /** null | 'starting' | 'loading' (stream on, decoder still loading; review-round-1.md F2) | 'scanning' */
  let mode = null;
  let loop = null;
  /** Bumped by every stop so a start that is still waiting does nothing when it resumes. */
  let attempt = 0;
  /** Rule 120: the camera was on (or starting) when the person left; the return shows row 29 once. */
  let stoppedByLeave = false;

  // ---------- lookup state (Rule 124 and its AMEND) ----------
  /** Bumped by every new lookup, Cancel and leaving; an answer for an older value is ignored. */
  let lookupSeq = 0;
  /**
   * Digits of the running lookup, or null. A Look up press with the same digits while it runs is ignored; different
   * digits replace it (review-round-2.md G2).
   */
  let running = null;
  /** Digits and source of the result shown in "Check and add" (or of the running lookup). */
  let current = { digits: null, source: 'typed' };
  /**
   * Rule 124 AMEND: bumped by every pagehide. An add or Undo remembers it when its request starts and drops an answer
   * that arrives after a later pagehide; a request started after the pagehide (page reused or restored from the
   * back/forward cache) is answered normally. Lookups use lookupSeq, which pagehide also bumps (dropLookup).
   */
  let leaveGen = 0;

  // ---------- list state for Check and add (Rule 124): from GET /api/items on open and every poll ----------
  let items = [];
  let plan = 'free';
  let itemCount = 0;
  let knownVersion = 0;
  let windowDays = 3;
  /** True while an Add item request runs; a second press is ignored. */
  let adding = false;
  /** Read-only on add is shown: its form alert stays (review-round-2.md G3 clears only the other alerts). */
  let readOnlyAdd = false;
  /** Offline: adding is paused (change-1 Rule 77; review-round-1.md F8 aria-disabled, still focusable). */
  let paused = false;
  const today = () => todayIso(now());

  const announce = (text) => writeStatus(status, text);
  const setButton = (text) => { button.textContent = text; };

  /** Apply a scanView result (texts, classes, sections, announcement, focus). */
  function show(state) {
    const v = scanView({
      cameraOn: mode === 'scanning' || mode === 'loading', cameraSupported: camera.supported, source: current.source,
      checkOpen: !check.hidden, ...state,
    });
    if (v.result !== null) result.textContent = v.result;
    if (v.busy) result.setAttribute('aria-busy', 'true');
    else result.removeAttribute('aria-busy');
    lookUp.className = v.lookUpClass;
    button.className = v.cameraClass;
    check.hidden = !v.checkOpen;
    if (v.checkOpen && v.barcodeLine !== null) $('barcode-line').textContent = v.barcodeLine;
    if (retryLookup && v.retryShown !== null) retryLookup.hidden = !v.retryShown;
    if (v.formHidden) hideForm();
    applyAddState();
    if (v.readOnlyShown) $('read-only').hidden = false;
    // Hiding is one-way: once read-only, nothing on this page brings the scan sections back (reload to recheck).
    if (v.typedHidden) $('typed').hidden = true;
    if (v.cameraHidden) $('camera').hidden = true;
    if (v.alert !== null && formAlert) formAlert.textContent = v.alert;
    if (v.undoAlert !== null && undoAlert) undoAlert.textContent = v.undoAlert;
    if (v.fieldError !== null) showBarcodeError(doc, v.fieldError);
    if (v.announce !== null) announce(v.announce);
    if (v.focus && !state.keepFocus) $(v.focus)?.focus(); // keepFocus: review-round-2.md G9
  }

  /**
   * "Add item" is aria-disabled (still focusable, click does nothing) while a lookup runs (review-round-1.md F1) or
   * while adding is paused offline (F8, described by "Adding is paused...").
   */
  function applyAddState() {
    if (!addButton) return;
    if (paused || running !== null) addButton.setAttribute('aria-disabled', 'true');
    else addButton.removeAttribute('aria-disabled');
    // review-round-2.md G8: while a lookup runs, the "Looking up ..." line (#result) describes it too.
    const ids = [...(paused ? ['add-paused'] : []), ...(running !== null ? ['result'] : [])];
    if (ids.length) addButton.setAttribute('aria-describedby', ids.join(' '));
    else addButton.removeAttribute('aria-describedby');
    const note = $('add-paused');
    if (note) note.hidden = !paused;
  }

  /**
   * review-round-1.md F9: Read-only on add keeps only the form message area of "Check and add"; review-round-2.md G8
   * hides its heading with the form.
   */
  function hideForm() {
    readOnlyAdd = true;
    for (const id of ['check-h', 'barcode-line', 'retry-lookup', 'check-fields', 'name', 'date', 'add-button', 'cancel', 'dup-note', 'add-paused']) {
      const node = $(id);
      if (node) node.hidden = true;
    }
  }

  /** Empty Name and Expiry date and their errors (a new code with different digits, Cancel; Rule 124). */
  function clearCheck() {
    nameInput.value = '';
    dateInput.value = '';
    clearFieldErrors(doc, ADD_FIELDS);
    clearAlert();
    updateDuplicate();
  }

  /** review-round-2.md G3: the form alert never contradicts the counter (the Read-only on add text stays). */
  function clearAlert() {
    if (formAlert && !readOnlyAdd) formAlert.textContent = '';
  }

  /**
   * ux.md J33: compare Name with the list; on a match show row 25 under Name and add it to Name's description (a hint:
   * no aria-invalid, Add item stays available). Returns the matching item or null.
   */
  function updateDuplicate() {
    if (!dupNote) return null;
    const dup = findDuplicate(items, nameInput.value);
    const ids = (nameInput.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id && id !== 'dup-note');
    if (dup) {
      dupNote.textContent = SCAN.duplicateNote(dup.name, rowPhrase(dup.expiry, today(), windowDays));
      dupNote.hidden = false;
      ids.unshift('dup-note');
    } else {
      dupNote.textContent = '';
      dupNote.hidden = true;
    }
    if (ids.length) nameInput.setAttribute('aria-describedby', ids.join(' '));
    else nameInput.removeAttribute('aria-describedby');
    return dup;
  }

  /** Plan counter and the J13 warning, as on /app (change-1 Rule 70). */
  function drawCounter() {
    $('counter').textContent = counterText(plan, itemCount);
    const warning = limitWarning(plan, itemCount);
    $('limit-warning').textContent = warning;
    $('limit-warning').hidden = warning === '';
  }

  /** Take a GET /api/items body (on open and on each poll); an answer older than this tab's last add is ignored. */
  function applyList(body) {
    if (!body || !Array.isArray(body.items)) return false;
    if (Number.isInteger(body.version) && body.version < knownVersion) return false;
    if (Number.isInteger(body.version)) knownVersion = body.version;
    items = body.items;
    const hh = body.household ?? {};
    plan = hh.plan === 'household' ? 'household' : 'free';
    const before = itemCount;
    itemCount = Number.isInteger(hh.itemCount) ? hh.itemCount : items.length;
    if (itemCount !== before) clearAlert(); // review-round-2.md G3: the counter changed
    drawCounter();
    if (!check.hidden) updateDuplicate();
    return true;
  }

  /** Forget any running lookup: its answer will change nothing (Rule 124 AMEND). */
  function dropLookup() {
    lookupSeq += 1;
    running = null;
    applyAddState();
  }

  /**
   * The one lookup flow for the typed number, the camera and "Try the lookup again".
   * @param {string} digits stripped and checked; sent as they are (the server pads 12 to 13, design.md API)
   * @param {'typed'|'camera'} source
   */
  async function runLookup(digits, source, { fromRetry = false } = {}) {
    // review-round-2.md G2: a running lookup for other digits is replaced; its answer is ignored (lookupSeq).
    const mine = ++lookupSeq;
    running = digits;
    if (undoAlert) undoAlert.textContent = '';
    const same = current.digits === digits;
    if (!same) clearCheck(); // Rule 124: different digits clear Name and Expiry date at the start (F1 keeps that)
    else clearAlert(); // review-round-2.md G3: a new lookup clears the form alert
    current = { digits, source };
    // review-round-1.md F1: an open "Check and add" stays open (aria-busy result, Add item aria-disabled); the
    // focused "Try the lookup again" is never hidden.
    show({ phase: 'looking_up', digits, keepRetry: fromRetry && same && retryLookup !== null && !retryLookup.hidden });
    resultIntoView(); // review-round-2.md G6
    // The CSRF token for the POST (Rule 55). review-round-1.md F5: GET /api/me failed (network) -> ask again here,
    // and if it still fails, end in Lookup failed instead of staying on "Looking up".
    let me = await meLoaded;
    if (mine === lookupSeq && me.status === 0) {
      meLoaded = loadMe();
      me = await meLoaded;
      if (me.status !== 0) onMe(me);
    }
    if (mine !== lookupSeq) return;
    if (me.status === 0) {
      running = null;
      show({ phase: 'failed', digits });
      return;
    }
    const out = await lookupBarcode({ api, digits });
    if (mine !== lookupSeq) return; // stale: Cancel, another lookup started, or the page was left since it started
    running = null;
    if (out.kind === 'offline') poller.reportOffline();
    else poller.reportOnline();
    switch (out.kind) {
      case 'found': {
        // ux.md J31: fill Name only if it is still empty; the Found line shows either way.
        if (nameInput.value.trim() === '') nameInput.value = normaliseName(out.name);
        // ux.md J33.1 / J33.3: compared after the lookup fills Name; a match adds the suffix to the announcement.
        const dup = updateDuplicate();
        show({ phase: 'found', digits, name: out.name, duplicate: Boolean(dup) });
        return;
      }
      case 'unknown':
      case 'failed':
      case 'offline':
      case 'rate_limited':
        updateDuplicate(); // the same digits keep a typed Name (J31)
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
    const typed = checkTyped(barcode.value);
    if (!typed.ok) {
      // review-round-2.md G1: digits other than the open section's close and clear it (and drop its lookup), so
      // "Add item" can never add a product the person moved away from; the same digits keep it (F1).
      if (!check.hidden && typed.digits !== current.digits) closeCheck();
      show({ phase: 'field_error', fieldError: typed.message });
      return;
    }
    if (running === typed.digits) return; // review-round-2.md G2: the same digits while running: ignored
    clearBarcodeError(doc);
    runLookup(typed.digits, 'typed');
  }

  /** Close "Check and add" and forget its lookup, values and Barcode line (Cancel, review-round-2.md G1). */
  function closeCheck() {
    dropLookup();
    clearCheck();
    $('barcode-line').textContent = '';
    check.hidden = true;
    if (retryLookup) retryLookup.hidden = true;
    result.textContent = '';
    result.removeAttribute('aria-busy');
    lookUp.className = scanView({ phase: 'cancelled' }).lookUpClass;
    current = { digits: null, source: current.source };
  }

  lookUp.addEventListener('click', onLookUp);
  barcode.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    onLookUp();
  });
  if (retryLookup) {
    retryLookup.addEventListener('click', () => {
      if (!current.digits || running === current.digits) return; // G2: the same digits while running: ignored
      runLookup(current.digits, current.source, { fromRetry: true });
    });
  }
  $('cancel').addEventListener('click', () => {
    const source = current.source;
    closeCheck();
    show({ phase: 'cancelled', source });
  });

  // ---------- Check and add: Add item (Rule 124; ux.md J29, J34, J35, states Added, Limit hit, Read-only on add) ----------

  function showFieldProblems(fields, nameErr, dateErr) {
    clearFieldErrors(doc, ADD_FIELDS);
    if (nameErr) setFieldError(doc, 'name', fields?.name?.message ?? NAME_ERROR);
    if (dateErr) setFieldError(doc, 'date', fields?.expiry?.message ?? DATE_ERROR);
    $(nameErr ? 'name' : 'date').focus();
  }

  /**
   * The 403 message by the shared table into `box`; limit_items gets the link "Upgrade to Household" as on /app
   * (change-1 J13.2). The message sits in its own span so its text stands alone next to the link.
   */
  function writeRefusal(box, code) {
    if (code !== 'limit_items') { box.textContent = errorMessage(code); return; }
    const span = doc.createElement('span');
    span.textContent = errorMessage(code);
    const a = doc.createElement('a');
    a.setAttribute('href', '/settings/plan');
    a.textContent = ITEMS.upgradeLink;
    box.replaceChildren(span, ' ', a);
  }

  /**
   * ux.md state Added: Check and add hidden and cleared, the announcement, focus where the code came from.
   * review-round-1.md F4: when a lookup was started after Add was pressed, the late answer only announces Added,
   * updates the counter and shows the toast; that lookup, its form and the Barcode number field are left alone.
   * @param {object} out the submitItem 'added' outcome
   * @param {{seq: number, digits: string | null, source: 'typed'|'camera', barcode: string}} at state when Add was pressed
   */
  function onAdded(out, at) {
    const { item } = out;
    itemCount = out.itemCount;
    if (Number.isInteger(out.version)) knownVersion = Math.max(knownVersion, out.version);
    items = [...items.filter((i) => i.id !== item.id), item];
    drawCounter();
    if (mode !== null) stopCamera(); // Rule 120: Added stops the camera
    const added = { digits: at.digits };
    const phrase = rowPhrase(item.expiry, today(), windowDays);
    if (lookupSeq !== at.seq) {
      show({ phase: 'added_newer', name: item.name, phrase, suffix: limitSuffix(plan, itemCount) });
      if (undoAlert) undoAlert.textContent = '';
      undo.start({ item, sent: out.sent, digits: added.digits, source: at.source });
      showToast(item.name);
      return;
    }
    const source = current.source;
    dropLookup();
    clearCheck();
    $('barcode-line').textContent = '';
    current = { digits: null, source };
    const v = { phase: 'added', name: item.name, phrase, suffix: limitSuffix(plan, itemCount), source };
    // F4: a number typed after Add was pressed is kept.
    if (scanView({ ...v, cameraSupported: camera.supported }).focus === 'barcode' && barcode.value === at.barcode) {
      barcode.value = '';
      clearBarcodeError(doc);
    }
    show(v);
    // Rule 125: the item is saved; Undo is offered for 20 s (a pending offer from an earlier add just ends).
    if (undoAlert) undoAlert.textContent = '';
    undo.start({ item, sent: out.sent, digits: added.digits, source });
    showToast(item.name);
  }

  // ---------- Undo after add (design.md Rule 125, Conflict C6, ADR-0016; ux.md J36, states Undone, Undo failed) ----------
  const showToast = (name) => {
    $('toast-text').textContent = SCAN.addedToast(name);
    toast.hidden = false;
  };
  // The text goes too, so no stale "Added <name>." stays in the page (hidden or not) once the offer has ended.
  const hideToast = () => {
    toast.hidden = true;
    $('toast-text').textContent = '';
  };
  // NOTE onCommit here means "the window ended" (timeout, a second add, pagehide): hide the toast and send NOTHING.
  // The item was saved by the POST; only pressing Undo sends the DELETE (unlike /app, where onCommit sends it).
  const undo = createUndo({ timers, onCommit: () => hideToast() });

  /** review-round-1.md F3: a lookup runs, or a Check and add is open, that is newer than the add being undone. */
  const newerWork = () => running !== null || !check.hidden;

  async function onUndo() {
    const entry = undo.undo();
    if (!entry) return;
    const focusInToast = toast.contains(doc.activeElement);
    const seqAtPress = lookupSeq;
    let newer = newerWork();
    // LEAD decision (F3), review-round-2.md G5: focus moves FIRST (Expiry date of a newer open Check and add, else
    // Barcode number), then the toast hides and the DELETE goes; focus is never on body while it runs.
    if (focusInToast) (check.hidden ? barcode : dateInput).focus();
    hideToast();
    const { item, sent } = entry;
    const gen = leaveGen;
    let r;
    try {
      r = await api.request('DELETE', `/api/items/${item.id}`);
    } catch {
      r = { status: 0, body: null };
    }
    if (gen !== leaveGen) return; // the person left while the DELETE ran
    if (r.status === 401) { navigate(sessionEndedPath(SELF)); return; } // Rule 124: 401 from any call
    if (r.status === 403 && r.body?.error?.code === 'no_household') { navigate('/no-household'); return; }
    // review-round-2.md G9: the person moved on while the DELETE ran (typed in Barcode number, went to another
    // editable field) or newer work exists: never refill, never move focus.
    const active = doc.activeElement;
    const movedOn = barcode.value !== '' || (isTextField(active) && active !== barcode);
    newer = newer || movedOn || lookupSeq !== seqAtPress || newerWork();
    if (r.status !== 204 && r.status !== 404) {
      show({ phase: 'undo_failed', name: item.name, source: current.source, keepFocus: newer });
      return;
    }
    items = items.filter((i) => i.id !== item.id);
    if (r.status === 204) itemCount = Math.max(0, itemCount - 1);
    clearAlert(); // review-round-2.md G3: Undo succeeded
    drawCounter();
    // F3, G9: a newer lookup or form (then, or started while the DELETE ran) is left alone; only Undone is announced.
    if (newer) {
      updateDuplicate();
      show({ phase: 'undone_newer', name: item.name });
      return;
    }
    // Undone: the form comes back filled from what was sent, so a wrong date can be fixed (J36.3).
    dropLookup();
    clearCheck();
    current = { digits: entry.digits, source: entry.source };
    nameInput.value = sent.name;
    dateInput.value = sent.expiry;
    updateDuplicate();
    show({ phase: 'undone', digits: entry.digits ?? '', name: item.name, source: entry.source });
  }

  $('undo').addEventListener('click', () => { onUndo(); });
  toast.addEventListener('focusin', () => undo.pause('focus'));
  toast.addEventListener('focusout', (e) => { if (!toast.contains(e.relatedTarget)) undo.resume('focus'); });
  toast.addEventListener('pointerenter', () => undo.pause('hover'));
  toast.addEventListener('pointerleave', () => undo.resume('hover'));
  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener('pointermove', () => undo.activity());
    doc.addEventListener('keydown', (e) => {
      undo.activity();
      // review-round-2.md G4: also in the EMPTY Barcode number field (where Added puts focus); other text fields and a
      // non-empty Barcode number keep the browser's text undo (change-1 Rule 73).
      const active = doc.activeElement;
      const takes = !isTextField(active) || (active === barcode && barcode.value === '');
      if (isUndoKey(e) && undo.pending && takes) {
        e.preventDefault();
        onUndo();
      }
    });
  }

  async function onAdd() {
    if (adding) return;
    if (paused || running !== null) return; // F1, F8: aria-disabled "Add item" does nothing
    adding = true;
    formAlert.textContent = '';
    clearFieldErrors(doc, ADD_FIELDS);
    const gen = leaveGen;
    const at = { seq: lookupSeq, digits: current.digits, source: current.source, barcode: barcode.value };
    let out;
    try {
      out = await submitItem({ api, raw: { name: nameInput.value, date: dateInput.value } });
    } finally {
      adding = false;
    }
    if (gen !== leaveGen) return; // the person left while the POST ran
    if (out.kind === 'invalid') { showFieldProblems(null, out.errors.name, out.errors.date); return; }
    if (out.kind === 'offline') { poller.reportOffline(); return; } // banner, adding paused, typed values kept
    poller.reportOnline();
    switch (out.kind) {
      case 'added':
        onAdded(out, at);
        return;
      case 'session':
        navigate(sessionEndedPath(SELF)); // Rule 124: no drafts are kept for this page
        return;
      case 'no_household':
        navigate('/no-household');
        return;
      case 'fields':
        showFieldProblems(out.fields, Boolean(out.fields.name), Boolean(out.fields.expiry));
        return;
      case 'refused':
        if (out.code === 'read_only') {
          // ux.md Read-only on add (Conflict C13): camera stopped, scan sections hidden, focus h1, no #status write.
          stopCamera();
          dropLookup();
          show({ phase: 'read_only_add', digits: current.digits ?? '', source: current.source });
          return;
        }
        writeRefusal(formAlert, out.code); // Limit hit on add (and any other 403 code, as /app shows it)
        // review-round-1.md F11: the refusal proves the cap is reached, so the counter shows it (30 of 30 / 1,000).
        if (out.code === 'limit_items') itemCount = Math.max(itemCount, PLANS.free.items);
        if (out.code === 'limit_fair_use') itemCount = Math.max(itemCount, PLANS.household.items);
        if (out.code === 'limit_items' || out.code === 'limit_fair_use') drawCounter();
        nameInput.focus();
        return;
      default:
        formAlert.textContent = ITEMS.saveFailed(out.name); // change-1 Rule 77 save failed
    }
  }

  // The form must never submit natively (CSP form-action 'none').
  $('check-form').addEventListener('submit', (e) => {
    e.preventDefault();
    onAdd();
  });
  nameInput.addEventListener('input', () => {
    if (nameInput.value !== '') clearFieldErrors(doc, ['name']);
    updateDuplicate(); // ux.md J33.1 "on each edit of Name"
  });
  dateInput.addEventListener('input', () => { if (dateInput.value !== '') clearFieldErrors(doc, ['date']); });

  // ---------- camera (Rules 119 to 121) ----------

  /** Rule 120: stop everything at once (read, Stop, error, Added, leaving the page). */
  function stopCamera() {
    attempt += 1;
    if (loop) loop.stop();
    loop = null;
    camera.stopAll();
    mode = null;
    setButton(SCAN.startCamera);
  }

  /** Apply a cameraView row (ux.md camera states; Rules 119 to 123). */
  function showCamera(phase) {
    const v = cameraView({ phase });
    cameraMsg.textContent = v.message;
    setButton(v.buttonText);
    if (v.buttonHidden) button.hidden = true;
    if (v.announce !== null) announce(v.announce);
    if (v.scrollPreview) previewIntoView();
    if (v.scrollMessage) messageIntoView();
    if (v.focus) $(v.focus)?.focus();
  }

  const reducedMotion = () => typeof win.matchMedia === 'function' && win.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /**
   * review-round-1.md F10: the camera errors and the 30 s hint bring #camera-msg into view when it is outside the
   * viewport (the least scroll; instant under prefers-reduced-motion). Focus is not touched. Runs after any focus
   * change of the same state, so the focus scroll cannot undo it.
   */
  function messageIntoView() {
    if (typeof cameraMsg.getBoundingClientRect !== 'function' || typeof cameraMsg.scrollIntoView !== 'function') return;
    const height = Number(win.innerHeight) || 0;
    if (!(height > 0)) return;
    const box = cameraMsg.getBoundingClientRect();
    if (box.top >= 0 && box.bottom <= height) return;
    cameraMsg.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'instant' : 'smooth' });
  }

  /**
   * review-round-2.md G6: when a lookup starts, bring #result ("Looking up ...") into view with the least scroll
   * (instant under prefers-reduced-motion). Focus is not touched.
   */
  function resultIntoView() {
    if (typeof result.scrollIntoView !== 'function') return;
    result.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'instant' : 'smooth' });
  }

  /**
   * Rule S2: when the preview first shows at a phone size, scroll the least amount that brings all of it into view;
   * instant under prefers-reduced-motion. Focus is not touched (it stays on "Stop camera").
   */
  function previewIntoView() {
    if (typeof video.getBoundingClientRect !== 'function' || typeof video.scrollIntoView !== 'function') return;
    const height = Number(win.innerHeight) || 0;
    if (!(height > 0) || video.getBoundingClientRect().bottom <= height) return;
    video.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'instant' : 'smooth' });
  }

  /** Rows 13 to 16: stop, show, announce, focus "Barcode number" (ux.md J28). */
  function cameraProblem(phase) {
    stopCamera();
    showCamera(phase);
  }

  function onCode(digits) {
    stopCamera();
    showCamera('read');
    if (running === digits) return; // the same code is already being looked up
    runLookup(digits, 'camera');
  }

  async function startCamera() {
    const mine = attempt;
    mode = 'starting';
    stoppedByLeave = false;
    showCamera('starting');
    // Rule 119: the decoder loads in parallel with the camera request, on this press only.
    let detectorDone = false;
    const detectorReady = pickDetector({ win, timers, loadVendored: () => loadVendored({ doc, win, timers }) })
      .catch(() => null)
      .finally(() => { detectorDone = true; });
    let decided = false;
    camera.needsPrompt().then((ask) => {
      if (ask && !decided && mine === attempt) showCamera('permission');
    });
    const started = await camera.start();
    decided = true;
    if (mine !== attempt) return;
    if (!started.ok) {
      if (started.state === 'stopped') return;
      cameraProblem(started.state);
      return;
    }
    // Rule 119: "Getting the scanner ready..." while the vendored load is still pending after the stream is ready.
    // review-round-1.md F2: the stream is on, so the button reads "Stop camera" and a press stops it (attempt bump).
    if (!detectorDone) {
      mode = 'loading';
      showCamera('loading');
    } else {
      showCamera('starting');
    }
    const picked = await detectorReady;
    if (mine !== attempt) return;
    if (!picked) { cameraProblem('decoder_failed'); return; }
    mode = 'scanning';
    showCamera('scanning');
    loop = createScanLoop({
      detector: picked.detector,
      video,
      timers,
      onCode: (digits) => { onCode(digits); },
      onHint: () => { if (mode === 'scanning') showCamera('hint'); },
      onFail: () => cameraProblem('decoder_failed'),
    });
    loop.start();
  }

  button.addEventListener('click', () => {
    if (mode === 'scanning' || mode === 'loading') {
      stopCamera();
      showCamera('stopped');
      return;
    }
    if (mode === 'starting') return;
    startCamera();
  });

  /**
   * review-round-1.md F6: a click that navigates this tab away. Fragment-only links (the skip link), modified or
   * non-primary clicks and target=_blank links leave the page where it is, so they do not stop the camera (leaving
   * by any route is still caught by visibilitychange and pagehide).
   */
  function leavesPage(e, a) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return false;
    if (typeof e.button === 'number' && e.button !== 0) return false;
    const target = typeof a.getAttribute === 'function' ? a.getAttribute('target') : null;
    if (target && target.toLowerCase() === '_blank') return false;
    const href = typeof a.getAttribute === 'function' ? a.getAttribute('href') : null;
    if (typeof href === 'string' && href.startsWith('#')) return false;
    return true;
  }

  /** Rule 120: a stop caused by leaving; the return shows row 29 and never restarts the camera. */
  function leaveStop() {
    if (mode === null) return;
    stopCamera();
    stoppedByLeave = true;
  }
  function onReturn() {
    if (!stoppedByLeave || mode !== null) return;
    stoppedByLeave = false;
    showCamera('returned');
  }

  // Rule 120 (privacy): leaving the page ends every track before navigation starts.
  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener('click', (e) => {
      const a = e.target && typeof e.target.closest === 'function' ? e.target.closest('a[href]') : null;
      if (a && leavesPage(e, a)) leaveStop();
    }, true);
    doc.addEventListener('visibilitychange', () => {
      if (doc.visibilityState === 'hidden') leaveStop();
      else if (doc.visibilityState === 'visible') onReturn();
    });
  }
  if (typeof win.addEventListener === 'function') {
    win.addEventListener('pagehide', () => {
      leaveStop();
      undo.flush(); // Rule 125: leaving ends the Undo offer; the item stays and nothing is sent
      leaveGen += 1; // Rule 124 AMEND: answers to requests issued before leaving change nothing
      dropLookup();
    });
    win.addEventListener('pageshow', (e) => {
      if (!e || !e.persisted) return;
      onReturn();
    });
  }

  // ---------- GET /api/me (CSRF token, account menu, eat-first window) ----------
  /** GET /api/me that never rejects: a network failure is status 0 (review-round-1.md F5). */
  function loadMe() {
    return api.loadMe().catch(() => ({ status: 0, body: null }));
  }
  /** Set before createPage awaits it; a lookup pressed earlier waits on it. Replaced when it failed (F5). */
  let meLoaded = null;
  let menuMounted = false;
  function onMe(me) {
    if (me.status !== 200 || !me.body) return;
    const { user } = me.body;
    if (user && Number.isInteger(user.effectiveEatFirstDays)) windowDays = user.effectiveEatFirstDays;
    if (menuMounted) return;
    menuMounted = true;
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

  // ---------- offline banner and adding paused (change 1 Rules 76, 77; ux.md "Our server down") ----------
  const offline = $('offline');
  const offlineText = $('offline-text');
  const setPaused = (on) => {
    paused = on;
    applyAddState(); // review-round-1.md F8: aria-disabled + "Adding is paused..." in its description
  };
  async function pollOnce() {
    let r;
    try {
      r = await api.request('GET', '/api/items');
    } catch {
      return false;
    }
    if (r.status === 200) applyList(r.body);
    else if (r.status === 401) navigate(sessionEndedPath(SELF));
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

  // ux.md No camera at page load: button hidden, text shown, not announced, focus stays on the h1.
  if (!camera.supported) showCamera('unsupported');
  h1.focus();

  meLoaded = loadMe();
  const me = await meLoaded;
  // review-round-1.md F12: like every other 401 on this page.
  if (me.status === 401) { navigate(sessionEndedPath(SELF)); return; }
  if (me.status === 200) {
    if (!me.body?.household) { navigate('/no-household'); return; }
    onMe(me);
  } else if (me.status !== 0) {
    return;
  }
  // review-round-1.md F5: a network failure of GET /api/me does not stop the page: the list load and the poller run.

  // Rule 124: plan, readOnly, itemCount and the items (for duplicates) on open.
  let listed = null;
  try {
    listed = await api.request('GET', '/api/items');
  } catch {
    poller.reportOffline();
  }
  if (listed && listed.status === 401) { navigate(sessionEndedPath(SELF)); return; }
  if (listed && listed.status === 403 && listed.body?.error?.code === 'no_household') { navigate('/no-household'); return; }
  if (listed && listed.status === 200 && applyList(listed.body)) {
    const hh = listed.body.household ?? {};
    const state = openState({ plan, itemCount, readOnly: hh.readOnly === true });
    if (state === 'read_only') {
      // ux.md Read-only on open: the read-only text; typed, camera and check sections hidden; focus h1.
      $('read-only').hidden = false;
      $('typed').hidden = true;
      $('camera').hidden = true;
      check.hidden = true;
      h1.focus();
    } else if (state !== 'open') {
      // ux.md Limit reached on open: the J13 message (+ "Upgrade to Household" on Free); both scan sections hidden.
      const msg = $('limit-reached');
      writeRefusal(msg, state);
      msg.hidden = false;
      $('typed').hidden = true;
      $('camera').hidden = true;
      check.hidden = true;
      h1.focus();
    }
  }
  poller.start();
}

if (typeof document !== 'undefined') createPage();
