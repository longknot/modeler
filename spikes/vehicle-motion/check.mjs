import assert from 'node:assert/strict';
import test from 'node:test';
import * as engine from '../../dist/modeler.es.js';
import { followCamera, updateView, waypoint } from './camera.mjs';
import { patch, vehicle } from './car.mjs';
import { advance, compileGates, course, courseSource, recover } from './course.mjs';
import {
  DT,
  add,
  clamp,
  cross,
  dot,
  drive,
  gateFrames,
  ground,
  heights,
  len,
  ox,
  oz,
  roads,
  rotate,
  route,
  side,
  spawn,
  step,
  sub,
  unit,
  yaw,
} from './physics.mjs';
import { tileVisibility } from './render.mjs';
import { landscape } from './world.mjs';
function tint(code, k = 1) {
  return [0, 2, 4].map((i) => k * (Number.parseInt(code.slice(i, i + 2), 16) / 255));
}
const gates = compileGates();
const world = landscape(gates);
const { obstacles } = world;
const run = (s, n, g = 1, t = 0) => {
  for (let i = 0; i < n; i++) drive(s, g, t);
  return s;
};
test('[CAR-S001] launch, ballistic flight, landing and control', () => {
  const s = spawn();
  let air = 0;
  let longestFlight = 0;
  let land = false;
  for (let i = 0; i < 690; i++) {
    drive(s, 1, 0);
    assert.ok(Math.abs(len(s.q) - 1) < 1e-8);
    if (!s.contacts) {
      air++;
      const a = structuredClone(s);
      const b = structuredClone(s);
      drive(a, 1, 1);
      drive(b, -1, -1);
      if (!a.contacts) {
        assert.deepEqual(a.v, b.v);
        assert.ok(Math.abs(a.v[1] - s.v[1] + 9.81 * DT) < 1e-6);
      }
    } else {
      longestFlight = Math.max(longestFlight, air);
      if (air * DT >= 0.1) land = true;
      air = 0;
    }
  }
  console.log({ longestLandedFlightSeconds: longestFlight * DT });
  assert.ok(land && longestFlight * DT >= 0.1);
  assert.deepEqual(s, run(spawn(), 690));
  const a = run(spawn(), 170);
  assert.ok(a.v[2] < -5);
  assert.ok(len(run(structuredClone(a), 65, -1).v) < len(a.v));
  assert.ok(run(structuredClone(a), 120, 1, 1).p[0] > 1);
  assert.ok(run(a, 120, 1, -1).p[0] < -1);
  const hill = run(spawn(23, 54, 0), 220, 0);
  assert.ok(Math.abs(rotate(hill.q, [0, 1, 0])[0]) > 0.01);
  assert.ok(hill.contacts > 1);
});
test('[CAR-S002] single upload and offset anchor track integrated pose', () => {
  let uploads = 0;
  let renders = 0;
  const view = engine.createModeler({
    backend: {
      upload() {
        uploads++;
      },
      render() {
        renders++;
      },
      resize() {},
      capturePixels() {},
      isAvailable: () => true,
      dispose() {},
    },
  });
  const result = view.compile(vehicle());
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const s = spawn();
  for (let i = 0; i < 700; i++) {
    drive(s, 1, 0);
    if (i % 10) continue;
    view.setLiveParams(patch(s));
    assert.ok(len(sub(view.getAnchor('nose').position, add(s.p, rotate(s.q, [0, 0, -2])))) < 1e-5);
  }
  view.setLiveParams(patch(spawn()));
  assert.equal(uploads, 1);
  assert.equal(renders, 72);
  // Compare every vertex in order to a freshly built static MDG pose.
  const degrees = 37;
  const pose = patch(spawn(320, -320, (-degrees * Math.PI) / 180));
  pose.Y = 80;
  view.setLiveParams(pose);
  assert.equal(uploads, 1);
  const source = vehicle()
    .replace(/^param .*$/gm, '')
    .replace('q $Orientation', `ry ${degrees}`)
    .replace(/\$(\w+)/g, (_, key) => String(pose[key]));
  const reference = engine.compileGeometry(source);
  assert.ok(reference.ok, JSON.stringify(reference.diagnostics));
  const retained = view.getGeometry();
  for (const key of ['positions', 'normals']) {
    const expected = reference.geometry[key];
    assert.equal(retained[key].length, expected.length);
    for (let i = 0; i < expected.length; i++) {
      const bound = key === 'positions' ? Math.max(1, Math.abs(expected[i])) : 1;
      assert.ok(Math.abs(retained[key][i] - expected[i]) <= 1e-5 * bound, `${key}[${i}]`);
    }
  }
  view.dispose();
});
test('[CAR-S003] [CAR-S018] gate order, detection radius, recovery, timing and restart', () => {
  const boundary = course(gates);
  assert.equal(advance(boundary, [7.801, 100, 32], true), false);
  assert.equal(advance(boundary, [7.8, 100, 32], true), true);
  const lap = course(gates);
  const pass = (i) => advance(lap, gateFrames[i], true);
  pass(2);
  assert.equal(lap.next, 0);
  assert.deepEqual(recover(lap), spawn());
  pass(0);
  assert.equal(lap.next, 1);
  assert.ok(len(sub(recover(lap).p, gateFrames[0])) < 2);
  for (let i = 1; i < gates.length; i++) pass(i);
  assert.ok(lap.finished && lap.time > 0);
  assert.equal(course(gates).time, 0);
});
test('[CAR-S003] [CAR-S009] drive all gates in order by following the road without resets', () => {
  const s = spawn();
  const lap = course(gates);
  let min = 1;
  let mDist = 0;
  for (let i = 0; i < 120 * 140; i++) {
    const [x, y, z] = s.p;
    let nearest = 0;
    let dist = 1000;
    for (let j = 0; j < route.length; j++) {
      const [a, b] = route[j];
      const d = Math.hypot(a - x, b - z);
      if (d < dist) {
        dist = d;
        nearest = j;
      }
    }
    let j = nearest;
    while (Math.hypot(route[j][0] - x, route[j][1] - z) < 10) j = (j + 1) % route.length;
    const [a, b] = route[j];
    const dir = rotate(s.q, [0, 0, -1]);
    const error = Math.atan2(a - x, z - b) - Math.atan2(dir[0], -dir[2]);
    const velocity = dot(dir, s.v);
    const speed = lap.next < 2 ? 24 : 12;
    drive(
      s,
      velocity < speed ? 1 : velocity > speed + 1 ? -1 : 0,
      clamp(Math.sin(error) * 1.6, -1, 1),
      false,
      obstacles,
    );
    min = Math.min(min, rotate(s.q, [0, 1, 0])[1]);
    mDist = Math.max(mDist, dist);
    advance(lap, s.p, true);
    if (lap.finished) break;
  }
  console.log({ lapSeconds: lap.time, maxCenterlineDistance: mDist });
  assert.ok(lap.finished && min > 0.8 && mDist < 5);
});

