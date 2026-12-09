import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import type {
  AxisRange,
  Document,
  FunctionProperty,
  Rule as IrRule,
  SceneDef,
  SourceRef,
} from '../../../src/ir/index.js';
import { validateDocument } from '../../../src/ir/index.js';
import type { Program } from '../../../src/language/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';

const fixturesDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../fixtures/models');

function lower(source: string) {
  const parsed = parse(source);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) throw new Error('parse failed');
  const result = lowerProgram(parsed.ast, source);
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(`lowering failed: ${JSON.stringify(result.diagnostics)}`);
  return result.document;
}

function scene(document: Document): SceneDef {
  return document.scene;
}

function span(start: number, end: number, line = 1, column = 1) {
  return { start, end, line, column } as const;
}

function minimalProgram(statements: Program['statements'], length: number): Program {
  return { kind: 'program', statements, span: span(0, length) };
}

function collectSourceRefs(value: unknown, refs: SourceRef[] = []): SourceRef[] {
  if (Array.isArray(value)) {
    for (const entry of value) collectSourceRefs(entry, refs);
    return refs;
  }
  if (typeof value !== 'object' || value === null) return refs;
  const record = value as Record<string, unknown>;
  if (
    typeof record.sourceId === 'number' &&
    typeof record.start === 'number' &&
    typeof record.end === 'number' &&
    typeof record.line === 'number' &&
    typeof record.column === 'number'
  ) {
    refs.push(record as unknown as SourceRef);
    return refs;
  }
  for (const entry of Object.values(record)) collectSourceRefs(entry, refs);
  return refs;
}

