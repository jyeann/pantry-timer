// Static allowlist built once at start (design.md Rule 37). Request input is only used as a Map key,
// never joined into a file path. server/, scripts/, .data/, node_modules/ and dot-files are never listed.
import fs from 'node:fs';
import path from 'node:path';

export const TYPES = Object.freeze({
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  woff2: 'font/woff2',
});

/** Remove `<!--dev-->...<!--/dev-->` blocks (the dev bar) for production (Rule 96). */
export function stripDevOnly(html) {
  return html.replace(/<!--dev-->[\s\S]*?<!--\/dev-->/g, '');
}

function jsFilesUnder(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...jsFilesUnder(p));
    else if (e.isFile() && e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

/**
 * @param {string} root project root
 * @param {{production: boolean}} options
 * @returns {{assets: Map<string, {type: string, body: Buffer}>, pages: Map<string, Buffer>}}
 */
export function buildStaticTable(root, { production }) {
  const assets = new Map();
  const pages = new Map();
  const publicDir = path.join(root, 'public');
  for (const e of fs.readdirSync(publicDir, { withFileTypes: true })) {
    if (!e.isFile() || e.name.startsWith('.')) continue;
    const file = path.join(publicDir, e.name);
    if (e.name.endsWith('.html')) {
      const html = fs.readFileSync(file, 'utf8');
      pages.set(e.name.slice(0, -'.html'.length), Buffer.from(production ? stripDevOnly(html) : html));
    }
  }
  const css = path.join(publicDir, 'app.css');
  if (fs.existsSync(css)) assets.set('/app.css', { type: TYPES.css, body: fs.readFileSync(css) });
  const tokens = path.join(publicDir, 'tokens.css');
  if (fs.existsSync(tokens)) assets.set('/tokens.css', { type: TYPES.css, body: fs.readFileSync(tokens) });
  const fontsDir = path.join(publicDir, 'fonts');
  if (fs.existsSync(fontsDir)) {
    for (const e of fs.readdirSync(fontsDir, { withFileTypes: true })) {
      if (e.isFile() && !e.name.startsWith('.') && e.name.endsWith('.woff2')) {
        assets.set('/fonts/' + e.name, { type: TYPES.woff2, body: fs.readFileSync(path.join(fontsDir, e.name)) });
      }
    }
  }
  const srcDir = path.join(root, 'src');
  for (const file of jsFilesUnder(srcDir)) {
    const urlPath = '/src/' + path.relative(srcDir, file).split(path.sep).join('/');
    assets.set(urlPath, { type: TYPES.js, body: fs.readFileSync(file) });
  }
  return { assets, pages };
}
