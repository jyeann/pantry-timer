// /app list page (ux.md J2.3, J4.6, J6a, J6b, J7; design.md Rules 62, 68, 70 to 75, 77, 78, 103).
// Wires the API, the list view, the Undo timer and the drafts. Text reaches the DOM through textContent only.
import { createApi } from '../api.js';
import { readNotice, dropNoticeParam, writeStatus, mountAccountMenu, announcesNotice } from '../frame.js';
import { setFieldError, clearFieldErrors } from '../forms.js';
import { renderList, buildEditRow, findButton, rowPhrase, insertItem } from '../list-view.js';
import { createUndo, isTextField, isUndoKey } from '../undo.js';
import { saveDrafts, takeDrafts, sessionEndedPath } from '../drafts.js';
import { submitItem } from '../add-item.js';
import { todayIso, resetDateFormatters } from '../../dates.js';
import { validateInput, focusAfterRemove, NAME_ERROR, DATE_ERROR } from '../../items.js';
import { counterText, limitSuffix, limitWarning, extraMembersNotice } from '../../shared/plans.js';
import { memberLabel } from '../../shared/people.js';
import { ITEMS, IMPORT, SYNC, errorMessage } from '../../shared/copy.js';
import { createPoller, updatedMinutes } from '../poll.js';
import { createAnnouncer } from '../announcer.js';
import { diffLists } from '../../shared/sync-summary.js';
import { readLocalList, shouldOffer, describeImport, setFlag, removeLocalCopy, DISMISSED_KEY, IMPORTED_KEY } from '../import-panel.js';

const IMPORT_FORCE_KEY = 'pt.import-force'; // set by "Import list from this browser" in /settings/account

const SKELETON_DELAY_MS = 300; // Rule 77
const ADD_FIELDS = ['name', 'date'];
const EDIT_FIELDS = ['edit-name', 'edit-date'];

