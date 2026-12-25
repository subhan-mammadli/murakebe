import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CHAMFER, chamferPolygon, insetChamfer, OCTAGON, OCTAGON_SMALL } from './nisbet';

test('the chamfer scale is the NISBET one', () => {
  assert.deepEqual({ ...CHAMFER }, { xs: 4, sm: 6, md: 10, lg: 14 });
});

test('the polygon is 4-corner symmetric', () => {
  const polygon = chamferPolygon(10);
  assert.match(polygon, /^polygon\(10px 0, /);
  assert.match(polygon, /0 10px\)$/);
  assert.equal(polygon.split(',').length, 8);
});

test('erosion follows C - d*(2 - sqrt(2))', () => {
  assert.ok(Math.abs(insetChamfer(10, 1) - 9.41) < 0.01);
  assert.ok(Math.abs(insetChamfer(10, 4) - 7.66) < 0.01);
  assert.ok(Math.abs(insetChamfer(10, 5) - 7.07) < 0.01);
  for (const c of [4, 6, 10, 14]) {
    for (const d of [1, 4, 5]) {
      assert.ok(insetChamfer(c, d) <= c + 0.001);
    }
  }
});

test('octagons are 45 degree cuts', () => {
  assert.match(OCTAGON, /29\.29% 0/);
  assert.match(OCTAGON_SMALL, /14\.65% 0/);
  assert.equal(OCTAGON.split(',').length, 8);
  assert.equal(OCTAGON_SMALL.split(',').length, 8);
});
