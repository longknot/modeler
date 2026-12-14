import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { FrameProgram } from '../../../src/animation/program.js';
import { trackVaries } from '../../../src/animation/tracks.js';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluateForAnimation } from '../../../src/evaluator/index.js';
import { createModeler } from '../../../src/index.js';
import { expectReference, posed, reference, scene } from '../animation/retained-helpers.js';
import { fakeBackend } from '../api/helpers.js';

const files = [
  '01-mechanical-centipede',
  '02-kinetic-canopy',
  '03-clockwork-aviary',
  '04-aurora-humanoid',
];

const counts = [86, 64, 80, 80];

const root = new URL('../../../', import.meta.url);

const folder = new URL('test/fixtures/regression-public/samples/bones/', root);

const source = (name: string) => readFileSync(new URL(`${name}.mdg`, folder), 'utf8');

for (const name of files) {
  it(`[ANIM-R038] [ANIM-R040] [ANIM-R041] ${name} retains deep joints, matches reference and closes its loop`, () => {
    const text = source(name);
    const definition = scene(text);
    const recorded = evaluateForAnimation(definition, { seed: 0, t: 0, rng: createMulberry32() });
    if (!recorded.result.ok) throw Error(JSON.stringify(recorded.result.diagnostics));
    const depths = new Map<FrameProgram, number>();
    const depth = (node: FrameProgram): number => {
      const cached = depths.get(node);
      if (cached !== undefined) return cached;
      if (node.kind === 'track') {
        expect(trackVaries(node.track)).toBe(true);
        const first = node.track.frames[0];
        if (!first) throw Error('empty joint track');
        for (const key of node.track.frames) {
          expect(key.scale).toBe(first.scale);
          expect(key.color).toEqual(first.color);
          expect(key.weight).toEqual(first.weight);
        }
      }
      const d = node.kind === 'constant' ? 0 : depth(node.input) + (node.kind === 'track' ? 1 : 0);
      depths.set(node, d);
      return d;
    };
    let maxDepth = 0;
    for (const command of recorded.result.stream.commands) {
      if (command.kind === 'segment') continue;
      const program = recorded.recording.frames.get(command.frame);
      if (program) maxDepth = Math.max(maxDepth, depth(program));
    }
    expect(maxDepth).toBeGreaterThanOrEqual(5);
    const base = fakeBackend();
    const backend = {
      ...base,
      getCapabilities: () => ({
        contractVersion: 1 as const,
        technology: 'custom' as const,
        mode: 'custom' as const,
        supportedFeatures: [],
        enabledFeatures: [],
        maxBones: 65536,
      }),
    };
    const view = createModeler({ backend });
    try {
      expect(view.compile(text)).toMatchObject({ ok: true, diagnostics: [] });
      const mesh = base.state.uploads[0];
      const initial = base.state.renders.at(-1);
      if (!mesh || !initial) throw Error('missing mesh/pose');
      const count = new Set([...mesh.bones].filter((n) => n !== 0)).size;
      expect(count).toBe(counts[files.indexOf(name)]);
      expect(count).toBeGreaterThanOrEqual(64);
      expect(count).toBeLessThanOrEqual(256);
      expect(mesh.positions.length / 12).toBeLessThan(15000);
      for (const a of [mesh.positions, mesh.normals, mesh.colors, mesh.weights])
        expect(a.every(Number.isFinite)).toBe(true);
      const first = view.exportSTL();
      let changed: ReturnType<typeof view.exportSTL> | undefined;
      for (const time of [1.35, 3.2, 1.35]) {
        view.seek(time);
        const frame = base.state.renders.at(-1);
        if (!frame) throw Error('missing frame');
        expectReference(posed(mesh, frame), reference(text, time));
        const stl = view.exportSTL();
        expect(stl).not.toEqual(first);
        if (time === 1.35) {
          if (changed) expect(stl).toEqual(changed);
          else changed = stl;
        }
      }
      for (const time of [0, 8, 0]) {
        view.seek(time);
        expect(view.exportSTL()).toEqual(first);
        expect(base.state.renders.at(-1)?.bones).toEqual(initial.bones);
      }
      for (const time of [0, 1.35, ...(name === '04-aurora-humanoid' ? [2] : []), 3.2, 6]) {
        view.seek(time);
        const frame = base.state.renders.at(-1);
        if (!frame) throw Error('missing pose');
        const points = posed(mesh, frame).positions;
        for (const [w, h] of [
          [800, 800],
          [1200, 700],
        ]) {
          view.resize(w ?? 800, h ?? 800, 1);
          const projection = base.state.renders.at(-1)?.viewProjection;
          if (!projection) throw Error('missing projection');
          let peak = 0;
          for (let i = 0; i < points.length; i += 4) {
            const p = [points[i] ?? 0, points[i + 1] ?? 0, points[i + 2] ?? 0, 1];
            const clip = (axis: number) =>
              p.reduce((sum, v, c) => sum + v * (projection[axis + c * 4] ?? 0), 0);
            const denominator = clip(3);
            if (denominator <= 0) throw Error('model behind camera');
            if (Math.abs(clip(2) / denominator) >= 1)
              throw Error('model outside depth clip planes');
            peak = Math.max(peak, ...[0, 1].map((a) => Math.abs(clip(a) / denominator)));
          }
          expect(peak, `${name} framing ${time}/${w}x${h}`).toBeLessThan(0.99);
        }
      }
      expect(base.state.uploads).toHaveLength(1);
    } finally {
      view.dispose();
    }
  });
}
