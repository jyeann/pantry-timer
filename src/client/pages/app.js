// /app shell (ux.md J2.3, J4.1, J6a; design.md Rules 62, 70). The list, add, edit and Undo arrive with
// T8 to T10; until then the counter shows the empty household a new account starts with.
import { createApi } from '../api.js';
import { readNotice, dropNoticeParam, writeStatus, mountAccountMenu } from '../frame.js';
import { counterText } from '../../shared/plans.js';
import { memberLabel } from '../../shared/people.js';

export async function createPage({
  doc = document,
  api = createApi(),
  navigate = (p) => doc.location.assign(p),
  location = doc.location,
  history = globalThis.history,
} = {}) {
  doc.getElementById('add-form').addEventListener('submit', (e) => e.preventDefault());
  const r = await api.loadMe();
  if (r.status === 401) { navigate('/signin?next=%2Fapp'); return; }
  if (r.status !== 200) return;
  const { user, household } = r.body;
  if (!household) { navigate('/no-household'); return; }

  const h1 = doc.getElementById('household');
  h1.textContent = household.name;
  doc.getElementById('counter').textContent = counterText(household.plan, 0);
  mountAccountMenu({
    doc,
    container: doc.getElementById('account'),
    label: memberLabel(user),
    onSignOut: async () => {
      try { await api.request('DELETE', '/api/session'); } catch { /* signed out locally either way */ }
      navigate('/signin?notice=signed-out');
    },
  });

  const notice = readNotice(location.search, { household: household.name });
  if (notice) {
    const banner = doc.getElementById('welcome');
    doc.getElementById('welcome-text').textContent = notice.text;
    banner.hidden = false;
    doc.getElementById('welcome-close').addEventListener('click', () => { banner.hidden = true; h1.focus(); });
    writeStatus(doc.getElementById('status'), notice.text);
    dropNoticeParam(location, history);
  }
  h1.focus();
}

createPage();
