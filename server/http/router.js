// Minimal method + path-pattern router. Patterns use ":name" segments; the pattern is what gets logged (Rule 60).

/**
 * @typedef {{method: string, pattern: string, parts: string[], handler: Function, options: object}} Route
 */

export function createRouter() {
  /** @type {Route[]} */
  const routes = [];

  return {
    /**
     * @param {string} method
     * @param {string} pattern e.g. /api/items/:id
     * @param {Function} handler
     * @param {object} [options] route options (body limit, auth) read by the pipeline
     */
    add(method, pattern, handler, options = {}) {
      routes.push({ method, pattern, parts: pattern.split('/'), handler, options });
    },
    /** @returns {{handler: Function, pattern: string, params: Record<string, string>, options: object} | null} */
    match(method, pathname) {
      const parts = pathname.split('/');
      for (const r of routes) {
        if (r.method !== method || r.parts.length !== parts.length) continue;
        const params = Object.create(null);
        let ok = true;
        for (let i = 0; i < parts.length && ok; i += 1) {
          const want = r.parts[i];
          if (want.startsWith(':')) {
            if (parts[i] === '') { ok = false; break; }
            try {
              params[want.slice(1)] = decodeURIComponent(parts[i]);
            } catch {
              ok = false;
            }
          } else if (want !== parts[i]) {
            ok = false;
          }
        }
        if (ok) return { handler: r.handler, pattern: r.pattern, params, options: r.options };
      }
      return null;
    },
  };
}
