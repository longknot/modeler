import assert from 'node:assert/strict';
import { buildIntermediateGeometry } from '../../src/geometry/index.ts';
import { combineSolids, prepareSolid, solidBuffers } from '../../src/geometry/solids/index.ts';
import { exportGLB } from '../../src/index.ts';
import { stream } from '../../test/conformance/geometry/linerule-helpers.ts';
import { cylinder, plate } from './cases.mjs';

export function value(r) {
  assert(r.ok, JSON.stringify(r.diagnostics));
  return r.value;
}
export function solid(source) {
  const r = buildIntermediateGeometry(stream(source));
  assert(r.ok);
  return value(prepareSolid(r.mesh));
}
export const combine = (op, x, y) => value(combineSolids(op, x, y));
export const glbFor = (s) => exportGLB(value(solidBuffers(s)));
export function counterbore() {
  const drilled = combine('difference', solid(plate), solid(cylinder(2)));
  const tool = solid(cylinder(1.25, '24*{rz 15} VERTEX {x 1.125}'));
  return [drilled, tool];
}
