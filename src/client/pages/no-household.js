// /no-household (ux.md J11.3, Screens "/no-household"; design.md Rules 39, 62). Text through textContent only.
import { createApi } from '../api.js';
import { mountAccountMenu } from '../frame.js';
import { memberLabel } from '../../shared/people.js';
import { NO_HOUSEHOLD, errorMessage } from '../../shared/copy.js';

export async function createPage({ doc = document, api = createApi(), navigate = (p) => doc.location.assign(p) } = {}) {
  const $ = (id) => doc.getElementById(id);
  const send = async (method, path, body) => {
    try { return await api.request(method, path, body); } catch { return { status: 0, body: null }; }
  };

  const me = await api.loadMe();
  if (me.status === 401) { navigate('/signin?next=%2Fno-household'); return; }
  if (me.status !== 200) { $('error').textContent = errorMessage('server_error'); return; }
  const { user, household, formerHousehold } = me.body;
  if (household) { navigate('/app'); return; }
  $('message').textContent = NO_HOUSEHOLD.message(formerHousehold ? formerHousehold.name : '');

  $('start').addEventListener('click', async () => {
    $('error').textContent = '';
    const r = await send('POST', '/api/households');
    if (r.status === 201 || r.status === 409) { navigate('/app'); return; }
    if (r.status === 401) { navigate('/signin?next=%2Fno-household&notice=session-ended'); return; }
    $('error').textContent = errorMessage(r.body && r.body.error ? r.body.error.code : 'server_error');
  });

  mountAccountMenu({
    doc,
    container: $('account'),
    label: memberLabel(user),
    onSignOut: async () => {
      await send('DELETE', '/api/session');
      navigate('/signin?notice=signed-out');
    },
  });
  $('title').focus();
}

createPage();
