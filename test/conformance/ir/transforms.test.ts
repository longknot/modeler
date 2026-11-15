import { describe, expect, it } from 'vitest';

import { validateDocument } from '../../../src/ir/index.js';
import { sampleDocument } from './helpers.js';

describe('IR transforms', () => {
  it('[IR-R006] stores transforms as structured SceneDef data', () => {
    const document = sampleDocument();
    const rule = document.scene.rules[0];
    if (rule === undefined) throw new Error('missing rule');

    const transform = rule.body.items.find((item) => item.kind === 'transform');
    expect(transform).toMatchObject({ kind: 'transform', key: 'rz' });
    if (transform?.kind === 'transform') {
      expect(transform.value).toBeCloseTo(Math.PI / 2);
      expect(transform.unit).toBeNull();
    }

    expect(validateDocument(document).ok).toBe(true);
  });
});
