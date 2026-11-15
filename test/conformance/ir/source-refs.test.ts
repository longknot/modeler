import { describe, expect, it } from 'vitest';

import { evaluate } from '../../../src/evaluator/index.js';
import {
  type Document,
  parseDocument,
  serializeDocument,
  stripSourceRefs,
  validateCommandStream,
  validateDocument,
} from '../../../src/ir/index.js';
import { rawDocument, rawStream, record, records, sampleDocument } from './helpers.js';

describe('IR source references', () => {
  it('[IR-R007] round-trips source refs and normalizes them away', () => {
    const document = sampleDocument();
    expect(document.scene.rules[0]?.source).toBeDefined();

    const parsed = parseDocument(serializeDocument(document));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.scene.rules[0]?.source).toEqual(document.scene.rules[0]?.source);
    }

    const stripped = stripSourceRefs(document);
    expect(stripped.scene.sources).toEqual([]);
    expect((stripped.scene.rules[0] as unknown as { source?: unknown }).source).toBeUndefined();

    const serialized = JSON.stringify(stripped);
    expect(serialized).not.toContain('"source":');
    expect(serialized).not.toContain('"sourceId":');

    const withSpans = rawDocument();
    const otherSpans = rawDocument();
    const first = records(record(withSpans.scene).rules)[0];
    const second = records(record(otherSpans.scene).rules)[0];
    if (first === undefined || second === undefined) {
      throw new Error('missing rule');
    }
    first.source = { sourceId: 0, start: 0, end: 5, line: 1, column: 1 };
    second.source = { sourceId: 0, start: 10, end: 20, line: 2, column: 1 };

    expect(stripSourceRefs(withSpans as unknown as Document)).toEqual(
      stripSourceRefs(otherSpans as unknown as Document),
    );
  });

  it('[IR-R007] rejects per-command spans in CommandStream', () => {
    const stream = rawStream();
    const command = records(stream.commands)[0];
    if (command === undefined) throw new Error('missing command');
    command.source = { sourceId: 0, start: 0, end: 1, line: 1, column: 1 };

    const result = validateCommandStream(stream);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E002');
  });

  it('[IR-R007] maps invalid source references to IR-E005', () => {
    const invalidRefs: readonly (Record<string, unknown> | null)[] = [
      { start: 0, end: 1, line: 1, column: 1 },
      { sourceId: 0, start: 0, end: 99_999, line: 1, column: 1 },
      { sourceId: 0, start: 5, end: 1, line: 1, column: 1 },
      { sourceId: 0, start: 0, end: 1, line: 0, column: 1 },
      { sourceId: 0, start: 1.5, end: 2, line: 1, column: 1 },
      { sourceId: 99, start: 0, end: 1, line: 1, column: 1 },
      { sourceId: 0, line: 1, column: 1 },
      { sourceId: 0, start: 0, end: 1, column: 1 },
      { sourceId: 0, start: 0, end: 1, line: 1 },
      null,
    ];

    for (const source of invalidRefs) {
      const document = rawDocument();
      const rule = records(record(document.scene).rules)[0];
      if (rule === undefined) throw new Error('missing rule');
      rule.source = source;

      const result = validateDocument(document);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E005');
    }
  });

  it('[IR-R007] source spans do not affect evaluation', () => {
    const withSpans = sampleDocument();
    const withoutSpans = stripSourceRefs(withSpans);
    const rng = { reset() {}, next: () => 0.5 };

    const first = evaluate(withSpans.scene, { seed: 1, t: 0, rng });
    const second = evaluate(withoutSpans.scene, { seed: 1, t: 0, rng });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (first.ok && second.ok) expect(second.stream).toEqual(first.stream);
  });

  it('[IR-R007] rejects duplicate source ids', () => {
    const document = rawDocument();
    const sources = records(record(document.scene).sources);
    const first = sources[0];
    if (first === undefined) throw new Error('missing source');
    sources.push({ ...first });

    const result = validateDocument(document);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E002');
  });
});
