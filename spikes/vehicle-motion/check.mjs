import assert from 'node:assert/strict';
import test from 'node:test';
import * as engine from '../../dist/modeler.es.js';
import { patch, vehicle } from './car.mjs';
import {
  DT,
  add,
  advance,
  clamp,
  course,
  dot,
  drive,
  gates,
  ground,
  len,
  recover,
  rotate,
  route,
  spawn,
  sub,
} from './physics.mjs';
import { landscape, tint } from './world.mjs';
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
test('[CAR-S003] gate order, recovery, timing and restart', () => {
  const lap = course();
  const pass = (i) => advance(lap, gates[i], true);
  pass(2);
  assert.equal(lap.next, 0);
  assert.deepEqual(recover(lap), spawn());
  pass(0);
  assert.equal(lap.next, 1);
  assert.ok(len(sub(recover(lap).p, gates[0])) < 2);
  for (let i = 1; i < gates.length; i++) pass(i);
  assert.ok(lap.finished && lap.time > 0);
  assert.equal(course().time, 0);
});
test('[CAR-S003] drive all gates in order by following the road without resets', () => {
  const s = spawn();
  const lap = course();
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
    );
    min = Math.min(min, rotate(s.q, [0, 1, 0])[1]);
    mDist = Math.max(mDist, dist);
    advance(lap, s.p, true);
    if (lap.finished) break;
  }
  console.log({ lapSeconds: lap.time, maxCenterlineDistance: mDist });
  assert.ok(lap.finished && min > 0.8 && mDist < 5);
});

test('[CAR-S005] roadside shafts and reflectors meet at one edge on both sides of the route', () => {
  const { data } = landscape();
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
