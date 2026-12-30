import assert from 'node:assert/strict';
import test from 'node:test';
import { compileGeometry, createModeler } from '../../dist/modeler.es.js';
import { examples, scene } from './examples.mjs';
import { grid, sampler } from './height.mjs';
import { build, cache, normals, prepare } from './surface.mjs';

const near = (a, b) => assert.ok(Math.abs(a - b) < 2e-6, `${a} vs ${b}`);
const flat = grid(3, 3, () => 0.75);
const settings = {
  displacement: 'test',
  amplitude: 0.2,
  midpoint: 0.5,
  subdivision: 2,
  interpolation: 'spline',
};
const surfaces = examples();
test('[DSP-S001] top-first ramps, image nodes, overshoot, wrap and pole mean', () => {
  for (const method of ['bilinear', 'spline']) {
    const f = sampler(
      grid(3, 4, (u, v) => 0.25 * u + 0.75 * v),
      method,
    );
    near(f(0, 1), 0.75);
    near(f(0.7, 0.19), 0.3175);
    near(f(1.1, -0.2), 0.25);
    const g = sampler(
      grid(4, 2, (u) => (u > 0 && u < 1 ? 1 : 0)),
      method,
    );
    near(g(0.5, 0.2), method === 'spline' ? 1.125 : 1);
    const w = sampler(
      grid(4, 3, (u) => u, true),
      method,
      'sphere',
    );
    near(w(0, 0.5), w(1, 0.5));
    near(w(0.25, 0.5), 0.25);
    near(w(0.3, 1), 0.375);
    near(w(0.9, 0), 0.375);
  }
  assert.throws(() => grid(1, 2, () => 0));
  assert.throws(() => grid(3, 2, () => Number.NaN));
});
test('[DSP-S002] two arbitrary triangles share every edge subdivision', () => {
  const p = [
    [0, 0, 0],
    [1, 0.1, 0],
    [1.2, 0, 1],
    [0, 0, 1],
  ];
  const faces = [0, 2, 1, 0, 3, 2];
  const base = {
    p,
    faces,
    n: normals(p, faces),
    uv: [
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ],
  };
  for (const mode of ['linear', 'pn']) {
    const s = prepare(base, 2, mode);
    assert.equal(s.p.length, 25);
    assert.equal(s.faces.length, 32 * 3);
    const { mesh } = build(
      s,
      grid(2, 2, (u) => u),
      settings,
    );
    for (const [i, id] of s.faces.entries()) {
      const offset = 0.2 * (s.uv[id][0] - 0.5);
      for (let axis = 0; axis < 3; axis++)
        near(mesh.positions[3 * i + axis], s.p[id][axis] + offset * s.n[id][axis]);
    }
  }
  assert.throws(() => prepare(base, 8, 'linear'), /budget/);
  assert.throws(() => prepare(base, 1, 'sphere'));
  assert.throws(() => normals(p, [0, 0, 1]));
});
test('[DSP-S002] [DSP-S003] exact radial relief, seam chart, manifold and smooth normals', () => {
  const s = prepare(surfaces.moon.base, 2, 'sphere');
  const r = build(s, flat, settings);
  const edges = new Map();
  for (let i = 0; i < s.faces.length; i++) {
    const a = s.faces[i];
    const b = s.faces[i % 3 === 2 ? i - 2 : i + 1];
    const id = Math.min(a, b) * s.p.length + Math.max(a, b);
    const e = edges.get(id) ?? [0, 0];
    e[0]++;
    e[1] += a > b ? 1 : -1;
    edges.set(id, e);
    const p = r.mesh.positions.subarray(i * 3, i * 3 + 3);
    near(Math.hypot(...p), 1.05);
    near(Math.hypot(...r.mesh.normals.subarray(i * 3, i * 3 + 3)), 1);
    for (let j = 0; j < 3; j++) near(p[j], s.p[a][j] * 1.05);
    if (i % 3 === 0) {
      const u = [0, 2, 4].map((k) => r.mesh.uvs[i * 2 + k]);
      assert.ok(Math.max(...u) - Math.min(...u) < 0.1);
    }
  }
  assert.equal(s.faces.length / 3, 960 * 16);
  assert.equal(s.p.length, 7682);
  for (const [count, balance] of edges.values()) {
    assert.equal(count, 2);
    assert.equal(balance, 0);
  }
  assert.deepEqual(build(s, flat, settings).mesh, r.mesh);
  assert.throws(() => build(s, flat, { ...settings, amplitude: Number.NaN }));
  assert.throws(() => build(s, flat, { ...settings, amplitude: -4 }));
});
test('[DSP-S003] [DSP-S004] original grid, bounds, periodic LINETO rings and geometry cache', () => {
  const resolve = cache();
  const plane = surfaces.island.base;
  const resources = new Map([['test', flat]]);
  assert.throws(
    () => resolve(plane, resources, { ...settings, displacement: 'unknown' }, 'linear'),
    /unknown/,
  );
  const result = resolve(plane, resources, settings, 'linear');
  near(result.bounds.min[1], 0.05);
  near(result.bounds.max[1], 0.05);
  assert.equal(resolve(plane, resources, { ...settings, basecolor: [1, 0, 0] }, 'linear'), result);
  const changed = resolve(plane, resources, { ...settings, midpoint: 0.4 }, 'linear');
  assert.notEqual(changed, result);
  near(changed.bounds.max[1], 0.07);
  resources.set(
    'test',
    grid(3, 3, () => 0),
  );
  const replaced = resolve(plane, resources, { ...settings, midpoint: 0.4 }, 'linear');
  assert.notEqual(replaced, changed);
  near(replaced.bounds.max[1], -0.08);
  for (const key of ['tube', 'vase']) {
    const b = surfaces[key].base;
    assert.equal(b.p.length, 32 * new Set(b.uv.map((x) => x[1])).size);
    assert.ok(b.n[0][0] > 0.25);
  }
});
test('[DSP-S004] actual modeler MESH, GLB, STL and camera-only playback', () => {
  for (const example of Object.values(surfaces)) {
    const { base, image, material, mode } = example;
    const { mesh } = cache()(base, new Map([[material.displacement, image]]), material, mode);
    const source = scene(example);
    const g = compileGeometry(source, { meshes: { Relief: mesh } });
    assert.ok(g.ok, JSON.stringify(g.diagnostics));
    assert.ok(!g.geometry.primitives?.length);
    assert.equal(g.geometry.positions.length / 12, mesh.positions.length / 9);
    let uploads = 0;
    let last;
    const backend = {
      capturePixels() {
        throw Error('No GPU');
      },
      resize() {},
      dispose() {},
      isAvailable: () => true,
      upload() {
        uploads++;
      },
      render(frame) {
        last = [...frame.viewProjection];
      },
    };
    const view = createModeler({ backend, meshes: { Relief: mesh } });
    try {
      const c = view.compile(source);
      assert.ok(c.ok, JSON.stringify(c.diagnostics));
      const start = last;
      view.seek(1);
      assert.notDeepEqual(last, start);
      view.seek(0);
      assert.deepEqual(last, start);
      assert.equal(uploads, 1);
      const stl = view.exportSTL();
      assert.equal(
        new DataView(stl.buffer, stl.byteOffset).getUint32(80, true),
        mesh.positions.length / 9,
      );
      const glb = view.exportGLB();
      const size = new DataView(glb.buffer, glb.byteOffset).getUint32(12, true);
      const doc = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + size)));
      assert.equal(
        doc.accessors[doc.meshes[0].primitives[0].indices].count,
        mesh.positions.length / 3,
      );
    } finally {
      view.dispose();
    }
  }
});

