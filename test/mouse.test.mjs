import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Mouse } from '../src/mouse.js';

function controls(t) {
  const page = new EventTarget(), canvas = new EventTarget();
  canvas.setPointerCapture = () => {};
  globalThis.document = new EventTarget();
  globalThis.addEventListener = page.addEventListener.bind(page);
  t.after(() => {
    delete globalThis.document;
    delete globalThis.addEventListener;
  });
  const mouse = new Mouse(canvas, () => mouse.give());
  mouse.take();
  function send(type, fields = {}) {
    const target = ['pointerup', 'pointercancel', 'blur'].includes(type) ? page : canvas;
    target.dispatchEvent(Object.assign(new Event(type), {
      pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, ...fields,
    }));
  }
  return { mouse, send };
}

test('only a pressed drag moves the camera, even under pointer lock', t => {
  const { mouse, send } = controls(t);
  document.pointerLockElement = mouse.canvas;
  document.dispatchEvent(new Event('pointerlockchange'));
  const move = { movementX: 60, movementY: -30 };
  send('pointermove', { ...move, buttons: 0 });
  send('pointermove', move); // a press outside the canvas
  assert.deepEqual(mouse.look(.1), [0, 0]);
  send('pointerdown');
  send('pointermove', move);
  const [x, y] = mouse.look(.5);
  assert(x > 0 && y < 0);
  assert.equal(mouse.go, false);
  assert.equal(mouse.steer, 0);
  send('pointerup', { buttons: 0 });
  send('pointermove', { ...move, buttons: 0 });
  assert.deepEqual(mouse.look(.1), [0, 0]);
});

test('interrupted drags need a fresh press', t => {
  const { mouse, send } = controls(t);
  for (const event of ['pointercancel', 'blur', 'lostpointercapture', 'pause']) {
    send('pointerdown');
    if (event === 'pause') { mouse.give(); mouse.take(); }
    else send(event);
    send('pointermove', { movementX: 40 });
    assert.deepEqual(mouse.look(.1), [0, 0], event);
  }
});

test('driving and braking do not turn the camera', t => {
  const { mouse, send } = controls(t);
  send('pointerdown', { shiftKey: true });
  send('pointermove', { movementX: 25 });
  assert.deepEqual(mouse.look(.4), [0, 0]);
  assert(mouse.go && mouse.steer < 0);
  send('pointerup');
  send('pointerdown', { button: 2, buttons: 2 });
  send('pointermove', { buttons: 2, movementX: 20 });
  assert.deepEqual(mouse.look(.2), [0, 0]);
  assert(mouse.stop && !mouse.go);
});

test('a second finger on a pedal does not interrupt a swipe', t => {
  const { mouse, send } = controls(t);
  const finger = { pointerType: 'touch', clientX: 30, clientY: 70 };
  send('pointerdown', finger);
  send('pointerup', { ...finger, pointerId: 2 });
  send('pointermove', { ...finger, clientX: 55 });
  assert(mouse.look(.1)[0] > 0);
  send('pointerup', finger);
  send('pointermove', finger);
  assert.deepEqual(mouse.look(.1), [0, 0]);
});
