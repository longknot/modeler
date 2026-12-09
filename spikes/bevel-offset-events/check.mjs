import assert from 'node:assert/strict';
import { fixtures } from './fixtures.mjs';
import { area, crossings, eventOffset, orient, rawOffset, winding } from './offset.mjs';
const rows = [];
for (const f of fixtures) {
  const before = JSON.stringify(f.points);
  const raw = rawOffset(f.points, f.width);
  const result = eventOffset(f.points, f.width);
  assert.equal(JSON.stringify(f.points), before);
  assert.deepEqual(eventOffset(f.points, f.width), result, 'deterministic event history');
  assert.ok(result.points.flat().every(Number.isFinite));
  assert.equal(crossings(result.points), 0);
  const shifted = f.points.map(([x, y]) => [x + 3.4, y - 2.7]);
  const moved = eventOffset(shifted, f.width);
  assert.equal(moved.status, result.status);
  assert.equal(moved.points.length, result.points.length);
  for (let i = 0; i < result.points.length; i++) {
    assert.ok(Math.abs(moved.points[i][0] - 3.4 - result.points[i][0]) < 1e-7);
    assert.ok(Math.abs(moved.points[i][1] + 2.7 - result.points[i][1]) < 1e-7);
  }
  if (f.id === 'acute') {
    assert.equal(result.events.length, 0);
    const clipped = rawOffset(f.points, f.width, 1.1);
    assert.equal(clipped.length, 6);
  }
  if (f.id === 'collapse') {
    const expected = 0.1 / (0.1 + Math.sqrt(1.01));
    assert.equal(result.status, 'empty');
    assert.ok(Math.abs(result.distance - expected) < 1e-12);
    assert.ok(Math.abs(area(raw)) > 0);
    const center = raw.reduce((a, p) => [a[0] + p[0] / 3, a[1] + p[1] / 3], [0, 0]);
    assert.equal(winding(raw, center), 1, 'raw polygon resurrects with nonzero winding');
    assert.deepEqual(eventOffset(f.points, 0.17).points, [], 'empty remains empty');
  }
  if (f.id === 'notch') {
    assert.equal(result.events.length, 1);
    assert.equal(result.points.length, 7);
    assert.equal(crossings(raw), 1);
  }
  if (f.id === 'mapleM') {
    assert.equal(f.points.length, 22);
    assert.equal(result.events.length, 7);
    assert.equal(result.points.length, 15);
    assert.equal(crossings(raw), 3);
    assert.ok(Math.abs(result.events[0].distance - 0.00160360665) < 1e-10);
  }
  const scaled = eventOffset(
    f.points.map((p) => p.map((v) => v * 2)),
    f.width * 2,
  );
  assert.equal(scaled.status, result.status);
  assert.equal(scaled.points.length, result.points.length);
  for (let i = 0; i < result.points.length; i++)
    for (let axis = 0; axis < 2; axis++)
      assert.ok(Math.abs(scaled.points[i][axis] / 2 - result.points[i][axis]) < 1e-7);
  if (result.status === 'ok')
    for (let i = 0; i < result.points.length; i++)
      for (const id of result.vertexKeys[i]) {
        const a = f.points[id];
        const b = f.points[(id + 1) % f.points.length];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const l = Math.hypot(dx, dy);
        const n = [dy / l, -dx / l];
        const v = result.points[i];
        assert.ok(
          Math.abs(n[0] * (v[0] - a[0]) + n[1] * (v[1] - a[1]) + f.width) < 1e-8,
          'surviving supporting line offset',
        );
      }
  rows.push({
    case: f.id,
    distance: f.width,
    rawVertices: raw.length,
    rawCrossings: crossings(raw),
    eventVertices: result.points.length,
    events: result.events.map((e) => ({ distance: e.distance, edges: e.edges })),
    status: result.status,
  });
}
// Convex orientation reversal plus expansion has no collapse.
assert.equal(eventOffset(orient(fixtures[1].points, -1), 0.17).status, 'ok');
// A dumbbell neck pinches before any ordinary edge disappears: stop, do not claim repair.
const dumbbell = orient(
  [
    [-3, -1],
    [-1, -1],
    [-1, -0.2],
    [1, -0.2],
    [1, -1],
    [3, -1],
    [3, 1],
    [1, 1],
    [1, 0.2],
    [-1, 0.2],
    [-1, 1],
    [-3, 1],
  ],
  1,
);
assert.equal(eventOffset(dumbbell, 0.3).status, 'unsupported split/merge');
for (const f of fixtures)
  for (let k = 0; k <= 100; k++) {
    const r = eventOffset(f.points, (f.max * k) / 100);
    assert.ok(r.points.flat().every(Number.isFinite));
    if (r.status === 'ok') assert.equal(crossings(r.points), 0);
  }

const h = 0.1 * (1 + Math.SQRT1_2);
const simultaneous = orient(
  [
    [-2.9, -1],
    [-1, -1],
    [-1, -h],
    [1, -h],
    [1, -1],
    [3, -1],
    [3, 1],
    [1, 1],
    [1, h],
    [-1, h],
    [-1, 1],
    [-3, 1],
    [-3, -0.9],
  ],
  1,
);
assert.equal(eventOffset(simultaneous, 0.3).status, 'unsupported split/merge');
const tiny = 1e-10;
const thin = orient(
  [
    [-3, -1],
    [-1, -1],
    [-1, -tiny],
    [1, -tiny],
    [1, -1],
    [3, -1],
    [3, 1],
    [1, 1],
    [1, tiny],
    [-1, tiny],
    [-1, 1],
    [-3, 1],
  ],
  1,
);
assert.equal(eventOffset(thin, 0.3).status, 'unsupported split/merge');

console.log(JSON.stringify({ checks: 'pass', rows }, null, 2));
