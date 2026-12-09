import { describe, expect, it } from 'vitest';

import { validateCommandStream, validateDocument } from '../../../src/ir/index.js';

const settings = {
  angleMode: 'degrees',
  startshape: 'S',
  minsize: null,
  duration: null,
  fps: null,
  maxiter: null,
  lightRule: 'L',
  cameraTarget: null,
  background: null,
  hashsize: null,
  cellsize: null,
  center: false,
  normal: null,
  linerule: null,
  camerarule: null,
  evalmode: null,
  wrapmode: null,
  uniforms: [],
  isosurfaces: [],
};

function document(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    irVersion: 1,
    scene: {
      rules: [],
      selectors: [],
      settings: { ...settings, ...overrides },
      sources: [],
    },
  };
}

describe('light IR', () => {
  it('[IR-R026] validates lightRule and evaluated lights', () => {
    expect(validateDocument(document()).ok).toBe(true);
    expect(
      validateCommandStream({
        irVersion: 1,
        commands: [],
        lights: [{ position: [1, 2, 3], color: [0.5, 0.25, 1] }],
      }).ok,
    ).toBe(true);

    const badRule = validateDocument(document({ lightRule: 42 }));
    expect(badRule.ok).toBe(false);
    if (!badRule.ok) expect(badRule.diagnostics[0]?.code).toBe('IR-E002');

    const badLight = validateCommandStream({
      irVersion: 1,
      commands: [],
      lights: [{ position: [1, 2], color: [1, 0, 0] }],
    });
    expect(badLight.ok).toBe(false);
    if (!badLight.ok) expect(badLight.diagnostics[0]?.code).toBe('IR-E002');
  });
});
