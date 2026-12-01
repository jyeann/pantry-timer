// /reset (ux.md J5.4 to J5.6; design.md Rule 58): read the token, remove it from the address bar, keep it in
// memory and check it at once. A used or expired link replaces the form with the J5.5 text.
import { createApi } from '../api.js';
import { showProblems, problemItems, wireShowHide } from '../forms.js';
import { resetProblems } from '../../shared/validate.js';
import { errorMessage } from '../../shared/copy.js';

export function createPage({
  doc = document,
  api = createApi(),
  navigate = (p) => doc.location.assign(p),
  location = doc.location,
  history = globalThis.history,
} = {}) {
  const token = new URLSearchParams(location.search).get('token') ?? '';
  history.replaceState(null, '', location.pathname);

  const form = doc.getElementById('reset-form');
  const password = doc.getElementById('password');
  const confirm = doc.getElementById('confirm');
  const invalid = doc.getElementById('invalid');
  const formError = doc.getElementById('form-error');
  const summary = doc.getElementById('summary');
  const [showNew, showConfirm] = form.querySelectorAll('button.show');
  wireShowHide(showNew, password);
  wireShowHide(showConfirm, confirm);
  const layout = { summary, fieldIds: ['password', 'confirm'], clear: [password, confirm] };

  const showInvalid = () => {
    form.hidden = true;
    summary.hidden = true;
    invalid.hidden = false;
  };

  if (!token) showInvalid();
  else {
    api.request('POST', '/api/password/reset/check', { token })
      .then((r) => { if (r.status !== 200) showInvalid(); })
      .catch(() => { formError.textContent = errorMessage('server_error'); formError.hidden = false; });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formError.hidden = true;
    const values = { password: password.value, confirm: confirm.value };
    const problems = resetProblems(values);
    if (problems.length) { showProblems(doc, layout, problemItems(problems)); return; }
    showProblems(doc, layout, []);
    let r;
    try {
      r = await api.request('POST', '/api/password/reset', { token, ...values });
    } catch {
      r = { status: 0, body: null };
    }
    if (r.status === 204) { navigate('/signin?notice=password-changed'); return; }
    const error = r.body && r.body.error;
    if (error && error.code === 'token_invalid') { showInvalid(); return; }
    if (r.status === 400 && error && error.fields) {
      const fromServer = Object.entries(error.fields).map(([field, f]) => ({ field, code: f.code, params: f.params }));
      showProblems(doc, layout, problemItems(fromServer));
      return;
    }
    formError.textContent = errorMessage(error ? error.code : 'server_error');
    formError.hidden = false;
  });
}

createPage();
