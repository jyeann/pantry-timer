// /signup (ux.md J2, J3; design.md Rules 48, 49, 80). Browser checks first, then the server checks again.
import { createApi } from '../api.js';
import { showProblems, problemItems, wireShowHide } from '../forms.js';
import { signupProblems } from '../../shared/validate.js';
import { SIGNUP, errorMessage, fieldMessage } from '../../shared/copy.js';

const FIELDS = ['email', 'password', 'terms'];
const IDS = { email: 'email', password: 'password', terms: 'terms' };

export function createPage({ doc = document, api = createApi(), navigate = (p) => doc.location.assign(p) } = {}) {
  const form = doc.getElementById('signup-form');
  const email = doc.getElementById('email');
  const password = doc.getElementById('password');
  const displayName = doc.getElementById('display-name');
  const terms = doc.getElementById('terms');
  const button = doc.getElementById('create');
  const summary = doc.getElementById('summary');
  const formError = doc.getElementById('form-error');
  const takenLinks = doc.getElementById('email-taken-links');
  wireShowHide(form.querySelector('button.show'), password);

  const layout = { summary, fieldIds: FIELDS, clear: [password] };
  const show = (items) => {
    takenLinks.hidden = true;
    formError.hidden = true;
    showProblems(doc, layout, items);
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const values = { email: email.value, password: password.value, agreeTerms: terms.checked };
    const problems = signupProblems(values);
    if (problems.length) { show(problemItems(problems, IDS)); return; }
    show([]);
    button.disabled = true;
    button.textContent = SIGNUP.creating;
    let r;
    try {
      r = await api.request('POST', '/api/users', {
        ...values,
        displayName: displayName.value,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
    } catch {
      r = { status: 0, body: null };
    }
    if (r.status === 201) { navigate('/app?notice=welcome'); return; }
    button.disabled = false;
    button.textContent = SIGNUP.create;
    const error = r.body && r.body.error;
    if (r.status === 409 && error && error.code === 'email_taken') {
      show([{ inputId: 'email', message: fieldMessage('email', 'email_taken') }]);
      takenLinks.hidden = false;
      return;
    }
    if (r.status === 400 && error && error.fields) {
      const fromServer = Object.entries(error.fields).map(([field, f]) => ({ field, code: f.code, params: f.params }));
      show(problemItems(fromServer.filter((p) => FIELDS.includes(p.field)), IDS));
      return;
    }
    formError.textContent = errorMessage(error ? error.code : 'server_error', error && error.params);
    formError.hidden = false;
    password.value = '';
    email.focus();
  });
}

createPage();
