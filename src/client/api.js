// fetch wrapper (design.md Module layout): same-origin root-relative paths only, JSON bodies, the CSRF header
// from GET /api/me on writes (Rule 55). Network failures reject; callers decide what to show.

const WRITE = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

/**
 * @param {{fetchImpl?: typeof fetch}} [options]
 */
export function createApi({ fetchImpl = (...args) => globalThis.fetch(...args) } = {}) {
  let csrfToken = null;

  /**
   * @param {string} method
   * @param {string} path root-relative, e.g. /api/me
   * @param {unknown} [body] sent as JSON when given
   * @param {Record<string, string>} [headers]
   * @param {{keepalive?: boolean}} [options] keepalive: the request may outlive the page (pagehide, Rule 103)
   * @returns {Promise<{status: number, ok: boolean, body: any, headers: Headers}>}
   */
  async function request(method, path, body, headers = {}, { keepalive = false } = {}) {
    if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) throw new TypeError('same-origin paths only');
    const h = { Accept: 'application/json', ...headers };
    if (WRITE.has(method) && csrfToken) h['X-CSRF-Token'] = csrfToken;
    if (body !== undefined) h['Content-Type'] = 'application/json';
    const init = {
      method,
      headers: h,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
    };
    if (keepalive) init.keepalive = true;
    const res = await fetchImpl(path, init);
    const text = await res.text();
    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch { data = null; }
    }
    return { status: res.status, ok: res.ok, body: data, headers: res.headers };
  }

  return {
    request,
    /** GET /api/me and keep its CSRF token for later writes. */
    async loadMe() {
      const r = await request('GET', '/api/me');
      if (r.status === 200 && r.body && typeof r.body.csrfToken === 'string') csrfToken = r.body.csrfToken;
      return r;
    },
    get csrfToken() { return csrfToken; },
  };
}
