import { bundle } from './bundle.mjs';
await bundle(import.meta.url, {
  title: 'A solid in two',
  solid: 'tetrahedron',
  intro:
    'Move a plane through a tetrahedron. Follow the open edges to form a loop, then seal both halves with the same triangles facing opposite ways.',
});
