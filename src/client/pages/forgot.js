// /forgot (ux.md J5.1, J5.2; design.md Rule 59): the same neutral confirmation whether or not the account exists.
import { createApi } from '../api.js';
import { showProblems, problemItems } from '../forms.js';
import { writeStatus } from '../frame.js';
import { emailProblem } from '../../shared/validate.js';
import { FORGOT, errorMessage } from '../../shared/copy.js';

export function createPage({ doc = document, api = createApi() } = {}) {
  const form = doc.getElementById('forgot-form');
  const email = doc.getElementById('email');
  const sent = doc.getElementById('sent');
  const formError = doc.getElementById('form-error');
  const status = doc.querySelector('[role="status"]');
  const summary = doc.createElement('div');
  const layout = { summary, fieldIds: ['email'], clear: [] };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    formError.hidden = true;
    sent.hidden = true;
    const problem = emailProblem(email.value);
    if (problem) { showProblems(doc, layout, problemItems([{ field: 'email', code: problem }])); return; }
    showProblems(doc, layout, []);
    let r;
    try {
      r = await api.request('POST', '/api/password/forgot', { email: email.value });
    } catch {
      r = { status: 0, body: null };
    }
    if (r.status === 202) {
      sent.hidden = false;
      writeStatus(status, FORGOT.sent);
      return;
    }
    const error = r.body && r.body.error;
    if (r.status === 400 && error && error.fields && error.fields.email) {
      showProblems(doc, layout, problemItems([{ field: 'email', code: error.fields.email.code }]));
      return;
    }
    formError.textContent = errorMessage(error ? error.code : 'server_error');
    formError.hidden = false;
  });
}

createPage();
