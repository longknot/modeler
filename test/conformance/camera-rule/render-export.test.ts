import { describe, expect, it } from 'vitest';

import { createDefaultCamera, sceneCameraFrame } from '../../../src/camera/index.js';
import { createModeler } from '../../../src/index.js';
import { fakeBackend } from '../api/helpers.js';

const SOURCE = `
  camerarule CAM
  startshape S
  rule S { LINETO { x 1 } }
  rule CAM { FRAME { z -10 } }
`;

const SOURCE_WITHOUT_CAMERA = `
  startshape S
  rule S { LINETO { x 1 } }
  rule CAM { FRAME { z -10 } }
`;

describe('scene camera rendering and export', () => {
  it('[CAM-R015] uses the scene camera for rendering and PNG, leaving STL unchanged', async () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(SOURCE).ok).toBe(true);

    const host = createDefaultCamera();
    const expected = sceneCameraFrame(
      { position: [0, 0, -10], orientation: [0, 0, 0, 1] },
      host,
      1,
    );
    expect(backend.state.renders[0]?.cameraPosition).toEqual([0, 0, -10]);
    expect(Array.from(backend.state.renders[0]?.viewProjection ?? [])).toEqual(
      Array.from(expected.viewProjection),
    );

    backend.state.renders.length = 0;
    await view.exportPNG(2, 2);
    expect(backend.state.renders[0]?.cameraPosition).toEqual([0, 0, -10]);
    const stl = view.exportSTL();
    view.dispose();

    const plainBackend = fakeBackend();
    const plain = createModeler({ backend: plainBackend });
    expect(plain.compile(SOURCE_WITHOUT_CAMERA).ok).toBe(true);
    expect(plain.exportSTL()).toEqual(stl);
    plain.dispose();
  });

  it('[CAM-R019] uses the host projection parameters for the scene camera', () => {
    const pose = { position: [0, 0, -10] as const, orientation: [0, 0, 0, 1] as const };
    const host = createDefaultCamera();
    const narrow = sceneCameraFrame(pose, host, 1);
    const wide = sceneCameraFrame(pose, { ...host, fov: host.fov * 2 }, 1);
    const near = sceneCameraFrame(pose, { ...host, near: host.near * 2 }, 1);
    const far = sceneCameraFrame(pose, { ...host, far: host.far / 2 }, 1);
    expect(Array.from(wide.viewProjection)).not.toEqual(Array.from(narrow.viewProjection));
    expect(Array.from(near.viewProjection)).not.toEqual(Array.from(narrow.viewProjection));
    expect(Array.from(far.viewProjection)).not.toEqual(Array.from(narrow.viewProjection));
    expect(wide.cameraPosition).toEqual(narrow.cameraPosition);
  });
});
