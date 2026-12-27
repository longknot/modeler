import assert from 'node:assert/strict';
import { cartesian, cycle, dot, normal, point } from '../folded-seam/fold.mjs';
import {
  asOperand,
  auditComponents,
  operand,
  orient,
} from '../nonconvex-intersection/intersect.mjs';
import { partition } from './boolean.mjs';
import { cylinder, plate } from './cases.mjs';
import { selectSide } from './occupancy.mjs';

function roof(heights) {
  const xy = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const vertices = [
    ...xy.map(([x, y]) => [x, y, 0]),
    ...xy.map(([x, y], i) => [x, y, heights[i]]),
    [0, 0, 2],
  ].map(point);
  const faces = [
    [0, 1, 2],
    [0, 2, 3],
  ];
  for (const [i, j] of cycle([0, 1, 2, 3]))
    faces.push([i, j, j + 4], [i, j + 4, i + 4], [i + 4, j + 4, 8]);
  return orient(vertices, faces);
}

function inspect(plan, op) {
  const vertices = [];
  const faces = [];
  const owners = [];
  const index = new Map();
  function intern(p) {
    if (!index.has(p.join())) {
      index.set(p.join(), vertices.length);
      vertices.push(p);
    }
    return index.get(p.join());
  }
  for (const f of plan.fragments) {
    const wind = selectSide(op, f.occupancy);
    if (!wind) continue;
    const face = f.points.map(intern);
    owners.push(f.input);
    faces.push(wind < 0 ? face.reverse() : face);
  }
  const parts = auditComponents(vertices, faces);
  const degree = Array(vertices.length).fill(0);
  const edges = new Map();
  for (const [i, f] of faces.entries())
    for (const [a, b] of cycle(f)) {
      const key = [a, b].sort().join();
      if (edges.has(key) && edges.get(key) !== owners[i]) {
        degree[a]++;
        degree[b]++;
      }
      edges.set(key, owners[i]);
    }
  const lookup = new Map();
  const rounded = vertices.map((v) => point(cartesian(v).map(Math.fround)));
  const remap = rounded.map((p, i) => {
    if (!lookup.has(p.join())) lookup.set(p.join(), i);
    return lookup.get(p.join());
  });
  const output = [];
  let flips = 0;
  for (const f of faces) {
    const ids = f.map((i) => remap[i]);
    if (new Set(ids).size < 3) continue;
    if (dot(normal(...ids.map((i) => rounded[i])), normal(...f.map((i) => vertices[i]))) <= 0n)
      flips++;
    output.push(ids);
  }
  const signature = (ps) => ps.map((p) => [p.depth, p.genus]);
  const after = auditComponents(rounded, output);
  assert.deepEqual(signature(after), signature(parts));
  const data = {
    op,
    faces: faces.length,
    degree: Math.max(...degree),
    merges: vertices.length - lookup.size,
    lost: faces.length - output.length,
    flips,
    genus: parts[0].genus,
  };
  console.log(data);
  return data;
}
const plan = partition(roof([2, 2, 2, 2]), roof([1, 3, 1, 3]));
for (const op of ['intersect', 'union']) {
  const result = plan.select(op);
  assert.equal(result.parts[0].genus, 0);
  assert.equal(result.loops, 2);
  assert.equal(inspect(plan, op).degree, 4);
}
assert.throws(() => plan.select('difference'), /vertex|manifold|touch/);
const a = operand(plate);
const drill = operand(cylinder(2));
const bored = asOperand(partition(a, drill).select('difference'));
const tool = operand(cylinder(1.25, '24*{rz 15} VERTEX {x 1.125}'));
const second = partition(bored, tool);
for (const op of ['union', 'difference', 'intersect']) {
  assert.throws(() => second.select(op), /Float32 vertex collapse/);
  const r = inspect(second, op);
  assert.equal(r.merges, op === 'difference' ? 2 : 6);
  assert.equal(r.lost, 2 * r.merges);
  assert.equal(r.flips, 0);
}
