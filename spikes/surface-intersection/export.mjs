import { angles, local } from './frames.mjs';
import { source } from './models.mjs';
import { rad, sub } from './vectors.mjs';

const num = (x) => (Math.abs(x) < 1e-9 ? '0' : String(Number(x.toFixed(9))));
const xyz = ([x, y, z]) => `x ${num(x)} y ${num(y)} z ${num(z)}`;
// Convert the columns of a local frame to MDG's rz ry rx composition.
export function pose(f, parent = null) {
  const project = (v) => (parent ? local(v, parent) : v);
  const [rz, ry, rx] = angles([f.x, f.y, f.z].map(project));
  return `${xyz(parent ? project(sub(f.p, parent.p)) : f.p)} rz ${num(rz / rad)} ry ${num(ry / rad)} rx ${num(rx / rad)}`;
}
function round(n, r, cap) {
  return `rule SECTION { ${n}*{rz ${360 / n}} VERTEX {x ${num(r)} ry 90} CLOSE${cap ? ' CAP' : ''} }`;
}
function build(track, type, r) {
  const { frames, closed } = track;
  if (type === 'Rivets')
    return `rule RESULT * SITES {
 MOVETO {y ${num(-0.45 * r)} rx -90}
 LINETO(SECTION) {z ${num(1.7 * r)}}
}
${round(12, r, true)}`;
  const profile =
    type === 'Tube'
      ? round(16, r, !closed)
      : `rule SECTION {
 VERTEX {x ${num(-r)} y ${num(-0.38 * r)} rx 90}
 VERTEX {x ${num(r)} y ${num(-0.38 * r)} ry 90}
 VERTEX {x ${num(0.43 * r)} y ${num(0.95 * r)} rz 60 ry 90}
 VERTEX {x ${num(-0.43 * r)} y ${num(0.95 * r)} rz 120 ry 90}
 CLOSE${closed ? '' : ' CAP'}
}`;
  return `${profile}
rule RESULT {
 MOVETO {${pose(frames[0])}}
${frames
  .slice(1)
  .map((f, i) => ` LINETO(SECTION) {${pose(f, frames[i])}}`)
  .join('\n')}
}`;
}
function sites(track) {
  const frames = track.closed ? track.frames.slice(0, -1) : track.frames;
  return `rule SITE { FRAME {} }
rule SITES {
${frames.map((f) => ` SITE {${pose(f)}}`).join('\n')}
}`;
}
export function reconstruction(track, type, r) {
  return `startshape RESULT\n${sites(track)}\n${build(track, type, r)}\n`;
}
function inputs(pair) {
  const declared = new Set();
  return pair
    .map((o, i) => {
      const [, call, ...body] = source(o).split('\n');
      const label = i ? 'SECOND' : 'FIRST';
      const lines = call.replace('rule INPUT', `rule ${label}`);
      if (declared.has(o.kind)) return lines;
      declared.add(o.kind);
      return [lines, ...body].join('\n');
    })
    .join('\n');
}
export function download(pair, track, type, r) {
  const { frames, closed, steps } = track;
  const center = [0, 1, 2].map((k) => frames.reduce((s, f) => s + f.p[k], 0) / frames.length);
  const size = Math.max(...frames.map((f) => Math.hypot(...sub(f.p, center))), 0.2);
  return `// Surface intersection experiment. Baked ${closed ? 'loop' : 'open arc'} and a four-second ride.
// Uncomment FIRST and SECOND to show the input objects. They do not drive a live Boolean.
startshape DISPLAY
duration 4
camerarule CAMERA
cameratarget AIM
rule CAMERA { FRAME {${xyz(center)} x ${num(1.8 * size)} y ${num(1.6 * size)} z ${num(3.6 * size)}} }
rule AIM { FRAME {${xyz(center)}} }
rule DISPLAY {
 // FIRST {R .1 G .6 B .65}
 // SECOND {R .65 G .23 B .18}
 RESULT {R 1 G .54 B .1}
 RIDER {R .2 G .85 B 1}
}
rule RIDER : TRAVEL {
 BALL {s ${num(r * 1.65)}}
 BALL {z ${num(r * 1.9)} s ${num(r * 0.86)}}
 BALL {y ${num(r * 1.95)} s ${num(r * 0.67)}}
}
rule TRAVEL fps ${steps / 4} {
 SITES {}
${closed ? ` SITE {${pose(frames[0])}}` : ''}
}
${sites(track)}
${build(track, type, r)}
${inputs(pair)}
`;
}