test('[CAR-S005] [CAR-S013] roadside shafts and reflectors meet at one edge on both sides of the route', () => {
  const { data } = world;
  const corners = (code) => {
    const [r, g, b] = tint(code).map(Math.fround);
    const points = new Set();
    for (let i = 0; i < data.length; i += 8) {
      if (data[i + 3] === r && data[i + 4] === g && data[i + 5] === b)
        points.add(data.subarray(i, i + 3).join(','));
    }
    return points;
  };
  const shafts = corners('543633');
  const reflectors = corners('ffdb8d');
  for (let i = 0; i < route.length; i += 4) {
    const [x, z] = route[i];
    const [u, v] = route[(i + 1) % route.length];
    const d = Math.hypot(u - x, v - z);
    const at = (offset) => [x + (offset * (z - v)) / d, z + (offset * (u - x)) / d];
    for (const center of [-6.46, 6.46]) {
      const base = ground(...at(center));
      for (const side of [-0.08, 0.08]) {
        const [px, pz] = at(center + side);
        const point = (h) => [px, base + h, pz].map(Math.fround).join(',');
        assert.ok(shafts.delete(point(0.56)), 'shaft must end at the reflector seam');
        assert.ok(reflectors.delete(point(0.56)), 'reflector must start at the shaft seam');
        assert.ok(shafts.delete(point(-0.1)));
        assert.ok(reflectors.delete(point(0.77)));
      }
    }
  }
  assert.equal(shafts.size + reflectors.size, 0);
});

