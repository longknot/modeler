import { expect, it } from 'vitest';
import { createModeler } from '../../../src/index.js';
import { fakeBackend } from '../api/helpers.js';
import { expectReference, reference } from './retained-helpers.js';

const live = `startshape S
param live float X = 0 [-320,320]
param live float Y = 0 [-80,80]
param live float Z = 0 [-320,320]
param live quaternion Q
param live float Wheel = 0 [-90,90]
rule S { CAR { x $X y $Y z $Z q $Q } }`;
const body = `
rule CAR {
  ANCHOR["nose"] {z -2}
  VERTEX {x -1} VERTEX {x 1} VERTEX {y 1}
  MOVETO {z -2} LINETO(P) {z 4}
  TIRE {x 1 z -1 ry $Wheel}
}
rule TIRE { VERTEX {} VERTEX {y .25} VERTEX {z .25} }
rule P {4*{rz 90} VERTEX {x .5 ry 90} CLOSE CAP}`;

it.each(['strict', 'relaxed'])(
  '[ANIM-R092] retains a compact articulated vehicle across its full XYZ range (%s)',
  (mode) => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(`rigidchecks ${mode}\n${live}${body}`)).toMatchObject({ ok: true });
    expect(new Set(backend.state.uploads[0]?.bones)).toEqual(new Set([1, 2]));
    const drive = (X: number, Y: number, Z: number, Wheel: number) => {
      view.setLiveParams({ X, Y, Z, Q: [0, 1, 0, 1], Wheel });
      const source = `startshape S\nrule S { CAR {x ${X} y ${Y} z ${Z} ry 90} }${body.replace('$Wheel', String(Wheel))}`;
      expectReference(view.getGeometry(), reference(source, 0));
      const nose = view.getAnchor('nose');
      expect(nose?.position[0]).toBeCloseTo(X - 2, 9);
      expect(nose?.position[2]).toBeCloseTo(Z, 9);
    };
    drive(320, -80, 320, 45);
    const glb = view.exportGLB();
    const stl = view.exportSTL();
    drive(-320, 80, -320, -45);
    expect(view.exportSTL()).not.toEqual(stl);
    drive(2.0000003, 0, -227.31234, 0);
    drive(320, -80, 320, 45);
    expect(view.exportGLB()).toEqual(glb);
    expect(view.exportSTL()).toEqual(stl);
    expect(backend.state.uploads).toHaveLength(1);
    view.dispose();
  },
);

it('[ANIM-R092] retains both a grouped ball and a varying-scale leaf across a kilometre track', () => {
  const source = `startshape S
duration 2
rule S { CAR {} LEAF {} }
rule CAR : MOVE { BALL {x .25 s .25} }
rule LEAF : ZOOM { BALL {x .5 s .25} }
rule MOVE fps 1 {FRAME {x -1000} FRAME {x 1000 rz 45} FRAME {x 1000 rz 45}}
rule ZOOM fps 1 {FRAME {z -1000} FRAME {z 1000 ry 30 s 2} FRAME {z 500 ry 60 s .5}}`;
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(source)).toMatchObject({ ok: true });
  expect(new Set(backend.state.uploads[0]?.bones)).toEqual(new Set([1, 2]));
  for (const t of [0, 0.5, 1, 1.75, 2, 0.5]) {
    view.seek(t);
    expectReference(view.getGeometry(), reference(source, t));
  }
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});

it('[ANIM-R092] rejects unproven local cancellation even when another axis stays far away', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  for (const shape of [
    'VERTEX {y -80} VERTEX {y -80 x 1} VERTEX {y -79}',
    'BALL {y -80}',
    'MOVETO {y -80} LINETO(P) {z 1}',
    'MOVETO {} LINETO(P) {z 1}',
    'VERTEX {x 1e16 x -1e16} VERTEX {x 1} VERTEX {y 1}',
  ]) {
    const radius = shape.startsWith('MOVETO {}') ? 80 : 0.25;
    const source = `${live.replace('x $X', 'x 320')}\nrule CAR { ${shape} }\nrule P {4*{rz 90} VERTEX {x ${radius} ry 90} CLOSE CAP}`;
    expect(view.compile(source), shape).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'ANIM-E005' }],
    });
  }
  expect(backend.state.uploads).toHaveLength(0);
  view.dispose();
});

it('[ANIM-R092] keeps the absolute proof for larger local meshes and includes double roundoff', () => {
  const view = createModeler({ backend: fakeBackend() });
  const scene = (size: number) => `startshape S
duration 1
rule S { OBJECT {x 10} }
rule OBJECT : T {VERTEX {} VERTEX {x ${size}} VERTEX {y ${size}}}
rule T fps 1 {FRAME {} FRAME {rz 90}}`;
  // The component-relative bound alone fails for both extents. At the
  // absolute limit even a small positive double allowance must count.
  expect(view.compile(scene(9.971))).toMatchObject({ ok: true });
  expect(view.compile(scene(9.97152))).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'ANIM-E005' }],
  });
  view.dispose();
});
