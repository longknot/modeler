import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileModel } from './dist/probe.mjs';
import { linkage } from './linkage.mjs';

function ok(r) {
  assert.ok(r.ok, JSON.stringify(r.diagnostics));
  return r.value ?? r.model ?? r;
}
function fails(r, code) {
  assert.equal(r.ok, false);
  assert.equal(r.diagnostics[0].code, code);
}
function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-5, `${actual} vs ${expected}`);
}
function backend(maxBones = 256) {
  return {
    uploads: [],
    frames: [],
    disposals: 0,
    getCapabilities: () => ({ maxBones }),
    isAvailable: () => true,
    resize() {},
    capturePixels() {},
    upload(g) {
      this.uploads.push(g);
    },
    render(f) {
      this.frames.push(f);
    },
    dispose() {
      this.disposals++;
    },
  };
}

test('[QUERY-S007] preserve qualified expressions across lowering and attach', () => {
  let calls = 0;
  const model = ok(
    compileModel('import "parts" as Kit\nstartshape Kit.WORLD', {
      resolver: {
        resolve() {
          calls++;
          return `rule PATH { FRAME {x -2} FRAME {x 4} }
rule SITES = resample(PATH,4)
rule BACK = ~position(SITES)
rule WORLD { BALL {} }`;
        },
      },
    }),
  );
  const a = ok(model.attach({ backend: backend() }));
  assert.deepEqual(
    ok(model.track('Kit.SITES'))
      .keys()
      .map((f) => f.position[0]),
    [-2, -1, 0, 1, 2],
  );
  const b = ok(model.attach({ backend: backend() }));
  near(ok(model.track('Kit.BACK')).sampleTime(0).position[0], 2);
  for (const name of ['SITES', 'Kit.MISSING', ' Kit.PATH']) fails(model.track(name), 'EVAL-E006');
  assert.equal(calls, 1);
  a.dispose();
  b.dispose();
  model.dispose();
});

test('[QUERY-S007] isolated selectors cannot poison or advance scene evaluation', () => {
  const src = `startshape WORLD
evalmode dfs
selector KEY sequential
rule KEY { FRAME {x 1} }
rule KEY { FRAME {x 2} }
rule EARLY { KEY {} }
rule GUIDE { KEY {} }
rule FIRST * EARLY { ANCHOR["early"] {} }
rule MARK * GUIDE { ANCHOR["guide"] {} }
rule WORLD { FIRST {} MARK {} }`;
  for (const readFirst of [true, false]) {
    const model = ok(compileModel(src));
    const read = () => assert.equal(ok(model.track('GUIDE')).keys()[0].position[0], 1);
    if (readFirst) read();
    const before = ok(model.sample());
    assert.equal(before.anchors.find((a) => a.name === 'guide').position[0], 2);
    read();
    assert.deepEqual(ok(model.sample()), before);
    const view = ok(model.attach({ backend: backend() }));
    assert.equal(view.getAnchor('guide').position[0], 2);
    view.dispose();
    model.dispose();
  }
});

test('[QUERY-S007] [QUERY-S008] solve the rod between keys and compare with retained poses', (t) => {
  const model = ok(compileModel(linkage));
  const driver = ok(model.track('DRIVER'));
  const slider = ok(model.track('SLIDER'));
  fails(model.track('@connect.0'), 'EVAL-E006');
  fails(model.surface('@connect.0'), 'EVAL-E001');
  const view = ok(model.attach({ backend: backend() }));
  const [a, b] = slider.keys();
  const shortcut = 1 - Math.abs((a.position[0] + b.position[0]) / 2);
  assert.ok(shortcut > 0.39);
  let worst = 0;
  for (let i = 0; i <= 200; i++) {
    const time = ((i * 97) % 201) / 100;
    const y = 0.8 - 1.6 * Math.abs(time - 1);
    const x = -Math.sqrt(1 - y * y);
    const from = driver.sampleTime(time).position;
    const to = slider.sampleTime(time).position;
    near(from[1], y);
    near(to[0], x);
    const length = Math.hypot(...from.map((v, k) => v - to[k]));
    worst = Math.max(worst, Math.abs(1 - length));
    near(length, 1);
    view.seek(time);
    for (const [name, point] of [
      ['driver', from],
      ['end', to],
    ]) {
      const actual = view.getAnchor(name).position;
      point.forEach((v, k) => near(actual[k], v));
    }
  }
  t.diagnostic(`201 seeks, max length error ${worst}, endpoint shortcut error ${shortcut}`);
  view.dispose();
  model.dispose();
});

