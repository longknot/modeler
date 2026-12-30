import type { Displacement, Quat, Vec3, Vec4 } from '../ir/index.js';
import { rotateVector } from '../math/quaternions.js';
import { add, addScaled, cross, lerpVec3, lerpVec4, normalize, subtract } from '../math/vectors.js';
import { ballMesh } from './ball-mesh.js';
import { HeightError } from './height-map.js';

interface Input {
  readonly position: Vec3;
  readonly orientation: Quat;
  readonly color: Vec4;
  readonly weight: Vec4;
  readonly scale: number;
  readonly bone: number;
}

// Geometry is shared even if two faces paint their common edge differently.
interface Site {
  readonly id: number;
  point: Vec3;
  direction: Vec3;
  normal: Vec3;
  readonly scale: number;
  readonly u: number;
  readonly v: number;
}
interface Corner {
  readonly site: Site;
  readonly color: Vec4;
  readonly weight: Vec4;
}
const zero: Vec3 = [0, 0, 0];
function unit(vector: Vec3): Vec3 {
  const result = normalize(vector);
  if (!result) throw new HeightError('Undefined displacement direction');
  return result;
}
function accumulate(a: Site, b: Site, c: Site) {
  const area = cross(subtract(b.point, a.point), subtract(c.point, a.point));
  a.normal = add(a.normal, area);
  b.normal = add(b.normal, area);
  c.normal = add(c.normal, area);
}

function sphericalUV(point: Vec3) {
  const u = 0.75 - Math.atan2(point[2], point[0]) / (2 * Math.PI);
  return {
    u: u - Math.floor(u),
    v: 0.5 + Math.asin(Math.max(-1, Math.min(1, point[1]))) / Math.PI,
  };
}
function atPole(site: Site) {
  return site.point[0] === 0 && site.point[2] === 0;
}

/** One BALL placement or consecutive VERTEX triples with equal height settings. */
export function displace(
  frames: readonly Input[],
  sphere: boolean,
  textured: boolean,
  settings: Displacement,
  sample: (u: number, v: number, pole?: boolean) => number,
  emit: (source: number, p: Vec3, n: Vec3, color: Vec4, weight: Vec4) => void,
) {
  const sites: Site[] = [];
  const sourceIds = new Map<string, Site>();
  const edges = new Map<number, Site>();
  const base: Corner[] = [];
  const corners: Corner[] = [];
  function make(point: Vec3, normal: Vec3, scale: number, u: number, v: number): Site {
    const site = { id: sites.length, point, direction: normal, normal, scale, u, v };
    sites.push(site);
    return site;
  }
  const first = frames[0] as Input;
  if (sphere) {
    for (const { direction } of ballMesh()) {
      const key = direction.join();
      let site = sourceIds.get(key);
      if (!site) {
        const { u, v } = sphericalUV(direction);
        site = make(direction, direction, 1, u, v);
        sourceIds.set(key, site);
      }
      base.push({ site, color: first.color, weight: first.weight });
    }
  } else {
    for (const frame of frames) {
      const { position, color, weight, bone } = frame;
      const scale = Math.abs(frame.scale);
      const key = [...position, weight[0], weight[1], scale, bone].join();
      let site = sourceIds.get(key);
      if (!site) {
        site = make(position, zero, scale, weight[0], weight[1]);
        sourceIds.set(key, site);
      }
      base.push({ site, color, weight });
    }
    for (let i = 0; i < base.length; i += 3) {
      const bone = frames[i]?.bone;
      if (frames[i + 1]?.bone !== bone || frames[i + 2]?.bone !== bone)
        throw new HeightError('Displaced triangle spans different bones');
      accumulate(
        (base[i] as Corner).site,
        (base[i + 1] as Corner).site,
        (base[i + 2] as Corner).site,
      );
    }
    for (const site of sites) site.normal = unit(site.normal);
  }

  function midpoint(a: Corner, b: Corner): Corner {
    const x = a.site;
    const y = b.site;
    // At most three independent sites per emitted triangle (200k faces).
    const key = Math.min(x.id, y.id) * 1048576 + Math.max(x.id, y.id);
    let site = edges.get(key);
    if (!site) {
      const point = lerpVec3(x.point, y.point, 0.5);
      if (sphere) {
        const direction = unit(point);
        const { u, v } = sphericalUV(direction);
        site = make(direction, direction, 1, u, v);
      } else {
        site = make(
          point,
          lerpVec3(x.normal, y.normal, 0.5),
          (x.scale + y.scale) / 2,
          (x.u + y.u) / 2,
          (x.v + y.v) / 2,
        );
      }
      edges.set(key, site);
    }
    return {
      site,
      color: sphere ? a.color : lerpVec4(a.color, b.color, 0.5),
      weight: sphere ? a.weight : lerpVec4(a.weight, b.weight, 0.5),
    };
  }
  function refine(a: Corner, b: Corner, c: Corner, n: number) {
    if (n === 0) {
      corners.push(a, b, c);
      return;
    }
    const ab = midpoint(a, b);
    const bc = midpoint(b, c);
    const ca = midpoint(c, a);
    refine(a, ab, ca, n - 1);
    refine(b, bc, ab, n - 1);
    refine(c, ca, bc, n - 1);
    refine(ab, bc, ca, n - 1);
  }
  for (let i = 0; i < base.length; i += 3)
    refine(base[i] as Corner, base[i + 1] as Corner, base[i + 2] as Corner, settings.subdivision);

  // Store pole identity and local longitude before displacement can collapse a radius.
  const poles = new Set<Site>();
  for (const site of sites) {
    const pole = sphere && atPole(site);
    if (pole) poles.add(site);
    const relief =
      site.scale * settings.amplitude * (sample(site.u, site.v, pole) - settings.midpoint);
    site.direction = unit(site.normal);
    const p = addScaled(site.point, site.direction, relief);
    site.point = [Math.fround(p[0]), Math.fround(p[1]), Math.fround(p[2])];
    site.normal = zero;
  }
  for (let i = 0; i < corners.length; i += 3)
    accumulate(
      (corners[i] as Corner).site,
      (corners[i + 1] as Corner).site,
      (corners[i + 2] as Corner).site,
    );
  for (const site of sites) {
    site.normal = normalize(site.normal) ?? site.direction;
    if (sphere) {
      site.point = addScaled(
        first.position,
        rotateVector(first.orientation, site.point),
        Math.abs(first.scale),
      );
      site.normal = rotateVector(first.orientation, site.normal);
    }
  }

  const stride = 3 * 4 ** settings.subdivision;
  for (let i = 0; i < corners.length; i += 3) {
    const parent = sphere ? 0 : 3 * Math.floor(i / stride);
    const ref = sphere && textured ? ballMesh()[Math.floor(i / stride) * 3]?.u : undefined;
    function longitude(site: Site) {
      return site.u + (ref === undefined ? 0 : Math.round(ref - site.u));
    }
    for (let k = 0; k < 3; k++) {
      const { site, color, weight } = corners[i + k] as Corner;
      let uv = weight;
      if (ref !== undefined) {
        const u = poles.has(site)
          ? (longitude((corners[i + ((k + 1) % 3)] as Corner).site) +
              longitude((corners[i + ((k + 2) % 3)] as Corner).site)) /
            2
          : longitude(site);
        uv = [u + weight[0], site.v + weight[1], weight[2], weight[3]];
      }
      emit(parent, site.point, site.normal, color, uv);
    }
  }
}
