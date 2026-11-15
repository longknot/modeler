import { describe, expect, it } from 'vitest';

import { validateDocument } from '../../../src/ir/index.js';
import { rawDocument, record, records } from './helpers.js';

describe('IR versioning', () => {
  it('[IR-R005] requires an integer supported irVersion', () => {
    const base = rawDocument();

    const unsupported = validateDocument({ ...base, irVersion: 999 });
    expect(unsupported.ok).toBe(false);
    if (!unsupported.ok) {
      expect(unsupported.diagnostics[0]?.code).toBe('IR-E001');
    }

    const nonInteger = validateDocument({ ...base, irVersion: 1.5 });
    expect(nonInteger.ok).toBe(false);
    if (!nonInteger.ok) {
      expect(nonInteger.diagnostics[0]?.code).toBe('IR-E002');
    }

    expect(validateDocument(base).ok).toBe(true);
  });

  it('[IR-R005] rejects new kinds within a version and unsupported versions', () => {
    const base = rawDocument();
    const rule = records(record(base.scene).rules)[0];
    if (rule === undefined) throw new Error('missing rule');
    rule.kind = 'mystery';

    const withinVersion = validateDocument(base);
    expect(withinVersion.ok).toBe(false);
    if (!withinVersion.ok) {
      expect(withinVersion.diagnostics[0]?.code).toBe('IR-E004');
    }

    const nextVersion = validateDocument({ ...base, irVersion: 2 });
    expect(nextVersion.ok).toBe(false);
    if (!nextVersion.ok) {
      expect(nextVersion.diagnostics[0]?.code).toBe('IR-E001');
    }
  });
});
