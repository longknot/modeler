import { readFileSync } from 'node:fs';
import { expect } from 'vitest';

import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { buildGeometry } from '../../../src/geometry/index.js';
import type { GeometryBuffers } from '../../../src/geometry/index.js';
import type { Scheduler } from '../../../src/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import type { RenderFrame } from '../../../src/render/index.js';

export const SOLAR = readFileSync(
  new URL('../../fixtures/models/anim-solar-hierarchy.mdg', import.meta.url),
  'utf8',
);

export const UNIFORM = `startshape S
duration 4
fps 1
camerarule CAMERA
cameratarget TARGET
lightrule LIGHTS
rule S { LINETO { x 1 } }
rule CAMERA { FRAME { z -10 } FRAME { x 2 } }
rule TARGET { FRAME {} }
rule LIGHTS : MOVE { LIGHT { R 1 G 1 B 1 } }
rule MOVE { FRAME {} FRAME { y 2 } }
`;

export function scene(source: string) {
  const parsed = parse(source);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics));
  const lowered = lowerProgram(parsed.ast, source);
  if (!lowered.ok) throw new Error(JSON.stringify(lowered.diagnostics));
  return lowered.document.scene;
}

export function reference(source: string, t: number): GeometryBuffers {
  const definition = scene(source);
  const evaluated = evaluate(definition, { seed: 0, t, rng: createMulberry32() });
  if (!evaluated.ok) throw new Error(JSON.stringify(evaluated.diagnostics));
  const geometry = buildGeometry(evaluated.stream, {
    isosurfaces: definition.settings.isosurfaces,
  });
  if (!geometry.ok) throw new Error(JSON.stringify(geometry.diagnostics));
  return geometry.buffers;
}

export function posed(buffers: GeometryBuffers, frame: RenderFrame): GeometryBuffers {
  const positions = new Float32Array(buffers.positions.length);
  const normals = new Float32Array(buffers.normals.length);
  for (let v = 0; v < buffers.bones.length; v++) {
    const matrix = frame.bones?.[buffers.bones[v] ?? 0];
    if (matrix === undefined) throw new Error('missing bone');
    for (let axis = 0; axis < 3; axis++) {
      positions[v * 4 + axis] =
        (matrix[axis] ?? 0) * (buffers.positions[v * 4] ?? 0) +
        (matrix[4 + axis] ?? 0) * (buffers.positions[v * 4 + 1] ?? 0) +
        (matrix[8 + axis] ?? 0) * (buffers.positions[v * 4 + 2] ?? 0) +
        (matrix[12 + axis] ?? 0);
      normals[v * 3 + axis] =
        (matrix[axis] ?? 0) * (buffers.normals[v * 3] ?? 0) +
        (matrix[4 + axis] ?? 0) * (buffers.normals[v * 3 + 1] ?? 0) +
        (matrix[8 + axis] ?? 0) * (buffers.normals[v * 3 + 2] ?? 0);
    }
    positions[v * 4 + 3] = 1;
    const length = Math.hypot(
      normals[v * 3] ?? 0,
      normals[v * 3 + 1] ?? 0,
      normals[v * 3 + 2] ?? 0,
    );
    if (length > 0)
      for (let axis = 0; axis < 3; axis++)
        normals[v * 3 + axis] = (normals[v * 3 + axis] ?? 0) / length;
  }
  return { ...buffers, positions, normals };
}

export function expectReference(actual: GeometryBuffers, expected: GeometryBuffers): void {
  expect(actual.colors).toEqual(expected.colors);
  expect(actual.weights).toEqual(expected.weights);
  for (const key of ['positions', 'normals'] as const) {
    const values = actual[key];
    const oracle = expected[key];
    expect(values.length).toBe(oracle.length);
    for (let i = 0; i < values.length; i++) {
      const target = oracle[i] ?? 0;
      const error = Math.abs((values[i] ?? 0) - target);
      const limit = 1e-5 * (key === 'positions' ? Math.max(1, Math.abs(target)) : 1);
      // Avoid constructing a matcher for every component of a dense mesh.
      if (!(error <= limit)) expect(error, `${key}[${i}]`).toBeLessThanOrEqual(limit);
    }
  }
}

export class ManualScheduler implements Scheduler {
  time = 0;
  private callback: ((timestamp: number) => void) | undefined;
  now(): number {
    return this.time;
  }
  request(callback: (timestamp: number) => void): number {
    this.callback = callback;
    return 1;
  }
  cancel(): void {
    this.callback = undefined;
  }
  advance(ms: number): void {
    this.time += ms;
    const callback = this.callback;
    this.callback = undefined;
    callback?.(this.time);
  }
}

/** SPEC0820: oracle/fallback tests explicitly opt their owning root into rebuilding. */
export function withDynamicRoot(source: string): string {
  const name = source.match(/\bstartshape\s+(\w+)/)?.[1];
  if (!name) throw Error('missing startshape for dynamic test fixture');
  return source.replace(
    new RegExp(`(\\brule\\s+${name}\\b[^{}]*)(\\{)`, 'g'),
    (_all, header: string) => `${header.replace(/\b(?:rigid|dynamic)\b/g, '')} dynamic {`,
  );
}
