// /settings/account (ux.md J18 to J20, Screens "/settings/account"; design.md Rules 46, 53, 69, 79, 80, 91, 92).
import { createApi } from '../api.js';
import { mountAccountMenu } from '../frame.js';
import { setFieldError, clearFieldErrors, wireShowHide, wireTypedConfirmation } from '../forms.js';
import { parseWindow, showText } from '../settings-view.js';
import { memberLabel } from '../../shared/people.js';
import { SETTINGS, errorMessage, fieldMessage } from '../../shared/copy.js';

const SELF = '/settings/account';
export const IMPORT_FORCE_KEY = 'pt.import-force';

export async function createPage({
  doc = document,
  api = createApi(),
  navigate = (p) => doc.location.assign(p),
  storage = globalThis.sessionStorage,
} = {}) {
  const $ = (id) => doc.getElementById(id);
  const error = $('error');
  const me = await api.loadMe();
  if (me.status === 401) { navigate(`/signin?next=${encodeURIComponent(SELF)}`); return; }
  if (me.status !== 200) { error.textContent = errorMessage('server_error'); return; }
  const { user, household } = me.body;

  const send = async (method, path, body) => {
    try { return await api.request(method, path, body); } catch { return { status: 0, body: null }; }
  };
  const codeOf = (r) => (r.body && r.body.error ? r.body.error.code : 'server_error');
  const sessionEnded = () => navigate(`/signin?next=${encodeURIComponent(SELF)}&notice=session-ended`);

  mountAccountMenu({
    doc,
    container: $('account'),
    label: memberLabel(user),
    onSignOut: async () => { await send('DELETE', '/api/session'); navigate('/signin?notice=signed-out'); },
  });

  for (const b of doc.querySelectorAll('.pw .show')) wireShowHide(b, b.previousElementSibling);

  // ---------- display name ----------
  const nameInput = $('display-name');
  nameInput.value = user.displayName;
  $('name-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showText($('name-saved'), '');
    const r = await send('PATCH', '/api/me', { displayName: nameInput.value });
    if (r.status === 200) { nameInput.value = r.body.user.displayName; showText($('name-saved'), SETTINGS.saved); return; }
    if (r.status === 401) { sessionEnded(); return; }
    error.textContent = errorMessage(codeOf(r));
  });

  // ---------- Eat-first window (Rule 69) ----------
  const windowInput = $('window');
  const onHousehold = household !== null && household.plan === 'household';
  windowInput.value = String(user.effectiveEatFirstDays);
  if (!onHousehold) {
    windowInput.readOnly = true;
    windowInput.setAttribute('aria-describedby', 'window-locked');
    $('window-locked').hidden = false;
    $('window-save').hidden = true;
  }
  $('window-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!onHousehold) return;
    showText($('window-saved'), '');
    clearFieldErrors(doc, ['window']);
    const days = parseWindow(windowInput.value);
    if (days === null) { setFieldError(doc, 'window', errorMessage('window_range')); windowInput.focus(); return; }
    const r = await send('PATCH', '/api/me', { eatFirstDays: days });
    if (r.status === 200) { showText($('window-saved'), SETTINGS.windowSaved(r.body.user.effectiveEatFirstDays)); return; }
    if (r.status === 401) { sessionEnded(); return; }
    setFieldError(doc, 'window', errorMessage(codeOf(r), undefined, 'eatWindow'));
    windowInput.focus();
  });

  // ---------- import and export (Rules 79, 91, 92) ----------
  if (household) {
    $('import-section').hidden = false;
    $('export-section').hidden = false;
    $('import-again').addEventListener('click', () => {
      try { storage.setItem(IMPORT_FORCE_KEY, '1'); } catch { /* storage blocked */ }
      navigate('/app');
    });
    $('export-csv').addEventListener('click', () => navigate('/api/export.csv'));
    $('export-json').addEventListener('click', () => navigate('/api/export.json'));
  }

  // ---------- password change (Rule 53) ----------
  const current = $('current-password');
  const next = $('new-password');
  $('password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    showText($('password-saved'), '');
    clearFieldErrors(doc, ['current-password', 'new-password']);
    const r = await send('POST', '/api/me/password', { currentPassword: current.value, newPassword: next.value });
    if (r.status === 204) {
      current.value = '';
      next.value = '';
      await api.loadMe(); // the new session has a new CSRF token
      showText($('password-saved'), SETTINGS.passwordChanged);
      return;
    }
    if (r.status === 401) { sessionEnded(); return; }
    const code = codeOf(r);
    if (code === 'wrong_password') { setFieldError(doc, 'current-password', errorMessage(code)); current.focus(); return; }
    if (r.status === 400 && r.body.error.fields && r.body.error.fields.password) {
      const f = r.body.error.fields.password;
      setFieldError(doc, 'new-password', fieldMessage('password', f.code, f.params));
      next.focus();
      return;
    }
    error.textContent = errorMessage(code);
  });

  // ---------- delete account (Rule 46; ux.md J20) ----------
  const confirmInput = $('confirm-email');
  const deletePassword = $('delete-password');
  const deleteAlert = $('delete-alert');
  $('delete-form').addEventListener('submit', (e) => e.preventDefault());
  wireTypedConfirmation({
    doc,
    input: confirmInput,
    button: $('delete'),
    hint: $('confirm-hint'),
    value: user.email,
    mismatch: errorMessage('confirm_mismatch', { email: user.email }),
    onConfirm: async () => {
      deleteAlert.textContent = '';
      clearFieldErrors(doc, ['delete-password']);
      const r = await send('DELETE', '/api/me', { confirmEmail: confirmInput.value, password: deletePassword.value });
      if (r.status === 204) { navigate('/?notice=account-deleted'); return; }
      if (r.status === 401) { sessionEnded(); return; }
      const code = codeOf(r);
      if (code === 'wrong_password') { setFieldError(doc, 'delete-password', errorMessage(code)); deletePassword.focus(); return; }
      if (code === 'confirm_mismatch') { setFieldError(doc, 'confirm-email', errorMessage(code, { email: user.email })); confirmInput.focus(); return; }
      deleteAlert.textContent = errorMessage(code, undefined, 'delete');
    },
  });
}

createPage();
