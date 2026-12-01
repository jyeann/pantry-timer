// /join/<code> (ux.md J10.3 to J10.6, Screens "/join/<code>"; design.md Rules 59, 61, 64). Open to anyone:
// visitors get "Sign up to join" and "Sign in to join"; a signed-in person joins here, with the typed household
// name when they already belong to another household. Text through textContent only.
import { createApi } from '../api.js';
import { writeStatus, mountAccountMenu } from '../frame.js';
import { setFieldError, wireTypedConfirmation } from '../forms.js';
import { joinTarget } from '../household-view.js';
import { memberLabel } from '../../shared/people.js';
import { JOIN, errorMessage } from '../../shared/copy.js';

export async function createPage({
  doc = document,
  api = createApi(),
  navigate = (p) => doc.location.assign(p),
  location = doc.location,
} = {}) {
  const $ = (id) => doc.getElementById(id);
  const error = $('error');
  const show = (text) => {
    error.textContent = text;
    writeStatus($('status'), text);
  };
  const send = async (method, path, body) => {
    try { return await api.request(method, path, body); } catch { return { status: 0, body: null }; }
  };
  const errOf = (r) => (r.body && r.body.error ? r.body.error : { code: 'server_error' });

  const code = joinTarget(location.pathname);
  if (code === null) { show(errorMessage('invite_invalid')); return; }

  const lookup = await send('GET', `/api/invites/${encodeURIComponent(code)}`);
  if (lookup.status !== 200) {
    const e = errOf(lookup);
    show(errorMessage(e.code, e.params));
    return;
  }
  const { householdName, ownerLabel } = lookup.body;
  $('invited').textContent = JOIN.invited(ownerLabel, householdName);
  $('invited').hidden = false;

  const me = await api.loadMe();
  if (me.status !== 200) {
    $('signup-link').setAttribute('href', `/signup?invite=${encodeURIComponent(code)}`);
    $('signin-link').setAttribute('href', `/signin?next=${encodeURIComponent(`/join/${code}`)}`);
    $('visitor').hidden = false;
    return;
  }

  const { user, household } = me.body;
  mountAccountMenu({
    doc,
    container: $('account'),
    label: memberLabel(user),
    onSignOut: async () => {
      await send('DELETE', '/api/session');
      navigate('/signin?notice=signed-out');
    },
  });

  const form = $('join-form');
  const button = $('join');
  form.hidden = false;
  form.addEventListener('submit', (e) => e.preventDefault());

  async function join(confirmName) {
    error.textContent = '';
    const body = confirmName === undefined ? { code } : { code, confirmName };
    const r = await send('POST', '/api/join', body);
    if (r.status === 200) { navigate('/app?notice=joined'); return; }
    if (r.status === 401) { navigate(`/signin?next=${encodeURIComponent(`/join/${code}`)}`); return; }
    const e = errOf(r);
    if (e.code === 'confirm_mismatch') {
      setFieldError(doc, 'join-name', errorMessage(e.code, e.params));
      $('join-name').focus();
      return;
    }
    show(errorMessage(e.code, e.params));
  }

  if (household) {
    // ux.md J10.5: already in another household; type household B's name (J20 typed-confirmation pattern).
    $('already').textContent = errorMessage('already_in_household', { current: household.name, target: householdName });
    $('already').hidden = false;
    $('confirm-field').hidden = false;
    wireTypedConfirmation({
      doc,
      input: $('join-name'),
      button,
      hint: $('join-name-hint'),
      value: householdName,
      mismatch: errorMessage('confirm_mismatch', { household: householdName }),
      onConfirm: () => join($('join-name').value),
    });
  } else {
    button.addEventListener('click', (e) => {
      e.preventDefault();
      join();
    });
  }
  $('title').focus();
}

createPage();
