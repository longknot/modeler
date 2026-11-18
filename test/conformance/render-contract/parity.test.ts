import { createModeler } from '../../../src/index.js';
import { fakeBackend } from '../api/helpers.js';
import { createWebGL2Backend, expect, fakeCanvas, it } from './helpers.js';

it('[RND-R025] preserves CPU geometry and STL across backend choices and capture', async () => {
  const source = 'startshape S\nrule S { LINETO { x 1 R .4 } LINETO { z 1 } }';
  const legacy = fakeBackend();
  const a = createModeler({ backend: legacy });
  const canvas = fakeCanvas();
  const described = createWebGL2Backend(canvas.asCanvas());
  const b = createModeler({ backend: described });
  expect(a.compile(source).ok).toBe(true);
  expect(b.compile(source).ok).toBe(true);
  const stl = a.exportSTL();
  expect(b.exportSTL()).toEqual(stl);
  await described.capturePixels(2, 2);
  b.seek(0);
  expect(b.exportSTL()).toEqual(stl);
  expect(described.getCapabilities().technology).toBe('webgl2');
  a.dispose();
  b.dispose();
});