test('[CAR-S006] [CAR-S018] one frame for the camera, vehicle and resize with matching gate projection', () => {
  let uploads = 0;
  let renders = 0;
  let frame;
  let viewport;
  const view = engine.createModeler({
    backend: {
      upload() {
        uploads++;
      },
      render(next) {
        renders++;
        frame = next;
      },
      resize(...args) {
        viewport = args;
      },
      capturePixels() {},
      isAvailable: () => true,
      dispose() {},
    },
  });
  assert.ok(view.compile(vehicle()).ok);
  for (const [width, height, dpr, capped] of [
    [1360, 800, 2, 1800 / 1360],
    [390, 844, 3, 2],
  ]) {
    let resize = { width, height, dpr };
    const aspect = width / height;
    const sy = Math.max(0.48, 0.44 / aspect);
    let checked = 0;
    for (const [i, [x, , z, heading]] of gateFrames.entries()) {
      const s = spawn(x, z, heading);
      for (const mode of [0, 1, 2]) {
        const pose = followCamera(s.p, heading, s.p[1], mode);
        const before = renders;
        updateView(view, s, pose, resize);
        resize = undefined;
        assert.equal(renders, before + 1);
        assert.deepEqual(viewport, [width, height, capped]);
        assert.deepEqual(frame.cameraPosition, pose.position);
        assert.ok(
          len(sub(view.getAnchor('nose').position, add(s.p, rotate(s.q, [0, 0, -2])))) < 1e-5,
        );
        // Original Dustline projection, independent of the frame matrix.
        const f = unit(sub(pose.target, pose.position));
        const r = unit(cross(f, [0, 1, 0]));
        const u = cross(r, f);
        const next = (i + 1) % gates.length;
        const [gx, gy, gz] = gateFrames[next];
        const gate = gates[next].waypoint.position;
        assert.ok(len(sub(gate, [gx, gy + 5.5, gz])) < 1e-10);
        const delta = sub(gate, pose.position);
        const d = dot(delta, f);
        const nx = dot(delta, r) / (d * sy * aspect);
        const ny = dot(delta, u) / (d * sy);
        if (d <= 0 || Math.max(Math.abs(nx), Math.abs(ny)) >= 1) continue;
        const p = view.project(gate);
        assert.ok(p?.visible);
        assert.ok(Math.hypot(p.x - ((1 + nx) * width) / 2, p.y - ((1 - ny) * height) / 2) < 0.01);
        assert.ok(Math.abs(p.depth - (1 + (1.0003 * d - 0.17) / d) / 2) < 1e-5);
        assert.ok(tileVisibility(frame.viewProjection)({ center: gate, radius: 1 }));
        const hud = waypoint(view, pose, gate, { width, height });
        if (Math.abs(nx) <= 0.91) {
          const left = 50 + (width < 600 ? 38 : 44) * clamp(nx / 0.88, -1, 1);
          const top = clamp(50 - 50 * ny, width <= 680 ? 24 : 20, 62);
          assert.ok((Math.abs(hud.left - left) * width) / 100 < 0.01);
          assert.ok((Math.abs(hud.top - top) * height) / 100 < 0.01);
        }
        checked++;
      }
    }
    assert.ok(checked > 5);
  }
  const pose = { position: [0, 0, 0], target: [0, 0, -1] };
  updateView(view, spawn(), pose, { width: 1, height: 844, dpr: 1 });
  assert.ok(Math.abs(view.getCamera().fov - (179 * Math.PI) / 180) < 1e-10);
  updateView(view, spawn(), pose, { width: 1000, height: 1000, dpr: 1 });
  assert.ok(Math.abs(view.getCamera().fov - 2 * Math.atan(0.48)) < 1e-10);
  const visible = tileVisibility(frame.viewProjection);
  const tile = (x, z, radius = 0) => visible({ center: [x, 0, z], radius });
  assert.ok(tile(0, -0.086) && !tile(0, -0.084));
  assert.ok(tile(0, -566) && !tile(0, -567));
  assert.ok(!tile(5, -10) && tile(5, -10, 1) && !tile(0, 5, 1));
  const marker = (x, z) => waypoint(view, pose, [x, 0, z], { width: 1000, height: 1000 });
  assert.deepEqual(marker(0, -0.101), { left: 50, top: 50, angle: 0 });
  assert.equal(marker(0.001, -0.099).angle, -90);
  assert.equal(marker(-1, 1).angle, 90);
  assert.equal(marker(4.36, -10).angle, 0);
  assert.equal(marker(4.38, -10).angle, -90);
  assert.equal(uploads, 1);
  view.dispose();
});

