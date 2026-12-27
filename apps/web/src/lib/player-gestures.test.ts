import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  clampSeekTarget,
  doubleTapWindowFor,
  HOLD_SPEED,
  isDoubleTap,
  playbackRateFor,
  SEEK_STEP_SECONDS,
  seekDirectionFromX,
} from './player-gestures';

test('left half rewinds and right half forwards by the seek step', () => {
  assert.equal(seekDirectionFromX(10, 0, 200), -1);
  assert.equal(seekDirectionFromX(99, 0, 200), -1);
  assert.equal(seekDirectionFromX(100, 0, 200), 1);
  assert.equal(seekDirectionFromX(190, 0, 200), 1);
  assert.equal(seekDirectionFromX(10, 0, 0), 1);
  assert.equal(SEEK_STEP_SECONDS, 10);
});

test('seek target clamps to the video bounds', () => {
  assert.equal(clampSeekTarget(30, -10, 120), 20);
  assert.equal(clampSeekTarget(4, -10, 120), 0);
  assert.equal(clampSeekTarget(115, 10, 120), 120);
  assert.equal(clampSeekTarget(30, -10, 0), 30);
});

test('double taps use per-pointer windows and the same pointer type', () => {
  const mouse = { time: 1000, pointerType: 'mouse' };
  const touch = { time: 1000, pointerType: 'touch' };
  assert.equal(isDoubleTap(mouse, 1000 + doubleTapWindowFor('mouse'), 'mouse'), true);
  assert.equal(isDoubleTap(mouse, 1000 + doubleTapWindowFor('mouse') + 1, 'mouse'), false);
  assert.equal(isDoubleTap(mouse, 1200, 'touch'), false);
  assert.equal(isDoubleTap(touch, 1000 + doubleTapWindowFor('touch'), 'touch'), true);
  assert.equal(isDoubleTap(touch, 1000 + doubleTapWindowFor('touch') + 1, 'touch'), false);
  assert.equal(isDoubleTap(null, 1000, 'mouse'), false);
  assert.equal(isDoubleTap(mouse, 999, 'mouse'), false);
});

test('hold speed boosts to 2x and restores the chosen rate', () => {
  assert.equal(playbackRateFor(1, true), HOLD_SPEED);
  assert.equal(playbackRateFor(0.5, true), HOLD_SPEED);
  assert.equal(playbackRateFor(1.5, true), HOLD_SPEED);
  assert.equal(playbackRateFor(2, true), 2);
  assert.equal(playbackRateFor(1.5, false), 1.5);
  assert.equal(playbackRateFor(0.75, false), 0.75);
});
