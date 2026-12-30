import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileGeometry, parseMesh } from '../../dist/modeler.es.js';
import { distance, ground } from '../vehicle-motion/physics.mjs';
import { experiment } from './bundle.mjs';
import { dustline } from './dustline.mjs';

const { project } = await experiment();

function near(a, b, eps = 1e-5) {
  assert.equal(a.length, b.length);
  for (const [i, x] of a.entries()) assert.ok(Math.abs(x - b[i]) <= eps, `${a} vs ${b}`);
}

const patch = 'rule TILE { VERTEX {x -1 z -1} VERTEX {z 1} VERTEX {x 1 z -1} }';
const basic = `startshape WORLD
rule WORLD { TILE {y 3} FIRST {} SECOND {} }
rule FIRST * SITE : project(LAND, 0, -2, 0) { ANCHOR["a"] {} }
rule SECOND * SITE : project(LAND) { ANCHOR["b"] {} }
rule LAND { TILE {y 1} }
rule SITE { FRAME {y 4} }
${patch}`;

test('[PROJ-S001] isolate, reuse, and rebuild a named target', () => {
  for (const y of [1, 2]) {
    const { targets, sites, anchors } = project(basic.replace('y 1', `y ${y}`));
    assert.deepEqual(
      targets.map((t) => [t.name, t.triangles]),
      [['LAND', 1]],
    );
    assert.equal(sites.length, 2);
    assert.deepEqual(
      anchors.map((a) => a.name),
      ['a', 'b'],
    );
    for (const a of anchors) near(a.position, [0, y, 0]);
  }
});

test('[PROJ-S001] malformed directions and failed or recursive targets fail the run', () => {
  for (const direction of ['0,0,0', '0,1', '0,1,1e999', '0,NaN,1', '0,,1']) {
    assert.throws(() => project(basic.replace('0, -2, 0', direction)), /direction/);
  }
  assert.throws(() => project(basic.replace('project(LAND)', 'project(UNKNOWN)')), /UNKNOWN/);
  assert.throws(() => project(basic.replace('TILE {y 1}', 'FIRST {}')), /target/i);
  assert.throws(() => project(basic.replace('TILE {y 1}', 'MESH("missing") {}')), /missing/i);
  assert.equal(project(basic).anchors.length, 2);
});

test('[PROJ-S001] guard target dependencies before iterating an empty track', () => {
  const cyclic = basic.replace('TILE {y 1}', 'FIRST {}').replace('FRAME {y 4}', '');
  assert.throws(() => project(cyclic), /depends on FIRST/);
});

test('[PROJ-S001] [PROJ-S002] separate targets, face ties, degenerates and coplanar misses', () => {
  const source = `${basic
    .replace('TILE {y 1}', 'VERTEX {} VERTEX {} VERTEX {} TILE {y 1} TILE {y 1}')
    .replace('project(LAND)', 'project(OTHER)')}\nrule OTHER { TILE {y 2} }`;
  const r = project(source);
  assert.deepEqual(
    r.targets.map((t) => t.name),
    ['LAND', 'OTHER'],
  );
  assert.deepEqual(
    r.sites.map((s) => s.hit.triangleIndex),
    [1, 0],
  );
  assert.deepEqual(
    r.anchors.map((a) => a.position[1]),
    [1, 2],
  );
  const parallel = project(basic.replace('y 4', 'y 1').replace('0, -2, 0', '1, 0, 0'));
  assert.equal(parallel.sites[0].hit, null);
  assert.equal(parallel.anchors.length, 1);
});

test('[PROJ-S002] two levels, through-hole, underside, miss followed by hit, and zero distance', () => {
  const result = project(`startshape WORLD
rule WORLD { DROP {} LIFT {} }
rule LAND { PAIR {} PAIR {y 2} }
rule PAIR { TILE {x -1} TILE {x 1} }
rule DROP * SKY
  : project(LAND, 0, -1, 0) { ANCHOR["base"] {} }
rule SKY { KEY {x -1 y 4} KEY {y 4} KEY {x 1 y 1} KEY {x 1 y 2} }
rule LIFT * BELOW : project(LAND, 0, +2e0, 0) { ANCHOR["up"] {} }
rule BELOW { FRAME {x -1 y 1} }
rule KEY { FRAME {} }
${patch}`);
  assert.deepEqual(
    result.sites.map((s) => s.hit?.distance ?? null),
    [2, null, 1, 0, 1],
  );
  assert.deepEqual(
    result.anchors.map((a) => a.position),
    [
      [-1, 2, 0],
      [1, 0, 0],
      [1, 2, 0],
      [-1, 2, 0],
    ],
  );
  assert.notEqual(result.sites[0].hit.frontFacing, result.sites[4].hit.frontFacing);
});

