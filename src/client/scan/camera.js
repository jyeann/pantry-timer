// Camera (design.md Rule 120, ux.md J26, J28, J37): getUserMedia for the rear camera, video only, error-name
// mapping, and stopAll(), which ends every track. The picture stays in the <video> element of this page.

/** Rule 120 / ux.md J26.3: prefer the rear camera; never audio. */
export const CONSTRAINTS = Object.freeze({ video: Object.freeze({ facingMode: Object.freeze({ ideal: 'environment' }) }), audio: false });

/**
 * Rule 120 error mapping.
 * @param {unknown} err
 * @returns {'denied' | 'no_camera' | 'busy'}
 */
export function cameraErrorState(err) {
  const name = err && typeof err === 'object' ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'no_camera';
  return 'busy';
}

function endTracks(stream) {
  for (const t of stream.getTracks()) t.stop();
}

/**
 * @param {{nav: any, video: {srcObject: any, hidden: boolean, play?: () => Promise<void>}}} o
 */
export function createCamera({ nav, video }) {
  const supported = typeof nav?.mediaDevices?.getUserMedia === 'function';
  let stream = null;
  /** Bumped by stopAll so a start still waiting for the browser knows it was cancelled. */
  let generation = 0;

  function stopAll() {
    generation += 1;
    if (stream) endTracks(stream);
    stream = null;
    video.srcObject = null;
    video.hidden = true;
  }

  async function start() {
    if (!supported) return { ok: false, state: 'no_camera' };
    if (stream) return { ok: true };
    const mine = generation;
    let s;
    try {
      s = await nav.mediaDevices.getUserMedia(CONSTRAINTS);
    } catch (err) {
      return { ok: false, state: cameraErrorState(err) };
    }
    if (mine !== generation) {
      // Stopped (left the page, pressed Stop) while the browser was asking: end it at once.
      endTracks(s);
      return { ok: false, state: 'stopped' };
    }
    stream = s;
    video.srcObject = s;
    video.hidden = false;
    if (typeof video.play === 'function') {
      try { await video.play(); } catch { /* muted inline video; a refused play still gives frames to the detector */ }
    }
    return { ok: true };
  }

  /** Rule 120: the Permission asked text shows unless the permission is already granted (or decided). */
  async function needsPrompt() {
    try {
      const r = await nav.permissions.query({ name: 'camera' });
      return r.state === 'prompt';
    } catch {
      return true;
    }
  }

  return {
    supported,
    start,
    stopAll,
    needsPrompt,
    get on() { return stream !== null; },
  };
}
