// /dev/outbox (ux.md Screens, J15.3, J16; design.md Rules 63, 89, 90, 96).
import { createApi } from '../api.js';
import { renderOutbox, advanceResultText, reminderResultText } from '../outbox-view.js';

export function createPage({ doc = document, api = createApi() } = {}) {
  const els = { list: doc.getElementById('messages'), empty: doc.getElementById('empty') };
  const load = async () => {
    const r = await api.request('GET', '/dev/api/outbox');
    renderOutbox(doc, els, r.status === 200 && r.body ? r.body.messages : []);
  };
  doc.getElementById('clear').addEventListener('click', async () => {
    await api.request('POST', '/dev/api/outbox/clear');
    await load();
  });
  const result = doc.getElementById('dev-result');
  doc.getElementById('advance').addEventListener('click', async () => {
    let r;
    try {
      await api.loadMe(); // session and CSRF token (Rules 63, 96)
      r = await api.request('POST', '/dev/api/clock/advance-to-plan-end');
    } catch {
      r = { status: 0, body: null };
    }
    result.textContent = advanceResultText(r);
    result.hidden = false;
    const status = doc.getElementById('status');
    if (status) status.textContent = result.textContent;
  });
  // Rule 89: forced run; the result line is visible text (the status region would repeat it).
  doc.getElementById('remind').addEventListener('click', async () => {
    let r;
    try { r = await api.request('POST', '/dev/api/reminders/run'); } catch { r = { status: 0, body: null }; }
    result.textContent = reminderResultText(r);
    result.hidden = false;
    await load();
  });
  return load();
}

createPage();
