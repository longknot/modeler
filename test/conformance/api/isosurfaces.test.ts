import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import { fakeBackend } from './helpers.js';

const ISOSURFACE_SOURCE = `isosurface BLOB {
  xyz -1 1 4
  function { x*x + y*y + z*z - 1 }
}
startshape SCENE
rule SCENE { BLOB }
`;

const UNKNOWN_FUNCTION_SOURCE = `isosurface BLOB {
  function { unknown(x) }
}
startshape SCENE
rule SCENE { BLOB }
`;

const NON_FINITE_SOURCE = `isosurface BLOB {
  xyz -1 1 3
  function { 1 / 0 }
}
startshape SCENE
rule SCENE { BLOB }
`;

describe('public api isosurface compilation', () => {
  it('[API-R013] compiles isosurface commands into geometry and projects ISO-E004', () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    const result = view.compile(ISOSURFACE_SOURCE);
    expect(result.ok).toBe(true);
    expect(backend.state.uploads).toHaveLength(1);
    expect(backend.state.uploads[0]?.positions.length).toBeGreaterThan(0);

    const broken = view.compile(NON_FINITE_SOURCE);
    expect(broken.ok).toBe(false);
    if (!broken.ok) expect(broken.diagnostics[0]?.code).toBe('ISO-E004');
    view.dispose();
  });

  it('[ISO-R002] surfaces EXPR-E002 for an unknown function before lowering', () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    const result = view.compile(UNKNOWN_FUNCTION_SOURCE);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('EXPR-E002');
    expect(backend.state.uploads).toHaveLength(0);
    view.dispose();
  });
});
