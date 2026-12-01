// ux.md AC-J12 Household isolation (SC12; ux.md J12; design.md Rules 41, 62).
import { test } from 'node:test';
import { startApp, newPage, useSession, apiSignup, plusDays, expect, TEST_OPTS } from './helpers.js';

test('another household\'s item gives the not-found page and API 404s with the same body as an unknown id, and stays unchanged for its owner', TEST_OPTS, async (t) => {
  const app = await startApp();
  t.after(() => app.close());
  // 1. Ana and Cy in separate households; Cy adds "Secret" and the test reads its id from the API.
  const ana = await apiSignup(app, { email: 'ana@test.local', displayName: 'Ana' });
  const cy = await apiSignup(app, { email: 'cy@test.local', displayName: 'Cy' });
  const created = await cy.post('/api/items', { name: 'Secret', expiry: plusDays(4) });
  expect(created.status).toBe(201);
  const id = created.body.item.id;
  const unknownId = id + 100000;

  // 2. As Ana, open /app/items/<id>.
  const A = await newPage(app);
  await useSession(A, ana);
  const res = await A.page.goto(`/app/items/${id}`);
  expect(res.status()).toBe(404); // design.md Rule 62: "otherwise the 404 not-found shell"
  await expect(A.page.getByText('Not found. This item does not exist or is not in your household.')).toBeVisible();
  await expect(A.page.getByRole('link', { name: 'Back to your list', exact: true })).toBeVisible();
  await expect(A.page.getByText('Secret')).toHaveCount(0);
  await A.close();

  // 3. As Ana, PATCH and DELETE /api/items/<id>: 404 (not 403), no data, same body as an unknown id (design.md Rule 41).
  const patch = await ana.patch(`/api/items/${id}`, { name: 'Mine now', expiry: plusDays(9) });
  const patchUnknown = await ana.patch(`/api/items/${unknownId}`, { name: 'Mine now', expiry: plusDays(9) });
  const del = await ana.del(`/api/items/${id}`);
  const delUnknown = await ana.del(`/api/items/${unknownId}`);
  const get = await ana.get(`/api/items/${id}`);
  const getUnknown = await ana.get(`/api/items/${unknownId}`);
  for (const [r, u] of [[patch, patchUnknown], [del, delUnknown], [get, getUnknown]]) {
    expect(r.status).toBe(404);
    expect(r.body.error.code).toBe('not_found');
    expect(r.body).toEqual(u.body);
    expect(JSON.stringify(r.body)).not.toContain('Secret');
  }

  // "Secret" is unchanged for Cy.
  const mine = await cy.get(`/api/items/${id}`);
  expect(mine.status).toBe(200);
  expect(mine.body.item).toMatchObject({ id, name: 'Secret', expiry: plusDays(4) });
  const list = await cy.get('/api/items');
  expect(list.body.items.map((i) => i.name)).toEqual(['Secret']);
});
