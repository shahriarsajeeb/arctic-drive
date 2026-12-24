import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TouchControls } from '../src/touch.js';
import { resumePlayback } from '../src/playback.js';

test('two thumbs release independently, and pause or interruption clears held controls', t => {
  const events = {};
  const listen = (name, fn) => { events[name] = fn; };
  const root = { addEventListener: listen, querySelector: () => ({}) };
  globalThis.matchMedia = () => root;
  globalThis.addEventListener = listen;
  t.after(() => { delete globalThis.matchMedia; delete globalThis.addEventListener; });
  const controls = new TouchControls(root, { takeOver() {} });
  const press = (pointerId, hold) => {
    const button = { dataset: { hold }, classList: { add() {}, remove() {} }, setPointerCapture() {} };
    events.pointerdown({ pointerId, button: 0, target: { closest: () => button }, preventDefault() {} });
  };
  press(1, 'drive');
  press(2, 'left');
  assert.deepEqual([...controls.held], ['drive', 'left']);
  events.pointerup({ pointerId: 2 });
  assert.deepEqual([...controls.held], ['drive']);
  events.pointercancel({ pointerId: 1 });
  assert.equal(controls.held.size, 0);
  press(3, 'brake');
  events.lostpointercapture({ pointerId: 3 });
  assert.equal(controls.held.size, 0);
  press(4, 'drive');
  controls.show(false);
  assert.equal(controls.held.size, 0);
  controls.show(true);
  press(5, 'right');
  events.blur();
  assert.equal(controls.held.size, 0);
});

test('a gesture requests playback and resumes interrupted audio immediately', async t => {
  const session = { type: 'auto' };
  Object.defineProperty(navigator, 'audioSession', { value: session, configurable: true });
  t.after(() => { delete navigator.audioSession; });
  let attempts = 0;
  const context = { state: 'interrupted', resume() { attempts++; return Promise.resolve(); } };
  const result = resumePlayback(context);
  assert.equal(session.type, 'playback');
  assert.equal(attempts, 1);
  await result;
  context.state = 'running';
  await resumePlayback(context);
  assert.equal(attempts, 1);
  context.state = 'suspended';
  session.type = 'auto';
  Object.freeze(session);
  await resumePlayback(context);
  assert.equal(attempts, 2);
});