describe('AST-to-IR scene lowering', () => {
  it('[IR-R011] lowers deterministically without mutating inputs', () => {
    const source = `
      startshape SCENE
      rule SCENE { VERTEX }
    `;
    const parsed = parse(source);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const before = structuredClone(parsed.ast);
    const first = lowerProgram(parsed.ast, source);
    const second = lowerProgram(parsed.ast, source);

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.document).toEqual(second.document);
    expect(first.document.irVersion).toBe(1);
    expect(parsed.ast).toEqual(before);
  });

  it('[IR-R011] lowers the language directives fixture end-to-end', () => {
    const source = readFileSync(join(fixturesDir, 'lang-directives.mdg'), 'utf8');
    const document = lower(source);

    expect(validateDocument(document).ok).toBe(true);
    expect(scene(document).rules).toHaveLength(3);
    expect(scene(document).selectors).toHaveLength(1);
    expect(scene(document).settings.uniforms).toHaveLength(1);
    expect(scene(document).settings.isosurfaces).toHaveLength(1);
  });

  it('[IR-R012] preserves rules, order, weights, and duplicates', () => {
    const document = lower(`
      rule A 0.25 { VERTEX }
      rule B { }
      rule C 2 { FRAME {} }
    `);

    const rules = scene(document).rules as readonly IrRule[];
    expect(rules.map((rule) => rule.name)).toEqual(['A', 'B', 'C']);
    expect(rules.map((rule) => rule.weight)).toEqual([0.25, 1, 2]);
    expect(rules.map((rule) => rule.kind)).toEqual(['rule', 'rule', 'rule']);
    expect(rules[0]?.body.items.map((item) => item.kind)).toEqual(['command']);
    expect(rules[1]?.body.items).toEqual([]);

    const duplicateSpan = span(0, 0);
    const duplicateProgram = minimalProgram(
      [
        {
          kind: 'rule',
          name: 'A',
          weight: 1,
          iterators: [],
          fps: null,
          body: { kind: 'shape', items: [], span: duplicateSpan },
          span: duplicateSpan,
        },
        {
          kind: 'rule',
          name: 'A',
          weight: 2,
          iterators: [],
          fps: null,
          body: { kind: 'shape', items: [], span: duplicateSpan },
          span: duplicateSpan,
        },
      ],
      0,
    );
    const duplicateResult = lowerProgram(duplicateProgram, '');
    expect(duplicateResult.ok).toBe(true);
    if (duplicateResult.ok) {
      expect(duplicateResult.document.scene.rules.map((rule) => rule.name)).toEqual(['A', 'A']);
    }
  });

  it('[IR-R013] preserves selectors in declaration order', () => {
    const document = lower(`
      selector A hash
      selector B weight pick
      selector C sequential
    `);

    expect(scene(document).selectors).toEqual([
      expect.objectContaining({ kind: 'selector', name: 'A', strategy: 'hash', arg: null }),
      expect.objectContaining({ kind: 'selector', name: 'B', strategy: 'weight', arg: 'pick' }),
      expect.objectContaining({ kind: 'selector', name: 'C', strategy: 'sequential', arg: null }),
    ]);
  });

  it('[IR-R014] applies documented defaults when there are no directives', () => {
    const settings = scene(lower('')).settings;
    expect(settings).toEqual({
      angleMode: 'degrees',
      startshape: null,
      fps: null,
      maxiter: null,
      lightRule: null,
      cameraTarget: null,
      minsize: null,
      duration: null,
      background: null,
      hashsize: null,
      cellsize: null,
      center: false,
      normal: null,
      linerule: null,
      camerarule: null,
      evalmode: null,
      wrapmode: null,
      uniforms: [],
      isosurfaces: [],
    });
  });

  it('[IR-R014] maps directives and lets the last scalar occurrence win', () => {
    const document = lower(`
      angle d
      startshape FIRST
      startshape SECOND
      minsize 0.5
      minsize 0.05
      duration 10
      background 0.1 0.2 0.3
      hashsize 64
      cellsize 0.25
      center
      normal 0 0 1
      linerule LINE
      camerarule CAM
      cameratarget TARGET
      lightrule LIGHTS
      evalmode bfs
      wrapmode repeat
      angle degrees
    `);

    expect(scene(document).settings).toMatchObject({
      angleMode: 'degrees',
      startshape: 'SECOND',
      minsize: 0.05,
      duration: 10,
      background: [0.1, 0.2, 0.3, 1],
      hashsize: 64,
      cellsize: 0.25,
      center: true,
      normal: [0, 0, 1],
      linerule: 'LINE',
      camerarule: 'CAM',
      cameraTarget: 'TARGET',
      lightRule: 'LIGHTS',
      evalmode: 'bfs',
      wrapmode: 'repeat',
    });
  });

  it('[IR-R014] copies a four-number background unchanged', () => {
    const document = lower('background 1 2 3 4\n');
    expect(scene(document).settings.background).toEqual([1, 2, 3, 4]);
  });

  it('[IR-R014] preserves angle identifiers verbatim and rejects non-positive cellsize', () => {
    expect(scene(lower('angle d\n')).settings.angleMode).toBe('d');

    for (const value of [0, -1]) {
      const directiveSpan = span(0, 0);
      const program = minimalProgram(
        [
          {
            kind: 'directive',
            name: 'cellsize',
            values: [{ kind: 'number', value, span: directiveSpan }],
            span: directiveSpan,
          },
        ],
        0,
      );
      const result = lowerProgram(program, '');
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E002');
    }
  });

  it('[IR-R015] preserves transforms and nested commands', () => {
    const document = lower(`
      rule R {
        FRAME { x 1 rz 90 ry 1 r }
        LINETO { s 2 }
        VERTEX
      }
    `);

    const body = scene(document).rules[0]?.body;
    expect(body?.kind).toBe('shape');
    expect(body?.items.map((item) => item.kind)).toEqual(['command', 'command', 'command']);
    expect(body?.items.map((item) => (item.kind === 'command' ? item.name : null))).toEqual([
      'FRAME',
      'LINETO',
      'VERTEX',
    ]);

    const frame = body?.items[0];
    expect(frame?.kind).toBe('command');
    if (frame?.kind !== 'command') return;
    expect(frame.body?.items).toEqual([
      expect.objectContaining({ kind: 'transform', key: 'x', value: 1, unit: null }),
      expect.objectContaining({ kind: 'transform', key: 'rz', value: Math.PI / 2, unit: null }),
      expect.objectContaining({ kind: 'transform', key: 'ry', value: 1, unit: 'r' }),
    ]);

    const line = body?.items[1];
    expect(line?.kind).toBe('command');
    if (line?.kind !== 'command') return;
    expect(line.body?.items).toEqual([
      expect.objectContaining({ kind: 'transform', key: 's', value: 2, unit: null }),
    ]);
  });

  it('[IR-R016] lowers indexed and plain uniforms in declaration order', () => {
    const document = lower(`
      uniform lightPos[0] 1 2 3
      uniform tint 0.5 0.6
    `);

    expect(scene(document).settings.uniforms).toEqual([
      expect.objectContaining({ name: 'lightPos', index: 0, values: [1, 2, 3] }),
      expect.objectContaining({ name: 'tint', index: null, values: [0.5, 0.6] }),
    ]);
  });

  it('[IR-R017] lowers isosurface ranges and expressions without spans', () => {
    const document = lower(`
      isosurface BLOB {
        x -2 2 4
        y 0 1 2
        function { sqrt(x*x + y*y) }
      }
    `);

    const definitions = scene(document).settings.isosurfaces;
    expect(definitions).toHaveLength(1);
    expect(definitions[0]?.kind).toBe('isosurface');
    expect(definitions[0]?.name).toBe('BLOB');

    const properties = definitions[0]?.properties ?? [];
    expect(properties).toHaveLength(3);
    expect(properties[0]).toEqual<AxisRange>({
      kind: 'axis-range',
      axis: 'x',
      min: -2,
      max: 2,
      resolution: 4,
    });
    expect(properties[1]).toEqual<AxisRange>({
      kind: 'axis-range',
      axis: 'y',
      min: 0,
      max: 1,
      resolution: 2,
    });

    expect(properties[2]).toEqual<FunctionProperty>({
      kind: 'function',
      expression: {
        kind: 'call',
        name: 'sqrt',
        args: [
          {
            kind: 'binary',
            operator: '+',
            left: {
              kind: 'binary',
              operator: '*',
              left: { kind: 'variable', name: 'x' },
              right: { kind: 'variable', name: 'x' },
            },
            right: {
              kind: 'binary',
              operator: '*',
              left: { kind: 'variable', name: 'y' },
              right: { kind: 'variable', name: 'y' },
            },
          },
        ],
      },
    });
    expect(JSON.stringify(properties[2])).not.toContain('span');
  });

  it('[IR-R018] builds the source table and valid source refs', () => {
    const source = `
      startshape SCENE
      rule SCENE { FRAME { x 1 } VERTEX }
    `;
    const parsed = parse(source);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const result = lowerProgram(parsed.ast, source, {
      uri: 'memory://scene.mdg',
      hash: 'abc123',
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.document.scene.sources).toEqual([
      { id: 0, uri: 'memory://scene.mdg', length: source.length, hash: 'abc123' },
    ]);

    const refs = collectSourceRefs(result.document.scene);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      expect(ref.sourceId).toBe(0);
      expect(ref.start).toBeGreaterThanOrEqual(0);
      expect(ref.end).toBeLessThanOrEqual(source.length);
      expect(ref.end).toBeGreaterThanOrEqual(ref.start);
      expect(ref.line).toBeGreaterThanOrEqual(1);
      expect(ref.column).toBeGreaterThanOrEqual(1);
    }

    const astRule = parsed.ast.statements.find((statement) => statement.kind === 'rule');
    expect(result.document.scene.rules[0]?.source).toEqual({
      sourceId: 0,
      start: astRule?.span.start,
      end: astRule?.span.end,
      line: astRule?.span.line,
      column: astRule?.span.column,
    });
    expect(validateDocument(result.document).ok).toBe(true);
  });

  it('[IR-R018] attaches refs to selectors, uniforms, and isosurfaces', () => {
    const document = lower(`
      selector S hash
      uniform tint 0.5
      isosurface BLOB { xyz -1 1 2 function { x } }
    `);

    const settings = scene(document).settings;
    expect(scene(document).selectors[0]?.source).toMatchObject({ sourceId: 0 });
    expect(settings.uniforms[0]?.source).toMatchObject({ sourceId: 0 });
    expect(settings.isosurfaces[0]?.source).toMatchObject({ sourceId: 0 });
  });

  it('[IR-R018] defaults uri and hash to null and handles empty source', () => {
    const document = lower('');
    expect(scene(document).sources).toEqual([{ id: 0, uri: null, length: 0, hash: null }]);
    expect(scene(document).rules).toEqual([]);
    expect(scene(document).selectors).toEqual([]);
  });

  it('[IR-R018] rejects spans outside the supplied source', () => {
    const ruleSpan = span(0, 5);
    const program = minimalProgram(
      [
        {
          kind: 'rule',
          name: 'R',
          weight: 1,
          iterators: [],
          fps: null,
          body: { kind: 'shape', items: [], span: ruleSpan },
          span: { ...ruleSpan, end: ruleSpan.end + 1 },
        },
      ],
      0,
    );

    const result = lowerProgram(program, '');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E005');
  });

  it('[IR-R018] rejects source refs with an invalid line or column', () => {
    const source = 'rule R { }';
    const program = minimalProgram(
      [
        {
          kind: 'rule',
          name: 'R',
          weight: 1,
          iterators: [],
          fps: null,
          body: { kind: 'shape', items: [], span: span(0, 0, 0) },
          span: span(0, 0, 0),
        },
      ],
      source.length,
    );

    const result = lowerProgram(program, source);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E005');
  });

  it('[IR-R019] validates the document and rejects invalid AST values', () => {
    const valid = lower('startshape SCENE\nrule SCENE { VERTEX }\n');
    expect(validateDocument(valid).ok).toBe(true);

    const resolutionSpan = span(0, 0);
    const isoProgram = minimalProgram(
      [
        {
          kind: 'isosurface',
          name: 'BLOB',
          properties: [
            { kind: 'axis-range', axis: 'x', min: -1, max: 1, resolution: 0, span: resolutionSpan },
          ],
          span: resolutionSpan,
        },
      ],
      0,
    );
    const isoResult = lowerProgram(isoProgram, '');
    expect(isoResult.ok).toBe(false);
    if (!isoResult.ok) expect(isoResult.diagnostics[0]?.code).toBe('IR-E002');

    const nanSpan = span(0, 0);
    const nanProgram = minimalProgram(
      [
        {
          kind: 'rule',
          name: 'R',
          weight: 1,
          iterators: [],
          fps: null,
          body: {
            kind: 'shape',
            items: [{ kind: 'transform', key: 'x', value: Number.NaN, unit: null, span: nanSpan }],
            span: nanSpan,
          },
          span: nanSpan,
        },
      ],
      0,
    );
    const nanResult = lowerProgram(nanProgram, '');
    expect(nanResult.ok).toBe(false);
    if (!nanResult.ok) expect(nanResult.diagnostics[0]?.code).toBe('IR-E003');
  });

  it('[IR-R019] returns IR-E002 for an unrepresentable uniform AST', () => {
    const program = minimalProgram(
      [{ kind: 'directive', name: 'uniform', values: [], span: span(0, 0) }],
      0,
    );

    const result = lowerProgram(program, '');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.document).toBeNull();
      expect(result.diagnostics[0]?.code).toBe('IR-E002');
    }
  });
});
