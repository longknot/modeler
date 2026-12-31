import { compileModel } from '../../../dist/modeler.es.js';
import { gatePoses } from '../course.mjs';
import { gateFrames, heights, route, side } from '../physics.mjs';
import { terrainSource } from '../terrain.mjs';
import { createTiles } from '../tiles.mjs';

// The same sampled road feeds the CPU height field, scenery and minimap.
// Serialize axes in MDG's yaw convention. Site selection lives in MDG.
export function scenerySource(grammar) {
  const key = (x, z, a) => `  ROAD_KEY { x ${x} z ${z} ry ${(-a * 180) / Math.PI} }`;
  const road = route.map(([x, z], i) => {
    const [u, v] = route[(i + 1) % route.length];
    return key(x, z, Math.atan2(u - x, z - v));
  });
  const gates = gateFrames.map(([x, , z, a]) => key(x, z, a));
  return `${terrainSource.replace('startshape LAND', 'startshape CIRCUIT')}
evalmode dfs
rule ROAD_KEY { FRAME {y 30} }
rule ROAD {
${road.join('\n')}
${road[0]}
}
rule POST_SAMPLES {
${road.filter((_, i) => i % 4 === 0).join('\n')}
}
rule CHECKPOINTS {
${gates.slice(0, -1).join('\n')}
}
rule FINISH {
${gates.at(-1)}
}
${grammar}`;
}

function checked(result) {
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result;
}

function courseGates(anchors) {
  const roles = new Set(['checkpoint', 'left', 'right', 'waypoint', 'recovery']);
  return gatePoses(anchors.filter((a) => roles.has(a.name)));
}

function sampleCourse(source) {
  const { model } = checked(
    compileModel(source, {
      heightMaps: { Course: { width: side, height: side, data: heights } },
    }),
  );
  try {
    const scene = checked(model.sample());
    const gates = courseGates(scene.anchors);
    // Reuse the projection mesh even if an edited course places no props.
    const land = checked(model.surface('LAND')).value.getGeometry().positions;
    return { scene, gates, land };
  } finally {
    model.dispose();
  }
}

export function landscape(source, inspect = false) {
  const { scene, land, gates } = sampleCourse(source);
  return packLandscape(scene, land, inspect, gates);
}

// U=1 requests faceted rock lighting. V=1 marks a solid face, V=2 a
// terrain-following shadow. The mesh remains the sole collision source.
export function packLandscape(result, land, inspect = false, gates = courseGates(result.anchors)) {
  const {
    anchors,
    geometry: { positions: p, colors, weights },
  } = result;
  const { tri, finish } = createTiles(land);
  const point = (i) => [p[i], p[i + 1], p[i + 2]];
  const solids = [];
  const shadows = [];
  for (let i = 0; i < p.length; i += 12) {
    const a = point(i);
    const b = point(i + 4);
    const c = point(i + 8);
    const solid = weights[i + 1] === 1;
    let shade = 1;
    if (weights[i] === 1) {
      const u = b[0] - a[0];
      const v = b[1] - a[1];
      const w = b[2] - a[2];
      const x = c[0] - a[0];
      const y = c[1] - a[1];
      const z = c[2] - a[2];
      const nx = v * z - w * y;
      const ny = w * x - u * z;
      const nz = u * y - v * x;
      shade = 0.76 + (0.35 * (0.68 * nx + 0.72 * ny - 0.64 * nz)) / (Math.hypot(nx, ny, nz) || 1);
    }
    tri(a, b, c, [colors[i] * shade, colors[i + 1] * shade, colors[i + 2] * shade], solid);
    if (inspect && solid) solids.push([a, b, c]);
    if (inspect && weights[i + 1] === 2) shadows.push(a, b, c);
  }
  return { ...finish(), gates, ...(inspect && { anchors, solids, shadows, land }) };
}
