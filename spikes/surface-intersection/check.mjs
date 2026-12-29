import assert from 'node:assert/strict';
import { createMulberry32 } from '../../src/api/rng.ts';
import { evaluate } from '../../src/evaluator/index.ts';
import { lowerProgram, parse } from '../../src/language/index.ts';
import { rotateVector } from '../../src/math/quaternions.ts';
import { download, reconstruction } from './export.mjs';
import { playhead, sample } from './frames.mjs';
import { intersect, mesh } from './intersect.mjs';
import { examples, geometry, source } from './models.mjs';
import { cross, distance, dot, norm } from './vectors.mjs';

function near(a, b, tol = 1e-6) {
  assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}, tolerance ${tol}`);
}
const same = (a, b) => near(distance(a, b), 0);
const surfaces = (pair) => pair.map((o) => mesh(geometry(source(o))));
const expected = {
  'Offset pipes': [1, 0],
  'Two spheres': [1, 0],
  'Crossed pipes': [4, 2],
  'Sphere and torus': [2, 0],
  'Vase and pipe': [4, 0],
};
function commands(src) {
  const ir = lowerProgram(parse(src).ast, src);
  assert.ok(ir.document);
  return (t) =>
    evaluate(ir.document.scene, { seed: 0, t, rng: createMulberry32() }).stream.commands;
}
function pose(actual, ref) {
  same(actual.position, ref.p);
  for (const [i, target] of [ref.x, ref.y, ref.z].entries()) {
    const axis = [0, 0, 0];
    axis[i] = 1;
    same(rotateVector(actual.orientation, axis), target);
  }
}
function checkTrack(track) {
  const { frames, closed, steps, roll } = track;
  assert.equal(frames.length, steps + 1);
  if (closed) assert.deepEqual(frames[0], frames.at(-1));
  else assert.ok(distance(frames[0].p, frames.at(-1).p) > 1);
  for (const { x, y, z } of frames) {
    for (const v of [x, y, z]) near(norm(v), 1);
    near(dot(x, y), 0);
    near(dot(y, z), 0);
    near(dot(x, z), 0);
    same(cross(x, y), z);
  }
  assert.ok(roll.every(Number.isFinite));
}
let tracks = 0;
let exportsChecked = 0;
for (const [name, pair] of Object.entries(examples)) {
  const [a, b] = surfaces(pair);
  const result = intersect(a, b);
  const reverse = intersect(b, a);
  assert.deepEqual(intersect(a, b), result);
  assert.deepEqual([result.curves.length, result.branches.length], expected[name]);
  assert.equal(result.contacts.length, 0);
  assert.equal(result.patches, 0);
  assert.ok(result.tests < a.faces.length * b.faces.length * 0.1);
  assert.equal(reverse.curves.length, result.curves.length);
  console.log(
    name,
    result.tests,
    'pairs, lengths',
    result.curves.map((c) => c.length.toFixed(5)).join(' '),
  );
  for (const [i, curve] of result.curves.entries()) {
    assert.equal(curve.closed, name !== 'Crossed pipes');
    if (name === 'Two spheres') {
      near(curve.length, Math.PI * Math.sqrt(3), 0.04);
      for (const { p } of curve.points) {
        near(p[0], 0);
        near(Math.hypot(p[1], p[2]), Math.sqrt(0.75), 0.012);
      }
    }
    if (name === 'Crossed pipes')
      for (const {
        p: [x, y, z],
      } of curve.points) {
        near(Math.abs(x), Math.abs(y));
        near(Math.hypot(y, z), 0.68, 0.001);
      }
    const backward = sample(reverse.curves[i], 48, 'surface');
    for (const mode of ['surface', 'bisector', 'transport']) {
      const track = sample(curve, 48, mode);
      tracks++;
      checkTrack(track);
      for (const [j, f] of track.frames.entries()) {
        const other = backward.frames[48 - j];
        same(f.p, other.p);
        near(dot(f.z, other.z), -1);
      }
      if (mode === 'transport') {
        for (const delta of track.roll) near(delta, track.correction / 48);
        if (name === 'Offset pipes') near(track.correction, -46.05, 0.01);
      }
      if (i !== 0) continue;
      for (const type of ['Tube', 'Weld', 'Rivets']) {
        const text = download(pair, track, type, 0.043);
        const geo = geometry(text);
        assert.ok(geo.positions.every(Number.isFinite));
        const cmd = commands(reconstruction(track, type, 0.043))(0);
        if (type === 'Rivets') {
          assert.equal(cmd.length, track.closed ? 48 : 49);
          for (const [j, segment] of cmd.entries()) {
            const f = track.frames[j];
            same(rotateVector(segment.from.orientation, [0, 0, 1]), f.y);
          }
        } else {
          assert.equal(cmd.length, 48);
          for (const [j, s] of cmd.entries()) {
            pose(s.from, track.frames[j]);
            pose(s.to, track.frames[j + 1]);
          }
        }
        const seek = commands(text);
        for (const j of [48, 0, 15, 37, 15]) {
          const rider = seek(j / 12).find((c) => c.kind === 'ball');
          pose(rider.frame, track.frames[j]);
          same(rider.frame.position, playhead(track, j / 48).p);
        }
        for (const time of [0.04, 1.738, 3.985]) {
          const rider = seek(time).find((c) => c.kind === 'ball');
          pose(rider.frame, playhead(track, time / 4));
        }
        exportsChecked++;
      }
    }
  }
  const first = sample(result.curves[0], 48, 'bisector');
  const src = download(pair, first, 'Weld', 0.04);
  const revealed = geometry(src.replace('// FIRST', 'FIRST').replace('// SECOND', 'SECOND'));
  assert.ok(revealed.positions.length > geometry(src).positions.length);
}
const [a, b] = examples['Two spheres'];
const apart = (x) => intersect(...surfaces([a, { ...b, x }]));
assert.equal(apart(1.7).curves.length, 0);
assert.equal(apart(1.5).contacts.length, 1);
assert.equal(apart(1.5).curves.length, 0);
assert.equal(apart(1.49).curves.length, 1);
assert.equal(apart(-0.5).curves.length, 0);
assert.ok(apart(-0.5).patches > 0);
console.log(tracks, 'frame tracks and', exportsChecked, 'animated MDG reconstructions passed.');
