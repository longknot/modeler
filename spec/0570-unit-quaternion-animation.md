---
id: SPEC-0570
title: Unit Quaternion Animation
status: Verified
owners: [core]
created: 2026-12-04
updated: 2026-12-04
---

# SPEC-0570 — Unit Quaternion Animation

## Summary

Make orientation a unit Hamilton quaternion throughout frame evaluation and use
shortest-path SLERP for animation. Explicit scalar scale remains independent.

## Motivation

Owner approves changing WIP semantics without a compatibility mode. Raw LERP
plus unit-only vector rotation previously disagreed with normalized mesh/pose
boundaries. Consistent rotations enable coherent hierarchical geometry.

## Goals and Non-goals

Shared normalization/interpolation and composition, normalized geometry inputs,
simpler retained bounds and correct SLERP camera safety. No new DSL/API fields,
legacy edits, larger palette or expansion of SPEC0560's translation-only group
admission. General rotating polygon retention is a subsequent proof/task.

## Terminology

Unit orientation: Hamilton (x,y,z,w), norm one within floating point precision.
Invalid orientation: any nonfinite component or Euclidean norm <=1e-12.
Normalization on use: copy/normalize valid input without changing caller data.

## Requirements

- **ANIM-R035** (MUST) Track orientation samples MUST use normalized-endpoint,
  shortest-path SLERP: negate second endpoint when dot<0, clamp dot to [0,1],
  and use normalized linear interpolation when dot>0.9995. Dot exactly zero
  keeps the supplied endpoint sign for a deterministic 180-degree tie. Empty
  tracks remain null; single/clamped/exact-key samples MUST also be unit length.
  Position/scale/color/weight remain linear, rates/clamping unchanged, and input
  frames MUST remain unmodified. Antipodal equivalent keys MUST not collapse.
- **ANIM-R036** (MUST) Frame composition and local translation MUST consistently
  use unit orientation, normalizing valid input and composition results with a
  shared overflow-safe helper. Quaternion magnitude MUST NOT encode scale;
  explicit scale remains independent. Invalid frame/track orientations MUST
  produce ANIM-E004 inside evaluator result boundaries; camera boundaries retain
  CAM-E002. CPU/reference and retained frame replay MUST share these semantics
  and preserve deterministic seek/playback/export and dynamic profile animation.
- **GEO-R061** (MUST) buildGeometry MUST normalize each accepted command-frame
  orientation on ingestion, including arbitrary finite nonunit magnitudes, and
  reject norm <= 1e-12 or nonfinite values with GEO-E003; malformed tuple shapes
  retain GEO-E001. Internal geometry operations MUST reuse the normalized frame
  without interpreting quaternion magnitude as scale or mutating input. Vertex,
  profile/cap, BALL and isosurface rotation conventions MUST agree.
- **ANIM-R037** (MUST) Retained eligibility MUST replace raw-quaternion
  amplification/norm-collapse analysis with valid-unit-orientation bounds and
  retain all-time camera eye/target/up safety, scale/pruning/attribute/numeric/
  palette safeguards. Camera-up proofs MUST bound angular motion over full
  interpolation intervals; endpoint equality alone is insufficient. Antipodal
  rotation keys are valid. Existing translation-group eligibility MAY remain
  conservative about raw key-component differences. Both raster backends and
  current-pose exports MUST preserve the reference output under SPEC0160 rules.

## Grammar and Interface

No public signatures, syntax, serialized layout or IR version change. IR
validation/serialization remain structural and do not rewrite valid nonunit
input data; normalization occurs on consumption. Public evaluate emits unit
frame orientations. New ANIM-E004 denotes invalid frame/track quaternion.
All orientation-consuming camera/geometry boundaries use the same 1e-12 norm
threshold, including host orbit rotations previously allowing subnormal norms.

## Semantics

Normalize by first scaling by the largest absolute component to avoid overflow
for huge finite tuples, comparing the original norm against 1e-12 safely.
Already-unit inputs within 2*Number.EPSILON of norm 1 MAY be copied unchanged
to avoid redundant renormalization drift. Quaternion multiplication itself may remain a generic Hamilton primitive;
orientation composition normalizes its result. rotateVector operates on unit
orientations; boundaries and frame operations establish that precondition.
Valid orientation magnitude never changes position/scale/normal interpretation.

SLERP returns a unit result. Endpoint signs may differ at exact key boundaries
while representing identical rotations; samples are deterministic functions of
keys and time, without sign history. A full revolution needs intermediate keys;
identical endpoint rotations describe stationary orientation. Near-coincident
NLERP is the explicitly specified numerical approximation to SLERP.

Retained bounds certify quaternion validity on keys and normalized constant
frames; rotations preserve vector length. Remove obsolete raw-quaternion norm
amplification. Keep the spatial closest-to-origin line-segment bound for camera
and target separation. Within each key interval, a conservative physical angular
speed bound is `4*|unitA-unitBAligned|/|unitA+unitBAligned|*rate` (align signs
first), with conservative relative/additive floating-point headroom. This is
4*tan(theta/2)*rate on S3 and bounds both SLERP and the near-coincident NLERP
branch without acos rounding tiny rotations to zero. Use it with midpoint subdivision and
position derivative bounds to certify up/view cross products, preserving
fallback for uncertain intervals. Geometry precision/topology guards remain.

