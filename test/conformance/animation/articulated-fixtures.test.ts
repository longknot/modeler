import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import type { FrameProgram } from '../../../src/animation/program.js';
import { trackVaries } from '../../../src/animation/tracks.js';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluateForAnimation } from '../../../src/evaluator/index.js';
import { createModeler } from '../../../src/index.js';
import { expectReference, posed, reference, scene } from '../animation/retained-helpers.js';
import { fakeBackend } from '../api/helpers.js';

const names = [
  '05-orbital-orrery',
  '06-clockwork-manta',
  '07-mechanical-lotus',
  '08-robotic-gripper',
  '09-concertina',
  '10-pendulum-mobile',
];

const root = new URL('../../../', import.meta.url);

const folder = new URL('test/fixtures/regression-public/samples/bones/', root);

for (const name of names)
  it(`[ANIM-R038] [ANIM-R040] ${name} retains articulated motion and closes its loop`, () => {
    const text = readFileSync(new URL(`${name}.mdg`, folder), 'utf8');
    expect(text.split('\n').length).toBeLessThanOrEqual(160);
    const recorded = evaluateForAnimation(scene(text), { seed: 0, t: 0, rng: createMulberry32() });
    if (!recorded.result.ok) throw Error(JSON.stringify(recorded.result.diagnostics));
    expect(recorded.recording.eligible).toBe(true);
    const depth = (p: FrameProgram): number => {
      if (p.kind === 'constant') return 0;
      if (p.kind === 'track') {
        expect(trackVaries(p.track)).toBe(true);
        const f = p.track.frames[0];
        for (const k of p.track.frames) {
          expect(k.scale).toBe(f?.scale);
          expect(k.color).toEqual(f?.color);
          expect(k.weight).toEqual(f?.weight);
        }
      }
      return depth(p.input) + (p.kind === 'track' ? 1 : 0);
    };
    const programs = recorded.result.stream.commands.flatMap((command) => {
      if (!('frame' in command)) return [];
      const p = recorded.recording.frames.get(command.frame);
      return p ? [p] : [];
    });
    expect(Math.max(...programs.map(depth))).toBeGreaterThanOrEqual(2);
    const base = fakeBackend();
    const view = createModeler({
      backend: {
        ...base,
        getCapabilities: () => ({
          contractVersion: 1 as const,
          technology: 'custom' as const,
          mode: 'custom' as const,
          supportedFeatures: [],
          enabledFeatures: [],
          maxBones: 65536,
        }),
      },
    });
    try {
      const result = view.compile(text);
      expect(result, JSON.stringify(result)).toMatchObject({ ok: true });
      const mesh = base.state.uploads[0];
      if (!mesh) throw Error('Missing mesh');
      const count = new Set([...mesh.bones].filter((n) => n !== 0)).size;
      expect(count).toBeGreaterThanOrEqual(4);
      expect(count).toBeLessThanOrEqual(128);
      expect(mesh.positions.length / 12).toBeGreaterThan(0);
      expect(mesh.positions.length / 12).toBeLessThan(20000);
      for (const a of [mesh.positions, mesh.normals, mesh.colors, mesh.weights])
        expect(a.every(Number.isFinite)).toBe(true);
      const initial = Buffer.from(view.exportSTL());
      let changed: Buffer | undefined;
      for (const t of [1.35, 3.2, 1.35]) {
        view.seek(t);
        const f = base.state.renders.at(-1);
        if (!f) throw Error('Missing pose');
        expectReference(posed(mesh, f), reference(text, t));
        const stl = Buffer.from(view.exportSTL());
        expect(stl.equals(initial)).toBe(false);
        if (t === 1.35) {
          if (changed) expect(stl.equals(changed)).toBe(true);
          changed = stl;
        }
      }
      for (const t of [0, 8, 0]) {
        view.seek(t);
        expect(Buffer.from(view.exportSTL()).equals(initial)).toBe(true);
      }
      expect(base.state.uploads).toHaveLength(1);
      console.info(name, { bindings: count, triangles: mesh.positions.length / 12 });
    } finally {
      view.dispose();
    }
  }, 20000);
