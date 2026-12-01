// /signin page entry (design.md Rule 62, ux.md J4.2). This ticket only shows the signed-out notice;
// the sign-in form arrives with T6.

/**
 * Show "Sign in to see your household list." when the visitor was sent here from a session page (?next=...).
 * @param {{doc?: Document, search?: string}} [options]
 */
export function createPage({ doc = document, search = doc.location.search } = {}) {
  const params = new URLSearchParams(search);
  const notice = doc.getElementById('notice-signin-required');
  if (notice && params.has('next')) notice.hidden = false;
}

createPage();
