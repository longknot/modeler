import { describe, expect, it } from 'vitest';

import { validateDocument } from '../../../src/ir/index.js';
import { rawDocument, record, records } from './helpers.js';

describe('IR extensibility', () => {
  it('[IR-R004] tolerates additive unknown fields', () => {
    const document = rawDocument();
    const scene = record(document.scene);
    const rule = records(scene.rules)[0];
    if (rule === undefined) throw new Error('missing rule');

    rule.futureField = { nested: true };
    const shape = record(rule.body);
    const transform = records(shape.items)[0];
    if (transform === undefined) throw new Error('missing transform');
    transform.futureTransformField = 42;

    expect(validateDocument(document).ok).toBe(true);
  });
});
