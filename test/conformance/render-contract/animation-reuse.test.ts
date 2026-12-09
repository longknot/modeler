import { expect, it } from 'vitest';

import type { GeometryBuffers } from '../../../src/geometry/index.js';
import { createModeler } from '../../../src/index.js';
import { createWebGL2Backend } from '../../../src/render/index.js';
import { SOLAR } from '../animation/retained-helpers.js';
import { fakeCanvas } from './helpers.js';

it('[ANIM-R025] preserves explicit same-object validation and recovery snapshots after retained playback', () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  let buffers: GeometryBuffers | undefined;
  const upload = backend.upload.bind(backend);
  backend.upload = (value) => {
    buffers = value;
    upload(value);
  };
  const view = createModeler({ backend });
  expect(view.compile(SOLAR).ok).toBe(true);
  const initialWrites = canvas.gl.count('bufferData');
  view.seek(0.25);
  expect(canvas.gl.count('bufferData')).toBe(initialWrites);
  if (buffers === undefined) throw new Error('no accepted mesh');
  const input = buffers;
  input.positions[0] = (input.positions[0] ?? 0) + 1;
  backend.upload(input);
  expect(canvas.gl.count('bufferData')).toBeGreaterThan(initialWrites);
  const accepted = input.positions.slice();
  input.positions[0] = Number.NaN;
  expect(() => backend.upload(input)).toThrow(expect.objectContaining({ code: 'RND-E008' }));
  canvas.dispatch('webglcontextlost');
  canvas.dispatch('webglcontextrestored');
  expect(canvas.gl.callsNamed('bufferData').slice(-5)[0]?.args[1]).toEqual(accepted);
  view.dispose();
});
