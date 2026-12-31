import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { compileGeometry, createModeler } from '../../../dist/modeler.es.js';
import { patch, vehicle } from '../car.mjs';
import { advance, course, courseSource, recover } from '../course.mjs';
import {
  drive,
  gateFrames,
  ground,
  heights,
  len,
  ox,
  oz,
  route,
  side,
  spawn,
  step,
  sub,
} from '../physics.mjs';
import { terrainSource } from '../terrain.mjs';
import { landscape, packLandscape, scenerySource } from './landscape.mjs';

const read = (file) => readFileSync(new URL(file, import.meta.url), 'utf8');
const source = scenerySource(read('scenery.mdg'));
const world = landscape(source, true);
const byName = (name) => world.anchors.filter((a) => a.name === name);
const count = (name) => byName(name).length;
const near = (p, q, eps = 0.0001) => assert.ok(len(sub(p, q)) < eps, `${p} vs ${q}`);

test('[PORT-S001] one terrain, both verges, all gates and grounded placements', () => {
  assert.equal(world.land.length, (side - 1) ** 2 * 24);
  for (let i = 0; i < world.land.length; i += 4) {
    const [x, y, z] = world.land.subarray(i, i + 3);
    assert.equal(y, heights[(x - ox) / step + side * ((z - oz) / step)]);
  }
  assert.equal(count('post'), 150);
  for (const [i, post] of byName('post').entries()) {
    const j = Math.floor(i / 2) * 4;
    const [x, z] = route[j];
    const [xx, zz] = route[j + 1];
    const a = Math.atan2(xx - x, z - zz);
    const side = i % 2 ? 1 : -1;
    const [u, , v] = post.position;
    near([u, v], [x + 6.46 * side * Math.cos(a), z + 6.46 * side * Math.sin(a)], 0.01);
  }
  assert.equal(world.gates.length, 14);
  for (const [i, gate] of world.gates.entries()) {
    const [x, y, z, heading] = gateFrames[i];
    near(gate.checkpoint.position, [x, y, z]);
    near(gate.waypoint.position, [x, y + 5.5, z]);
    near(gate.recovery.position, [x, y, z]);
    for (const side of [-1, 1]) {
      const [a, , b] = gate[side < 0 ? 'left' : 'right'].position;
      near([a, b], [x + Math.cos(heading) * side * 5.85, z + Math.sin(heading) * side * 5.85]);
    }
  }
  for (const name of ['left', 'right', 'post', 'cactus', 'tuft', 'pebble', 'boulder', 'mesa']) {
    assert.ok(count(name), name);
    for (const {
      position: [x, y, z],
    } of byName(name))
      near([y], [ground(x, z)]);
  }
  assert.throws(() => landscape('startshape MISSING'), /MISSING/);
  assert.throws(() => landscape('startshape A\nrule A { ANCHOR["checkpoint"] {} }'), /gate/i);
  const centers = 'ANCHOR["checkpoint"] {} '.repeat(14);
  assert.throws(
    () => landscape(`evalmode dfs\nstartshape A\nrule A { ${centers} }`),
    /Missing course anchor "left" at gate 1/,
  );
});

test('[PORT-S001] LAND is available even when no placement projects onto it', () => {
  const landRules = terrainSource.replace('startshape LAND', '');
  const plain = landscape(`${courseSource}\n${landRules}`, true);
  assert.equal(plain.gates.length, 14);
  assert.deepEqual(plain.land, world.land);
  assert.throws(() => landscape(courseSource), /LAND/);
});

test('[PORT-S001] matches the captured course and its packed vertices', () => {
  const scene = compileGeometry(source, {
    captureProjectionTargets: ['LAND'],
    heightMaps: { Course: { width: side, height: side, data: heights } },
  });
  assert.ok(scene.ok, JSON.stringify(scene.diagnostics));
  const land = scene.projectionTargets.get('LAND').positions;
  const captured = packLandscape(scene, land);
  assert.deepEqual(world.land, land);
  assert.deepEqual(world.anchors, scene.anchors);
  assert.deepEqual(world.gates, captured.gates);
  assert.deepEqual(world.bounds, captured.bounds);
  assert.ok(Buffer.from(world.data.buffer).equals(Buffer.from(captured.data.buffer)));
});

