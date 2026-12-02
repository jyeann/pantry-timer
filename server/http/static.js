// Static allowlist built once at start (design.md Rule 37). Request input is only used as a Map key,
// never joined into a file path. server/, scripts/, .data/, node_modules/ and dot-files are never listed.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export const TYPES = Object.freeze({
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  woff2: 'font/woff2',

  wasm: 'application/wasm',
  txt: 'text/plain; charset=utf-8',
});

/**
 * The only files served from vendor/ (design.md Rule 117, ADR-0014): URL path -> file under <root>/vendor and type.
 * Any other /vendor/... path is the 404 shell.
 */
export const VENDOR_FILES = Object.freeze({
  '/vendor/barcode-detector-3.2.5/ponyfill.js': Object.freeze({
    file: 'barcode-detector-3.2.5/ponyfill.js', type: TYPES.js,
    sha256: '0df035ef68b362e79ff2dba2f70834df075eb91e38b0f4f5c962df7a57aeaa6c',
  }),
  '/vendor/zxing-wasm-3.1.8/zxing_reader.wasm': Object.freeze({
    file: 'zxing-wasm-3.1.8/zxing_reader.wasm', type: TYPES.wasm,
    sha256: '8451d7fe72f3d8e9ced56c7b6805e8bab88a0c218bfcd25c47c0a999e8188f3d',
  }),
  '/vendor/THIRD-PARTY-NOTICES.txt': Object.freeze({ file: 'THIRD-PARTY-NOTICES.txt', type: TYPES.txt }),
});

/**
 * Read every VENDOR_FILES entry once (Rule 117). A missing file throws, which stops start-up; so does a pinned file
 * whose sha256 differs (review-round-1.md S4: the message names the file only).
 * @param {string} vendorDir <root>/vendor
 * @returns {Map<string, {type: string, body: Buffer}>}
 */
export function loadVendorFiles(vendorDir) {
  const out = new Map();
  for (const [urlPath, { file, type, sha256 }] of Object.entries(VENDOR_FILES)) {
    const full = path.join(vendorDir, file);
    let body;
    try {
      body = fs.readFileSync(full);
    } catch {
      throw new Error(`vendored file missing: vendor/${file} (design.md Rule 117)`);
    }
    if (sha256 && createHash('sha256').update(body).digest('hex') !== sha256) {
      throw new Error(`vendored file changed: vendor/${file} (design.md Rule 117)`);
    }
    out.set(urlPath, { type, body });
  }
  return out;
}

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
