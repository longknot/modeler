import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileGeometry } from '../../src/api/modeler.ts';
import { createSurfaceIndex } from '../../src/api/surface.ts';
import { packLandscape } from '../vehicle-motion/mdg/landscape.mjs';
import { dustline, lumen, ok } from './fixtures.mjs';
import { compileModel } from './model.mjs';

const sub = (a, b) => a.map((x, i) => x - b[i]);
const add = (a, b) => a.map((x, i) => x + b[i]);
const scale = (v, s) => v.map((x) => s * x);
const unit = (v) => scale(v, 1 / Math.hypot(...v));

// Replicate game.js ground(), clear() and the two suggested relay sites.
function beams(surface, anchors) {
  const positions = (name) => anchors.filter((a) => a.name === name).map((a) => a.position);
  const bases = positions('base');
  const lamps = positions('lamp');
  assert.equal(bases.length, 3);
  assert.equal(lamps.length, 3);
  const clear = (a, b) =>
    !surface.raycast(
      { origin: a, direction: unit(sub(b, a)) },
      { maxDistance: Math.hypot(...sub(b, a)) - 0.01 },
    );
  return [0, 1].map((i) => {
    const n = unit(add(unit(bases[i]), unit(bases[i + 1])));
    const p = surface.raycast({ origin: scale(n, 19), direction: scale(n, -1) }).position;
    const pole = add(p, scale(n, 2.4));
    return {
      direct: clear(lamps[i], lamps[i + 1]),
      left: clear(lamps[i], pole),
      right: clear(lamps[i + 1], pole),
      clearOfBases: bases.every((b) => Math.hypot(...sub(b, p)) > 1.5),
    };
  });
}

if (process.argv.includes('--lumen'))
  test('[QUERY-S005] Lumen visibility and isolated planet survive either order and removal of the scene', () => {
    const { source, options } = lumen();
    const baseline = ok(
      compileGeometry(source, { ...options, captureProjectionTargets: ['GLOBE'] }),
    );
    const globe = baseline.projectionTargets.get('GLOBE');
    const expected = beams(createSurfaceIndex(globe), baseline.anchors);
    assert.deepEqual(
      expected,
      Array(2).fill({ direct: false, left: true, right: true, clearOfBases: true }),
    );
    for (const first of [true, false]) {
      const { model } = ok(compileModel(source, options));
      if (first) {
        const surface = ok(model.surface('GLOBE')).value;
        assert.deepEqual(beams(surface, baseline.anchors), expected);
      }
      const scene = ok(model.sample());
      const surface = ok(model.surface('GLOBE')).value;
      assert.deepEqual(scene.anchors, baseline.anchors);
      assert.deepEqual(scene.geometry, baseline.geometry);
      assert.deepEqual(surface.getGeometry(), globe);
      assert.deepEqual(beams(surface, scene.anchors), expected);
      assert.deepEqual(model.stats(), { meshes: 1, indices: 1 });
      model.dispose();
    }
    const empty = source.replace(
      'rule ORBIT { GLOBE {} LIGHTHOUSES {} FOREST {} }',
      'rule ORBIT {}',
    );
    assert.notEqual(empty, source);
    const { model } = ok(compileModel(empty, options));
    const scene = ok(model.sample());
    assert.equal(scene.geometry.positions.length, 0);
    assert.equal(scene.anchors.length, 0);
    assert.deepEqual(model.stats(), { meshes: 0, indices: 0 });
    const surface = ok(model.surface('GLOBE')).value;
    assert.deepEqual(surface.getGeometry(), globe);
    assert.deepEqual(beams(surface, baseline.anchors), expected);
    model.dispose();
    console.log({
      globe: globe.positions.length / 12,
      scene: baseline.geometry.positions.length / 12,
      anchors: baseline.anchors.length,
      expected,
    });
  });

test('[QUERY-S006] Dustline packed vertices, terrain and all gate poses match capture', () => {
  const { source, options } = dustline();
  const captured = ok(compileGeometry(source, { ...options, captureProjectionTargets: ['LAND'] }));
  const baseline = packLandscape(captured, captured.projectionTargets.get('LAND').positions, true);
  const { model } = ok(compileModel(source, options));
  const scene = ok(model.sample());
  const land = ok(model.surface('LAND')).value.getGeometry();
  assert.deepEqual(land.positions, baseline.land);
  assert.deepEqual(scene.anchors, baseline.anchors);
  const packed = packLandscape(scene, land.positions);
  assert.equal(packed.gates.length, 14);
  assert.deepEqual(packed.gates, baseline.gates);
  assert.deepEqual(packed.bounds, baseline.bounds);
  assert.deepEqual(packed.data, baseline.data);
  assert.deepEqual(model.stats(), { meshes: 1, indices: 1 });
  console.log({
    terrain: land.positions.length / 12,
    packed: packed.data.byteLength,
    gates: packed.gates.length,
    anchors: scene.anchors.length,
  });
  model.dispose();
});
