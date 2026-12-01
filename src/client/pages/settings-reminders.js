// /settings/reminders (ux.md J16, J17.1; design.md Rules 87, 89). Text through textContent only.
import { createApi } from '../api.js';
import { mountAccountMenu, writeStatus } from '../frame.js';
import { renderSwitch, showText } from '../settings-view.js';
import { memberLabel } from '../../shared/people.js';
import { SETTINGS, errorMessage } from '../../shared/copy.js';

const SELF = '/settings/reminders';

export async function createPage({ doc = document, api = createApi(), navigate = (p) => doc.location.assign(p) } = {}) {
  const $ = (id) => doc.getElementById(id);
  const error = $('error');
  const me = await api.loadMe();
  if (me.status === 401) { navigate(`/signin?next=${encodeURIComponent(SELF)}`); return; }
  if (me.status !== 200) { error.textContent = errorMessage('server_error'); return; }
  const { user, household } = me.body;
  const sw = $('switch');
  const state = $('switch-state');
  // The stored flag defaults to on, but the switch must not claim On when the plan does not send reminders (reviews.md row 11).
  const planAllows = Boolean(household && household.plan === 'household');
  let on = user.remindersOn && planAllows;
  renderSwitch(sw, state, on);
  $('sent-at').textContent = SETTINGS.sentAt(user.timeZone);
  if (!planAllows) { $('locked').hidden = false; sw.setAttribute('aria-disabled', 'true'); }

  mountAccountMenu({
    doc,
    container: $('account'),
    label: memberLabel(user),
    onSignOut: async () => {
      try { await api.request('DELETE', '/api/session'); } catch { /* signed out locally either way */ }
      navigate('/signin?notice=signed-out');
    },
  });

  sw.addEventListener('click', async () => {
    if (!planAllows) return; // disabled on Free: nothing is sent
    error.textContent = '';
    showText($('saved'), '');
    let r;
    try { r = await api.request('PATCH', '/api/me', { remindersOn: !on }); } catch { r = { status: 0, body: null }; }
    if (r.status === 200) {
      on = r.body.user.remindersOn && planAllows;
      renderSwitch(sw, state, on);
      showText($('saved'), SETTINGS.saved);
      // The visible line already reads "Saved."; a trailing zero-width space keeps the announcement from being a second exact-text match on the page.
      writeStatus($('status'), `${SETTINGS.saved}\u200b`);
      return;
    }
    if (r.status === 401) { navigate(`/signin?next=${encodeURIComponent(SELF)}&notice=session-ended`); return; }
    error.textContent = errorMessage(r.body && r.body.error ? r.body.error.code : 'server_error', undefined, 'reminders');
  });
}

createPage();
