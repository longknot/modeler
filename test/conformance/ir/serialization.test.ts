import { describe, expect, it } from 'vitest';

import { serializeDocument, validateDocument } from '../../../src/ir/index.js';
import { rawDocument, record, records, sampleDocument } from './helpers.js';

describe('IR serialization', () => {
  it('[IR-R001] serializes a SceneDef as plain JSON', () => {
    const json = serializeDocument(sampleDocument());
    const document = record(JSON.parse(json));

    expect(document.irVersion).toBe(1);
    expect(typeof document.scene).toBe('object');
    expect(Array.isArray(record(document.scene).rules)).toBe(true);
  });

  it('[IR-R001] rejects non-plain values in known fields', () => {
    const document = rawDocument();
    const rule = records(record(document.scene).rules)[0];
    if (rule === undefined) throw new Error('missing rule');
    rule.name = () => 'not plain data';

    const result = validateDocument(document);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E002');
  });

  it('[IR-R001] rejects class instances in known positions', () => {
    class ShapeLike {
      readonly kind = 'shape';
      readonly items: readonly unknown[] = [];
    }

    const document = rawDocument();
    const rule = records(record(document.scene).rules)[0];
    if (rule === undefined) throw new Error('missing rule');
    rule.body = new ShapeLike();

    const result = validateDocument(document);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E002');
  });
});
