// ux.md AC-J11 Phone width and keyboard only (SC11).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { AxeBuilder } from '@axe-core/playwright';
import {
  setup, teardown, openPage, expect, TEST_OPTS, add, items, row, list, typedDate,
  nameField, addButton, removeButton, focusedInfo, tabUntil,
} from './helpers.js';

let env;
before(async () => { env = await setup(); });
after(() => teardown(env));

const LONG = 'A very long item name that keeps going and going without stopping for quite a while';
const PHONE = { width: 375, height: 812 };
const SMALL = { width: 320, height: 640 };
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag22aa'];

async function phoneWithLongItem(viewport) {
  const opened = await openPage(env, { viewport }); // 1. Set viewport, go to the page.
  await add(opened.page, LONG, 2); // 2.
  await expect(row(opened.page, LONG)).toHaveCount(1);
  return opened;
}

const scrollWidth = (page) => page.evaluate(() => document.documentElement.scrollWidth);

test('at 375 px and 320 px wide a long item name causes no horizontal scroll', TEST_OPTS, async () => {
  for (const viewport of [PHONE, SMALL]) {
    const { context, page } = await phoneWithLongItem(viewport);
    try {
      assert.ok((await scrollWidth(page)) <= viewport.width, `scrollWidth must be <= ${viewport.width}`); // 3, 4.
    } finally {
      await context.close();
    }
  }
});

test('with WCAG text spacing applied there is no horizontal scroll and no clipped text', TEST_OPTS, async () => {
  const { context, page } = await phoneWithLongItem(SMALL);
  try {
    // 5. Injected through the CSS object model because the CSP blocks inline <style> (design.md Rule 30).
    const sheets = await page.evaluate(() => document.styleSheets.length);
    assert.ok(sheets > 0, 'the page has no stylesheet to insert the text-spacing rules into');
    await page.evaluate(() => {
      const sheet = document.styleSheets[0];
      sheet.insertRule('* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; }', sheet.cssRules.length);
      sheet.insertRule('p { margin-bottom: 2em !important; }', sheet.cssRules.length);
    });
    assert.ok((await scrollWidth(page)) <= SMALL.width, 'no horizontal scroll with text spacing');
    const clipped = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        const hides = [cs.overflow, cs.overflowX, cs.overflowY].some((v) => v === 'hidden' || v === 'clip');
        if (!hides) continue;
        // Visually-hidden helpers (1 px "sr" pattern, e.g. the status region) are hidden by design, not clipped text.
        if (el.clientWidth <= 1 || el.clientHeight <= 1) continue;
        if (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth) out.push(el.outerHTML.slice(0, 120));
      }
      return out;
    });
    assert.deepEqual(clipped, [], 'elements with overflow hidden that clip their content');
  } finally {
    await context.close();
  }
});

test('the Add item and Remove buttons are at least 44 by 44 px at phone widths', TEST_OPTS, async () => {
  for (const viewport of [PHONE, SMALL]) {
    const { context, page } = await phoneWithLongItem(viewport);
    try {
      const buttons = [addButton(page), ...(await list(page).getByRole('button', { name: /^Remove / }).all())];
      assert.ok(buttons.length >= 2, 'Add item and at least one Remove button');
      for (const b of buttons) {
        const box = await b.boundingBox();
        assert.ok(box && box.width >= 44 && box.height >= 44, `${await b.textContent()} is ${box?.width}x${box?.height} at ${viewport.width} px`);
      }
    } finally {
      await context.close();
    }
  }
});

