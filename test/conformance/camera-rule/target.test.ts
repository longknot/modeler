import { describe, expect, it } from 'vitest';

import { cameraPoseFrame, createDefaultCamera } from '../../../src/camera/index.js';
import { createModeler } from '../../../src/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { rotateVector } from '../../../src/math/quaternions.js';
import { normalize } from '../../../src/math/vectors.js';
import { parseFail } from '../../helpers.js';
import { fakeBackend } from '../api/helpers.js';
import { errorCode, evaluateSource, lowerSource, streamOk } from './helpers.js';

describe('camera target', () => {
  it('[CAM-R020] parses and lowers cameratarget, rejecting duplicates', () => {
    const scene = lowerSource(`
      camerarule CAM
      cameratarget TARGET
      startshape S
      rule S { }
      rule CAM { FRAME { z -10 } }
      rule TARGET { FRAME { x 5 } }
    `);
    expect(scene.settings.cameraTarget).toBe('TARGET');

    expect(parseFail('cameratarget A\ncameratarget B\nstartshape S\nrule S { }').code).toBe(
      'LANG-E011',
    );

    const main = 'cameratarget MAIN\nimport "mod"\nstartshape S\nrule S { }';
    const parsed = parse(main);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const result = lowerProgram(parsed.ast, main, {
      resolver: {
        resolve: (spec) =>
          spec === 'mod' ? 'cameratarget MODULE\nrule MODULE { FRAME { x 1 } }' : undefined,
      },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('LANG-E011');
  });

  it('[CAM-R021] samples the target track at t and exposes its position', () => {
    const source = `
      camerarule CAM
      cameratarget TARGET
      startshape S
      fps 10
      maxiter 20
      rule S { }
      rule CAM { FRAME { z -10 } }
      rule TARGET { FRAME { x 5 } FRAME { y 5 } }
    `;
    expect(evaluateSource(source, 0).ok).toBe(true);
    const atZero = streamOk(source, 0);
    expect(atZero.camera?.target).toEqual([5, 0, 0]);
    const atHalf = streamOk(source, 0.05);
    expect(atHalf.camera?.target).toEqual([5, 2.5, 0]);
  });

  it('[CAM-R021] ignores target rule orientation and uses only its position', () => {
    const stream = streamOk(`
      camerarule CAM
      cameratarget TARGET
      startshape S
      rule S { }
      rule CAM { FRAME { z -10 } }
      rule TARGET { FRAME { x 5 ry 90 } }
    `);
    expect(stream.camera?.target).toEqual([5, 0, 0]);
    if (stream.camera === undefined) return;
    const up = rotateVector(stream.camera.orientation, [0, 1, 0]);
    expect(up[0]).toBeCloseTo(0);
    expect(up[1]).toBeCloseTo(1);
    expect(up[2]).toBeCloseTo(0);
  });

  it('[CAM-R021] uses target selector state independent of geometry', () => {
    const source = `
      camerarule CAM
      cameratarget TARGET
      selector PICK sequential
      wrapmode clamp
      startshape S
      rule S { PICK{} PICK{} VERTEX }
      rule PICK { FRAME { x 1 } }
      rule PICK { FRAME { x 2 } }
      rule CAM { FRAME { z -10 } }
      rule TARGET { PICK{} }
    `;
    const first = evaluateSource(source);
    const second = evaluateSource(source);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.stream.camera?.target).toEqual([1, 0, 0]);
    expect(second.stream).toEqual(first.stream);
  });

  it('[CAM-R021] rejects unknown, empty, and non-finite target tracks', () => {
    expect(
      errorCode(`
        camerarule CAM
        cameratarget MISSING
        startshape S
        rule S { }
        rule CAM { FRAME { z -10 } }
      `),
    ).toBe('EVAL-E009');

    expect(
      errorCode(`
        camerarule CAM
        cameratarget TARGET
        startshape S
        rule S { }
        rule CAM { FRAME { z -10 } }
        rule TARGET { VERTEX }
      `),
    ).toBe('CAM-E002');

    expect(
      errorCode(
        `
        camerarule CAM
        cameratarget TARGET
        startshape S
        fps 1
        rule S { }
        rule CAM { FRAME { z -10 } }
        rule TARGET { FRAME { x 1e308 } FRAME { x 1e308 } }
      `,
        1,
      ),
    ).toBe('CAM-E002');
  });

  it('[CAM-R022] derives look-at orientation while preserving pose roll', () => {
    const stream = streamOk(`
      camerarule CAM
      cameratarget TARGET
      startshape S
      rule S { }
      rule CAM { FRAME { z -10 } }
      rule TARGET { FRAME { x 5 } }
    `);
    const pose = stream.camera;
    expect(pose).toBeDefined();
    if (pose === undefined) return;
    const eye = pose.position;
    const target = pose.target;
    if (target === undefined) throw new Error('missing target');
    const forward = normalize([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
    expect(forward).not.toBeNull();
    if (forward === null) return;
    const actualForward = rotateVector(pose.orientation, [0, 0, 1]);
    const actualUp = rotateVector(pose.orientation, [0, 1, 0]);
    for (let i = 0; i < 3; i++) {
      expect(actualForward[i]).toBeCloseTo(forward[i] ?? 0);
      expect(actualUp[i]).toBeCloseTo(i === 1 ? 1 : 0);
    }

    const rolled = streamOk(`
      camerarule CAM
      cameratarget TARGET
      startshape S
      rule S { }
      rule CAM { FRAME { z -10 rz 90 } }
      rule TARGET { FRAME { } }
    `);
    expect(rolled.camera).toBeDefined();
    if (rolled.camera === undefined) return;
    const up = rotateVector(rolled.camera.orientation, [0, 1, 0]);
    expect(up[0]).toBeCloseTo(-1);
    expect(up[1]).toBeCloseTo(0);
    expect(up[2]).toBeCloseTo(0);
  });

  it('[CAM-R023] rejects a target without a camera rule', () => {
    expect(
      errorCode(`
        cameratarget TARGET
        startshape S
        rule S { }
        rule TARGET { FRAME { x 1 } }
      `),
    ).toBe('CAM-E002');
  });

  it('[CAM-R024] rejects target-at-eye and parallel-up targets', () => {
    expect(
      errorCode(`
        camerarule CAM
        cameratarget TARGET
        startshape S
        rule S { }
        rule CAM { FRAME { z -10 } }
        rule TARGET { FRAME { z -10 } }
      `),
    ).toBe('CAM-E002');

    expect(
      errorCode(`
        camerarule CAM
        cameratarget TARGET
        startshape S
        rule S { }
        rule CAM { FRAME { z -10 } }
        rule TARGET { FRAME { y 10 z -10 } }
      `),
    ).toBe('CAM-E002');
  });

  it('[CAM-R025] uses the resolved pose for rendering and PNG', async () => {
    const source = `
      camerarule CAM
      cameratarget TARGET
      startshape S
      duration 1
      fps 10
      maxiter 20
      rule S { LINETO { x 1 } }
      rule CAM { FRAME { z -10 } }
      rule TARGET { FRAME { x 5 } }
    `;
    const evaluated = evaluateSource(source);
    expect(evaluated.ok).toBe(true);
    if (!evaluated.ok) return;
    const pose = evaluated.stream.camera;
    if (pose === undefined) throw new Error('missing camera pose');
    const expected = cameraPoseFrame(
      pose,
      createDefaultCamera().fov,
      1,
      createDefaultCamera().near,
      createDefaultCamera().far,
    );

    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(source).ok).toBe(true);
    expect(Array.from(backend.state.renders[0]?.viewProjection ?? [])).toEqual(
      Array.from(expected.viewProjection),
    );

    backend.state.renders.length = 0;
    await view.exportPNG(2, 2);
    expect(Array.from(backend.state.renders[0]?.viewProjection ?? [])).toEqual(
      Array.from(expected.viewProjection),
    );
    view.dispose();
  });
});
