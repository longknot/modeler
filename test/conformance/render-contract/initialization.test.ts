import { createModeler } from '../../../src/index.js';
import { createWebGL2Backend, expect, fakeCanvas, it } from './helpers.js';

it('[RND-R014] injects ready async backends while retaining legacy six-method injection', async () => {
  const canvas = fakeCanvas();
  const backend = await Promise.resolve(createWebGL2Backend(canvas.asCanvas()));
  expect(backend.isAvailable()).toBe(true);
  const legacy = {
    resize: backend.resize.bind(backend),
    upload: backend.upload.bind(backend),
    render: backend.render.bind(backend),
    isAvailable: backend.isAvailable.bind(backend),
    capturePixels: backend.capturePixels.bind(backend),
    dispose: backend.dispose.bind(backend),
  };
  expect('getCapabilities' in legacy).toBe(false);
  const view = createModeler({ backend: legacy });
  expect(view.compile('startshape S\nrule S { LINETO { x 1 } }').ok).toBe(true);
  view.dispose();
});

it('[RND-R014] cleans up resources and listeners after partial initialization failure', () => {
  const canvas = fakeCanvas();
  canvas.gl.vertexAttribPointer = () => {
    throw new Error('device allocation failed');
  };
  expect(() => createWebGL2Backend(canvas.asCanvas())).toThrowError(
    expect.objectContaining({ code: 'RND-E003' }),
  );
  expect(canvas.gl.deletedBuffers).toBe(canvas.gl.createdBuffers);
  expect(canvas.gl.deletedPrograms).toBe(canvas.gl.createdPrograms);
  expect(canvas.gl.deletedVaos).toBe(canvas.gl.createdVaos);
  expect(canvas.listenerCount('webglcontextlost')).toBe(0);
});