export async function createPage({
  doc = document,
  api = createApi(),
  navigate = (p) => doc.location.assign(p),
  location = doc.location,
  history = globalThis.history,
  timers = globalThis,
  now = () => new Date(),
  storage = globalThis.sessionStorage,
  win = globalThis,
  localStore = globalThis.localStorage,
  crypto = globalThis.crypto,
} = {}) {
  const $ = (id) => doc.getElementById(id);
  const form = $('add-form');
  const nameInput = $('name');
  const dateInput = $('date');
  const addError = $('add-error');
  const addAlert = $('add-alert');
  const list = $('list');
  const section = $('list-section');
  const skeleton = $('skeleton');
  const listMessage = $('list-message');
  const listAlert = $('list-alert');
  const toast = $('toast');
  const status = $('status');
  const h1 = $('household');

  let ready = false;
  /** Adds run one after another so ids keep the order they were typed in (base Rule 10). */
  let addQueue = Promise.resolve();
  let items = [];
  let sortedIds = [];
  let plan = 'free';
  let readOnly = false;
  let windowDays = 3;
  /** @type {null | ReturnType<typeof buildEditRow> & {id: number}} */
  let editing = null;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!ready) return;
    const raw = { name: nameInput.value, date: dateInput.value };
    addQueue = addQueue.then(() => onAdd(raw));
  });

  // Rule 77: the skeleton appears only when data is slow.
  const skeletonTimer = timers.setTimeout(() => {
    skeleton.hidden = false;
    section.setAttribute('aria-busy', 'true');
  }, SKELETON_DELAY_MS);
  const loaded = () => {
    timers.clearTimeout(skeletonTimer);
    skeleton.hidden = true;
    section.removeAttribute('aria-busy');
  };

  const me = await api.loadMe();
  if (me.status === 401) { navigate('/signin?next=%2Fapp'); return; }
  if (me.status !== 200) return;
  const { user, household } = me.body;
  if (!household) { navigate('/no-household'); return; }
  windowDays = user.effectiveEatFirstDays;
  h1.textContent = household.name;

  const listed = await api.request('GET', '/api/items');
  loaded();
  if (listed.status === 401) { navigate('/signin?next=%2Fapp'); return; }
  if (listed.status === 403) { navigate('/no-household'); return; }
  if (listed.status !== 200) return;
  items = listed.body.items;
  let etag = listed.headers && typeof listed.headers.get === 'function' ? listed.headers.get('ETag') : null;
  let knownVersion = listed.body.version;
  let lastOk = now().getTime();
  /** Ids removed in this tab (Undo pending or sent): a poll never shows them again. */
  const hiddenIds = new Set();
  plan = listed.body.household.plan;
  readOnly = listed.body.household.readOnly;
  form.hidden = readOnly;
  $('read-only').hidden = !readOnly;

  const announce = (text) => writeStatus(status, text);
  const today = () => todayIso(now());
  function draw() {
    sortedIds = renderList(list, items, { today: today(), windowDays, readOnly, editing });
    $('counter').textContent = counterText(plan, items.length);
    const warning = limitWarning(plan, items.length); // Rule 70
    $('limit-warning').textContent = warning;
    $('limit-warning').hidden = warning === '';
  }
  function focusTarget(target) {
    const b = target.kind === 'remove' ? findButton(list, 'remove', target.id) : null;
    (b ?? nameInput).focus();
  }

  // ---------- session ended (Rule 78) ----------
  function sessionEnded() {
    saveDrafts(storage, {
      add: { name: nameInput.value, date: dateInput.value },
      edit: editing ? { id: editing.id, name: editing.name.value, date: editing.date.value } : null,
    });
    navigate(sessionEndedPath('/app'));
  }

  // ---------- add (Rule 72) ----------
  function showAddError(code) {
    addError.textContent = errorMessage(code);
    if (code === 'limit_items') {
      const a = doc.createElement('a');
      a.setAttribute('href', '/settings/plan');
      a.textContent = ITEMS.upgradeLink;
      addError.append(' ', a);
    }
    addError.hidden = false;
    form.setAttribute('aria-describedby', 'add-error');
    announce(errorMessage(code));
  }
  function clearAddMessages() {
    addError.hidden = true;
    addError.textContent = '';
    form.removeAttribute('aria-describedby');
    addAlert.textContent = '';
  }
  function showFieldProblems(ids, fields, nameErr, dateErr) {
    clearFieldErrors(doc, ids);
    if (nameErr) setFieldError(doc, ids[0], fields?.name?.message ?? NAME_ERROR);
    if (dateErr) setFieldError(doc, ids[1], fields?.expiry?.message ?? DATE_ERROR);
    $(nameErr ? ids[0] : ids[1]).focus();
  }

  /**
   * Rule 72 via the shared add path (ADR-0016): submitItem validates and POSTs; this maps each outcome to
   * /app's texts, focus and drafts exactly as before the extraction.
   * @param {{name: string, date: string}} raw the field values when Add was pressed
   */
  async function onAdd(raw) {
    clearAddMessages();
    // Field errors are cleared before the request starts; an invalid outcome sets them again (as before).
    clearFieldErrors(doc, ADD_FIELDS);
    const out = await submitItem({ api, raw });
    if (out.kind === 'invalid') { showFieldProblems(ADD_FIELDS, null, out.errors.name, out.errors.date); return; }
    if (out.kind === 'offline') {
      poller.reportOffline(); // Rule 77: banner, adding paused, typed input kept
      return;
    }
    poller.reportOnline();
    if (out.kind === 'added') {
      const { item, itemCount } = out;
      knownVersion = Math.max(knownVersion, out.version);
      items = insertItem(items, item);
      draw();
      // Clear only what was sent: values typed while the request ran are kept.
      const untouched = nameInput.value === raw.name && dateInput.value === raw.date;
      if (untouched) {
        nameInput.value = '';
        dateInput.value = '';
      }
      announce(ITEMS.added(item.name, rowPhrase(item.expiry, today(), windowDays), limitSuffix(plan, itemCount)));
      if (untouched) nameInput.focus();
    } else if (out.kind === 'session') {
      sessionEnded();
    } else if (out.kind === 'fields') {
      const f = out.fields;
      showFieldProblems(ADD_FIELDS, f, Boolean(f.name), Boolean(f.expiry));
    } else if (out.kind === 'no_household') {
      navigate('/no-household');
    } else if (out.kind === 'refused') {
      showAddError(out.code);
      nameInput.focus();
    } else {
      addAlert.textContent = ITEMS.saveFailed(out.name); // Rule 77
    }
  }
  for (const [input, id] of [[nameInput, 'name'], [dateInput, 'date']]) {
    input.addEventListener('input', () => { if (input.value !== '') clearFieldErrors(doc, [id]); });
  }

  // ---------- remove and Undo (Rule 73, Rule 103) ----------
  const showToast = (name) => {
    $('toast-text').textContent = ITEMS.removedToast(name);
    toast.hidden = false;
  };
  const hideToast = () => { toast.hidden = true; };

  async function sendDelete(item, keepalive) {
    let r;
    try {
      r = await api.request('DELETE', `/api/items/${item.id}`, undefined, {}, { keepalive });
    } catch {
      r = { status: 0, body: null };
    }
    if (keepalive || r.status === 204 || r.status === 404) return;
    if (r.status === 401) { sessionEnded(); return; }
    if (r.status === 403 && r.body?.error?.code === 'no_household') { navigate('/no-household'); return; }
    // Not removed on the server: show the row again (Rule 77 save failed).
    hiddenIds.delete(item.id);
    items = insertItem(items, item);
    draw();
    listAlert.textContent = ITEMS.saveFailed(item.name);
  }

  const undo = createUndo({
    timers,
    onCommit: (entry, how) => {
      hideToast();
      sendDelete(entry.item, how === 'flush');
    },
  });

  function onRemove(id) {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    const target = focusAfterRemove(sortedIds, id);
    undo.start({ item });
    hiddenIds.add(id);
    items = items.filter((i) => i.id !== id);
    listAlert.textContent = '';
    draw();
    showToast(item.name);
    announce(ITEMS.removedStatus(item.name));
    focusTarget(target);
  }

  function onUndo() {
    const entry = undo.undo();
    if (!entry) return;
    hideToast();
    hiddenIds.delete(entry.item.id);
    items = insertItem(items, entry.item);
    draw();
    announce(ITEMS.restored(entry.item.name));
    (findButton(list, 'remove', entry.item.id) ?? nameInput).focus();
  }

  $('undo').addEventListener('click', onUndo);
  toast.addEventListener('focusin', () => undo.pause('focus'));
  toast.addEventListener('focusout', (e) => { if (!toast.contains(e.relatedTarget)) undo.resume('focus'); });
  toast.addEventListener('pointerenter', () => undo.pause('hover'));
  toast.addEventListener('pointerleave', () => undo.resume('hover'));
  doc.addEventListener('pointermove', () => undo.activity());
  doc.addEventListener('keydown', (e) => {
    undo.activity();
    if (isUndoKey(e) && undo.pending && !isTextField(doc.activeElement)) {
      e.preventDefault();
      onUndo();
    }
  });
  win.addEventListener('pagehide', () => { undo.flush(); });

  // ---------- edit (Rule 74) ----------
  function openEdit(id, values) {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    editing = { id, ...buildEditRow(doc, item, values) };
    const current = editing;
    current.form.addEventListener('submit', (e) => { e.preventDefault(); onSave(current); });
    current.cancel.addEventListener('click', () => closeEdit(current));
    current.form.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); closeEdit(current); }
    });
    draw();
    current.name.focus();
  }

  function closeEdit(current) {
    if (editing !== current) return;
    editing = null;
    draw();
    (findButton(list, 'edit', current.id) ?? nameInput).focus();
  }

  async function onSave(current) {
    if (editing !== current) return;
    current.error.textContent = '';
    current.error.hidden = true;
    const v = validateInput(current.name.value, current.date.value);
    if (!v.ok) { showFieldProblems(EDIT_FIELDS, null, v.errors.name, v.errors.date); return; }
    clearFieldErrors(doc, EDIT_FIELDS);
    let r;
    try {
      r = await api.request('PATCH', `/api/items/${current.id}`, { name: v.name, expiry: v.expiry });
    } catch {
      r = { status: 0, body: null };
    }
    if (editing !== current) return;
    const code = r.body && r.body.error ? r.body.error.code : null;
    if (r.status === 200) {
      const { item } = r.body;
      knownVersion = Math.max(knownVersion, r.body.version);
      items = insertItem(items, item);
      editing = null;
      draw();
      announce(ITEMS.saved(item.name, rowPhrase(item.expiry, today(), windowDays)));
      (findButton(list, 'edit', item.id) ?? nameInput).focus();
    } else if (r.status === 401) {
      sessionEnded();
    } else if (r.status === 400 && r.body?.error?.fields) {
      const f = r.body.error.fields;
      showFieldProblems(EDIT_FIELDS, f, Boolean(f.name), Boolean(f.expiry));
    } else if (r.status === 410 || r.status === 404) {
      // J7.4: visible text, then the row disappears.
      const target = focusAfterRemove(sortedIds, current.id);
      items = items.filter((i) => i.id !== current.id);
      editing = null;
      draw();
      listMessage.textContent = ITEMS.itemRemoved;
      listMessage.hidden = false;
      announce(ITEMS.itemRemoved);
      focusTarget(target);
    } else if (r.status === 403 && code === 'no_household') {
      navigate('/no-household');
    } else {
      current.error.textContent = r.status === 403 && code ? errorMessage(code) : ITEMS.saveFailed(v.name);
      current.error.hidden = false;
    }
  }

  list.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest('button') : null;
    if (!b || !list.contains(b) || !b.hasAttribute('data-id')) return;
    const id = Number(b.getAttribute('data-id'));
    listMessage.hidden = true;
    if (b.classList.contains('remove')) onRemove(id);
    else if (b.classList.contains('edit')) openEdit(id);
  });

  // Base Rule 23: a fresh today when the tab becomes visible again.
  doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState !== 'visible') return;
    const active = doc.activeElement;
    const kind = active && active.matches?.('#list button.remove') ? 'remove' : active && active.matches?.('#list button.edit') ? 'edit' : null;
    const id = kind ? Number(active.getAttribute('data-id')) : null;
    resetDateFormatters();
    draw();
    if (kind) findButton(list, kind, id)?.focus();
  });

  // ---------- frame, notices, drafts ----------
  mountAccountMenu({
    doc,
    container: $('account'),
    label: memberLabel(user),
    onSignOut: async () => {
      undo.flush();
      try { await api.request('DELETE', '/api/session'); } catch { /* signed out locally either way */ }
      navigate('/signin?notice=signed-out');
    },
  });

  draw();
  ready = true;

  // ---------- sync (Rules 76, 77) ----------
  const syncLine = $('sync-line');
  const drawSyncLine = () => {
    const min = updatedMinutes(lastOk, now().getTime());
    syncLine.textContent = min === 0 ? SYNC.updatedNow : SYNC.updatedAgo(min);
  };
  drawSyncLine();
  const announcer = createAnnouncer({ now: () => now().getTime(), timers, write: announce });

  /** Apply a newer server list without moving focus; changes from others go to the announcer. */
  function applyServerList(body, { quiet = false } = {}) {
    if (body.version < knownVersion) return; // older than this tab's own last write
    knownVersion = body.version;
    const next = body.items.filter((i) => !hiddenIds.has(i.id));
    const changes = diffLists(items, next);
    plan = body.household.plan;
    readOnly = body.household.readOnly;
    form.hidden = readOnly;
    $('read-only').hidden = !readOnly;
    if (!changes.length) { draw(); return; }
    const active = doc.activeElement;
    const kind = active && active.matches?.('#list button.remove') ? 'remove' : active && active.matches?.('#list button.edit') ? 'edit' : null;
    const focusId = kind ? Number(active.getAttribute('data-id')) : null;
    items = next;
    if (editing && !items.some((i) => i.id === editing.id)) editing = null;
    draw(); // an open edit row is kept with its typed values (renderList reuses it)
    if (kind) findButton(list, kind, focusId)?.focus();
    if (!quiet) announcer.push(changes);
  }

  async function pollOnce() {
    let r;
    try {
      r = await api.request('GET', '/api/items', undefined, etag ? { 'If-None-Match': etag } : {});
    } catch {
      return false;
    }
    if (r.status === 200 || r.status === 304) {
      lastOk = now().getTime();
      drawSyncLine();
    }
    if (r.status === 200 && r.body) {
      etag = r.headers && typeof r.headers.get === 'function' ? r.headers.get('ETag') : null;
      applyServerList(r.body);
    } else if (r.status === 401) {
      sessionEnded();
    } else if (r.status === 403 && r.body?.error?.code === 'no_household') {
      navigate('/no-household');
    }
    return true;
  }

  const offline = $('offline');
  const offlineText = $('offline-text');
  const addButton = $('add-button');
  const setPaused = (paused) => {
    addButton.disabled = paused;
    $('add-paused').hidden = !paused;
  };
  const poller = createPoller({
    timers,
    doc,
    poll: pollOnce,
    onTick: drawSyncLine,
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
  poller.start();

  // ---------- import a base-app list (Rule 79, J8) ----------
  let force = false;
  try {
    force = storage.getItem(IMPORT_FORCE_KEY) === '1';
    storage.removeItem(IMPORT_FORCE_KEY);
  } catch { /* storage blocked */ }
  const local = localStore ? readLocalList(localStore) : { unreadable: false, items: [] };
  let importFocus = false;
  if (!readOnly && localStore && shouldOffer(localStore, local, force)) {
    importFocus = force;
    const panel = $('import-panel');
    const view = describeImport({ local, plan, serverCount: items.length, household: household.name });
    const go = $('import-go');
    const plans = $('import-plans');
    const importAlert = $('import-alert');
    $('import-body').textContent = view.body;
    if (view.unreadable) {
      go.hidden = true;
    } else {
      go.textContent = view.button;
      go.hidden = view.fit === 0;
      if (view.limit) {
        $('import-limit').textContent = view.limit;
        $('import-limit').hidden = false;
        plans.hidden = false;
      }
    }
    panel.hidden = false;
    const key = crypto && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `import-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    go.addEventListener('click', async () => {
      importAlert.textContent = '';
      let r;
      try {
        r = await api.request('POST', '/api/items/import', { items: view.items }, { 'Idempotency-Key': key });
      } catch {
        poller.reportOffline();
        return;
      }
      if (r.status === 401) { sessionEnded(); return; }
      if (r.status !== 201) {
        importAlert.textContent = errorMessage(r.body && r.body.error ? r.body.error.code : 'server_error');
        return;
      }
      setFlag(localStore, IMPORTED_KEY);
      $('import-actions').hidden = true;
      $('import-limit').hidden = true;
      const done = $('import-done');
      done.textContent = IMPORT.done(r.body.imported);
      done.hidden = false;
      $('import-remove').hidden = false;
      done.focus();
      etag = null;
      const fresh = await api.request('GET', '/api/items').catch(() => null);
      if (fresh && fresh.status === 200) {
        etag = fresh.headers && typeof fresh.headers.get === 'function' ? fresh.headers.get('ETag') : null;
        applyServerList(fresh.body, { quiet: true });
      }
    });
    plans.addEventListener('click', () => navigate('/settings/plan'));
    $('import-later').addEventListener('click', () => {
      setFlag(localStore, DISMISSED_KEY);
      panel.hidden = true;
      h1.focus();
    });
    $('import-remove').addEventListener('click', () => {
      removeLocalCopy(localStore);
      $('import-remove').hidden = true;
      const done = $('import-done');
      done.textContent = IMPORT.removed;
      done.focus();
    });
  }

  // ux.md J15.4: the owner of a Free household with extra members (count from GET /api/household; unknown = no note).
  if (plan === 'free' && household.role === 'owner') {
    api.request('GET', '/api/household').then((h) => {
      if (h.status !== 200 || !h.body || !Array.isArray(h.body.members)) return;
      const text = extraMembersNotice({ plan, role: household.role, memberCount: h.body.members.length });
      $('extra-members').textContent = text;
      $('extra-members').hidden = text === '';
    }, () => {});
  }

  const notice = readNotice(location.search, { household: household.name });
  if (notice) {
    const banner = $('welcome');
    $('welcome-text').textContent = notice.text;
    banner.hidden = false;
    $('welcome-close').addEventListener('click', () => { banner.hidden = true; h1.focus(); });
    if (announcesNotice(notice.key)) announce(notice.text);
    dropNoticeParam(location, history);
  }

  // Rule 64: the sign-up invite had become invalid, so the person got their own household instead.
  let inviteInvalid = null;
  try {
    inviteInvalid = storage.getItem('pt.invite-invalid');
    storage.removeItem('pt.invite-invalid');
  } catch { /* storage blocked */ }
  if (inviteInvalid) {
    let params = {};
    try { params = JSON.parse(inviteInvalid) ?? {}; } catch { params = {}; }
    $('invite-invalid').textContent = errorMessage('invite_invalid', typeof params.ownerLabel === 'string' ? { ownerLabel: params.ownerLabel } : undefined);
    $('invite-invalid').hidden = false;
  }

  const drafts = takeDrafts(storage);
  if (drafts && drafts.add) {
    nameInput.value = drafts.add.name;
    dateInput.value = drafts.add.date;
  }
  if (drafts && drafts.edit && !readOnly && items.some((i) => i.id === drafts.edit.id)) {
    openEdit(drafts.edit.id, { name: drafts.edit.name, date: drafts.edit.date });
  } else if (importFocus) {
    $('import-h').setAttribute('tabindex', '-1');
    $('import-h').focus();
  } else {
    h1.focus();
  }
}

createPage();