test('[CAR-S007] displaced MDG preserves the oriented ground mesh, road, light and bounds', () => {
  const { data, bounds } = world;
  const triangles = new Set();
  for (let j = 0; j < side - 1; j++)
    for (let i = 0; i < side - 1; i++) {
      const a = j * side + i;
      const b = a + 1;
      const c = a + side;
      const d = c + 1;
      triangles.add([a, c, b].join());
      triangles.add([d, b, c].join());
    }
  assert.equal(triangles.size, 89888);
  for (const { start, count, center, radius } of bounds) {
    for (let i = start * 8; i < (start + count) * 8; i += 24) {
      if (data[i + 6] < 0) continue;
      const ids = [];
      for (let v = i; v < i + 24; v += 8) {
        const x = data[v];
        const h = data[v + 1];
        const z = data[v + 2];
        const k = (x - ox) / step + (side * (z - oz)) / step;
        ids.push(k);
        assert.equal(h, heights[k]);
        assert.equal(data[v + 6], roads[k]);
        const light =
          1 +
          0.046 * ((heights[k - 1] ?? h) - (heights[k + 1] ?? h)) +
          0.053 * ((heights[k + side] ?? h) - (heights[k - side] ?? h));
        assert.equal(data[v + 3], Math.fround(light));
        assert.ok(Math.hypot(x - center[0], h - center[1], z - center[2]) <= radius + 1e-5);
      }
      assert.ok(triangles.delete(ids.join()), 'unexpected ground triangle');
    }
  }
  assert.equal(triangles.size, 0);
});

test('[CAR-S008] obstacles follow rock surfaces and cactus trunks, excluding the driving lane', () => {
  const down = (x, z) =>
    obstacles.raycast(
      { origin: [x, ground(x, z) + 3, z], direction: [0, -1, 0] },
      { maxDistance: 4 },
    );
  assert.ok(
    obstacles.raycast(
      { origin: [-42, ground(-42, -13) + 6, 6], direction: [0, 0, -1] },
      { maxDistance: 19 },
    ),
  );
  assert.ok(down(10.47, 53.4), 'roadside rock');
  assert.ok(down(8.3, 53), 'trunk');
  assert.equal(down(-5.73, 56.6), null, 'small stone');
  assert.equal(down(0, 64), null);
  for (const [x, y, z, angle] of gateFrames) {
    assert.equal(obstacles.closestPoint([x, y + 0.8, z], { maxDistance: 2.4 }), null);
    assert.equal(
      obstacles.closestPoint([x + 5.85 * Math.cos(angle), y + 0.8, z + 5.85 * Math.sin(angle)], {
        maxDistance: 0.05,
      }),
      null,
    );
  }
});

function wall(x = -10, reverse = false) {
  const a = [x, -10, 0];
  const b = [10, -10, 0];
  const c = [10, 10, 0];
  const d = [x, 10, 0];
  const corners = [a, b, c, a, c, d];
  if (reverse) corners.reverse();
  return engine.createSurfaceIndex({
    positions: Float32Array.from(corners.flatMap((p) => [...p, 1])),
    bones: new Uint16Array(6),
  });
}
function impact(index, z, speed, lateral = 0, steps = 1) {
  const s = spawn(0, z);
  s.p[1] = 5;
  s.v = [lateral, 0, -speed];
  for (let i = 0; i < steps; i++) drive(s, 0, 0, false, index);
  return s;
}

test('[CAR-S009] head-on, glancing, stationary, off-center and fast contacts', () => {
  const slab = wall();
  for (const index of [slab, wall(-10, true)]) {
    const head = impact(index, 2.2, 24, 0, 4);
    assert.ok(head.p[2] > 1.9 && head.v[2] >= 0, 'stop and separate');
    assert.deepEqual(head, impact(index, 2.2, 24, 0, 4));
    const slide = impact(index, 2.2, 24, 10, 4);
    assert.ok(slide.v[0] > 3 && slide.v[2] >= 0, 'retain sliding');
    const still = impact(index, 1.9, 0);
    assert.ok(still.p[2] > 1.9 && len(still.v) <= 9.81 * DT + 1e-9);
    const fast = impact(index, 2.6, 480);
    assert.ok(fast.p[2] > 1.9 && fast.v[2] >= 0, 'center path must not cross wall');
  }
  const corner = impact(wall(0.57), 2.2, 24, 0, 4);
  assert.ok(Math.abs(corner.w[1]) > 0.2, 'off-center impact produces yaw');
});

