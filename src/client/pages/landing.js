// Landing (ux.md Screens "/": the deleted-account notice, J20.3; design.md Rule 62 notices).
import { readNotice, dropNoticeParam } from '../frame.js';

export function createPage({ doc = document, location = doc.location, history = globalThis.history } = {}) {
  const notice = readNotice(location.search);
  if (!notice) return;
  doc.getElementById('notice-text').textContent = notice.text;
  doc.getElementById('notice').hidden = false;
  dropNoticeParam(location, history);
}

createPage();
