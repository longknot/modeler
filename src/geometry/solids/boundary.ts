import type { Triangle, Tuple } from '../convex.js';
import type { IntermediateGeometry } from '../intermediate.js';
import { coplanarSeparated, planeSigns, sharedContact } from './contacts.js';
import {
  type Face,
  type Fraction,
  type Points,
  at,
  compare,
  corners,
  covers,
  edges,
  inside,
  meet,
  requireSolid,
  side,
  triangle,
} from './exact.js';
import { FaceIndex } from './spatial.js';
import { Volume } from './volume.js';

export interface Source {
  readonly mesh: IntermediateGeometry;
  readonly face: number;
  readonly corners: Points;
  readonly reversed: boolean;
}
export interface Solid {
  readonly vertices: readonly Tuple[];
  readonly faces: readonly Triangle[];
  readonly sources: readonly Source[];
  readonly shells: readonly { depth: number; genus: number; indices: readonly number[] }[];
  readonly volume: Fraction;
}

export const edgeKey = (a: number, b: number) => (a < b ? `${a}/${b}` : `${b}/${a}`);
const reverse = ([a, b, c]: Triangle): Triangle => [a, c, b];

// Every pair may meet only on its common indexed simplex. This also
// detects accidental contacts between separate shells after rounding.
export function checkPair(a: Face, b: Face, classify?: ReturnType<typeof planeSigns>) {
  if (!sharedContact(a, b, classify)) checkGeneralPair(a, b);
}

export function checkGeneralPair(a: Face, b: Face) {
  const hit = meet(a, b);
  if (hit) {
    for (const p of hit)
      requireSolid(
        (a.t.includes(p) && b.t.includes(p)) ||
          [a, b].every((f) => f.t.some((x) => !compare(p, x))),
        'Surface self-intersection',
      );
    return;
  }
  if (coplanarSeparated(a, b)) return;
  for (const p of a.t) requireSolid(b.t.includes(p) || !covers(b, p), 'Coplanar overlap');
  for (const p of b.t) requireSolid(a.t.includes(p) || !covers(a, p), 'Coplanar overlap');
  for (const [p, q] of edges(a.t))
    for (const [r, s] of edges(b.t)) {
      if (
        side(a.n, p, q, r) * side(a.n, p, q, s) < 0n &&
        side(a.n, r, s, p) * side(a.n, r, s, q) < 0n
      )
        throw Error('Crossing coplanar faces');
    }
}

function connected(faces: Triangle[], repair: boolean, flipFace: (i: number) => void) {
  const uses = new Map<string, { id: number; start: number }[]>();
  const stars = new Map<number, number[]>();
  const graph = faces.map(() => new Map<number, boolean>());
  for (const [i, t] of faces.entries())
    for (const [a, b] of edges(t)) {
      const id = edgeKey(a, b);
      const list = uses.get(id) ?? [];
      list.push({ id: i, start: a });
      uses.set(id, list);
      const star = stars.get(a) ?? [];
      star.push(i);
      stars.set(a, star);
    }
  for (const pair of uses.values()) {
    requireSolid(pair.length === 2, 'Open or non-manifold solid edge');
    const a = at(pair, 0);
    const b = at(pair, 1);
    const flip = a.start === b.start;
    requireSolid(repair || !flip, 'Reversed solid edge');
    at(graph, a.id).set(b.id, flip);
    at(graph, b.id).set(a.id, flip);
  }
  // At a vertex the incident triangles must form exactly one fan.
  for (const star of stars.values()) {
    const ids = new Set(star);
    const seen = new Set([at(star, 0)]);
    for (const i of seen) for (const j of at(graph, i).keys()) if (ids.has(j)) seen.add(j);
    requireSolid(seen.size === ids.size, 'Non-manifold solid vertex');
  }
  const flips = new Map<number, boolean>();
  const groups: number[][] = [];
  for (const start of faces.keys()) {
    if (flips.has(start)) continue;
    const indices = new Set([start]);
    flips.set(start, false);
    for (const i of indices)
      for (const [j, flip] of at(graph, i)) {
        const flag = flips.get(i) !== flip;
        if (flips.has(j)) requireSolid(flips.get(j) === flag, 'Nonorientable solid');
        else {
          flips.set(j, flag);
          indices.add(j);
        }
      }
    groups.push([...indices]);
  }
  for (const [i, flip] of flips) if (flip) flipFace(i);
  return groups;
}

export function boundary(
  vertices: Tuple[],
  faces: Triangle[],
  sources: Source[],
  repair = false,
): Solid {
  requireSolid(faces.length <= 4096, 'Solid triangle limit');
  requireSolid(
    new Set(vertices.map((v) => v.join())).size === vertices.length,
    'Coincident solid positions',
  );
  requireSolid(new Set(faces.flat()).size === vertices.length, 'Unused solid position');
  const shapes = faces.map((t) => triangle(corners(vertices, t)));
  function flipFace(i: number) {
    faces[i] = reverse(at(faces, i));
    const src = at(sources, i);
    sources[i] = { ...src, reversed: !src.reversed };
  }
  const groups = connected(faces, repair, flipFace);
  const index = new FaceIndex(shapes);
  const classify = planeSigns();
  for (const [i, f] of shapes.entries())
    for (const j of index.pairs(f, i)) checkPair(f, at(shapes, j), classify);
  const skins =
    groups.length === 1
      ? [index]
      : groups.map((ids) => new FaceIndex(ids.map((i) => at(shapes, i))));
  const volumes: Volume[] = [];
  const shells = groups.map((indices, s) => {
    const sample = at(at(skins, s).faces, 0).t[0];
    const depth = skins.filter((skin, j) => j !== s && inside(sample, skin)).length;
    const count = new Set(indices.flatMap((i) => at(faces, i))).size;
    const genus = 1 - (count - indices.length / 2) / 2;
    requireSolid(Number.isInteger(genus) && genus >= 0, 'Invalid solid genus');
    let sum = Volume.shell(
      vertices,
      indices.map((i) => at(faces, i)),
    );
    const direction = sum.sign;
    requireSolid(direction !== 0, 'Zero volume shell');
    if (direction < 0 !== (depth % 2 === 1)) {
      requireSolid(repair, 'Incorrect shell orientation');
      for (const i of indices) flipFace(i);
      sum = sum.reverse();
    }
    volumes.push(sum);
    return { indices, depth, genus };
  });
  return finish(vertices, faces, sources, shells, Volume.total(volumes));
}

// Keep the lazy getter outside the scope of the temporary contact and nesting data.
function finish(
  vertices: Tuple[],
  faces: Triangle[],
  sources: Source[],
  shells: Solid['shells'],
  volume: Volume,
): Solid {
  requireSolid(!faces.length || volume.sign > 0, 'Nonpositive solid volume');
  return {
    vertices,
    faces,
    sources,
    get volume() {
      return volume.exact;
    },
    shells,
  };
}
