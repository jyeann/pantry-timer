// ux.md AC-J10 No network after load (SC10), lenient reading (decisions.md).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setup, teardown, openPage, expect, TEST_OPTS, add, row, removeButton } from './helpers.js';

let env;
before(async () => { env = await setup(); });
after(() => teardown(env));

// ux.md lists xhr, fetch, websocket, beacon, eventsource; Playwright reports sendBeacon as "ping".
const DATA_TYPES = new Set(['xhr', 'fetch', 'websocket', 'beacon', 'ping', 'eventsource']);

test('adding, removing and reloading make no request to another origin and no data request at all', TEST_OPTS, async () => {
  const { context, page } = await openPage(env);
  try {
    // 1. Loaded (goto waits for load); start recording.
    await page.waitForLoadState('load');
    const origin = new URL(env.baseURL).origin;
    const recorded = [];
    const sockets = [];
    page.on('request', (req) => recorded.push({ url: req.url(), type: req.resourceType() }));
    page.on('websocket', (ws) => sockets.push(ws.url()));
    // 2.
    await add(page, 'Milk', 3);
    await add(page, 'Ham', -1);
    await expect(row(page, 'Ham')).toHaveCount(1);
    await removeButton(page, 'Ham').click();
    await expect(row(page, 'Ham')).toHaveCount(0);
    await page.reload();
    await expect(row(page, 'Milk')).toHaveCount(1);
    // 3.
    const foreign = recorded.filter((r) => !r.url.startsWith('data:') && new URL(r.url).origin !== origin);
    assert.deepEqual(foreign, [], 'requests to another origin');
    const dataRequests = recorded.filter((r) => DATA_TYPES.has(r.type));
    assert.deepEqual(dataRequests, [], 'xhr/fetch/websocket/beacon/eventsource requests');
    assert.deepEqual(sockets, [], 'websockets opened');
  } finally {
    await context.close();
  }
});
