import { describe, expect, it } from 'vitest';

import { type Document, validateDocument } from '../../../src/ir/index.js';
import { rawDocument, record } from './helpers.js';

describe('IR settings shape', () => {
  it('[IR-R010] requires the documented Settings fields', () => {
    const document = rawDocument();
    const settings = record(record(document.scene).settings);
    settings.evalmode = undefined;

    const result = validateDocument(document);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E002');
  });

  it('[IR-R010] allows empty uniforms and isosurfaces', () => {
    const document = rawDocument();
    const settings = record(record(document.scene).settings);
    settings.uniforms = [];
    settings.isosurfaces = [];

    expect(validateDocument(document as unknown as Document).ok).toBe(true);
  });
});