Geometry command ingestion performs normalization once, removing repeated
per-vertex/profile-point normalization. Pose/camera standalone boundaries still
validate their inputs. Geometry normal-vector normalization remains distinct
and is not removed. Generic linear interpolation helpers may be reused.

## IR Mapping

Frame.orientation and CameraPose.orientation retain their existing tuple types.
Frame.scale remains a scalar. New behavior changes resolved values, not schema.

## Errors and Edge Cases

No silent identity substitution for invalid quaternions. Huge finite components
normalize without overflow; zero/nearzero/nonfinite fail at their owning
boundary. ANIM-E004 is captured by evaluate; math helpers return null for invalid
orientation. Existing camera and geometry errors remain values/typed errors.
Public source parsing behavior is unchanged. No antipodal norm-collapse fallback.

## Acceptance Criteria

Given 0-to-90 rotation keys, a local X placement halfway is (sqrt(.5),sqrt(.5),0)
with unit radius and unchanged scale. Given quarter fractions, SLERP follows
constant angular speed. Given q/-q keys, samples remain the same rotation.
Given nested attachments, translated vertices, profile offsets and normals
share one orientation convention. Given explicit scale animation or breathing
profiles, shape changes remain intentional/deterministic. Given look-at camera
crossing the target or becoming up-parallel between keys, unsafe retention
still falls back and preserves current diagnostics. Both raster browsers pass.

## Test Plan

| Requirement | Test |
| --- | --- |
| ANIM-R035 | test/conformance/animation/unit-quaternions.test.ts — angles, keys, signs, ties, approximation and immutability |
| ANIM-R036 | same file — nested frames/replay/scale/invalid math; existing retained/modes/groups/API and browser regression |
| GEO-R061 | same file — ingestion normalization, invalid frames, geometry agreement and input immutability |
| ANIM-R037 | same file and retained.test.ts — unit bounds, camera interior singularity, antipodal retention and deterministic exports; raster browser regression |

## Parity Notes

Intentionally replaces legacy and earlier V2 component LERP. No compatibility
mode; owner explicitly permits corrected WIP semantics. Quaternion magnitude is
no longer an implicit/accidental transform component. Legacy remains read-only.

## Open Questions

None for this increment. Rotation-group retention and smooth angular velocity
across multiple key intervals remain independent future work.

## Changelog

- 2026-12-04 — Drafted before code; owner approved unit orientations, independent
  scale, shortest-path SLERP and simplification. Independent review requested.

- 2026-12-04 — Approved under ADR-0009 after self-review and independent review
  of boundaries. Resolved sole blocker by specifying stable aligned chord/sum
  angular-speed bound with floating headroom; tiny camera regression required.
  Owner explicitly authorizes corrected semantics without compatibility mode.

- 2026-12-04 — Independent numerical review found a redundant second norm
  comparison could reject a valid tuple just above 1e-12 through rounding.
  Added a red regression and simplified to one shared cutoff test; removed
  the unused per-call epsilon override so all orientation boundaries agree.

- 2026-12-04 — Implemented: shared robust normalization/shortest SLERP and angular
  bound, normalized frame composition/translation, one-time geometry ingestion,
  camera normalization deduplication and simpler unit-orientation retention
  bounds.11new math/boundary tests plus new antipodal retained/export test.
  Focused177pass/1prior optional skip before the cutoff regression. Initial
  fullcheck1063pass/19prior optional skips; final cutoff fix requires rerun.
  Existing raw-LERP, subnormal-orbit and360degree-collapse assertions amended
  under this approved contract with stronger unit/invalid/antipodal replacements.

- 2026-12-04 — Verified after independent specification and conformance approval.
  Final /tmp/units-final-check.log exits0:1064tests pass/19prior optional skips,
  244passing files/7skipped; typecheck/lint/spec/trace/ESM/UMD/declarations pass.
  64specs443IDs437covered; six prior Draft gaps unchanged. Independent11tests
  pass (/tmp/units-independent-focused.log);100k normalization probes have max
  norm error3.34e-16 and no above-cutoff rejections after the red/green fix.
  /tmp/units-final-web-build.log passes. Actual Chromium SwiftShader browser
  /tmp/units-final-browser.log exits0:3tests pass/0skip, REQUIRE_WEBGPU=1,
  BOTH WebGL2 and WebGPU: nested solar motion, dynamic breathing-ring1728triangle
  full-cycle determinism, retained group zero extra vertex uploads, current-pose
  PNG/STL, exact seek restoration and backend-independent exports. No native GPU
  claim, no compatibility mode, no legacy edits or expanded polygon retention.


SPEC0580 extends SPEC0560 eligibility to unit-quaternion rotation with constant
track scales/attributes. Its root-local orientation is identity, fixed root scale
is baked once, and group bones carry absolute rotation/translation with scale1.
SPEC0560's rotation fallback is superseded; scale/attribute/dynamic/topology/
numeric/palette exclusions remain. No public layout or renderer ABI changes.

- 2026-12-04 — SPEC0580 rotational-retention extension specified before code;
  explicit local/world factorization and strengthened generated-geometry margins.
