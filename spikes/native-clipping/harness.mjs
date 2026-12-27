import clip from 'polygon-clipping';
import { createMulberry32 } from '../../src/api/rng.ts';
import { evaluate } from '../../src/evaluator/index.ts';
import { buildGeometry } from '../../src/geometry/index.ts';
import { lowerProgram, parse } from '../../src/language/index.ts';
export function raw(op, polygons) {
  return clip[op](...polygons);
}
export function read(source) {
  const parsed = parse(source);
  if (!parsed.ok) throw Error(JSON.stringify(parsed.diagnostics));
  const result = lowerProgram(parsed.ast, source);
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.document.scene;
}
export function sample(scene) {
  const result = evaluate(scene, { seed: 0, t: 0, rng: createMulberry32() });
  if (!result.ok) return result;
  const built = buildGeometry(result.stream);
  if (!built.ok) return built;
  return { ok: true, profile: result.stream.lineProfiles.RESULT, buffers: built.buffers };
}
