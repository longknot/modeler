import { compileGeometry } from '../../src/api/modeler.ts';
import { createSurfaceIndex } from '../../src/api/surface.ts';

// The ordinary parser still handles the track, rule body and target.
// Only recognize the two experiment headers in controlled fixtures.
const header =
  /^([ \t]*rule\s+([A-Za-z_]\w*)\s*\*\s*[A-Za-z_]\w*)\s*:\s*project\s*\(([^()]*)\)(?=\s*\{)/gm;
const root = /^([ \t]*startshape\s+)[A-Za-z_]\w*/m;
const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

function prepare(input) {
  const placements = new Map();
  const source = input.replace(header, (_, ordinary, name, args) => {
    const [target, ...values] = args.split(',').map((s) => s.trim());
    if (!/^[A-Za-z_]\w*$/.test(target)) throw Error('Expected target name');
    if (placements.has(name)) throw Error(`Duplicate placement ${name}`);
    const direction = values.length ? values.map(Number) : null;
    if (
      direction &&
      (values.length !== 3 ||
        values.some((s) => !decimal.test(s)) ||
        !direction.every(Number.isFinite) ||
        !direction.some((x) => x !== 0))
    ) {
      throw Error(`Invalid direction for ${name}`);
    }
    placements.set(name, { target, direction });
    return ordinary;
  });
  if (!placements.size || !root.test(source)) throw Error('Expected startshape and placement');
  return { source, placements };
}

function compile(source, options, label) {
  const result = compileGeometry(source, options);
  if (!result.ok) throw Error(`${label}: ${JSON.stringify(result.diagnostics)}`);
  return result;
}

// Only the synchronous instrumented compiler sees this state.
let active;
export function projector(name, mode) {
  const placement = active?.placements.get(name);
  if (!placement) return null;
  if (active.building) throw Error(`Target ${active.building} depends on ${name}`);
  const { target, direction } = placement;
  const { index, stats } = active.cache.get(target);
  return (frame) => {
    if (frame.program) throw Error('Animated placement outside experiment');
    const origin = frame.position;
    const start = performance.now();
    const hit = direction ? index.raycast({ origin, direction }) : index.closestPoint(origin);
    if (mode === 'geometry') {
      stats.queryMs += performance.now() - start;
      active.sites.push({ name, origin, hit });
    }
    if (!hit) return false;
    frame.position = [...hit.position];
    return true;
  };
}

export function project(input, options = {}) {
  if (active) throw Error('Nested projection run');
  const { source, placements } = prepare(input);
  const cache = new Map();
  const sites = [];
  const targets = [];
  const surfaces = new Map();
  active = { placements, cache, sites };
  try {
    for (const { target } of placements.values()) {
      if (cache.has(target)) continue;
      active.building = target;
      const start = performance.now();
      const { geometry } = compile(
        source.replace(root, `$1${target}`),
        options,
        `Target ${target}`,
      );
      const compiled = performance.now();
      const index = createSurfaceIndex(geometry);
      const stats = {
        name: target,
        triangles: geometry.positions.length / 12,
        compileMs: compiled - start,
        indexMs: performance.now() - compiled,
        queryMs: 0,
      };
      cache.set(target, { index, stats });
      targets.push(stats);
      surfaces.set(target, geometry);
    }
    active.building = null;
    return { ...compile(source, options, 'Scene'), sites, targets, surfaces };
  } finally {
    active = undefined;
  }
}
