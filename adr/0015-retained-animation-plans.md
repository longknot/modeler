# 0015 — Retained animation plans with conservative CPU fallback

- **Status:** Accepted
- **Date:** 2026-11-18
- **Deciders:** core (agent under ADR-0009, following owner agreement and
  independent specification review)
- **Related specs:** `spec/0160-retained-animation-and-bones.md`,
  `spec/0070-animation.md`, `spec/0100-public-api.md`,
  `spec/0130-rendering-backend-contract.md`

## Context

Per-tick procedural evaluation and full-buffer equality work dominate playback
for a large mesh whose camera/light inputs alone change. Hierarchical orbital
and axial animation also needs only cached geometry and transforms. V2 must
retain geometry-changing profile animation, deterministic explicit time and
the existing renderer ownership/validation guarantees.

## Decision

Compile a private, view-owned dependency plan with uniform, bone or dynamic
execution. Uniform/bone playback samples cached contextual tracks and frame
operations; it does not expand grammar, inspect mesh arrays or upload geometry.
The reference CPU evaluator remains the semantic oracle and the conservative
fallback for geometry-dependent changes or uncertain affine factorization.

Retain the existing `:`/`*` syntax and shared single-bone-per-vertex ABI.
Logical scope nodes belong to invocation instances and form a hierarchy.
Render bindings are affine mesh groups with palette slots; a logical node may
need zero, one or several render bindings. Reserve identity bone zero and fall
back to CPU for more than 31 nonidentity render bindings;
do not enlarge the backend palette or silently lose objects. Keep existing
quaternion interpolation (now unit shortest-path SLERP under SPEC0570); cache reference composition operations rather than
assuming arbitrary interpolated frames factor as rigid matrix products.

Whole-scene fallback is sufficient initially. The view bakes pose matrices into
temporary CPU positions for STL; raw low-level STL encoding stays unchanged.
Successful CPU compilation commits the new scene, plan, mesh and time-zero
state before optional GPU submission. A backend error propagates but leaves
that new CPU model available for export and later renderer recovery. This
matches compilation while the backend is unavailable. Invalid compile
arguments preserve previous state; CPU-stage diagnostics clear it.
Camera/light caching precedes hierarchical bones, then export integration and
dual-backend solar-system conformance.

## Alternatives considered

- Per-frame stream hashing and mesh comparison: retains mesh-sized CPU costs.
- Compile all `:` clauses to matrices unconditionally: changes profiles,
  selectors, pruning and potentially non-unit quaternion frame semantics.
- Remove geometry animation: loses the existing animated-profile capability.
- Increase palette/batch draws immediately: widens the renderer contract before
  the existing 32-matrix path is connected to DSL animation.

## Consequences

Retained playback cost follows track/binding count rather than vertex count.
Dependency analysis and contextual track ownership add compiler complexity;
conservative fallback may remain slow for mixed scenes until partitioning is
specified. Structural tests enforce zero mesh work rather than promising FPS
on arbitrary hardware. The implementation follows SPEC-0160 and is shared by both raster backends.

## Review and approval

Accepted 2026-11-18 with SPEC-0160 after independent spec-reviewer PASS and
ADR-0009 self-review. Logical scope nodes and render palette bindings are
distinct; the budget counts actual nonidentity matrices. Companion API and
baseline animation prose must be amended before implementation. This records
the agreed architecture without claiming it is implemented.

2026-11-18 implementation review clarified the CPU-first commit point after
independent specification review. Baseline API-R014's previous-state sentence
contradicted its own Compilation semantics and existing first-compile renderer
failure test. Preserving a valid new CPU result during GPU failure is the
intentional contract; adding rollback would introduce an unrelated behavior
change and discard useful exports. The existing test remains unchanged and
new recompile/error/recovery coverage is required.

## Implementation evidence

SPEC-0160 was Implemented and Verified on 2026-11-18 after independent
conformance review PASS. Full check: 712 tests / 190 files, including real
WebGL2, WebGPU and solar hierarchy browser conformance. All 18 new requirement
IDs have tagged tests; 14 wrapper browser cases pass with WebGPU required.
Shared frame/track/camera code avoids backend-specific animation logic.
