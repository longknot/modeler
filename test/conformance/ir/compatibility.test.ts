import { describe, expect, it } from 'vitest';

import { validateCommandStream, validateDocument } from '../../../src/ir/index.js';
import { rawDocument, rawStream, record, records } from './helpers.js';

function firstRule(document: Record<string, unknown>): Record<string, unknown> {
  const rule = records(record(document.scene).rules)[0];
  if (rule === undefined) throw new Error('missing rule');
  return rule;
}

function firstShapeItem(rule: Record<string, unknown>): Record<string, unknown> {
  const item = records(record(rule.body).items)[0];
  if (item === undefined) throw new Error('missing shape item');
  return item;
}

function firstIsosurface(document: Record<string, unknown>): Record<string, unknown> {
  const settings = record(record(document.scene).settings);
  const isosurface = records(settings.isosurfaces)[0];
  if (isosurface === undefined) throw new Error('missing isosurface');
  return isosurface;
}

describe('IR compatibility', () => {
  it('[IR-R008] ignores unknown nested fields', () => {
    const document = rawDocument();
    const transform = firstShapeItem(firstRule(document));
    transform.future = { nested: true };

    expect(validateDocument(document).ok).toBe(true);
  });

  it('[IR-R008] ignores unknown fields at deeper levels', () => {
    const document = rawDocument();
    const source = records(record(document.scene).sources)[0];
    if (source === undefined) throw new Error('missing source');
    source.future = 1;
    record(record(document.scene).settings).future = 1;
    expect(validateDocument(document).ok).toBe(true);

    const stream = rawStream();
    const command = records(stream.commands)[0];
    if (command === undefined) throw new Error('missing command');
    record(command.frame).future = 1;
    expect(validateCommandStream(stream).ok).toBe(true);
  });

  it('[IR-R008] rejects unknown kinds with IR-E004', () => {
    const documents: Array<() => Record<string, unknown>> = [
      () => {
        const document = rawDocument();
        firstRule(document).kind = 'mystery';
        return document;
      },
      () => {
        const document = rawDocument();
        firstShapeItem(firstRule(document)).kind = 'mystery';
        return document;
      },
      () => {
        const document = rawDocument();
        const properties = records(firstIsosurface(document).properties);
        const property = properties[0];
        if (property === undefined) throw new Error('missing property');
        property.kind = 'mystery';
        return document;
      },
      () => {
        const document = rawDocument();
        const properties = records(firstIsosurface(document).properties);
        const property = properties.find((entry) => entry.kind === 'function');
        if (property === undefined) throw new Error('missing function property');
        record(property.expression).kind = 'mystery';
        return document;
      },
    ];

    for (const build of documents) {
      const result = validateDocument(build());
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E004');
    }

    const stream = rawStream();
    const command = records(stream.commands)[0];
    if (command === undefined) throw new Error('missing command');
    command.kind = 'mystery';
    const result = validateCommandStream(stream);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E004');
  });

  it('[IR-R008] rejects non-finite numbers with IR-E003', () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const document = rawDocument();
      firstRule(document).weight = value;

      const result = validateDocument(document);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E003');
    }
  });
});
