import assert from 'node:assert/strict';
import { buildBvh } from './bvh.js';

let seed = 12345;
const random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 0x100000000;
};
const positions = new Float32Array(2000 * 12);
for (let tri = 0; tri < 2000; tri++) {
  const center = [random() * 10 - 5, random() * 10 - 5, random() * 10 - 5];
  for (let vertex = 0; vertex < 3; vertex++) {
    for (let axis = 0; axis < 3; axis++)
      positions[tri * 12 + vertex * 4 + axis] =
        (center[axis] as number) + (tri % 50 === 0 ? 0 : random() - 0.5);
    positions[tri * 12 + vertex * 4 + 3] = 1;
  }
}
const original = positions.slice();
const bvh = buildBvh(positions);
assert.deepEqual(positions, original, 'build preserves original triangle order/values');
assert.deepEqual(buildBvh(positions), bvh, 'build is deterministic');
assert.deepEqual(
  [...bvh.indices].sort((a, b) => a - b),
  Array.from({ length: 2000 }, (_, i) => i),
);
const integers = new Uint32Array(bvh.nodes);
const floats = new Float32Array(bvh.nodes);
assert.equal(integers[3], bvh.nodeCount, 'root nextNode ends at node count');
let covered = 0;
for (let node = 0; node < bvh.nodeCount; node++) {
  const nextNode = integers[node * 8 + 3] as number;
  assert.ok(nextNode > node && nextNode <= bvh.nodeCount, 'nextNode makes forward progress');
  const leaf = integers[node * 8 + 7] as number;
  const count = leaf & 7;
  const first = leaf >>> 3;
  covered += count;
  for (let i = 0; i < count; i++) {
    const tri = bvh.indices[first + i] as number;
    for (let vertex = 0; vertex < 3; vertex++) {
      for (let axis = 0; axis < 3; axis++) {
        const value = positions[tri * 12 + vertex * 4 + axis] as number;
        assert.ok(
          value >= (floats[node * 8 + axis] as number) &&
            value <= (floats[node * 8 + 4 + axis] as number),
        );
      }
    }
  }
}
assert.equal(covered, 2000, 'each triangle is in exactly one leaf');

type V3 = readonly [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
function triangleDistance(tri: number, origin: V3, direction: V3): number {
  const point = (vertex: number): V3 => [
    positions[tri * 12 + vertex * 4] as number,
    positions[tri * 12 + vertex * 4 + 1] as number,
    positions[tri * 12 + vertex * 4 + 2] as number,
  ];
  const a = point(0);
  const edge1 = sub(point(1), a);
  const edge2 = sub(point(2), a);
  const p = cross(direction, edge2);
  const determinant = dot(edge1, p);
  if (Math.abs(determinant) < 1e-8) return Number.POSITIVE_INFINITY;
  const delta = sub(origin, a);
  const u = dot(delta, p) / determinant;
  const q = cross(delta, edge1);
  const v = dot(direction, q) / determinant;
  const t = dot(edge2, q) / determinant;
  return u >= 0 && v >= 0 && u + v <= 1 && t > 0.0001 ? t : Number.POSITIVE_INFINITY;
}
function nearest(origin: V3, direction: V3, accelerated: boolean, limit: number): number {
  let result = limit;
  if (!accelerated) {
    for (let tri = 0; tri < 2000; tri++)
      result = Math.min(result, triangleDistance(tri, origin, direction));
    return result;
  }
  let node = 0;
  while (node < bvh.nodeCount) {
    let near = 0.0001;
    let far = result;
    for (let axis = 0; axis < 3; axis++) {
      const o = origin[axis] as number;
      const d = direction[axis] as number;
      const low = floats[node * 8 + axis] as number;
      const high = floats[node * 8 + axis + 4] as number;
      if (d === 0) {
        if (o < low || o > high) {
          far = Number.NEGATIVE_INFINITY;
          break;
        }
      } else {
        const a = (low - o) / d;
        const b = (high - o) / d;
        near = Math.max(near, Math.min(a, b));
        far = Math.min(far, Math.max(a, b));
      }
    }
    const nextNode = integers[node * 8 + 3] as number;
    const leaf = integers[node * 8 + 7] as number;
    if (near > far) {
      node = nextNode;
      continue;
    }
    if ((leaf & 7) === 0) {
      node++;
      continue;
    }
    for (let i = 0; i < (leaf & 7); i++)
      result = Math.min(
        result,
        triangleDistance(bvh.indices[(leaf >>> 3) + i] as number, origin, direction),
      );
    node = nextNode;
  }
  return result;
}
for (let i = 0; i < 1000; i++) {
  const origin: V3 = i % 2 === 0 ? [0, 0, 12] : [0, 0, 0];
  const direction: V3 =
    i % 10 === 0 ? [0, -0, -1] : [random() * 2 - 1, random() * 2 - 1, random() * 2 - 1];
  const limit = i % 3 === 0 ? 3 : 100;
  assert.equal(
    nearest(origin, direction, true, limit),
    nearest(origin, direction, false, limit),
    `ray ${i}: BVH matches brute-force reference`,
  );
}
console.log(
  JSON.stringify({
    result: 'PASS',
    triangles: 2000,
    rays: 1000,
    nodes: bvh.nodeCount,
    maxDepth: bvh.maxDepth,
  }),
);
