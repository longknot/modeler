import { describe, expect, it } from 'vitest';

import { streamOk } from './helpers.js';

describe('shared light and geometry rules', () => {
  it('[LIGHT-R011] draws the object in geometry and collects the light in the light pass', () => {
    const stream = streamOk(`
      lightrule SUN
      startshape SCENE
      rule SCENE { SUN{} }
      rule SUN { LIGHT { x 2 R 1 G 0.5 B 0.25 } VERTEX { x 2 } }
    `);

    expect(stream.commands).toHaveLength(1);
    expect(stream.commands[0]).toMatchObject({
      kind: 'vertex',
      frame: { position: [2, 0, 0] },
    });
    expect(stream.lights).toEqual([{ position: [2, 0, 0], color: [1, 0.5, 0.25], radius: 1 }]);
  });
});
