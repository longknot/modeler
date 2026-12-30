---
name: geometry-drawables
description: Work on geometry builders and turtle draw commands. Use when implementing VERTEX, LINETO, SLINETO, BLENDTO, MOVETO, ALINETO, AMOVETO, FRAME, NEWLINE, PUSH, POP, RESET, HASH, FACENORMALS, WORLDTRANSFORM, extrusion, or blending.
---

# Geometry drawables

Owns `src/geometry/`, `spec/0050-geometry-drawables.md`.

**v1 contract (ADR-0006).** Emit non-indexed buffers; reject non-finite
coordinates/normals (`GEO-E003`); bone indices use the full `uint16` range (65,536 entries; SPEC-0590)
(`GEO-E004` for invalid command-frame indices). Backend `maxBones` includes
identity slot zero and can be smaller than the geometry representation limit.

SPEC-0125 GEO-R115. Use checked Earcut on simple, strictly convex
single-loop caps with at least five vertices and uniform color and weight.
Keep the first-ear layout for other single loops and failed candidates.
Project to the dominant plane before testing convexity and triangulating.

SPEC-0940 adds local spherical UVs to weight.xy only on textured BALL meshes.
Keep seam duplicates, pole midpoints, untextured weights and analytic
metadata for ordinary spheres. Under SPEC-1390, an active height map
replaces the analytic sphere with its displaced triangles. Share edge
positions and normals while keeping corner UVs separate. Displace VERTEX
patches by winding and first-corner settings. Keep SPEC-1350 metadata-only
behavior without heightMaps and for unsupported drawables.

SPEC-1130. Cache the layout of an eligible shared sweep by rule identity
within one retained build. Apply the current placement's frames, reuse
matching adjoining rings and preserve expanded buffers and triangle order.

SPEC-1180. Named profiles preserve open paths, holes, winding and caps.
Changing aliases of one source along a sweep adds no path boundaries.
Keep validation lazy and apply ordinary profile and bevel rules.

SPEC-1190. Classify each Boolean source with nonzero winding before
clipping. Triangulate generated polygon groups separately so point
contacts between regions do not weaken authored contour validation.
Keep clipping local to each operation. Use the exact arrangement for
uncertain signs and shared junctions. Preserve per-operand membership
when a cached profile occurs twice and round only at operation boundaries.

SPEC-1200. Use direct validation below 32 edges, otherwise adaptive
bands with a bounded sweep fallback. Preserve inclusive tolerance and
adjacent reversal checks. Reuse prepared compound caps per normalized
profile only within one geometry build. Follow SPEC-1230 for grouped
caps. Validate boundary and interior edges and area on the original XY
points. Retry with a shear only on failure, then subdivide exactly
collinear edges and revalidate before accepting any repaired result.

SPEC-1240. Keep solid helpers internal to `src/geometry/solids/`.
Share exact seam points by indexed edge before subdividing either
incident face. Select fragments after classification. Reverse the
retained cutter surfaces and normals for subtraction.

SPEC-1250. Use prepareSolid, combineSolids and solidBuffers internally
for bounded static solids. Keep exact positions and original corner
sources between cuts. Audit the selected manifold including vertex links
even at branching seams. Only allow checked edge contractions at Float32
conversion. Keep ordinary builds independent of the Boolean path.
Use FaceIndex.pairs for triangle checks (GEO-R116). Project exact
numerators before rounding once and retain closed interval ties.
Keep raw box, point and ray queries on the GEO-R109 coordinate tree.
For GEO-R117, prove shared contacts only within one indexed boundary,
including rounded audits. Use strict exact signs and fall back to the
general pair check whenever the contact is inconclusive.
For GEO-R118, project only proven coplanar faces without shared indices.
Reuse the exact planar line predicates. Require strict exterior signs
for all three opposite vertices on one edge before skipping containment
and crossing checks.
For GEO-R119, use the same cyclic projection within a face. Keep line
and turn caches local to that subdivision. Exact XYZ ranks can exclude
a point or a proper crossing. Retain the 3D diagonal order and audits.
For GEO-R120, project along the exact parity ray. Exclude outside
hits before retrying zero turns. Preserve the shared-patch test,
ordered candidates, shell depth and 64-direction retry rules.
For GEO-R121–123, cache shared-contact signs only against the current
query face. Use projected strict exterior tests for coplanar contacts.
For noncoplanar one-vertex sections, preserve cyclic order and only
skip the general check for strict same-side or opposite-ray proofs.
For GEO-R124, reuse each full plane evaluation on both incident edges
of a triangle section. Keep directed edge order and endpoint tie choices.
For GEO-R125–126, use the shared exact XYZ comparator. Pass canonical
events to the split planner only from the retained cut producer. Preserve
ordinary reduction and validation for independently supplied events.
For GEO-R127–128, require open interval overlap in both exact ranks
before checking a proper crossing. Test existing lines newest first.
Keep the XYZ constraint order. For GEO-R134, start each face with
point checks first on optional diagonals, then prefer whichever test
last rejected one. Require both tests to pass before adding a diagonal.
For GEO-R129, use indexedFaces for boundary and operand faces. Keep
rounded XYZ reuse local to one build and compute diagonal projections
from the original exact tuples.
For GEO-R130, reuse only the barycentric factors for each exact local
vertex and original corner triple within a single conversion. Continue
interpolating attributes and transforming normals per occurrence.

For GEO-R131 and GEO-R132, scan closed bounds by index up to the
first strict gap. Skip zero-normal coordinates in plane distances
and keep the exact scale used for section interpolation.
For GEO-R133, memoize the three cyclic orders of each face-local turn
with the same sign and the three reversed orders with the opposite
sign. Cache zero in every order and create projected lines lazily.

For GEO-R135, retain the least original face index in each spatial
subtree. Test it against the exclusive cutoff before spatial overlap
and still filter individual IDs in partially eligible leaves.

## Model

- Draw commands operate on a **frame stack** (position, orientation quaternion,
  scale, colour, weight, extras).
- `PUSH`/`POP` save/restore frames; `RESET` restores the root frame; `FRAME`
  applies a transform; `MOVETO` repositions the pen; `LINETO`/`SLINETO`/
  `BLENDTO` emit segments; `VERTEX` emits a point.
- Output is plain typed arrays / vertex buffers (`positions`, `normals`,
  `colors`, `weights`, `bones`), never GL objects.

SPEC-1250 and SPEC-1260. Reuse prepared solids within a build. Keep
intermediate results exact, transform the final boundary at placement
and audit it before emitting triangles. Preserve source materials.

## Conventions

- SPEC-0570 normalizes command-frame orientations once on ingestion, rejecting
  nonfinite/norm<=1e-12 with GEO-E003. Internal geometry reuses unit orientation;
  scale is separate and vector-normal normalization remains necessary.
- Quaternion transforms only; no Euler accumulation. Document the quaternion
  convention (handedness, multiplication order) in the spec.
- `BLENDTO` uses the specified easing; keep the easing function pure and tested.
- Normal generation must be deterministic; winding order documented.
- Guard against NaN/huge coordinates from user expressions.

## Tests

- Frame-stack unit tests (push/pop/reset nesting).
- Segment counts and endpoints for simple rules.
- Golden vertex-buffer snapshots for fixtures.
- Titles tagged `[GEO-RNNN]`.

## Checklist

- [ ] Command semantics + quaternion convention in spec.
- [ ] Deterministic normals and winding documented.
- [ ] Frame-stack and buffer snapshot tests added.
