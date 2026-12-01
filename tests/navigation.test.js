// Navigation and confirmation (ux.md "Navigation and confirmation (LEAD amendment after the QA walk, change 1)").
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDocument, el } from './fake-dom.js';
import { mountAccountMenu } from '../src/client/frame.js';
import { confirmMakeOwner, inviteUrl } from '../src/client/household-view.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function setupMenu() {
  const doc = createDocument();
  const container = el(doc, doc.body, 'nav', { id: 'account' });
  let signedOut = 0;
  mountAccountMenu({ doc, container, label: 'Ana', onSignOut: () => { signedOut += 1; } });
  const [button, list] = container.children;
  const items = list.children.map((li) => li.children[0]);
  return { doc, button, list, items, signedOut: () => signedOut };
}

describe('account menu', () => {
  test('lists Plan and billing, Household, Reminders, Account settings and Sign out in that order', () => {
    const { items } = setupMenu();
    assert.deepEqual(items.map((i) => i.textContent), ['Plan and billing', 'Household', 'Reminders', 'Account settings', 'Sign out']);
  });

  test('the four settings entries are real links to their pages with role menuitem', () => {
    const { items } = setupMenu();
    assert.deepEqual(items.slice(0, 4).map((i) => [i.tagName, i.href]), [
      ['A', '/settings/plan'], ['A', '/settings/household'], ['A', '/settings/reminders'], ['A', '/settings/account'],
    ]);
    for (const i of items) assert.equal(i.getAttribute('role'), 'menuitem');
  });

  test('opening focuses the first entry; Escape closes and returns focus to the button', () => {
    const { doc, button, list, items } = setupMenu();
    assert.equal(list.hidden, true);
    button.click();
    assert.equal(list.hidden, false);
    assert.equal(button.getAttribute('aria-expanded'), 'true');
    assert.equal(doc.activeElement, items[0]);
    list.dispatch('keydown', { key: 'Escape' });
    assert.equal(list.hidden, true);
    assert.equal(doc.activeElement, button);
  });

  test('Sign out still calls onSignOut', () => {
    const { items, signedOut } = setupMenu();
    items[4].click();
    assert.equal(signedOut(), 1);
  });
});

describe('settings pages', () => {
  for (const name of ['settings-plan', 'settings-household', 'settings-reminders', 'settings-account']) {
    test(`${name} has "Back to the list" to /app as the first link after the h1`, () => {
      const html = fs.readFileSync(path.join(root, 'public', `${name}.html`), 'utf8');
      const after = html.slice(html.indexOf('</h1>'));
      const m = /<a\b[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/.exec(after);
      assert.ok(m, 'a link after the h1');
      assert.deepEqual([m[1], m[2]], ['/app', 'Back to the list']);
    });
  }
});

describe('confirmMakeOwner', () => {
  test('opens an alertdialog with the question, Keep focused first; Escape keeps and returns focus', () => {
    const doc = createDocument();
    const opener = el(doc, doc.body, 'button', { text: 'Make Sam owner' });
    let ran = 0;
    const d = confirmMakeOwner(doc, { opener, label: 'Sam', onAction: () => { ran += 1; } });
    assert.equal(d.element.getAttribute('role'), 'alertdialog');
    assert.equal(d.element.textContent.includes('Make Sam the owner?'), true);
    assert.equal(d.element.textContent.includes('You will become a member and lose owner rights.'), true);
    assert.equal(d.safe.textContent, 'Keep');
    assert.equal(d.action.textContent, 'Make Sam owner');
    assert.equal(doc.activeElement, d.safe);
    d.element.dispatch('keydown', { key: 'Escape' });
    assert.equal(ran, 0);
    assert.equal(doc.activeElement, opener);
  });

  test('the second button runs the action', () => {
    const doc = createDocument();
    const opener = el(doc, doc.body, 'button', { text: 'Make Sam owner' });
    let ran = 0;
    const d = confirmMakeOwner(doc, { opener, label: 'Sam', onAction: () => { ran += 1; } });
    d.action.click();
    assert.equal(ran, 1);
  });
});

describe('inviteUrl', () => {
  test('joins the page origin and the /join/<code> path', () => {
    assert.equal(inviteUrl('http://127.0.0.1:4000', '/join/ABCD1234'), 'http://127.0.0.1:4000/join/ABCD1234');
  });
  test('keeps an already absolute URL and handles a missing origin', () => {
    assert.equal(inviteUrl('http://a.test', 'http://b.test/join/X'), 'http://b.test/join/X');
    assert.equal(inviteUrl('', '/join/X'), '/join/X');
  });
});
