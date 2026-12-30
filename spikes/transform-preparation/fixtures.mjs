import { readFileSync } from 'node:fs';
const sample = (name) =>
  readFileSync(
    new URL(`../../../modeler-playground/public/samples/${name}.mdg`, import.meta.url),
    'utf8',
  );
const knots = sample('experimental/knots');
// 14 binary levels. One triangle per branch keeps mesh work modest.
const tree = `startshape BRANCH
maxiter 150000
minsize .00008
rule BRANCH {
 VERTEX {x -.05} VERTEX {x .05} VERTEX {y 1}
 BRANCH { y 1 ry 137.5 rz 31 rx 12 x .05 s .5 }
 BRANCH { y 1 ry -47.5 rz -22 rx -10 x -.05 s .5 }
}`;
const vehicle = `startshape WORLD
duration 10
param live float X = 0 [-5,5]
param live float Y = 0 [-2,2]
param live float Z = 0 [-5,5]
param live float Yaw = 0 [-180,180]
param live float Pitch = 0 [-90,90]
param live float Roll = 0 [-180,180]
param live float Steer = 0 [-40,40]
param live float Spin = 0 [-360,360]
param live float Left = 0 [-.25,.25]
param live float Right = 0 [-.25,.25]
rule WORLD { BUGGY["chassis"] {x $X y $Y z $Z ry $Yaw rx $Pitch rz $Roll} }
rule BUGGY {
  BALL {y .45 s .63}
  ANCHOR["camera"] {y 1.1 z -3 ry 180 rx -8}
  WHEEL {x -1 z 1.35 y $Left ry $Steer}
  WHEEL {x 1 z 1.35 y $Right ry $Steer}
  WHEEL {x -1 z -1.35 y $Left}
  WHEEL {x 1 z -1.35 y $Right}
}
rule WHEEL {
  ANCHOR["hub"] {}
  RIM {rx $Spin}
}
rule RIM {
  BALL {s .34}
  6/6*[rx 360] ANCHOR["lug"] {x .12 y .22 ry 90 rz 22}
}`;
export const cases = {
  tree: { text: tree },
  knots: { text: knots },
  shortKnots: { text: knots, params: { X: 5, Y: 16, Z: 18, steps: 2000 } },
  kustvind: { text: sample('mechanical/kustvind') },
  vehicle: { text: vehicle, live: true },
  oak: { text: sample('nature/field-oak') },
};
export function poses(work, count) {
  return Array.from({ length: count }, (_, i) => {
    const f = i / count;
    const t = f * 16;
    const wave = (n) => Math.sin(2 * Math.PI * f * n);
    const values = work.live
      ? {
          X: 4 * wave(1),
          Z: 4 * wave(2),
          Y: 1.5 * wave(3),
          Yaw: 160 * wave(1),
          Pitch: 47 * wave(2),
          Roll: 150 * wave(3),
          Steer: 30 * wave(2),
          Spin: 720 * f - 360,
          Left: wave(5) * 0.2,
          Right: wave(4) * 0.23,
        }
      : { Turn: 80 * wave(1) };
    return [t, new Map(Object.entries(values))];
  });
}
