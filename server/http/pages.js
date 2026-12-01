// Page table and redirects (design.md Rule 62). Pages are static shells; a page that is not built yet is a 404.

/**
 * access: 'open' | 'session' | 'dev' (development and test only, Rule 96). member: needs a household (Rule 62).
 * @type {ReadonlyArray<{pattern: string, page: string, access: 'open' | 'session' | 'dev', member?: boolean}>}
 */
export const PAGES = Object.freeze([
  { pattern: '/', page: 'index', access: 'open' },
  { pattern: '/signup', page: 'signup', access: 'open' },
  { pattern: '/signin', page: 'signin', access: 'open' },
  { pattern: '/forgot', page: 'forgot', access: 'open' },
  { pattern: '/reset', page: 'reset', access: 'open' },
  { pattern: '/join/:code', page: 'join', access: 'open' },
  { pattern: '/reminders/off', page: 'reminders-off', access: 'open' },
  { pattern: '/terms', page: 'terms', access: 'open' },
  { pattern: '/privacy', page: 'privacy', access: 'open' },
  { pattern: '/app', page: 'app', access: 'session', member: true },
  { pattern: '/app/items/:id', page: 'app-item', access: 'session', member: true },
  { pattern: '/app/scan', page: 'app-scan', access: 'session', member: true },
  { pattern: '/settings/account', page: 'settings-account', access: 'session' },
  { pattern: '/settings/household', page: 'settings-household', access: 'session', member: true },
  { pattern: '/settings/plan', page: 'settings-plan', access: 'session', member: true },
  { pattern: '/settings/reminders', page: 'settings-reminders', access: 'session' },
  { pattern: '/checkout', page: 'checkout', access: 'session', member: true },
  { pattern: '/no-household', page: 'no-household', access: 'session' },
  { pattern: '/dev/outbox', page: 'outbox', access: 'dev' },
]);

/** Constant redirects that take no input (Rule 62). */
const REDIRECTS = Object.freeze({ '/settings': '/settings/account' });

const SEGMENT = /^[^/]+$/;

function matchPattern(pattern, pathname) {
  const want = pattern.split('/');
  const got = pathname.split('/');
  if (want.length !== got.length) return false;
  return want.every((w, i) => (w.startsWith(':') ? SEGMENT.test(got[i]) : w === got[i]));
}

export const NOT_FOUND = Object.freeze({ page: 'not-found', route: null, status: 404 });

/**
 * @param {string} pathname
 * @param {{session: {householdId: number | null} | null, hasPage: (name: string) => boolean, dev?: boolean,
 *   itemIsLive?: (id: string) => boolean}} ctx itemIsLive: is this /app/items/:id a live item of the viewer's household
 * @returns {{page: string, route: string | null, status: number} | {redirect: string, route: string, status: number}}
 */
export function resolvePage(pathname, { session, hasPage, dev = false, itemIsLive = () => false }) {
  if (Object.hasOwn(REDIRECTS, pathname)) return { redirect: REDIRECTS[pathname], route: pathname, status: 303 };
  const entry = PAGES.find((p) => matchPattern(p.pattern, pathname));
  if (!entry) return { ...NOT_FOUND };
  if (entry.access === 'dev' && !dev) return { ...NOT_FOUND };
  if (entry.access === 'session' && !session) {
    return { redirect: `/signin?next=${encodeURIComponent(pathname)}`, route: entry.pattern, status: 303 };
  }
  if (entry.member && session.householdId === null) return { redirect: '/no-household', route: entry.pattern, status: 303 };
  if (!hasPage(entry.page)) return { ...NOT_FOUND };
  if (entry.page === 'app-item') {
    // Rule 62, J12: own item -> /app; a foreign or unknown id gets the same not-found shell.
    if (itemIsLive(pathname.split('/')[3])) return { redirect: '/app', route: entry.pattern, status: 303 };
    return { page: entry.page, route: entry.pattern, status: 404 };
  }
  return { page: entry.page, route: entry.pattern, status: 200 };
}
