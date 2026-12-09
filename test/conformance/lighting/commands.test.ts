import { describe, expect, it } from 'vitest';

import { streamOk } from './helpers.js';

describe('LIGHT command', () => {
  it('[LIGHT-R002] uses only frame-control and ignores geometry drawables', () => {
    const ignored = streamOk(`
      lightrule L
      startshape S
      rule S { }
      rule L { LINETO { x 5 } LIGHT { y 1 R 1 } }
    `);
    expect(ignored.lights).toEqual([{ position: [0, 1, 0], color: [1, 0, 0], radius: 1 }]);
    expect(ignored.commands).toEqual([]);

    const framed = streamOk(`
      lightrule L
      startshape S
      rule S { }
      rule L { FRAME { x 5 } LIGHT { y 1 R 1 } MOVETO { z 2 } LIGHT {} }
    `);
    expect(framed.lights).toEqual([
      { position: [5, 1, 0], color: [1, 0, 0], radius: 1 },
      { position: [5, 0, 2], color: [0, 0, 0], radius: 1 },
    ]);
  });

  it('[LIGHT-R002] ignores LIGHT in the geometry pass and emits no geometry from the light pass', () => {
    const stream = streamOk(`
      lightrule L
      startshape S
      rule S { LIGHT { x 2 } VERTEX { x 3 } }
      rule L { LIGHT { y 2 } }
    `);
    expect(stream.commands).toHaveLength(1);
    expect(stream.commands[0]).toMatchObject({ kind: 'vertex', frame: { position: [3, 0, 0] } });
    expect(stream.lights).toEqual([{ position: [0, 2, 0], color: [0, 0, 0], radius: 1 }]);
  });

  it('[LIGHT-R002] ignores HASH and isosurface invocations in the light pass', () => {
    const stream = streamOk(`
      isosurface BLOB {
        xyz -1 1 4
        function { 1 - (x*x + y*y + z*z) }
      }
      lightrule L
      startshape S
      rule S { }
      rule L { HASH{} BLOB LIGHT { x 1 } }
    `);
    expect(stream.commands).toEqual([]);
    expect(stream.lights).toEqual([{ position: [1, 0, 0], color: [0, 0, 0], radius: 1 }]);
  });

  it('[LIGHT-R002] accepts LIGHT case-insensitively', () => {
    const stream = streamOk(`
      lightrule L
      startshape S
      rule S { }
      rule L { light { x 1 } }
    `);
    expect(stream.lights).toEqual([{ position: [1, 0, 0], color: [0, 0, 0], radius: 1 }]);
  });
});
