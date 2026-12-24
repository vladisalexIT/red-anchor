import test from 'node:test';
import assert from 'node:assert/strict';
import { follow, getMaximumShift } from '../src/scripts/lib/hero-timeline.js';

test('follow limits speed and reaches the target', () => {
  let value = 0;
  for (let step = 0; step < 600; step += 1) {
    const next = follow(value, 900, 1 / 60, 375, 3000);
    assert.ok(next - value <= 375 / 60 + 0.5);
    assert.ok(next >= value && next <= 900);
    value = next;
  }
  assert.equal(value, 900);
});

test('chain shift stops growing above the 1920 layout', () => {
  assert.equal(getMaximumShift(2560), getMaximumShift(1920));
});
