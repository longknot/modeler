import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileGeometry } from '../../src/api/modeler.ts';
import { compileModel } from './model.mjs';

const platform = `startshape WORLD
rule LAND { VERTEX {x -2 z -2} VERTEX {z 2} VERTEX {x 2 z -2} }
rule WORLD { LAND["platform"] {y 2} MARK {} }
rule SITES { FRAME {y 5} }
rule MARK * SITES : project(LAND,0,-1,0) { ANCHOR["foot"] {} }`;
const ray = { origin: [0, 5, 0], direction: [0, -1, 0] };

function ok(r) {
  assert.ok(r.ok, JSON.stringify(r.diagnostics));
  return r;
}

function fails(r, code) {
  assert.equal(r.ok, false);
  assert.equal(r.diagnostics[0].code, code);
}

test('[QUERY-S001] bind and snapshot once without running the start rule', () => {
  assert.equal(compileModel('rule BAD {').ok, false);
  const data = new Float32Array(4).fill(1);
  const options = { heightMaps: { H: { width: 2, height: 2, data } }, params: { Size: 2 } };
  const src = `startshape BAD
param float Size = 1 [1,3]
rule BAD { MISSING {} }
rule LAND { MATERIAL { displacement "H" amplitude .5 midpoint 0 } BALL {s $Size} }`;
  const ref = ok(compileGeometry(src.replace('startshape BAD', 'startshape LAND'), options));
  const { model } = ok(compileModel(src, options));
  data.fill(0);
  options.params.Size = 3;
  fails(model.sample(), 'EVAL-E006');
  const land = ok(model.surface('LAND')).value;
  assert.deepEqual(land.getGeometry().positions, ref.geometry.positions);
  fails(model.sample(), 'EVAL-E006');
  model.dispose();
});

test('[QUERY-S001] [QUERY-S002] preserve qualified names across calls and failures', () => {
  let calls = 0;
  const { model } = ok(
    compileModel('import "terrain" as Kit\nstartshape Kit.WORLD', {
      resolver: {
        resolve() {
          calls++;
          return platform;
        },
      },
    }),
  );
  for (const name of ['LAND', 'Kit.MISSING', ' Kit.LAND']) fails(model.surface(name), 'EVAL-E001');
  fails(model.surface('Kit.MARK'), 'EVAL-E013');
  assert.equal(ok(model.surface('Kit.LAND')).value.raycast(ray).distance, 5);
  assert.equal(ok(model.sample()).anchors.length, 2);
  assert.equal(calls, 1);
  model.dispose();
});

test('[QUERY-S002] definition and occurrence stay separate, mesh and index shared in both orders', () => {
  const reference = ok(compileGeometry(platform, { captureProjectionTargets: ['LAND'] }));
  for (const first of ['geometry', 'scene', 'ray']) {
    const { model } = ok(compileModel(platform));
    assert.deepEqual(model.stats(), { meshes: 0, indices: 0 });
    if (first === 'scene') ok(model.sample());
    const land = ok(model.surface('LAND')).value;
    if (first === 'geometry') {
      const copy = land.getGeometry();
      assert.deepEqual(copy, reference.projectionTargets.get('LAND'));
      copy.positions.fill(12);
      assert.deepEqual(model.stats(), { meshes: 1, indices: 0 });
    }
    assert.equal(land.raycast(ray).distance, 5);
    assert.equal(land.closestPoint([0, 2, 0]).distance, 2);
    assert.equal(land.raycast(ray, { maxDistance: 4 }), null);
    const sample = ok(model.sample());
    assert.deepEqual(sample.geometry, reference.geometry);
    assert.deepEqual(sample.anchors, reference.anchors);
    assert.equal(sample.anchors.find((a) => a.name === 'platform').position[1], 2);
    assert.equal(sample.anchors.find((a) => a.name === 'foot').position[1], 0);
    assert.deepEqual(
      ok(model.surface('LAND')).value.getGeometry(),
      reference.projectionTargets.get('LAND'),
    );
    assert.deepEqual(model.stats(), { meshes: 1, indices: 1 });
    model.dispose();
  }
});