test('[DSP-S003] sweep face winding stays consistent across every interior edge', () => {
  for (const key of ['tube', 'vase']) {
    const b = surfaces[key].base;
    const directed = new Set();
    for (let i = 0; i < b.faces.length; i++) {
      const a = b.faces[i];
      const c = b.faces[i % 3 === 2 ? i - 2 : i + 1];
      const edge = a * b.p.length + c;
      assert.ok(!directed.has(edge), key);
      directed.add(edge);
    }
    for (let i = 0; i < b.p.length; i++) {
      const [x, , z] = b.p[i];
      const radial = (x * b.n[i][0] + z * b.n[i][2]) / Math.hypot(x, z);
      if (key === 'tube') near(radial, 1);
      else {
        // The shoulder slopes inward, so validate against the true local
        // meridian instead of assuming every point has a radial normal.
        const line = b.uv
          .map((_, k) => k)
          .filter((k) => b.uv[k][0] === b.uv[i][0])
          .sort((a, c) => b.uv[a][1] - b.uv[c][1])
          .map((k) => b.p[k]);
        const j = line.indexOf(b.p[i]);
        const a = line[Math.max(j - 1, 0)];
        const c = line[Math.min(j + 1, line.length - 1)];
        const dy = c[1] - a[1];
        const dr = Math.hypot(c[0], c[2]) - Math.hypot(a[0], a[2]);
        near(radial, dy / Math.hypot(dy, dr));
        near(b.n[i][1], -dr / Math.hypot(dy, dr));
      }
    }
  }
});

test('[DSP-S002] cubic PN reconstruction reduces radial error on a smooth tube and sphere', () => {
  for (const key of ['tube', 'moon']) {
    const { base } = surfaces[key];
    const error = (mode) =>
      prepare(base, 2, mode).p.reduce(
        (max, [x, y, z]) =>
          Math.max(
            max,
            Math.abs(key === 'tube' ? Math.hypot(x, z) - 0.65 : Math.hypot(x, y, z) - 1),
          ),
        0,
      );
    assert.ok(error('pn') < error('linear') / 20);
  }
});

test('[DSP-S003] a warm cache still rejects invalid settings with the same spelling', () => {
  const resolve = cache();
  const plane = surfaces.island.base;
  const resources = new Map([['test', flat]]);
  const warm = resolve(plane, resources, settings, 'linear');
  for (const key of ['amplitude', 'midpoint', 'subdivision']) {
    assert.throws(() =>
      resolve(plane, resources, { ...settings, [key]: String(settings[key]) }, 'linear'),
    );
    assert.equal(resolve(plane, resources, settings, 'linear'), warm);
  }
});
