// /dev/outbox (ux.md Screens, J15.3; design.md Rules 63, 90, 96). A later ticket adds "Run reminder job now".
import { createApi } from '../api.js';
import { renderOutbox, advanceResultText } from '../outbox-view.js';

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
  return load();
}

createPage();
