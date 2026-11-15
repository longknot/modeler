import { describe, expect, it } from 'vitest';

import {
  type Document,
  parseDocument,
  serializeDocument,
  validateDocument,
} from '../../../src/ir/index.js';
import { sampleDocument } from './helpers.js';

describe('IR parameter provenance', () => {
  it('[IR-R009] round-trips optional paramValues', () => {
    const document = sampleDocument();
    expect(document.scene.paramValues).toEqual({
      protons: 2,
      enabled: true,
      label: 'sample',
    });

    const parsed = parseDocument(serializeDocument(document));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.scene.paramValues).toEqual(document.scene.paramValues);
    }
  });

  it('[IR-R003] rejects non-finite paramValues before serialization', () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const base = sampleDocument();
      const document: Document = {
        ...base,
        scene: { ...base.scene, paramValues: { bad: value } },
      };

      const result = validateDocument(document);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E003');
    }
  });

  it('[IR-R009] allows paramValues to be omitted', () => {
    const base = sampleDocument();
    const withoutParams: Document = {
      ...base,
      scene: {
        rules: base.scene.rules,
        selectors: base.scene.selectors,
        settings: base.scene.settings,
        sources: base.scene.sources,
      },
    };

    expect(validateDocument(withoutParams).ok).toBe(true);
  });
});