test('[CAR-S009] glancing impact with a rock outcrop redirects the chassis', () => {
  const s = spawn(-42, 6);
  s.p[1] = 9.1;
  s.v[2] = -18;
  for (let i = 0; i < 32; i++) drive(s, 0, 0, false, obstacles);
  assert.ok(s.p[2] > 3 && s.v[2] > -6);
  assert.ok(s.v[0] > 2 && len(s.w) > 1);
  assert.ok(Math.abs(len(s.q) - 1) < 1e-8);
});

test('[CAR-S009] actual trunk impact and clear launch with the indexed landscape', () => {
  const s = spawn(8.3, 57);
  s.v[2] = -15;
  for (let i = 0; i < 32; i++) drive(s, 0, 0, false, obstacles);
  assert.ok(s.p[2] > 54.5 && s.v[2] > -2);
  const a = spawn();
  const b = spawn();
  for (let i = 0; i < 690; i++) {
    drive(a, 1, 0, false, obstacles);
    drive(b, 1, 0);
    assert.deepEqual(a, b);
  }
});

test('[CAR-S007] course grammar compiles through native displacement with the signed field', async () => {
  const { terrainSource } = await import('./terrain.mjs');
  const result = engine.compileGeometry(terrainSource, {
    heightMaps: { Course: { width: side, height: side, data: heights } },
  });
  assert.ok(result.ok);
  assert.equal(result.geometry.positions.length, 89888 * 12);
  assert.ok(result.geometry.materials.some((m) => m.displacement?.image === 'Course'));
});

test('[CAR-S010] one MDG cactus supplies the trunk, both arms and three tips', async () => {
  const { cactusModel } = await import('./scenery.mjs');
  const plant = cactusModel();
  const faces = [];
  plant((a, b, c, color, solid) => faces.push({ corners: [a, b, c], color, solid }), 0, 0, 0, 1);
  assert.equal(faces.length, 62);
  const trunk = faces.filter((f) => f.solid);
  assert.equal(trunk.length, 18);
  const near = (a, b) => Math.abs(a - b) < 1e-6;
  for (const [x, y, r] of [
    [0, 1, 0.058],
    [-0.173, 0.79, 0.041],
    [0.173, 0.63, 0.041],
  ]) {
    const tip = faces.filter((f) =>
      f.corners.some(([px, py, pz]) => near(px, x) && near(py, y + 0.7 * r) && near(pz, 0)),
    );
    assert.equal(tip.length, 6);
    for (const f of tip) {
      assert.equal(f.solid, x === 0);
      assert.ok(f.color.every((v, i) => near(v, tint('8c9951')[i])));
      for (const [px, py, pz] of f.corners.filter((p) => near(p[1], y)))
        assert.ok(near(Math.hypot(px - x, pz), r));
    }
  }
  for (const color of ['597454', '385b4c', '254944', '42715c', '719555', '9da858']) {
    assert.equal(trunk.filter((f) => f.color.every((v, i) => near(v, tint(color)[i]))).length, 2);
  }
  // The actual tall cactus near the start has solid bark only at its center.
  const y = ground(-8.6, 52) - 0.1 + 3.8 * 0.55;
  assert.ok(obstacles.closestPoint([-8.6 + 3.8 * 0.058, y, 52], { maxDistance: 1e-4 }));
  assert.equal(obstacles.closestPoint([-8.6 - 3.8 * 0.173, y, 52], { maxDistance: 0.2 }), null);
});

test('[CAR-S012] [CAR-S016] seeded scenery preserves tile and triangle counts and the last scattered cactus', () => {
  assert.equal(world.bounds.length, 296);
  assert.equal(world.data.length / 24, 230074);
  const x = 72.18047386407852;
  const z = 173.47537889983505;
  const h = 2.353263587038964;
  const tip = [x, ground(x, z) - 0.1 + h * 1.0406, z];
  assert.ok(obstacles.closestPoint(tip, { maxDistance: 1e-5 }));
});

