// /signin (ux.md J4; design.md Rules 56, 61, 62, 80). Notices, the generic wrong-credentials error linked to
// Password with focus on Email, and the rate-limit countdown that speaks only at its start and end.
import { createApi } from '../api.js';
import { setFieldError, clearFieldErrors, wireShowHide } from '../forms.js';
import { createCountdown } from '../countdown.js';
import { readNotice, dropNoticeParam, writeStatus } from '../frame.js';
import { safeNextPath } from '../../shared/paths.js';
import { SIGNIN, errorMessage } from '../../shared/copy.js';

export function createPage({
  doc = document,
  api = createApi(),
  timers = globalThis,
  navigate = (p) => doc.location.assign(p),
  location = doc.location,
  history = globalThis.history,
} = {}) {
  const params = new URLSearchParams(location.search);
  const status = doc.querySelector('[role="status"]');
  const notice = readNotice(location.search);
  if (notice) {
    const el = doc.getElementById('notice');
    el.textContent = notice.text;
    el.hidden = false;
    dropNoticeParam(location, history);
  } else if (params.has('next')) {
    doc.getElementById('notice-signin-required').hidden = false;
  }

  const form = doc.getElementById('signin-form');
  const email = doc.getElementById('email');
  const password = doc.getElementById('password');
  const button = doc.getElementById('submit');
  const rateMessage = doc.getElementById('rate-message');
  const countdownText = doc.getElementById('countdown');
  const formError = doc.getElementById('form-error');
  wireShowHide(form.querySelector('button.show'), password);
  let locked = false;

  const reset = () => {
    clearFieldErrors(doc, ['password']);
    email.removeAttribute('aria-invalid');
    formError.hidden = true;
  };

  function startLock(seconds) {
    locked = true;
    button.disabled = true;
    rateMessage.textContent = SIGNIN.rateLimited;
    rateMessage.hidden = false;
    countdownText.hidden = false;
    writeStatus(status, SIGNIN.rateLimited);
    createCountdown({
      timers,
      seconds,
      onTick: (s) => { countdownText.textContent = SIGNIN.countdown(s); },
      onDone: () => {
        locked = false;
        button.disabled = false;
        countdownText.hidden = true;
        rateMessage.textContent = SIGNIN.canRetry;
        writeStatus(status, SIGNIN.canRetry);
      },
    }).start();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (locked) return;
    reset();
    rateMessage.hidden = true;
    let r;
    try {
      r = await api.request('POST', '/api/session', {
        email: email.value,
        password: password.value,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
    } catch {
      r = { status: 0, body: null };
    }
    if (r.status === 200) { navigate(safeNextPath(params.get('next'))); return; }
    password.value = '';
    const error = r.body && r.body.error;
    if (r.status === 429) {
      const seconds = error && error.params && Number.isInteger(error.params.retryAfterSeconds) ? error.params.retryAfterSeconds : 60;
      startLock(seconds);
      email.focus();
      return;
    }
    if (r.status === 401) {
      setFieldError(doc, 'password', errorMessage('bad_credentials'));
      email.setAttribute('aria-invalid', 'true');
      email.focus();
      return;
    }
    formError.textContent = errorMessage(error ? error.code : 'server_error');
    formError.hidden = false;
    email.focus();
  });
}

createPage();
