import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { scenerySource } from '../vehicle-motion/mdg/landscape.mjs';
import { heights, side } from '../vehicle-motion/physics.mjs';

function read(path) {
  return readFileSync(new URL(path, import.meta.url), 'utf8');
}
export function ok(result) {
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result;
}

export function dustline() {
  const source = scenerySource(read('../vehicle-motion/mdg/scenery.mdg'));
  return {
    source,
    options: { heightMaps: { Course: { width: side, height: side, data: heights } } },
  };
}

// Optional workspace fixture. Only run the trusted local height generator.
// Supply the host typed array constructor for the engine's instanceof check.
export function lumen() {
  const root = '../../../third-party/chatgpt/games/Lumen/';
  const source = read(`${root}Orbit.mdg`);
  const data = runInNewContext(
    `${read(`${root}relief.js`)}\nrelief().Relief`,
    { Float32Array },
    { timeout: 2000 },
  );
  return { source, options: { heightMaps: { Relief: { ...data } } } };
}
