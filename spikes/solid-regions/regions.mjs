import { cross, lineSide } from '../../src/geometry/clipping/rational.ts';
import { cartesian, covers, distance } from '../../src/geometry/solids/exact.ts';

export let stats;
export function observe(next) {
  stats = next;
}
const audit = process.argv.includes('--compare-regions');

function onSurface(other, p) {
  if (stats) stats.probes++;
  for (const id of other.point(cartesian(p))) {
    const f = other.faces[id];
    if (!distance(f, p) && covers(f, p)) return true;
  }
  return false;
}

// A cached parity is insufficient proof that the original query succeeds.
// Certify that k = 0 could finish. Even a hit on an edge extension or a
// face behind the sample may conservatively force the regular classifier.
const project = ([, x, y, w]) => ({ x, y, w });
function lines(face) {
  const [a, b, c] = face.t.map(project);
  return [cross(a, b), cross(b, c), cross(c, a)];
}
function clearRay(index, cache, p, xyz) {
  const q = project(p);
  for (const id of index.point(xyz, [1n, 0n, 0n])) {
    const face = index.faces[id];
    if (!face.n[0]) {
      if (!distance(face, p)) return false;
    } else {
      cache[id] ??= lines(face);
      for (const edge of cache[id]) if (!lineSide(edge, q)) return false;
    }
  }
  return true;
}

// Compare with streaming propagation. Cache parity only after the
// existing per-fragment surface test. An unseen star may need its own
// query even if a later triangle connects it to a known component.
export class Stream {
  constructor(vertices, other, guarded) {
    this.lines = guarded ? [] : undefined;
    this.other = other;
    this.cache = new Map(vertices.map((p) => [p, null]));
  }
  parity(part, sample, xyz, query) {
    const start = stats && performance.now();
    let known;
    const pending = [];
    for (const p of part) {
      const value = this.cache.get(p);
      if (value === undefined) continue;
      if (value === null) {
        if (onSurface(this.other, p)) this.cache.delete(p);
        else pending.push(p);
      } else {
        if (known !== undefined && known !== value) throw Error('Conflicting vertex parity');
        known = value;
      }
    }
    if (stats) {
      if (known === undefined && !pending.length) stats.fallback++;
      stats.graphMs += performance.now() - start;
    }
    if (known !== undefined && this.lines) {
      const guardStart = stats && performance.now();
      if (!clearRay(this.other, this.lines, sample, xyz)) known = undefined;
      if (stats) {
        stats.guards++;
        stats.guardMs += performance.now() - guardStart;
      }
    }
    const result = known ?? query();
    for (const p of pending) this.cache.set(p, result);
    return result;
  }
}

// Within one operand, adjacent fragments may share a sample only if there
// is a path between their interiors that cannot cross the other boundary.
export class Regions {
  constructor(vertices, other) {
    const start = stats && performance.now();
    this.other = other;
    // Subdivision reuses source tuple objects. New intersection vertices
    // are never used as witnesses, even if they coincide with old corners.
    this.owner = new Map(vertices.map((p) => [p, -1]));
    this.parts = [];
    this.parent = [];
    this.sizes = [];
    this.witness = [];
    if (stats) stats.graphMs += performance.now() - start;
  }
  root(index) {
    let i = index;
    while (this.parent[i] !== i) {
      this.parent[i] = this.parent[this.parent[i]];
      i = this.parent[i];
    }
    return i;
  }
  join(i, j) {
    let a = this.root(i);
    let b = this.root(j);
    if (a === b) return;
    if (this.sizes[a] < this.sizes[b]) [a, b] = [b, a];
    this.parent[b] = a;
    this.sizes[a] += this.sizes[b];
    this.witness[a] ||= this.witness[b];
  }
  add(i, pieces) {
    const start = stats && performance.now();
    const base = this.parts.length;
    for (const t of pieces) {
      const j = this.parts.length;
      this.parts.push({ i, t });
      this.parent.push(j);
      this.sizes.push(1);
      this.witness.push(false);
      for (const p of t) {
        const owner = this.owner.get(p);
        if (owner === undefined) continue;
        if (owner < 0) {
          if (onSurface(this.other, p)) this.owner.delete(p);
          else {
            this.owner.set(p, j);
            this.witness[this.root(j)] = true;
          }
        } else this.join(j, owner);
      }
    }
    // A diagonal added after all required constraints has an open interior
    // free of cuts. It never crosses a source face boundary.
    if (pieces.bridges) {
      if (stats) stats.bridges += pieces.bridges.length;
      for (const [a, b] of pieces.bridges) this.join(base + a, base + b);
    }
    if (stats) stats.graphMs += performance.now() - start;
  }
  *ordered(classify) {
    if (stats) stats.peak = Math.max(stats.peak, this.parts.length);
    const cache = [];
    for (const [j, part] of this.parts.entries()) {
      const root = this.root(j);
      // Components with no off-surface witness include shared patches.
      // Keep every original on-surface and orientation decision there.
      const key = this.witness[root] ? root : j;
      if (stats) {
        stats.fragments++;
        if (j === root) stats.components++;
        if (!this.witness[root]) stats.fallback++;
      }
      if (cache[key] === undefined) cache[key] = classify(part.i, part.t);
      else if (audit && cache[key] !== classify(part.i, part.t))
        throw Error('Inconsistent region winding');
      yield { i: part.i, t: part.t, w: cache[key] };
    }
  }
}

// Reuse local integer point IDs and the exact boundary between required
// segments and optional diagonals. Do not recover edges from rounded XYZ.
export function bridges(n, segments, required, triangles) {
  const start = stats && performance.now();
  const edge = (a, b) => Math.min(a, b) * n + Math.max(a, b);
  const owners = new Map();
  for (let i = required; i < segments.length; i++) {
    const { u, v } = segments[i];
    owners.set(edge(u, v), -1);
  }
  const pairs = [];
  for (const [i, t] of triangles.entries()) {
    for (let j = 0; j < 3; j++) {
      const key = edge(t[j], t[(j + 1) % 3]);
      const first = owners.get(key);
      if (first === -1) owners.set(key, i);
      else if (first !== undefined) pairs.push([first, i]);
    }
  }
  if (pairs.length !== owners.size) throw Error('Unpaired optional diagonal');
  if (stats) stats.graphMs += performance.now() - start;
  return pairs;
}
