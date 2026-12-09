import { describe, expect, it } from 'vitest';

import { directiveNamed, parseFail, parseOk } from '../../helpers.js';

const source = `angle radians
startshape R
minsize 0.1
duration 60
background 1 1 1
hashsize 1024
cellsize 0.01
center
normal 0 0 1
linerule LINE
camerarule CAM
cameratarget TARGET
evalmode bfs
wrapmode repeat
uniform lightPos[0] 1 2 3
selector R hash
rule R { FRAME { rz 90 } }
isosurface S { xyz -1 1 10 function { x*x + y } }
`;

describe('directives and declarations', () => {
  it('[LANG-R004] parses v1 directives, selectors, and isosurfaces', () => {
    const ast = parseOk(source);

    expect(directiveNamed(ast, 'startshape').values[0]).toMatchObject({
      kind: 'identifier',
      value: 'R',
    });
    expect(directiveNamed(ast, 'background').values).toHaveLength(3);
    expect(directiveNamed(ast, 'uniform').values[0]).toMatchObject({
      kind: 'arrayref',
      name: 'lightPos',
      index: 0,
    });

    expect(directiveNamed(ast, 'cameratarget').values[0]).toMatchObject({
      kind: 'identifier',
      value: 'TARGET',
    });

    const selector = ast.statements.find((statement) => statement.kind === 'selector');
    expect(selector).toMatchObject({ name: 'R', strategy: 'hash' });

    const iso = ast.statements.find((statement) => statement.kind === 'isosurface');
    expect(iso?.kind).toBe('isosurface');
    if (iso?.kind === 'isosurface') {
      expect(iso.properties).toHaveLength(2);
      expect(iso.properties[0]?.kind).toBe('axis-range');
      expect(iso.properties[1]?.kind).toBe('function');
    }
  });

  it('[LANG-R004] requires isosurface axis properties to have three values', () => {
    expect(parseFail('isosurface S { xyz 1 }').code).toBe('LANG-E013');
  });
});
