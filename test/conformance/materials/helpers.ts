import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { buildGeometry } from '../../../src/geometry/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';

export const TRI = 'VERTEX {} VERTEX { x 1 } VERTEX { y 1 }';
export const source = (body: string, rules = '') => `startshape S\nrule S { ${body} }\n${rules}`;
export function lower(text: string) {
  const p = parse(text);
  if (!p.ok) throw Error(JSON.stringify(p.diagnostics));
  return lowerProgram(p.ast, text);
}
export function scene(text: string) {
  const r = lower(text);
  if (!r.ok) throw Error(JSON.stringify(r.diagnostics));
  return r.document.scene;
}
export function evaluated(text: string) {
  return evaluate(scene(text), { seed: 17, t: 0, rng: createMulberry32() });
}
export function stream(text: string) {
  const r = evaluated(text);
  if (!r.ok) throw Error(JSON.stringify(r.diagnostics));
  return r.stream;
}
export function geometry(text: string) {
  const definition = scene(text);
  const r = evaluate(definition, { seed: 17, t: 0, rng: createMulberry32() });
  if (!r.ok) throw Error(JSON.stringify(r.diagnostics));
  const g = buildGeometry(r.stream, { isosurfaces: definition.settings.isosurfaces });
  if (!g.ok) throw Error(JSON.stringify(g.diagnostics));
  return g.buffers;
}
