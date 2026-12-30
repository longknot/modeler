import { heights, route, side } from '../vehicle-motion/physics.mjs';
import { cactusSource } from '../vehicle-motion/scenery.mjs';
import { terrainSource } from '../vehicle-motion/terrain.mjs';

// Thirty coarse road poses and a closing key. No ground samples here.
function key(i) {
  const point = (offset) => route[(i + offset + route.length) % route.length];
  const [x, z] = point(0);
  const yaw = Math.atan2(point(-1)[0] - point(1)[0], point(-1)[1] - point(1)[1]);
  return `  KEY { x ${x.toFixed(1)} z ${z.toFixed(1)} ry ${Math.round((yaw * 180) / Math.PI)} }`;
}

export function dustline() {
  const source = `${terrainSource.replace('startshape LAND', 'startshape PLACEMENT')}
rule PLACEMENT * CANDIDATES : project(LAND, 0, -1, 0) {
  CACTUS["cactus"] {}
}
rule CANDIDATES * resample(ROAD, 300) { SITE {y 30} }
rule SITE 1 {}
rule SITE 1 { OFFSET {} }
rule SITE 1 { OFFSET {ry 180} }
rule OFFSET 3 { PLANT {x 10 z -1} }
rule OFFSET 2 { PLANT {x 14 z 1} }
rule OFFSET 1 { PLANT {x 22} }
rule PLANT 1 { FRAME {s 1.5} }
rule PLANT 2 { FRAME {s 2.8} }
rule PLANT 1 { FRAME {s 4.4} }
rule KEY { FRAME {} }
rule ROAD {
${Array.from({ length: 31 }, (_, i) => key(i * 10)).join('\n')}
}
${cactusSource.replace('startshape CACTUS', '')}`;
  return {
    source,
    options: { heightMaps: { Course: { width: side, height: side, data: heights } } },
  };
}
