import { start } from '../app.mjs';
import { landscape, scenerySource } from './landscape.mjs';

function setup() {
  const world = landscape(scenerySource(document.querySelector('#scenery-mdg').textContent));
  return { world, gates: world.gates, car: document.querySelector('#vehicle-mdg').textContent };
}

// Let the loading message paint before compiling the static scene.
requestAnimationFrame(() => requestAnimationFrame(() => start(setup)));
