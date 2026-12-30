---
id: SPEC-1410
title: Static surface queries
status: Verified
owners: [core]
created: 2026-12-30
updated: 2026-12-30
---

# SPEC-1410 — Static surface queries

## Summary

Prepare a CPU index over a posed triangle snapshot for picking, ground
probes and unsigned proximity queries in model world space.

## Motivation

SPEC-1300 supplies a camera ray. Games also need the first surface along
a chosen direction and the closest point in any direction.

## Goals and Non-goals

Support fixed snapshots from SPEC-0920 with no renderer dependency. Leave
live refits, sphere casts, collision response, filtering, analytic primitives,
shading, labels and shader-only geometry outside this contract.

## Terminology

A face is a group of three consecutive posed vertices. Its index starts
at zero in the supplied buffers, including any skipped degenerate faces.

## Requirements

- **API-R071** (MUST) createSurfaceIndex MUST isolate a static world-space snapshot from subsequent source and view changes.
- **API-R072** (MUST) raycast MUST return the nearest two-sided forward surface hit in the requested distance interval, or null.
- **API-R073** (MUST) closestPoint MUST return the nearest point on the triangle surfaces within the requested distance, or null.
- **API-R074** (MUST) Both queries MUST return detached hit data with the winding, coordinates and deterministic selection defined below.
- **API-R075** (MUST) Invalid geometry and queries MUST throw ModelerError with code API-E004 as defined below.

## Grammar and Interface

Export the factory and types at package root. Use the existing ScreenRay
shape for both camera and host rays.

```ts
interface ClosestPointOptions { readonly maxDistance?: number }
interface RaycastOptions extends ClosestPointOptions { readonly minDistance?: number }
interface SurfaceHit {
  readonly position: Vec3
  readonly geometricNormal: Vec3
  readonly triangleIndex: number
  readonly barycentric: Vec3
  readonly distance: number
}
interface RaycastHit extends SurfaceHit { readonly frontFacing: boolean }
interface SurfaceIndex {
  raycast(ray: ScreenRay, options?: RaycastOptions): RaycastHit | null
  closestPoint(point: Vec3, options?: ClosestPointOptions): SurfaceHit | null
}
function createSurfaceIndex(geometry: GeometryBuffers): SurfaceIndex
```

## Semantics

Copy positions at construction. Only positions and bone bindings participate.
Use the tessellation in the snapshot, including displaced surfaces and BALL
fallbacks. No connection to the view remains. Recreate for a different pose.
Reuse the triangle BVH layout from SPEC-0190 without changing renderer behavior.

Normalize each ray direction, so all bounds and returned distances are in
world units. Use inclusive bounds, minimum zero and maximum positive infinity
by default. Accept intersections at the origin and on edges and vertices.
Ignore parallel rays including coplanar rays. frontFacing means that the
winding normal dots negatively with the ray direction.

For closestPoint minimize unsigned Euclidean distance to the closed triangles,
including their interiors, edges and corners. A point inside a closed mesh
still queries the boundary. Accept distance equal to maxDistance including zero.

Skip zero-area faces for both operations. Break equal computed distances by
lower original face index independently of BVH order. Return fresh world
positions, unit cross(B-A,C-A) without facing correction, and weights for
A, B and C respectively summing to one. Use binary64 calculations on Float32
positions. Near degeneracies and ties are subject to floating-point rounding.
No absolute minimum triangle size or ray angle is imposed.

## IR Mapping

API-R071–075 consume only GeometryBuffers and host query values. No MDG,
command stream, view, GPU or animation changes.

## Errors and Edge Cases

Validate before querying even an empty index. Empty geometry is valid and
always misses. Require finite Float32Array XYZW positions, W = 1, complete
triangles, fewer than 2^29 faces (BVH encoding), and one zero Uint16Array
bone binding per vertex. Ignore other streams. Require array triples of
finite numbers for all vectors. Origin and point components must stay finite
when rounded to Float32. Accept any finite nonzero direction magnitude via
rescaling. Require a ray object with origin and direction. Options when
supplied must be non-null non-array objects. Ignore unrelated properties.
Undefined bounds use defaults. Require a finite nonnegative minimum and a
numeric maximum at least the minimum, allowing positive infinity. Invalid
inputs throw API-E004. A valid miss returns null.

## Acceptance Criteria

- Given a posed surface, when its buffers or source view change, then existing queries still return the original pose.
- Given a non-unit ray through two decks, when the first is below the minimum distance, then the second can be selected.
- Given a point outside the projected triangle, when queried, then the nearest edge or vertex can win.
- Given tied faces in separate BVH leaves, when either query runs, then the lower original index wins with its own winding.
- Given invalid bindings, coordinates or limits, when building or querying, then API-E004 is raised.

## Test Plan

Library-owned test/conformance/api/surface-queries.test.ts

| Requirement | Test |
| --- | --- |
| API-R071 | [API-R071] isolates camera and headless snapshots |
| API-R072 | [API-R072] casts bounded two-sided rays in world units |
| API-R073 | [API-R073] finds nearest face, edge and corner |
| API-R074 | [API-R074] preserves winding and original IDs across BVH leaves |
| API-R075 | [API-R075] rejects invalid buffers and queries even on empty surfaces |

## Parity Notes

Additive host facility. Existing camera and MDG semantics are unchanged.

## Open Questions

None for fixed poses.

## Changelog

- 2026-12-30 — Proposed opt-in surface queries on posed geometry.
- 2026-12-30 — Approved after independent and self-review under ADR-0009.
  Static snapshot ownership makes lifetime and hit identity testable
  without changing renderer, retained pose or resource semantics.
- 2026-12-30 — Implemented all five requirements using the existing BVH
  builder. Independent review passed after regression tests for exact
  edge hits, tilted planes and inclusive distance bounds.
- 2026-12-30 — Verified by npm run check and Chromium camera picking
  with dist/modeler.js. Built ESM matched direct triangle scans for
  6,000 queries and the displaced Dustline grid at all 44,944 centers.
