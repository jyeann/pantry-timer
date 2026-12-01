// src/client/scan/camera.js (design.md Rule 120 core; ticket T3 steps 3 and 6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCamera, cameraErrorState, CONSTRAINTS } from '../src/client/scan/camera.js';

function fakeTrack() {
  return { readyState: 'live', stop() { this.readyState = 'ended'; } };
}
function fakeStream(n = 1) {
  const tracks = Array.from({ length: n }, fakeTrack);
  return { tracks, getTracks: () => tracks };
}
function fakeVideo() {
  return { srcObject: null, hidden: true, plays: 0, play() { this.plays += 1; return Promise.resolve(); } };
}
function navWith(gum, permissions) {
  return { mediaDevices: { getUserMedia: gum }, permissions };
}

test('supported is false without mediaDevices.getUserMedia', () => {
  for (const nav of [{}, { mediaDevices: {} }, { mediaDevices: { getUserMedia: 'x' } }, undefined]) {
    assert.equal(createCamera({ nav, video: fakeVideo() }).supported, false);
  }
  assert.equal(createCamera({ nav: navWith(async () => fakeStream()), video: fakeVideo() }).supported, true);
});

test('start asks for the rear camera, video only, and shows the stream in the preview', async () => {
  const calls = [];
  const stream = fakeStream();
  const video = fakeVideo();
  const cam = createCamera({ nav: navWith(async (c) => { calls.push(c); return stream; }), video });
  assert.equal(cam.on, false);
  assert.deepEqual(await cam.start(), { ok: true });
  assert.deepEqual(calls, [{ video: { facingMode: { ideal: 'environment' } }, audio: false }]);
  assert.deepEqual(CONSTRAINTS, calls[0]);
  assert.equal(video.srcObject, stream);
  assert.equal(video.hidden, false);
  assert.equal(video.plays, 1);
  assert.equal(cam.on, true);
});

test('stopAll ends every track, clears srcObject and hides the preview', async () => {
  const stream = fakeStream(2);
  const video = fakeVideo();
  const cam = createCamera({ nav: navWith(async () => stream), video });
  await cam.start();
  cam.stopAll();
  assert.deepEqual(stream.tracks.map((t) => t.readyState), ['ended', 'ended']);
  assert.equal(video.srcObject, null);
  assert.equal(video.hidden, true);
  assert.equal(cam.on, false);
  cam.stopAll(); // idempotent
});

test('a stopAll while the camera is still starting ends the stream as soon as it arrives', async () => {
  const stream = fakeStream();
  let resolve;
  const video = fakeVideo();
  const cam = createCamera({ nav: navWith(() => new Promise((r) => { resolve = r; })), video });
  const p = cam.start();
  cam.stopAll();
  resolve(stream);
  assert.deepEqual(await p, { ok: false, state: 'stopped' });
  assert.equal(stream.tracks[0].readyState, 'ended');
  assert.equal(video.srcObject, null);
  assert.equal(cam.on, false);
});

test('error names map to denied, no_camera and busy (Rule 120)', () => {
  const e = (name) => Object.assign(new Error('x'), { name });
  assert.equal(cameraErrorState(e('NotAllowedError')), 'denied');
  assert.equal(cameraErrorState(e('SecurityError')), 'denied');
  assert.equal(cameraErrorState(e('NotFoundError')), 'no_camera');
  assert.equal(cameraErrorState(e('OverconstrainedError')), 'no_camera');
  assert.equal(cameraErrorState(e('NotReadableError')), 'busy');
  assert.equal(cameraErrorState(e('AbortError')), 'busy');
  assert.equal(cameraErrorState(e('TypeError')), 'busy');
  assert.equal(cameraErrorState(null), 'busy');
});

test('a rejected getUserMedia gives {ok:false, state} and leaves the camera off', async () => {
  const video = fakeVideo();
  const cam = createCamera({ nav: navWith(async () => { throw Object.assign(new Error('x'), { name: 'NotAllowedError' }); }), video });
  assert.deepEqual(await cam.start(), { ok: false, state: 'denied' });
  assert.equal(cam.on, false);
  assert.equal(video.srcObject, null);
});

test('a getUserMedia that throws synchronously is mapped too', async () => {
  const cam = createCamera({ nav: navWith(() => { throw Object.assign(new Error('x'), { name: 'NotFoundError' }); }), video: fakeVideo() });
  assert.deepEqual(await cam.start(), { ok: false, state: 'no_camera' });
});

test('start on an unsupported browser is no_camera', async () => {
  const cam = createCamera({ nav: {}, video: fakeVideo() });
  assert.deepEqual(await cam.start(), { ok: false, state: 'no_camera' });
});

test('a second start while on keeps the same stream', async () => {
  let n = 0;
  const cam = createCamera({ nav: navWith(async () => { n += 1; return fakeStream(); }), video: fakeVideo() });
  await cam.start();
  assert.deepEqual(await cam.start(), { ok: true });
  assert.equal(n, 1);
});

test('needsPrompt: true for prompt, a failing or missing permissions API; false for granted', async () => {
  const gum = async () => fakeStream();
  const q = (state) => ({ query: async () => ({ state }) });
  assert.equal(await createCamera({ nav: navWith(gum, q('prompt')), video: fakeVideo() }).needsPrompt(), true);
  assert.equal(await createCamera({ nav: navWith(gum, q('granted')), video: fakeVideo() }).needsPrompt(), false);
  assert.equal(await createCamera({ nav: navWith(gum, q('denied')), video: fakeVideo() }).needsPrompt(), false);
  assert.equal(await createCamera({ nav: navWith(gum, { query: async () => { throw new Error('x'); } }), video: fakeVideo() }).needsPrompt(), true);
  assert.equal(await createCamera({ nav: navWith(gum, undefined), video: fakeVideo() }).needsPrompt(), true);
});

test('a video without play() still works', async () => {
  const video = { srcObject: null, hidden: true };
  const cam = createCamera({ nav: navWith(async () => fakeStream()), video });
  assert.deepEqual(await cam.start(), { ok: true });
});