test('[QUERY-S002] empty, unreachable and time-zero targets', () => {
  const source = `startshape WORLD
rule WORLD {}
rule EMPTY {}
rule LAND : UP { BALL {} }
rule UP fps 1 { FRAME {} FRAME { y 1 } }`;
  const { model } = ok(compileModel(source));
  assert.equal(ok(model.sample({ time: 1 })).geometry.positions.length, 0);
  const empty = ok(model.surface('EMPTY')).value;
  assert.equal(empty.raycast(ray), null);
  assert.equal(empty.closestPoint([0, 0, 0]), null);
  const land = ok(model.surface('LAND')).value;
  const copy = land.getGeometry();
  copy.primitives[0].center[0] = 100;
  assert.equal(land.getGeometry().primitives[0].center[0], 0);
  assert.ok(Math.abs(land.raycast(ray).distance - 4) < 1e-5);
  model.dispose();
});

test('[QUERY-S003] reads preserve selector, RNG and sample order', () => {
  const source = `startshape WORLD
evalmode dfs
selector KEY sequential
rule KEY { FRAME {x 1} }
rule KEY { FRAME {x 2} }
rule EARLY { KEY {} }
rule GUIDE { KEY {} }
rule FIRST * EARLY { ANCHOR["early"] {} }
rule MARK * GUIDE { ANCHOR["guide"] {} }
rule PICK 1 { BALL {x 1} }
rule PICK 1 { BALL {x -1} }
rule EXTRA { 6*{y 1} PICK {} FIRST {} }
rule MOVE fps 1 { FRAME {} FRAME {y 2} }
rule CHILD : MOVE { ANCHOR["moving"] {} }
rule WORLD { FIRST {} MARK {} CHILD {} 12*{z 2} PICK {} }`;
  const { model } = ok(compileModel(source));
  for (const time of [0, 0.75, 0.25, 0, 0.75]) {
    const ref = ok(compileGeometry(source, { time }));
    if (time !== 0) ok(model.surface('EXTRA')).value.closestPoint([0, 0, 0]);
    const s = ok(model.sample({ time }));
    assert.deepEqual(s.anchors, ref.anchors);
    assert.deepEqual(s.geometry, ref.geometry);
    assert.equal(s.anchors.find((a) => a.name === 'guide').position[0], 2);
    assert.equal(s.anchors.find((a) => a.name === 'moving').position[1], 2 * time);
    s.anchors[0].matrix.fill(15);
    s.geometry.positions.fill(12);
  }
  for (const time of [-1, Number.NaN, Number.POSITIVE_INFINITY])
    fails(model.sample({ time }), 'API-E004');
  model.dispose();
});

test('[QUERY-S004] borrowed handles expire, detached snapshots survive', () => {
  const { model } = ok(compileModel(platform));
  const land = ok(model.surface('LAND')).value;
  const mesh = land.getGeometry();
  const sample = ok(model.sample());
  model.dispose();
  model.dispose();
  fails(model.surface('LAND'), 'API-E004');
  fails(model.sample(), 'API-E004');
  for (const use of [
    () => land.raycast(ray),
    () => land.closestPoint([0, 0, 0]),
    () => land.getGeometry(),
  ])
    assert.throws(use, { name: 'ModelerError', code: 'API-E004' });
  assert.equal(mesh.positions.length, 12);
  assert.equal(sample.anchors.length, 2);
});

test('[QUERY-S002] isolated live defaults agree with the placement target across samples', () => {
  const source = `param live float Lift = 1 [-2, 2]
${platform.replace('rule LAND {', 'rule LAND { y $Lift ')}`;
  const ref = ok(compileGeometry(source, { captureProjectionTargets: ['LAND'] }));
  const { model } = ok(compileModel(source));
  const land = ok(model.surface('LAND')).value;
  assert.deepEqual(land.getGeometry(), ref.projectionTargets.get('LAND'));
  assert.equal(land.raycast(ray).distance, 4);
  for (const time of [0, 2, 1]) {
    const sample = ok(model.sample({ time }));
    assert.deepEqual(sample.anchors, ref.anchors);
    assert.equal(sample.anchors.find((a) => a.name === 'foot').position[1], 1);
  }
  assert.deepEqual(model.stats(), { meshes: 1, indices: 1 });
  model.dispose();
});
