import { bundle } from '../tetra-section/bundle.mjs';
await bundle(import.meta.url, {
  title: 'Cutting a box',
  solid: 'box',
  intro:
    'A straight cut can cross a triangle edge halfway along a flat face. Keep those extra points so each cap fits the surrounding mesh.',
  controls: '<label for="flip"><input type="checkbox" id="flip">Flip diagonals</label>',
});
