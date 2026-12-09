import { describe, expect, it } from 'vitest';

import { validateDocument } from '../../../src/ir/index.js';

const settings = {
  angleMode: 'degrees',
  startshape: 'S',
  minsize: null,
  duration: null,
  fps: 24,
  maxiter: 5000,
  lightRule: null,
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

function documentWithRule(rule: Record<string, unknown>, ruleSettings = settings): unknown {
  return {
    irVersion: 1,
    scene: {
      rules: [rule],
      selectors: [],
      settings: ruleSettings,
      sources: [],
    },
  };
}

function ruleWith(
  body: Record<string, unknown>,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return { kind: 'rule', name: 'S', weight: 1, iterators: [], fps: null, body, ...extra };
}

describe('iteration IR', () => {
  it('[IR-R022] validates repeat nodes and rejects invalid counts', () => {
    const body = {
      kind: 'shape',
      items: [
        {
          kind: 'repeat',
          iterations: 8,
          total: 8,
          includeZero: true,
          transforms: [{ kind: 'transform', key: 'rz', value: 1, unit: null }],
          body: { kind: 'shape', items: [] },
        },
      ],
    };

    expect(validateDocument(documentWithRule(ruleWith(body))).ok).toBe(true);
    const invalid = JSON.parse(JSON.stringify(documentWithRule(ruleWith(body))));
    invalid.scene.rules[0].body.items[0].total = 0;
    const result = validateDocument(invalid);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E002');
  });

  it('[IR-R023] validates rule iterators and fps', () => {
    const body = { kind: 'shape', items: [] };
    const rule = ruleWith(body, {
      iterators: [
        { name: 'path', mode: 'iterate' },
        { name: 'spin', mode: 'attach' },
      ],
      fps: 30,
    });
    expect(validateDocument(documentWithRule(rule)).ok).toBe(true);

    const invalid = documentWithRule(ruleWith(body, { iterators: [], fps: 0 }));
    const result = validateDocument(invalid);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E002');
  });

  it('[IR-R024] validates settings fps and maxiter', () => {
    expect(validateDocument(documentWithRule(ruleWith({ kind: 'shape', items: [] }))).ok).toBe(
      true,
    );

    const badFps = documentWithRule(ruleWith({ kind: 'shape', items: [] }), {
      ...settings,
      fps: 0,
    });
    const fpsResult = validateDocument(badFps);
    expect(fpsResult.ok).toBe(false);
    if (!fpsResult.ok) expect(fpsResult.diagnostics[0]?.code).toBe('IR-E002');

    const badMax = documentWithRule(ruleWith({ kind: 'shape', items: [] }), {
      ...settings,
      maxiter: 1.5,
    });
    const maxResult = validateDocument(badMax);
    expect(maxResult.ok).toBe(false);
    if (!maxResult.ok) expect(maxResult.diagnostics[0]?.code).toBe('IR-E002');
  });
});
