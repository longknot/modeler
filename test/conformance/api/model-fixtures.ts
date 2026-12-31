import { type CompileModelOptions, type ModelResult, compileModel } from '../../../src/index.js';

export function bound(source: string, options?: CompileModelOptions) {
  const result = compileModel(source, options);
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.model;
}
export function value<T>(result: ModelResult<T>) {
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.value;
}
export const failure = (code: string) => ({ ok: false, diagnostics: [{ code }] });

export const platform = `startshape WORLD
rule LAND { VERTEX {x -2 z -2} VERTEX {z 2} VERTEX {x 2 z -2} }
rule OTHER { BALL {} }
rule EMPTY {}
rule WORLD { LAND["platform"] {y 2} MARK {} }
rule SITES { FRAME {y 5} }
rule MARK * SITES : project(LAND,0,-1,0) { ANCHOR["foot"] {} }`;
export const ray = { origin: [0, 5, 0], direction: [0, -1, 0] } as const;
export const linkage = `startshape WORLD
duration 2
param live float Lift = 0 [-1,1]
rule DRIVER fps 1 { FRAME {y -.8} FRAME {y 1.6} FRAME {y -1.6} }
rule GUIDE { FRAME {x -2} FRAME {x 4} }
rule SLIDER = connect(DRIVER,GUIDE,1)
rule MOVING : DRIVER { BALL["driver"] {s .2} }
rule PISTON : SLIDER { BALL["end"] {s .2} }
rule WORLD { MOVING {} PISTON {} BALL["live"] {x 1 y $Lift s .25} }`;
