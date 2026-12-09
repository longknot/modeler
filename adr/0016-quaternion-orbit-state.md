# 0016 — Accumulated quaternion state for interactive orbit

- **Status:** Accepted
- **Date:** 2026-11-18
- **Deciders:** core, owner
- **Related specs:** SPEC-0180, SPEC-0170, SPEC-0110, SPEC-0100

## Context

Rebuilding a scene offset from yaw/pitch totals makes later drags relative to
the original camera axes and imposes a pole clamp. The owner requests current
view axes and unlimited rotations, as in the legacy quaternion viewer.

## Decision

Store an optional normalized local rotation quaternion in CameraView. Each
input post-multiplies local horizontal then vertical rotations, independent
of scene-time sampling. Both host and scene cameras share pose composition.
Use orientation-derived up and remove interactive pitch clamps. Keep yaw/pitch
as wrapped legacy counters and provide fallback for old state literals; do not
use those counters to reconstruct an accumulated quaternion.

Keep exact default/reset shape and frames by omitting the optional tuple until
interaction. Copy quaternion arrays in snapshots. Preserve zoom, current-time
reset, target pivots, camera animation, invertY and view-only geometry scope.
Reduce full turns before converting finite large deltas to trigonometric input.

## Alternatives considered

- Unclamped Euler totals: removes a stop but not original-axis rotation or
  fixed-world-up pole flips.
- Hidden quaternion plus unchanged public state: makes getCamera snapshots
  unable to represent/reproduce the effective manual rotation.
- Replace the public camera type: unnecessary breakage for old state literals.

## Consequences

CameraView gains one optional field and input order becomes observable. Existing
pitch-clamp expectations intentionally change; camera-track interpolation,
renderer ABI, geometry and clock behavior do not change.

## Approval

Accepted 2026-11-18 after independent specification review and ADR-0009
self-review with owner authorization. Companion camera/API contracts explicitly
permit canonical quaternion snapshots, input counters and unlimited rotation.

## Verification

Implemented through shared camera math and verified 2026-11-18 after independent
conformance review. Full library check passes 736 tests / 192 files, including
all real-browser suites; the wrapper passes all 15 cases with WebGPU required.
CAM-R034–R037 are traced to tagged tests. Both backends exercise mixed drags
and repeated turns for authored and host-only cameras.