test('[QUERY-S008] guide traversal, misses, empty definitions and typed errors', () => {
  const model = ok(
    compileModel(`${linkage}
rule EMPTY {}
rule IMPOSSIBLE = connect(DRIVER,GUIDE,.25)`),
  );
  const track = ok(model.track('GUIDE'));
  track.keys()[0].position[0] = 99;
  track.sampleTime(0).position[0] = 99;
  track.closestPoint([-2, 1, 0]).position[0] = 99;
  track.firstIntersection([0, 0, 0], 2).position[0] = 99;
  assert.equal(track.keys()[0].position[0], -2);
  near(track.firstIntersection([0, 0, 0], 1).position[0], -1);
  near(track.closestPoint([0.5, 2, 0]).position[0], 0.5);
  assert.equal(track.firstIntersection([0, 3, 0], 1), null);
  const empty = ok(model.track('EMPTY'));
  assert.deepEqual(empty.keys(), []);
  assert.equal(empty.sampleTime(0), null);
  assert.equal(empty.firstIntersection([0, 0, 0], 1), null);
  assert.equal(empty.closestPoint([0, 0, 0]), null);
  for (const run of [
    () => track.sampleTime(-1),
    () => track.sampleTime(Number.NaN),
    () => track.closestPoint([1, 2]),
    () => track.firstIntersection([0, 0, Number.POSITIVE_INFINITY], 1),
    () => track.firstIntersection([0, 0, 0], -1),
  ]) {
    assert.throws(run, { name: 'ModelerError', code: 'API-E004' });
  }
  const bad = ok(model.track('IMPOSSIBLE'));
  assert.throws(() => bad.sampleTime(0), { name: 'ModelerError', code: 'ANIM-E008' });
  near(bad.sampleTime(0.5).position[0], -0.25);
  model.dispose();
});

test('[QUERY-S009] share only immutable inputs and static targets across two views', () => {
  const model = ok(compileModel(linkage));
  const left = backend();
  const right = backend();
  const a = ok(model.attach({ backend: left }));
  assert.deepEqual(model.stats(), { meshes: 1, indices: 1 });
  const b = ok(model.attach({ backend: right }));
  assert.equal(ok(model.surface('LAND')).closestPoint([0, 1, 0]).distance, 1);
  assert.deepEqual(model.stats(), { meshes: 1, indices: 1 });
  b.seek(0.25);
  b.setLiveParams({ Lift: -0.5 });
  const peer = () =>
    structuredClone([b.getCameraPose(), b.getLiveParams(), b.getAnchors(), right.frames]);
  const before = peer();
  a.seek(0.5);
  a.setCamera({ position: [1, 2, 6], target: [0, 0, 0] });
  a.setLiveParams({ Lift: 0.75 });
  assert.notDeepEqual(a.getCameraPose(), b.getCameraPose());
  near(a.getAnchor('driver').position[1], 0);
  near(b.getAnchor('driver').position[1], -0.4);
  near(a.getAnchor('live').position[1], 0.75);
  near(b.getAnchor('live').position[1], -0.5);
  near(ok(model.sample()).anchors.find((x) => x.name === 'live').position[1], 0);
  assert.equal(left.uploads.length, 1);
  assert.equal(right.uploads.length, 1);
  const tiny = backend(1);
  fails(model.attach({ backend: tiny }), 'ANIM-E005');
  assert.equal(tiny.disposals, 1);
  assert.deepEqual(peer(), before);
  a.dispose();
  b.dispose();
  model.dispose();
});

test('[QUERY-S010] model outlives views and borrowed handles expire together', () => {
  const model = ok(compileModel(linkage));
  const track = ok(model.track('GUIDE'));
  const surface = ok(model.surface('LAND'));
  const copy = track.sampleTime(0);
  const left = backend();
  const a = ok(model.attach({ backend: left }));
  const b = ok(model.attach({ backend: backend() }));
  assert.throws(() => model.dispose(), { code: 'API-E004' });
  a.dispose();
  a.dispose();
  assert.equal(left.disposals, 1);
  assert.throws(() => model.dispose(), { code: 'API-E004' });
  b.seek(0.5);
  near(b.getAnchor('end').position[0], -1);
  assert.deepEqual(track.sampleTime(0), copy);
  b.dispose();
  model.dispose();
  model.dispose();
  for (const run of [
    () => track.keys(),
    () => track.sampleTime(0),
    () => track.closestPoint([0, 0, 0]),
    () => track.firstIntersection([0, 0, 0], 1),
    () => surface.getGeometry(),
  ])
    assert.throws(run, { code: 'API-E004' });
  for (const r of [
    model.track('GUIDE'),
    model.surface('LAND'),
    model.attach({ backend: backend() }),
  ])
    fails(r, 'API-E004');
  assert.equal(copy.position[0], -2);
});