test('[CAR-S011] the stone and mesa sweeps preserve seeded layers, lighting and closed tops', async () => {
  const { rockModel } = await import('./scenery.mjs');
  for (const [mesa, count, layers] of [
    [
      false,
      6,
      [
        [-0.62, 1],
        [0.35, 1, '914633'],
        [0.84, 0.61, 'bb6240'],
        [1, 0.34, 'e48a59'],
      ],
    ],
    [
      true,
      12,
      [
        [-0.52, 1.48],
        [0.16, 1.13, 'b95235'],
        [0.26, 0.88, 'ce633a'],
        [0.29, 0.87, 'ff9c5e'],
        [0.32, 0.83, 'e77e46'],
        [0.56, 0.74, 'c65937'],
        [0.63, 0.69, 'ee8550'],
        [0.66, 0.68, 'ffad6e'],
        [0.69, 0.67, 'c85d44'],
        [0.73, 0.72, 'a94738'],
        [0.91, 0.68, 'd56743'],
        [0.99, 0.61, 'ed8b52'],
        [1, 0.51, 'ffbf74'],
      ],
    ],
  ]) {
    const place = rockModel(mesa);
    const faces = [];
    const capture = (a, b, c, color, solid) => {
      assert.equal(solid, true);
      faces.push({ corners: [a, b, c], color });
    };
    let draws = 0;
    // Remove jitter to check the original meridian directly.
    place(capture, 0, 0, 0, 1, 1, true, () =>
      ++draws <= count * 3 ? [0, (1 - 0.82) / 0.28, 0.5][(draws - 1) % 3] : 0.5,
    );
    assert.equal(draws, count * (3 + layers.length - 1));
    assert.equal(faces.length, mesa ? 298 : 40);
    const rim = (ring, k) => {
      const [y, r] = layers[ring];
      const a = (2 * Math.PI * k) / count;
      return [Math.cos(a) * r, y, Math.sin(a) * r * (mesa ? 0.76 : 0.93)];
    };
    const close = (p, q) => assert.ok(len(sub(p, q)) < 1e-6);
    let at = 0;
    for (let n = 1; n < layers.length; n++)
      for (let k = 0; k < count; k++) {
        const a = rim(n - 1, k);
        const b = rim(n - 1, k + 1);
        const c = rim(n, k + 1);
        const d = rim(n, k);
        const [dx, , dz] = sub(c, d);
        const sun = (dz * 0.75 + dx * 0.7) / Math.hypot(dx, dz);
        for (const expected of [
          [a, b, c],
          [a, c, d],
        ]) {
          const face = faces[at++];
          face.corners.forEach((v, i) => close(v, expected[i]));
          close(face.color, tint(layers[n][2], 0.73 + 0.38 * sun + 0.13 * 0.5));
        }
      }
    for (let i = 1; i < count - 1; i++) {
      const face = faces[at++];
      face.corners.forEach((v, j) => close(v, rim(layers.length - 1, [0, i, i + 1][j])));
      close(face.color, tint(mesa ? 'ffa76a' : 'df8551'));
    }
    // A jittered model has exactly one site per meridian station and sector,
    // including the final wrap and the cap shared with the last layer.
    const sites = new Set();
    let seed = 0;
    place(
      (a, b, c) => {
        for (const v of [a, b, c]) sites.add(v.join());
      },
      13,
      3,
      7,
      9,
      15,
      false,
      () => ((++seed * 17) % 47) / 47,
    );
    assert.equal(sites.size, count * layers.length);
  }
});

