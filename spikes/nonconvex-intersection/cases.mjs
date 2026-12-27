import { readFile } from 'node:fs/promises';
const read = (file) => readFile(new URL(file, import.meta.url), 'utf8');
export const fork = await read('fork.mdg');
export const bar = await read('bar.mdg');
export const at = (y) => bar.replace('y 3 z', `y ${y} z`);
const second = fork
  .replace('z -1', 'x .5 y 1 z -2')
  .replace('z 2', 'z 4')
  .replace('.045 .62 .54', '1 .31 .065');
const windows = await read('windows.mdg');
const double = windows.replace('y 3 z', 'y 1 z');
export const examples = [
  ['fork-cut', 'Across both arms', bar, [8, 8]],
  ['oblique', 'Oblique cut', at(2.5).replace('{ z 5 }', '{ y 1.25 z 5 }'), [8, 8]],
  ['base', 'Through the base', at(1), [20]],
  ['fork-fork', 'Two offset forks', second, [36]],
  ['mixed', 'One solid and one frame', windows.replace('x .5 y', 'x 2.5 y'), [8, 6], [0, 1]],
  ['frames', 'Two separate frames', windows, [6, 6], [1, 1]],
  ['double', 'One double frame', double, [16], [2]],
  ['aligned', 'Aligned double frame', double.replace(/y -?\.125 WINDOW/g, 'WINDOW'), [16], [2]],
];
