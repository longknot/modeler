import { fused } from 'fused-sweep';
import { createMulberry32 } from '../../src/api/rng.ts';
import { evaluate } from '../../src/evaluator/index.ts';
import { buildGeometry } from '../../src/geometry/index.ts';
import { createProfileClipper, materialize, region } from '../../src/geometry/planar-booleans.ts';
import { lowerProgram, parse } from '../../src/language/index.ts';
import { bands } from './bands.mjs';

export const methods = ['sequential', 'bands', 'sweep'];
function requireOk(result) {
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result;
}
function lower(source) {
  return requireOk(lowerProgram(requireOk(parse(source)).ast, source)).document.scene;
}
function sample(scene) {
  return requireOk(evaluate(scene, { seed: 0, t: 0, rng: createMulberry32() })).stream;
}

// Compile a dependency DAG, assigning a bit only to each distinct source.
export function plan(operations, root = 'RESULT') {
  const ops = new Map(operations.map((node) => [node.name, node]));
  const sources = new Map();
  const slots = new Map();
  const nodes = [];
  function walk(name) {
    if (slots.has(name)) return slots.get(name);
    const node = ops.get(name);
    if (!node) {
      if (!sources.has(name)) sources.set(name, sources.size);
      return sources.get(name);
    }
    const args = node.operands.map(walk);
    const slot = nodes.length + 32;
    slots.set(name, slot);
    nodes.push({ op: node.op, args, slot });
    return slot;
  }
  const output = walk(root);
  if (sources.size > 30 || !nodes.length)
    throw Error('Expected 1–30 sources and a Boolean operation');
  return { names: [...sources.keys()], nodes, output };
}

// Fixtures use a single root selector. The second sample exposes each leaf
// using ordinary MDG selectors, so no profile parser is duplicated.
export function prepare(source) {
  const scene = lower(source);
  const graph = plan(scene.profileOperations);
  const selectors = graph.names.map((name) => `LINETO(${name}) {z 1}`).join(' ');
  const leaves = sample(lower(source.replace('LINETO(RESULT) {z 1}', selectors)));
  const profiles = graph.names.map((name) => leaves.lineProfiles[name]);
  return { graph, profiles, scene };
}

export function inputRings(job) {
  return job.profiles.map((p) => region(p).flat());
}

export function production(job) {
  return sample(job.scene);
}
export function mesh(stream, profile) {
  return requireOk(buildGeometry({ ...stream, lineProfiles: { RESULT: profile } })).buffers;
}

function membership(graph, profiles) {
  const cache = new Map();
  const seen = new Set();
  const truth = [];
  function inside(mask) {
    if (cache.has(mask)) return cache.get(mask);
    for (let i = 0; i < profiles.length; i++) truth[i] = !!(mask & (1 << i));
    for (const { op, args, slot } of graph.nodes) {
      let value = truth[args[0]];
      for (let j = 1; j < args.length; j++) {
        const next = truth[args[j]];
        switch (op) {
          case 'union':
            value ||= next;
            break;
          case 'intersect':
            value &&= next;
            break;
          case 'difference':
            value &&= !next;
            break;
          case 'xor':
            value = value !== next;
            break;
          default:
            throw Error(op);
        }
      }
      truth[slot] = value;
      if (value) seen.add(slot);
    }
    const result = truth[graph.output];
    cache.set(mask, result);
    return result;
  }
  // An empty intermediate loses CAP before an enclosing operation sees it.
  function cap() {
    const caps = profiles.map((p) => p.cap);
    for (const { args, slot } of graph.nodes)
      caps[slot] = seen.has(slot) && args.some((i) => caps[i]);
    return caps[graph.output];
  }
  return { inside, cap, cache };
}

export function run({ graph, profiles }, method, trace = null) {
  if (method === 'sequential') {
    const combine = createProfileClipper();
    const values = profiles.slice();
    for (const { op, args, slot } of graph.nodes) {
      const result = combine(
        op,
        args.map((i) => values[i]),
      );
      values[slot] = result;
      if (trace)
        trace.stages.push({
          op,
          points: result.contours.reduce((s, c) => s + c.points.length, 0),
          cap: result.cap,
        });
    }
    return values[graph.output];
  }
  const input = profiles.map(region);
  const { inside, cap, cache } = membership(graph, profiles);
  function select(left, right) {
    // Always visit both states, even if the final expression is false.
    return Number(inside(left)) - Number(inside(right));
  }
  let raw;
  if (method === 'sweep' || method === 'unchecked') {
    let count = 0;
    raw = fused(input, (before, after, segment) => {
      count++;
      const keep = select(before, after) !== 0;
      if (trace) {
        const { point: a } = segment.leftSE;
        const { point: b } = segment.rightSE;
        trace.edges.push({ a: [a.x, a.y], b: [b.x, b.y], before, after, keep });
      }
      return keep;
    });
    // A conservative trigger. A split edge can disappear in a nested
    // expression. The ordinary engine is the authority on per-node limits.
    if (method === 'sweep' && graph.nodes.length > 1 && count > 8192) {
      if (trace) trace.fallback = true;
      return run({ graph, profiles }, 'sequential', trace);
    }
  } else if (method === 'bands') raw = bands(input, select, trace);
  else throw Error(method);
  if (trace) trace.states = [...cache];
  return materialize(raw, cap());
}