test('[CAR-S013] [CAR-S016] [CAR-S018] each gate carries grounded, mirrored flags with raised markings', () => {
  const palette = ['372831', 'ffca25', '221e2c', '272330', '251e2b', 'ffaf20', 'fff4d8'];
  const keys = new Map(palette.map((code) => [tint(code).map(Math.fround).join(), code]));
  const { data } = world;
  const faces = [];
  for (let i = 0; i < data.length; i += 24) {
    if (data[i + 6] !== -1) continue;
    const code = keys.get(data.subarray(i + 3, i + 6).join());
    if (code) faces.push({ code, points: [0, 8, 16].map((k) => data.subarray(i + k, i + k + 3)) });
  }
  assert.equal(faces.length, 2 * (13 * 24 + 56));
  for (const [index, [cx, , cz, a]] of gateFrames.entries()) {
    const c = Math.cos(a);
    const s = Math.sin(a);
    for (const side of [-1, 1]) {
      const x = cx + side * c * 5.85;
      const z = cz + side * s * 5.85;
      const base = ground(x, z);
      const counts = {};
      const pole = new Set();
      for (const { code, points } of faces) {
        if (Math.hypot(points[0][0] - x, points[0][2] - z) > 1.1) continue;
        counts[code] = (counts[code] ?? 0) + 1;
        for (const [px, py, pz] of points) {
          const u = side * ((px - x) * c + (pz - z) * s);
          const depth = -(px - x) * s + (pz - z) * c;
          assert.ok(Math.abs(depth - (palette.indexOf(code) < 3 ? 0 : 0.025)) < 0.00002);
          if (code === '372831') pole.add([u, py - base].map((v) => Math.round(v * 1000)).join());
          else assert.ok(u >= -0.00002 && u <= 1.03002);
        }
      }
      assert.deepEqual(pole, new Set(['-46,-200', '50,-200', '-46,4750', '50,4750']));
      assert.deepEqual(
        counts,
        index === gates.length - 1
          ? { 372831: 2, '221e2c': 2, ffaf20: 8, fff4d8: 44 }
          : { 372831: 2, ffca25: 2, 272330: 12, '251e2b': 8 },
      );
    }
  }
});

test('[CAR-S014] eight MDG blades retain seeded angle, reach, height and tint', async () => {
  const { grassModel } = await import('./scenery.mjs');
  const tuft = grassModel();
  let draws = 0;
  let blade = 0;
  const stream = () => [Math.floor(draws / 4) / 8, 0.3, 0.8, 0.6][draws++ % 4];
  tuft(
    (left, right, tip, color, solid) => {
      assert.ok(!solid);
      const a = (blade * Math.PI) / 4;
      assert.ok(len(sub(left, [4 - 0.36, 1, 7])) < 1e-6);
      assert.ok(len(sub(right, [4 + 0.36, 1, 7])) < 1e-6);
      assert.ok(len(sub(tip, [4 + Math.cos(a) * 1.38, 3.1, 7 + Math.sin(a) * 1.38])) < 1e-6);
      assert.ok(len(sub(color, tint(blade % 3 ? 'e6a544' : '965129', 0.73 + 0.6 * 0.52))) < 1e-6);
      blade++;
    },
    4,
    1,
    7,
    2,
    stream,
  );
  assert.equal(draws, 32);
  assert.equal(blade, 8);
});

test('[CAR-S015] shadow footprints follow the terrain at each corner', async () => {
  const { shadowModel } = await import('./scenery.mjs');
  const x = 7;
  const z = 14;
  for (const long of [false, true]) {
    const shadow = shadowModel(long);
    const faces = [];
    shadow(
      (a, b, c, color, solid) => {
        assert.ok(!solid);
        assert.ok(len(sub(color, long ? tint('934633') : tint('954935', 0.93))) < 1e-6);
        for (const [u, y, v] of [a, b, c])
          assert.ok(Math.abs(y - ground(u, v) - (long ? 0.041 : 0.027)) < 1e-6);
        assert.ok(cross(sub(b, a), sub(c, a))[1] < 0);
        faces.push([a, b, c]);
      },
      x,
      z,
      2,
      long ? 2 : 3,
    );
    assert.equal(faces.length, long ? 12 : 2);
    const footprint = new Set(
      faces.flat().map(([u, , v]) => [u - x, v - z].map((k) => Math.round(k * 1000)).join()),
    );
    const expected = new Set();
    if (long) {
      for (let k = 0; k <= 6; k++)
        for (const side of [-124, 124]) expected.add([side - 176 * k, 320 * k].join());
    } else
      for (const corner of ['-2000,-3000', '2000,-3000', '700,3000', '-3300,3000'])
        expected.add(corner);
    assert.deepEqual(footprint, expected);
  }
});

