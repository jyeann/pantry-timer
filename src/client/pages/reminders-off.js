// /reminders/off (ux.md J17.2; design.md Rule 90): the GET changes nothing; this script POSTs the token.
import { createApi } from '../api.js';
import { showText, tokenFrom } from '../settings-view.js';
import { SETTINGS, errorMessage } from '../../shared/copy.js';

export async function createPage({ doc = document, api = createApi(), search = doc.location.search } = {}) {
  const $ = (id) => doc.getElementById(id);
  const token = tokenFrom(search);
  let r = { status: 400, body: { error: { code: 'token_invalid' } } };
  if (token) {
    try { r = await api.request('POST', '/api/reminders/off', { token }); } catch { r = { status: 0, body: null }; }
  }
  $('working').hidden = true;
  if (r.status === 200 && r.body && typeof r.body.email === 'string') {
    showText($('done'), SETTINGS.remindersOffFor(r.body.email));
    return;
  }
  $('error').textContent = errorMessage(r.body && r.body.error ? r.body.error.code : 'server_error', undefined, 'unsubscribe');
}

createPage();