test('with the keyboard alone a person can add an item, reach every control with a visible uncovered focus ring, and remove the item', TEST_OPTS, async () => {
  const { context, page } = await phoneWithLongItem(PHONE);
  try {
    // 7. Tab to Name, type, Tab to Expiry date, type the date (en-US segment order), Enter.
    await tabUntil(page, (f) => f.tag === 'input' && f.name === 'Name');
    await page.keyboard.type('Milk');
    await page.keyboard.press('Tab');
    await page.keyboard.type(typedDate(3));
    await page.keyboard.press('Enter');
    await expect(row(page, 'Milk')).toHaveCount(1);

    // 8. Tab through every control from the top.
    // Clicking the non-focusable h1 resets Chromium's focus navigation starting point to the top
    // (blur() alone leaves it at the last focused control, here Name after the add).
    await page.getByRole('heading', { level: 1 }).click();
    await page.evaluate(() => window.scrollTo(0, 0));
    const seen = [];
    const problems = [];
    for (let i = 0; i < 60; i += 1) {
      await page.keyboard.press('Tab');
      const result = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body || el === document.documentElement) return null;
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const top = document.elementFromPoint(cx, cy);
        const label = el.labels && el.labels[0] ? el.labels[0].textContent.trim() : '';
        return {
          key: el.getAttribute('aria-label') || label || el.textContent.trim(),
          inViewport: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight,
          uncovered: top === el || el.contains(top),
          outline: getComputedStyle(el).outlineStyle,
        };
      });
      if (!result) break; // Tab left the document after the last control
      // Repeated stops on the same control (the date field's segment stops) count as one control.
      if (result.key === seen[seen.length - 1]) continue;
      if (seen.length > 0 && result.key === seen[0]) break; // wrapped back to the first control (Name)
      if (seen.includes(result.key)) problems.push(`${result.key}: reached twice (Tab order loops)`);
      seen.push(result.key);
      if (!result.inViewport) problems.push(`${result.key}: outside viewport`);
      if (!result.uncovered) problems.push(`${result.key}: covered at its centre`);
      if (result.outline === 'none') problems.push(`${result.key}: outline-style none`);
    }
    // ux.md "Tab order: Name, Expiry date, Add item, then each row's Remove button top to bottom."
    const removeNames = [];
    for (const b of await list(page).getByRole('button', { name: /^Remove / }).all()) {
      removeNames.push(await b.getAttribute('aria-label'));
    }
    assert.ok(removeNames.length >= 2, 'both rows have a Remove button');
    assert.deepEqual(seen, ['Name', 'Expiry date', 'Add item', ...removeNames], 'every control reached by Tab, in order');
    assert.deepEqual(problems, []);

    // 9. Tab to "Remove Milk", Enter.
    await tabUntil(page, (f) => f.name === 'Remove Milk');
    await page.keyboard.press('Enter');
    await expect(row(page, 'Milk')).toHaveCount(0);
  } finally {
    await context.close();
  }
});

async function expectNoAxeViolations(page, label) {
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    const result = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    const summary = result.violations.map((v) => `${v.id} (${v.nodes.length})`);
    assert.deepEqual(summary, [], `axe violations, ${label}, ${colorScheme}`);
  }
}

test('axe finds no WCAG 2.2 AA violations in light and dark, with items, with field errors and with an Expired badge', TEST_OPTS, async () => {
  const { context, page } = await phoneWithLongItem(PHONE);
  try {
    // 10.
    await expectNoAxeViolations(page, 'list');
    await page.emulateMedia({ colorScheme: 'light' });
    await addButton(page).click();
    await expect(page.getByText('Enter a name for the item.', { exact: true })).toBeVisible();
    await expectNoAxeViolations(page, 'validation errors');
    await page.emulateMedia({ colorScheme: 'light' });
    await add(page, 'Ham', -2);
    await expect(row(page, 'Ham').getByText('Expired', { exact: true })).toHaveCount(1);
    await expectNoAxeViolations(page, 'Expired badge');
  } finally {
    await context.close();
  }
});

test('a name containing markup is shown literally and creates no element', TEST_OPTS, async () => {
  const { context, page } = await phoneWithLongItem(PHONE);
  try {
    // 11.
    await add(page, '<b>x</b>', 5);
    await expect(items(page).filter({ hasText: '<b>x</b>' })).toHaveCount(1);
    await expect(list(page).locator('b')).toHaveCount(0);
  } finally {
    await context.close();
  }
});
