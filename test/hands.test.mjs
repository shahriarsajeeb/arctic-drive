import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hands } from '../src/hands.js';

function landmarks(x, y, open) {
  const points = Array.from({ length: 21 }, () => [x, y, 0]);
  points[0] = [x, y + .1, 0];
  for (const tip of [8, 12, 16, 20]) points[tip] = [x, y + (open ? -.1 : .05), 0];
  return points;
}

test('steering, two-palm braking, and hands-down release', () => {
  const hands = new Hands({ querySelector: () => ({ getContext() {} }) });
  hands.draw = () => {};
  function pose(left, right, open = false) {
    for (let i = 0; i < 8; i++) {
      hands.t = performance.now() - 100;
      hands.read([landmarks(.75, left, open), landmarks(.25, right, open)]);
    }
  }
  pose(.45, .45);
  assert.equal(hands.live, true);
  assert.equal(Math.abs(hands.steer), 0);
  assert.equal(hands.brake, 0);
  pose(.3, .6);
  assert(hands.steer < 0);
  pose(.6, .3);
  assert(hands.steer > 0);
  pose(.45, .45, true);
  assert.equal(hands.brake, 1);
  hands.seen = performance.now() - 1300;
  hands.read([]);
  assert.equal(hands.live, false);
  assert.equal(hands.steer, 0);
  assert.equal(hands.brake, 0);
});
