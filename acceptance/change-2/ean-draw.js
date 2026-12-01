// EAN-13 / EAN-8 / UPC-A bars drawn from digits (design.md Conflict C5: `.gitignore` has `*.png`, so no barcode
// images are committed; ux.md "Helpers" fakeCamera draws "the barcode image" and this replaces that image).
// Human-owned (test package H0); read-only for builders.
//
// The two functions below are self-contained (no imports, no outer variables) on purpose: they are serialised
// into browser init scripts with Function.prototype.toString(). Keep them that way.
//
// Encoding: the standard GS1 L/G/R tables. EAN-13 = start 101, 6 left digits (L/G by the first digit's parity
// pattern), centre 01010, 6 right digits (R), end 101: 95 modules. EAN-8 = 101, 4 L, 01010, 4 R, 101: 67 modules.
// UPC-A (12 digits) is EAN-13 with a leading 0, which is also how the ponyfill reads it (ADR-0015, spike.md B).

/**
 * Bar pattern of a barcode as a string of '1' (bar) and '0' (space) modules, without quiet zones.
 * Throws on anything that is not 8, 12 or 13 digits. It does NOT check the check digit: a test may want to draw
 * an invalid code (ux.md J26.3 "Codes failing the check digit are ignored").
 * @param {string} digits
 * @returns {string}
 */
export function eanModules(digits) {
  const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
  const R = L.map((p) => p.replace(/[01]/g, (b) => (b === '0' ? '1' : '0')));
  const G = R.map((p) => p.split('').reverse().join(''));
  const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  let d = String(digits);
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(d)) throw new Error(`eanModules: need 8, 12 or 13 digits, got "${d}"`);
  if (d.length === 12) d = `0${d}`;
  const n = d.split('').map(Number);
  if (n.length === 8) {
    return `101${n.slice(0, 4).map((x) => L[x]).join('')}01010${n.slice(4).map((x) => R[x]).join('')}101`;
  }
  const parity = PARITY[n[0]];
  const left = n.slice(1, 7).map((x, i) => (parity[i] === 'L' ? L[x] : G[x])).join('');
  const right = n.slice(7).map((x) => R[x]).join('');
  return `101${left}01010${right}101`;
}

/**
 * Paint a white canvas and, unless `digits` is null (a blank image: ux.md AC-J28 "fakeCamera on a blank image"),
 * the barcode centred on it in black. Needs `eanModules` in the same scope when serialised (see eanDrawSource).
 * @param {HTMLCanvasElement} canvas
 * @param {string|null} digits
 * @param {{moduleWidth?: number, barHeight?: number}} [opts]
 */
export function drawEan(canvas, digits, opts = {}) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (digits === null || digits === undefined) return;
  const modules = eanModules(digits);
  const quiet = 11; // GS1 minimum quiet zone is 11 modules (EAN-13 left) / 7 (EAN-8); 11 on both sides is safe.
  const mw = opts.moduleWidth ?? Math.max(1, Math.floor(canvas.width / (modules.length + 2 * quiet)));
  const h = opts.barHeight ?? Math.floor(canvas.height * 0.45);
  const x0 = Math.floor((canvas.width - modules.length * mw) / 2);
  const y0 = Math.floor((canvas.height - h) / 2);
  ctx.fillStyle = '#000000';
  for (let i = 0; i < modules.length; i += 1) {
    if (modules[i] === '1') ctx.fillRect(x0 + i * mw, y0, mw, h);
  }
}

/** Source text that defines `eanModules` and `drawEan` as globals of a page (for addInitScript / evaluate). */
export const eanDrawSource = `${eanModules.toString()}\n${drawEan.toString()}\n`;
