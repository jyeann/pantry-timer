// /dev/outbox (ux.md Screens; design.md Rules 90, 96). Later tickets add "Run reminder job now" and
// "Advance clock to plan end".
import { createApi } from '../api.js';
import { renderOutbox } from '../outbox-view.js';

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
  return load();
}

createPage();
