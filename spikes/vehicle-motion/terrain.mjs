import { compileGeometry } from '../../dist/modeler.es.js';
import { heights, ox, oz, roads, side, step } from './physics.mjs';

// Each refined patch spans four intervals of the physics grid. Start a
// separate ROW frame so its X and U increments cannot leak into the next row.
const level = 2;
const size = step * 2 ** level;
const extent = (side - 1) * step;
const count = extent / size;
const repeat = `${count - 1}/${count}*`;
const dx = `x ${size} u ${1 / count}`;
const dz = `z ${size} v ${-1 / count}`;
export const terrainSource = `startshape LAND
maxiter 100000
rule LAND {
  MATERIAL { displacement "Course" midpoint 0 amplitude 1 subdivision ${level} }
  TILES { x ${ox} z ${oz} v 1 }
}
rule TILES { ${repeat}[z ${extent} v -1] ROW {} }
rule ROW { ${repeat}[x ${extent} u 1] PATCH {} }
rule PATCH {
  VERTEX {} VERTEX {${dz}} VERTEX {${dx}}
  VERTEX {${dx} ${dz}} VERTEX {${dx}} VERTEX {${dz}}
}`;

function compileTerrain() {
  const result = compileGeometry(terrainSource, {
    heightMaps: { Course: { width: side, height: side, data: heights } },
  });
  if (!result.ok) throw Error(result.diagnostics[0].message);
  return result.geometry.positions;
}

export function emitTerrain(tile, p = compileTerrain()) {
  // Restore the original tile and draw order. Each triangle has one vertex
  // off the cell diagonal. Rotate the emitted corners to start there.
  const order = new Uint32Array(p.length / 4);
  for (let i = 0; i < p.length; i += 12) {
    const x = Math.min(p[i], p[i + 4], p[i + 8]);
    const z = Math.min(p[i + 2], p[i + 6], p[i + 10]);
    const cell = ((z - oz) / step) * (side - 1) + (x - ox) / step;
    for (let j = 0; j < 12; j += 4) {
      const offset = p[i + j] - x + (p[i + j + 2] - z);
      if (offset === step) continue;
      const start = cell * 6 + (offset === 0 ? 0 : 3);
      for (let k = 0; k < 3; k++) order[start + k] = i + ((j + k * 4) % 12);
      break;
    }
  }
  for (let i = 0; i < order.length; i += 6) {
    const data = tile(p[order[i]], p[order[i] + 2]);
    for (let j = 0; j < 6; j++) {
      const v = order[i + j];
      const x = p[v];
      const h = p[v + 1];
      const z = p[v + 2];
      const k = (x - ox) / step + (side * (z - oz)) / step;
      const light =
        1 +
        0.046 * ((heights[k - 1] ?? h) - (heights[k + 1] ?? h)) +
        0.053 * ((heights[k + side] ?? h) - (heights[k - side] ?? h));
      data.push(x, h, z, light, 0, 0, roads[k], 0);
    }
  }
}