test('[CAR-S017] [CAR-S019] the static layout supplies all 14 gate frames and recovery headings', () => {
  assert.equal(gates.length, 14);
  const layout = engine.compileGeometry(courseSource);
  assert.ok(layout.ok);
  assert.equal(layout.geometry.positions.length, 0);
  assert.deepEqual(
    gates.flatMap((gate) => Object.values(gate)),
    layout.anchors,
  );
  const lap = course(gates);
  for (const [i, [x, y, z, angle]] of gateFrames.entries()) {
    const { checkpoint, waypoint, recovery, left, right } = gates[i];
    for (const pose of [checkpoint, waypoint, recovery, left, right]) {
      assert.equal(pose.index, i);
      assert.ok(Math.abs(yaw(pose.rotation) - angle) < 1e-10);
    }
    assert.ok(len(sub(checkpoint.position, [x, y, z])) < 1e-10);
    assert.ok(len(sub(waypoint.position, [x, y + 5.5, z])) < 1e-10);
    for (const [offset, flag] of [
      [-5.85, left],
      [5.85, right],
    ])
      assert.ok(
        len(sub(flag.position, [x + Math.cos(angle) * offset, y, z + Math.sin(angle) * offset])) <
          1e-10,
      );
    assert.ok(len(sub(recovery.position, [x, y, z])) < 1e-10);
    assert.equal(advance(lap, [x, y, z], true), true);
    const s = recover(lap);
    assert.ok(len(sub(s.p, spawn(x, z, angle).p)) < 1e-10);
    assert.ok(Math.abs(yaw(s.q) - angle) < 1e-10);
  }
});

test('[CAR-S017] malformed layouts cannot associate roles with a different gate', () => {
  assert.throws(() => compileGates('startshape MISSING'), /course/i);
  assert.throws(
    () => compileGates(courseSource.replace('ANCHOR["left"]', 'ANCHOR["wrong"]')),
    /wrong/,
  );
  assert.throws(
    () => compileGates(courseSource.replace('ANCHOR["left"]', 'ANCHOR["right"]')),
    /right/,
  );
  assert.throws(() => compileGates(courseSource.replace('ANCHOR["recovery"] {}', '')), /recovery/);
  const common = 'ANCHOR["left"] {} ANCHOR["right"] {} ANCHOR["waypoint"] {}';
  const misplaced = `startshape S
evalmode dfs
rule S { EXTRA["checkpoint"] {} MISSING["checkpoint"] {} 12*{} OK["checkpoint"] {} }
rule EXTRA { ${common} ANCHOR["recovery"] {} ANCHOR["recovery"] {} }
rule MISSING { ${common} }
rule OK { ${common} ANCHOR["recovery"] {} }`;
  assert.throws(() => compileGates(misplaced), /recovery/);
  assert.throws(
    () => compileGates(misplaced.replace('EXTRA["checkpoint"] {} MISSING["checkpoint"] {}', '')),
    /14/,
  );
});

test('[CAR-S018] [CAR-S019] edited anchors move detection, HUD and recovery independently on a bend', () => {
  const edited = compileGates(`angle radians
evalmode dfs
startshape CIRCUIT
rule CIRCUIT { 14*{} TURN["checkpoint"] { x 20 z 40 ry -1.5707963267948966 } }
rule TURN {
  ANCHOR["left"] { x -4 }
  ANCHOR["right"] { x 6 }
  ANCHOR["waypoint"] { x 1 y 8 }
  ANCHOR["recovery"] { x 2 z 3 ry .4 }
}`);
  const lap = course(edited);
  assert.ok(len(sub(edited[0].waypoint.position, [20, 8, 41])) < 1e-10);
  assert.ok(len(sub(edited[0].left.position, [20, 0, 36])) < 1e-10);
  assert.ok(len(sub(edited[0].right.position, [20, 0, 46])) < 1e-10);
  assert.equal(advance(lap, [20, 0, 47.801], true), false);
  assert.equal(advance(lap, [20, 200, 47.8], true), true);
  const before = structuredClone(lap);
  const state = recover(lap);
  assert.deepEqual(lap, before);
  assert.ok(len(sub(state.p, [17, ground(17, 42) + 0.81, 42])) < 1e-10);
  assert.ok(len(sub(rotate(state.q, [0, 0, -1]), [Math.cos(0.4), 0, -Math.sin(0.4)])) < 1e-10);
  assert.deepEqual(recover(course(edited)), state);
});
