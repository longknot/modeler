import { describe, expect, it } from 'vitest';

import {
  DEFAULT_FAR,
  DEFAULT_FOV,
  DEFAULT_NEAR,
  cameraPoseFrame,
  lookAt,
  multiplyMat4,
  perspective,
} from '../../../src/camera/index.js';
import type { CameraPose, Vec3 } from '../../../src/ir/index.js';
import { streamOk } from './helpers.js';

function expectedView(pose: CameraPose, forward: Vec3, up: Vec3): number[] {
  const target: Vec3 = [
    pose.position[0] + forward[0],
    pose.position[1] + forward[1],
    pose.position[2] + forward[2],
  ];
  return Array.from(
    multiplyMat4(
      perspective(DEFAULT_FOV, 1, DEFAULT_NEAR, DEFAULT_FAR),
      lookAt(pose.position, target, up),
    ),
  );
}

describe('scene camera pose', () => {
  it('[CAM-R011] samples the camerarule track at t', () => {
    const stream = streamOk(
      `
      camerarule CAM
      startshape S
      fps 10
      maxiter 20
      rule S { }
      rule CAM { FRAME { z -10 } FRAME { x 1 } }
    `,
      0.05,
    );

    expect(stream.camera).toEqual({ position: [0.5, 0, -10], orientation: [0, 0, 0, 1] });
  });

  it('[CAM-R012] uses local +Z forward and +Y up from the pose quaternion', () => {
    const stream = streamOk(`
      camerarule CAM
      startshape S
      rule S { }
      rule CAM { FRAME { z -10 ry 90 } }
    `);
    const pose = stream.camera;
    expect(pose).toBeDefined();
    if (pose === undefined) return;

    const expected = expectedView(pose, [1, 0, 0], [0, 1, 0]);
    const actual = cameraPoseFrame(pose, DEFAULT_FOV, 1, DEFAULT_NEAR, DEFAULT_FAR);
    expect(Array.from(actual.viewProjection)).toEqual(expected);
    expect(actual.cameraPosition).toEqual([0, 0, -10]);
  });

  it('[CAM-R012] normalizes the sampled orientation', () => {
    const pose: CameraPose = {
      position: [0, 0, -10],
      orientation: [0, 1, 1, 1],
    };
    const scale = 1 / Math.sqrt(3);
    const actual = cameraPoseFrame(pose, DEFAULT_FOV, 1, DEFAULT_NEAR, DEFAULT_FAR);
    const normalized = cameraPoseFrame(
      { ...pose, orientation: [0, scale, scale, scale] },
      DEFAULT_FOV,
      1,
      DEFAULT_NEAR,
      DEFAULT_FAR,
    );
    expect(Array.from(actual.viewProjection)).toEqual(Array.from(normalized.viewProjection));
  });
});