test('[PORT-S002] deterministic formations, scatter, shadows and tiles', () => {
  const counts = Object.fromEntries(
    ['cactus', 'tuft', 'pebble', 'boulder', 'mesa', 'horizon'].map((n) => [n, count(n)]),
  );
  console.log(counts, { triangles: world.data.length / 24, tiles: world.bounds.length });
  assert.ok(counts.cactus >= 100 && counts.tuft >= 300 && counts.pebble >= 300);
  assert.ok(counts.mesa >= 12 && counts.horizon >= 48);
  assert.ok(world.shadows.length >= counts.cactus * 6);
  for (const [x, y, z] of world.shadows) {
    const gap = y - ground(x, z);
    assert.ok(gap > 0 && gap < 0.2, `shadow clearance ${gap}`);
  }
  const repeat = landscape(source, true);
  assert.deepEqual(repeat.anchors, world.anchors);
  assert.ok(Buffer.from(repeat.data.buffer).equals(Buffer.from(world.data.buffer)));
  assert.deepEqual(repeat.bounds, world.bounds);
});

// A dense sample with a conservative margin proves clearance on entire
// road segments. Distance to the projected triangle is 1-Lipschitz.
function distanceToFace(x, z, points) {
  let sign = 0;
  let mixed = false;
  let nearest = Number.POSITIVE_INFINITY;
  for (let i = 0; i < 3; i++) {
    const [a, , b] = points[i];
    const [c, , d] = points[(i + 1) % 3];
    const u = c - a;
    const v = d - b;
    const dx = x - a;
    const dz = z - b;
    const s = Math.sign(u * dz - v * dx);
    if (s && sign && sign !== s) mixed = true;
    if (s) sign = s;
    const t = Math.max(0, Math.min(1, (dx * u + dz * v) / (u * u + v * v || 1)));
    nearest = Math.min(nearest, Math.hypot(dx - t * u, dz - t * v));
  }
  const [[a, , b], [c, , d], [e, , f]] = points;
  return mixed || (c - a) * (f - b) === (d - b) * (e - a) ? nearest : 0;
}
test('[PORT-S003] solid faces leave a clear road, jump and recovery', () => {
  const { obstacles } = world;
  for (const [x, z, h] of [
    [8.3, 53, 0.5],
    [-42, -13, 5],
  ]) {
    const hit = obstacles.raycast(
      { origin: [x, ground(x, z) + h, z], direction: [1, 0, 0] },
      { maxDistance: 25 },
    );
    assert.ok(hit && hit.distance < (x > 0 ? 0.2 : 20), `collision at ${x},${z}`);
  }
  const samples = route.flatMap(([x, z], i) => {
    const [u, v] = route[(i + 1) % route.length];
    const n = Math.ceil(Math.hypot(u - x, v - z) * 2);
    return Array.from({ length: n }, (_, j) => [x + ((u - x) * j) / n, z + ((v - z) * j) / n]);
  });
  for (const face of world.solids) {
    const xs = face.map((p) => p[0]);
    const zs = face.map((p) => p[2]);
    const lo = Math.min(...xs) - 3.25;
    const hi = Math.max(...xs) + 3.25;
    const bottom = Math.min(...zs) - 3.25;
    const top = Math.max(...zs) + 3.25;
    for (const [x, z] of samples)
      if (x >= lo && x <= hi && z >= bottom && z <= top)
        assert.ok(
          distanceToFace(x, z, face) > 3.25,
          `intrusion near ${x},${z} ${JSON.stringify(face)}`,
        );
  }
  const lap = course(world.gates);
  const s = recover(lap);
  let air = 0;
  for (let i = 0; i < 600; i++) {
    drive(s, 1, 0, false, obstacles);
    if (!s.contacts) air++;
    advance(lap, s.p, true);
  }
  assert.ok(air >= 12 && lap.next >= 1);
  for (let i = 0; i < 14; i++) {
    lap.next = i;
    assert.equal(obstacles.closestPoint(recover(lap).p, { maxDistance: 2.4 }), null);
  }
});

test('[PORT-S004] editable vehicle retains live wheel and body motion', () => {
  const views = [vehicle(), read('vehicle.mdg')].map((text) => {
    const view = createModeler({
      backend: {
        upload() {},
        render() {},
        resize() {},
        capturePixels() {},
        isAvailable: () => true,
        dispose() {},
      },
    });
    assert.deepEqual(view.compile(text).diagnostics, []);
    return view;
  });
  const [old, car] = views;
  try {
    for (const s of [
      spawn(),
      { ...spawn(12, 40, 0.87), steer: 0.25, spin: 1.6, travel: [-0.42, -0.19, -0.27, -0.3] },
    ]) {
      for (const view of views) view.setLiveParams(patch(s));
      near(old.getAnchor('nose').position, car.getAnchor('nose').position);
      const a = old.getGeometry();
      const b = car.getGeometry();
      assert.equal(a.positions.length, b.positions.length);
      for (let i = 0; i < a.positions.length; i++)
        assert.ok(Math.abs(a.positions[i] - b.positions[i]) < 0.01, `car coordinate ${i}`);
      assert.deepEqual(a.colors, b.colors);
    }
  } finally {
    for (const view of views) view.dispose();
  }
});
