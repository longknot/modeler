import { expect, it } from 'vitest';
import { parseDocument, serializeDocument, validateDocument } from '../../../src/ir/index.js';
import { parse } from '../../../src/language/index.js';
import { lower, source } from './helpers.js';
it('[MAT-R003] parses case-insensitive blocks and resolves numeric parameters with round-trip IR', () => {
  const text = `param float SHINE = 0.9\n${source('material { glossiness $SHINE ior 1.4 emission 2 0 1 } BALL {}')}`;
  const r = lower(text);
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(r.document.scene.rules[0]?.body.items[0]).toMatchObject({
    kind: 'command',
    name: 'MATERIAL',
    body: null,
    material: { glossiness: 0.9, ior: 1.4, emission: [2, 0, 1] },
  });
  expect(parseDocument(serializeDocument(r.document))).toEqual({
    ok: true,
    value: r.document,
    diagnostics: [],
  });
  const bad = structuredClone(r.document);
  Object.assign(bad.scene.rules[0]?.body.items[0] ?? {}, { material: { ior: 0 } });
  expect(validateDocument(bad).ok).toBe(false);
});
it('[MAT-R003] rejects duplicate unknown and malformed properties, reserved names and invalid parameters', () => {
  for (const body of [
    'MATERIAL { nope 1 }',
    'MATERIAL { glossiness 1 glossiness 0 }',
    'MATERIAL { basecolor 1 0 }',
    'MATERIAL { Glossiness 1 }',
  ])
    expect(parse(source(body)).ok, body).toBe(false);
  expect(parse('rule MATERIAL {}').ok).toBe(false);
  for (const body of [
    'MATERIAL { ior 0 }',
    'MATERIAL { glossiness 2 }',
    'MATERIAL { emission -1 0 0 }',
  ])
    expect(lower(source(body)).ok, body).toBe(false);
  expect(lower(source('MATERIAL { glossiness $MISSING }')).ok).toBe(false);
  expect(parse(source('2 * { MATERIAL {} } BALL {}')).ok).toBe(false);
});

it('[MAT-R003] rejects prototype names rather than accepting inherited property arities', () => {
  for (const name of ['__proto__', 'constructor', 'toString'])
    expect(parse(source(`MATERIAL { ${name} }`))).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'MAT-E001' }],
    });
});
