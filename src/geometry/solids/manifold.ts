import type { Manifold, ManifoldToplevel, Mesh } from 'manifold-3d';
import { LEGACY_MATERIAL_ID, type SurfaceMaterial } from '../../materials/index.js';
import { type IntermediateGeometry, indexGeometry } from '../intermediate.js';
import { prepareSolid } from './boolean.js';
import type { Solid } from './boundary.js';
import { solidBuffers } from './buffers.js';
import { at, cartesian, checked, requireSolid } from './exact.js';
import type { ManifoldLoader, SolidSession } from './kernel.js';

const ready = new WeakMap<ManifoldLoader, ManifoldToplevel>();
const pending = new WeakMap<ManifoldLoader, Promise<void>>();
export function initialized(loader: ManifoldLoader) {
  return ready.has(loader);
}
export function initialize(loader: ManifoldLoader) {
  const inFlight = pending.get(loader);
  if (inFlight) return inFlight;
  const task = Promise.resolve()
    .then(loader)
    .then((value) => {
      const wasm = value as ManifoldToplevel;
      wasm.setup();
      requireSolid(
        typeof wasm.Mesh === 'function' &&
          typeof wasm.Manifold === 'function' &&
          typeof wasm.Manifold.union === 'function',
        'Invalid Manifold module',
      );
      ready.set(loader, wasm);
    })
    .finally(() => pending.delete(loader));
  pending.set(loader, task);
  return task;
}

// Keep property vertices separate at seams. Merge links identify their
// common position without averaging normals, color or texture weights.
function encode(wasm: ManifoldToplevel, s: Solid, materials: SurfaceMaterial[]) {
  const first = new Map<number, number>();
  const from: number[] = [];
  const to: number[] = [];
  const count = s.faces.length * 3;
  const props = new Float32Array(count * 14);
  const faceID = new Uint32Array(s.faces.length);
  const mesh = at(s.sources, 0).mesh;
  const offset = materials.length;
  materials.push(...mesh.materialTable);
  for (const [i, face] of s.faces.entries()) {
    const source = at(s.sources, i);
    const id = at(mesh.materialIds, source.face);
    faceID[i] = id === LEGACY_MATERIAL_ID ? 0 : offset + id + 1;
    for (const [j, key] of face.entries()) {
      const k = i * 3 + j;
      const prior = first.get(key);
      if (prior === undefined) first.set(key, k);
      else {
        from.push(k);
        to.push(prior);
      }
      const src = source.face * 3 + (source.reversed && j !== 0 ? 3 - j : j);
      props.set(cartesian(at(s.vertices, key)), 14 * k);
      for (let d = 0; d < 3; d++)
        props[14 * k + 3 + d] = at(mesh.normals, src * 3 + d) * (source.reversed ? -1 : 1);
      for (let d = 0; d < 4; d++) {
        props[14 * k + 6 + d] = at(mesh.colors, src * 4 + d);
        props[14 * k + 10 + d] = at(mesh.weights, src * 4 + d);
      }
    }
  }
  requireSolid(props.every(Number.isFinite), 'Nonfinite Manifold input');
  return new wasm.Mesh({
    numProp: 14,
    vertProperties: props,
    triVerts: Uint32Array.from({ length: count }, (_, i) => i),
    faceID,
    mergeFromVert: Uint32Array.from(from),
    mergeToVert: Uint32Array.from(to),
  });
}

// Re-index the exported property stream by position for the same shell
// checks and placed conversion as native. Do not repair WASM output.
function decode(mesh: Mesh | undefined, materialTable: SurfaceMaterial[]): Solid {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const weights: number[] = [];
  const materialIds: number[] = [];
  if (mesh) {
    const { numProp, vertProperties: p, triVerts, faceID } = mesh;
    requireSolid(
      numProp === 14 && p.every(Number.isFinite) && faceID.length * 3 === triVerts.length,
      'Invalid Manifold output',
    );
    for (const id of faceID) {
      requireSolid(id <= materialTable.length, 'Invalid Manifold material');
      materialIds.push(id === 0 ? LEGACY_MATERIAL_ID : id - 1);
    }
    for (const index of triVerts) {
      const j = index * numProp;
      requireSolid(j + numProp <= p.length, 'Invalid Manifold index');
      positions.push(...p.subarray(j, j + 3), 1);
      normals.push(...p.subarray(j + 3, j + 6));
      colors.push(...p.subarray(j + 6, j + 10));
      weights.push(...p.subarray(j + 10, j + 14));
    }
  }
  const bones = Array<number>(positions.length / 4).fill(0);
  const input = indexGeometry(
    { positions, normals, colors, weights, materialIds, materialTable, bones, primitives: [] },
    bones.map(() => ({ commandIndex: 0 })),
  );
  const result = prepareSolid(input);
  if (!result.ok) throw Error(result.diagnostics[0]?.message);
  requireSolid(!result.value.sources.some((src) => src.reversed), 'Reversed Manifold boundary');
  return result.value;
}

export function manifoldSession(loader: ManifoldLoader): SolidSession<Manifold | null> {
  const wasm = ready.get(loader);
  requireSolid(wasm, 'Manifold is not initialized');
  const owned: Manifold[] = [];
  const materials: SurfaceMaterial[] = [];
  const cache = new Map<Manifold | null, Solid>();
  function keep(s: Manifold) {
    owned.push(s);
    requireSolid(s.status() === 'NoError', 'Manifold operation failed');
    const count = s.numTri();
    requireSolid(count <= 4096, 'Solid triangle limit');
    return count ? s : null;
  }
  return {
    prepareSolid(mesh: IntermediateGeometry) {
      const result = prepareSolid(mesh);
      if (!result.ok) return result;
      return checked('GEO-E010', () =>
        result.value.faces.length
          ? keep(new wasm.Manifold(encode(wasm, result.value, materials)))
          : null,
      );
    },
    combineSolids(op, a, b) {
      return checked('GEO-E010', () => {
        if (!a || !b) return op === 'union' ? (a ?? b) : op === 'difference' ? a : null;
        return keep(wasm.Manifold[op === 'intersect' ? 'intersection' : op](a, b));
      });
    },
    solidBuffers(s, frame) {
      const local = checked('GEO-E011', () => {
        const prior = cache.get(s);
        if (prior) return prior;
        const value = decode(s?.getMesh(0), materials);
        cache.set(s, value);
        return value;
      });
      return local.ok ? solidBuffers(local.value, frame, 'manifold') : local;
    },
    dispose() {
      for (const s of owned) s.delete();
    },
  };
}