test('[PROJ-S002] oblique world ray to a rotated imported mesh from a transformed parent', () => {
  const { mesh } = parseMesh(
    new TextEncoder().encode('v -3 -3 0\nv 3 -3 0\nv 0 3 0\nf 1 2 3'),
    'obj',
  );
  const r = project(
    `startshape WORLD
rule WORLD { PLACE {x 4 ry 90} }
rule WALL { MESH("Panel") {x 2 ry 90} }
rule PLACE * P : project(WALL, -3, 1, 0) { ANCHOR["hit"] {} }
rule P { FRAME {z 1 rx 90} }`,
    { meshes: { Panel: mesh } },
  );
  near(r.sites[0].origin, [5, 0, 0]);
  near(r.anchors[0].position, [2, 1, 0]);
});

test('[PROJ-S003] nearest face inside BALL, finite edge and empty surface', () => {
  const source = `startshape PICK
rule PICK * ORIGIN : project(OBJECT) { ANCHOR["hit"] {} }
rule ORIGIN { FRAME {} }
rule OBJECT { BALL {} }
${patch}`;
  const r = project(source);
  const d = Math.hypot(...r.anchors[0].position);
  assert.ok(d > 0.9 && d <= 1);
  near(project(source.replace('BALL {}', 'TILE {x 3 z 1}')).anchors[0].position, [2, 0, 0]);
  const empty = project(source.replace('BALL {}', ''));
  assert.equal(empty.sites[0].hit, null);
  assert.equal(empty.anchors.length, 0);
});

test('[PROJ-S004] only position changes before the body, even on a tilted surface', () => {
  const source = `startshape PLACE
rule PLACE * P : project(LAND,0,-1,0) { ANCHOR["base"] {} TILE {x 1} }
rule P { FRAME {y 5 rz 23 ry 75 s 2 R .8 G .2 B .4 u .6 v .9} }
rule LAND { TILE {rx 25} }
${patch}`;
  const a = project(source);
  const b = compileGeometry(source.replace(': project(LAND,0,-1,0)', ''));
  assert.ok(b.ok);
  near(a.anchors[0].position, [0, 0, 0]);
  near(a.anchors[0].rotation, b.anchors[0].rotation);
  assert.equal(a.anchors[0].scale, 2);
  for (const key of ['colors', 'weights', 'normals']) {
    assert.ok(a.geometry[key].some((x) => x !== 0));
    assert.deepEqual(a.geometry[key], b.geometry[key]);
  }
  near(
    a.geometry.positions,
    b.geometry.positions.map((x, i) => (i % 4 === 1 ? x - 5 : x)),
  );
});

test('[PROJ-S004] [PROJ-S005] repeatable weighted MDG cactus sites on displaced Dustline', () => {
  const { source, options } = dustline();
  const r = project(source, options);
  const again = project(source, options);
  assert.deepEqual(r.anchors, again.anchors);
  assert.deepEqual(r.geometry.positions, again.geometry.positions);
  assert.equal(r.targets[0].triangles, 89888);
  assert.ok(r.sites.length >= 100);
  assert.equal(r.anchors.length, r.sites.length);
  assert.ok(new Set(r.anchors.map((a) => a.scale)).size > 1);
  let error = 0;
  let clearance = Number.POSITIVE_INFINITY;
  for (const [i, a] of r.anchors.entries()) {
    assert.equal(a.name, 'cactus');
    const [x, y, z] = a.position;
    near(a.position, r.sites[i].hit.position);
    error = Math.max(error, Math.abs(y - ground(x, z)));
    clearance = Math.min(clearance, distance(x, z));
  }
  assert.ok(error <= 0.0001);
  console.log({ cacti: r.sites.length, error, clearance, first: r.targets, repeat: again.targets });
});

test('[PROJ-S003] [PROJ-S005] compare both queries on identical Dustline candidates', () => {
  const { source, options } = dustline();
  const comparison = `${source.replace('startshape PLACEMENT', 'startshape COMPARE')}
rule COMPARE { PLACEMENT {} NEAREST {} }
rule NEAREST * CANDIDATES : project(LAND) { ANCHOR["nearest"] {} }`;
  const r = project(comparison, options);
  assert.equal(r.targets.length, 1);
  const down = r.sites.filter((s) => s.name === 'PLACEMENT');
  const nearest = r.sites.filter((s) => s.name === 'NEAREST');
  assert.equal(down.length, nearest.length);
  assert.ok(down.length >= 100);
  const offsets = nearest
    .map(({ origin, hit }, i) => {
      near(origin, down[i].origin);
      const [x, , z] = down[i].hit.position;
      near([x, z], [origin[0], origin[2]]);
      assert.ok(hit.distance <= down[i].hit.distance + 1e-5);
      return Math.hypot(hit.position[0] - x, hit.position[2] - z);
    })
    .sort((a, b) => a - b);
  const clearance = Math.min(
    ...nearest.map(({ hit }) => distance(hit.position[0], hit.position[2])),
  );
  console.log({
    medianShift:
      (offsets[Math.floor((offsets.length - 1) / 2)] + offsets[Math.floor(offsets.length / 2)]) / 2,
    maxShift: offsets.at(-1),
    nearestClearance: clearance,
  });
});
