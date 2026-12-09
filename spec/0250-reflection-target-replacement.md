---
id: SPEC-0250
title: Targeted Reflection Replacement and Suppression
status: Verified
owners: [core]
created: 2026-11-29
updated: 2026-12-01
---

# SPEC-0250 — Targeted Reflection Replacement and Suppression

## Summary

Port the spike's bounded planar/spherical reflection connections and optional
ordinary-path suppression into the existing production tracer, independently of
the indirect diffuse estimator. Ordinary sampling remains the default.

## Motivation

Discover finite LIGHT reflections explicitly instead of waiting for rare diffuse
rays to find them, while allowing the spike's deliberately biased suppression.

## Goals and Non-goals

Planar triangle groups and native BALL mirror targets; bounded extra candidates;
multiple spherical lights; ordinary single/chained mirror suppression after a
sampled diffuse event; webapp controls and focused verification.
No glossy/refractive connection solver, arbitrary curved-mesh solver, emissive mesh light
sampling, photon maps, normal-bin additive proposals or unbiased MIS claim.

## Terminology

A connection is receiver -> one reflective surface -> spherical LIGHT.
A target is a registered plane-group or analytic sphere; candidates are attempts,
including failed validation, not a requested number of successful paths.

## Requirements

- **RND-R065** (MUST) Optional reflectionSampling MUST select ordinary (default)
  or targeted-replacement. The latter MUST accept candidates0/1/2/4/8 (default1),
  suppressUntargeted and suppressChains booleans (defaulttrue). Invalid options
  MUST reject RND-E008 before platform acquisition. Budget0 MUST disable targeting
  and all suppression and retain ordinary image output.
- **RND-R066** (MUST) A deterministic, bounded registry of posed planar triangle
  groups/native BALLs MUST rebuild for geometry/material/bone changes and reuse
  for camera/light/sample/capture changes. Finite geometry MUST validate proposed
  connections; cache installation/capture/cleanup MUST retain existing guarantees.
- **RND-R067** (MUST) Targeted mode MUST estimate one-mirror connections to finite
  LIGHTs with the equations below and a global per-receiver candidate budget.
  It MUST compensate uniform target/light selection and count failed attempts
  as zero. Primary/mirror-prefix views MUST keep existing visibility/shading.
- **RND-R068** (MUST) After a sampled diffuse continuation, ordinary finite-LIGHT
  emission through one registered supported target MUST be suppressed when
  replacement is enabled. suppressUntargeted MUST additionally suppress all
  one-mirror finite-LIGHT emission; suppressChains MUST suppress two-or-more
  mirrors since the most recent diffuse event. These switches MUST NOT remove
  camera/pure-mirror-prefix lighting or material-geometry emission. The webapp
  MUST expose the mode, candidate budget and suppression switches. SPEC0370
  RND-R103 exempts specular segments involving glass from all suppression, while
  retaining ordinary opaque-mirror replacement in mixed scenes.

## Grammar and Interface

No DSL change. Add exported PathTracerReflectionSamplingOptions:
{mode:'ordinary'|'targeted-replacement'; candidates?:0|1|2|4|8;
 suppressUntargeted?:boolean; suppressChains?:boolean}.
WebGPUPathTracerOptions.reflectionSampling is optional. Supplied object requires
mode; target-specific fields on ordinary mode reject. Copy resolved options.
getIndirectLightingStats adds reflectionTargets, reflectionCacheBytes,
reflectionPreparationMs and reflectionBuilds (zero when disabled). Existing
indirectLighting options remain independent. Webapp adds interactions3/4/6/8
(default3) to permit camera-mirror prefixes and chained-path comparisons.

## Semantics

Registry eligibility: explicit surface-v1 with reflectivity>0 or metallicity>0,
transmission0. Legacy Lambertian surfaces are not mirrors. Material emission does
not disqualify a reflecting surface, but only finite LIGHT emission is estimated.
All reflections remain ideal, as in SPEC0220. Native BALL needs the existing
identity bone0 restriction. Triangles use posed positions and geometric normals.
Skip degenerate triangles/balls radius<=EPS. Canonicalize plane normals by making
the largest-magnitude component positive (ties x, then y, then z); quantize normal components at1e-4 and
plane offset at1e-5*max(1,actual posed world absolute coordinate). Refit records
the maximum of its unpadded posed coordinates for this purpose, including BALL
extents; conservative cancellation padding MUST NOT inflate grouping tolerance. Within a hash bucket merge
only normals with dot>=1-1e-6 and vertices within that distance tolerance of the
representative plane. Quantization can split otherwise coplanar groups; membership
lookup is exact, never a first/last triangle range. Opposite windings may merge.

Rank groups by sum(member area*max(member normal-incidence RGB reflection));
rank balls by their area*max(normal-incidence RGB reflection), descending, then
lowest primitive index. Retain at most64 targets. Selection among retained targets
is uniform at runtime; additional mirrors are unregistered, not silently treated
as covered. Two-sided triangles store geometric area once for registry ranking.
Store lookup in one float/primitive plus <=64 three-vec4 target records/header;
cache64MiB cap and exact-f32 index bounds reject RND-E008 atomically. CPU source
preparation evaluates no lights. New storage binding10 uses a minimal dummy when
disabled, alongside existing normal-cache binding9; eight storage bindings fit
WebGPU's guaranteed minimum. Combined caches/captures have additive memory cost.

At each hit with nonzero diffuse weight D, attempt connections before an optional
normal-map terminal estimate. Thus the combination adds exact-hit reflected-light
connections to the cached direct-lit source approximation without baking mirrors
into bins. Select target and light uniformly for each of K attempts, with RNG
index80+4*k (target),81+4*k (light),82/83+4*k (light sample). No retries.
Lights radius<=EPS are unsupported: they contribute zero and consume their
selected candidate slot. Multiply accepted
terms by targetCount*lightCount and average over all K attempts, including failures.
Do not attempt if hitIndex+2>=maxSurfaceInteractions; emitter endpoints consume
an iteration under the existing bounded transport model.

For a plane, orient n towards receiver origin x (geometric offset of actual hit),
require receiver outside EPS and whole emitter on the same side. Reflect x in
that plane to x'. Use existing uniform visible-cone spherical light sampling from
x', reflect its sampled direction about n, and trace that ray from x. Nearest
geometry must belong to the selected target. Reflect using actual surface shading
normal/geometric fallback (same as ordinary scatter), require a visible hit on the
selected finite LIGHT before geometry/other emitters. Contribution is incoming
throughput * D/pi * max(dot(receiver.normal,direction),0) * F_actual * W_virtual.
F_actual is actual mirror Fresnel reflection weight, not branch-compensated F/q.

For BALL targets use the spike's exterior convex-sphere stationary path solver
(24 bisections plus3 vector refinements) and area-to-receiver solid-angle Jacobian.
Sample a uniform emitter-surface point z with outward normal. Reject overlapping
mirror/light spheres and receivers on/inside mirror, non-outward emission,
nonconverged reflection (2e-4), invisible first hit, occlusion or invalid Jacobian.
Accepted contribution is throughput * D/pi * receiverCosine * F_actual *4*I*J.
The4*I factor is Le divided by uniform emitter-area density. J must be positive,
finite and <=1e12; numerical failures yield zero. Validate actual reflection
against the sampled emitter point within5e-4. No multi-mirror connection solver.

Ordinary replacement suppresses only a registered target/light pair supported
by the planar/sphere geometric preconditions, regardless of whether any candidate
succeeded. It does not suppress every path just because a primitive was registered.
Broad suppression flags deliberately remove unsupported/unregistered or chained
paths even without a replacement, accepting missing energy to reduce outliers.
Track mirror depth since the last diffuse continuation; reset on each diffuse
event, including behind camera-visible mirror prefixes. Targeting is included in
Indirect only even at the first receiver; it represents a sampled diffuse-to-mirror
path. Unrelated direct illumination, environments and material emission retain
existing rules. Candidate normalization/finite target truncation and solver
failures can bias energy; no unbiased or firefly-free claim is made.

## IR Mapping

No IR changes. Shared CPU posed-triangle helper avoids duplicating normal-map
preparation math; shared WGSL reflection/Fresnel/emitter intersection helpers keep
ordinary and connection validation consistent. Registry has its own owned buffer
and scalar diagnostic fields; capture snapshots both optional caches.

## Errors and Edge Cases

RND-E008 for malformed options/numeric/storage limits. Budget0 allocates no target
registry. No-target scenes remain renderable; broad suppression may remove energy
if explicitly enabled. Point lights and emissive mesh caustics are not replaced.
Partial reflectors/metals use their current resolved Fresnel weights. No change
to material authoring, scene sources, size pruning or seed determinism.

## Acceptance Criteria

Given a finite light, diffuse receiver and planar mirror, targeted-only ordinary-
suppressed lighting is nonzero and respects occlusion and reflection color.
Given an analytic mirror BALL, a supported connection contributes finite light.
Given K0 or ordinary, fixed-seed captures match; given camera-visible mirror light,
suppression does not remove it. Given unregistered/chained mirror-light paths,
flags control their removal while registered one-hop replacement remains active.

The webapp comparison also includes `trace-mirror-spheres-64.mdg`: the spike's
8 by 8 layout (radius0.22, spacing0.57, z offset0.35), diffuse floor/back wall,
explicit ideal mirror materials and a finite spherical LIGHT of radius0.5.
Tessellate the unchanged flat floor/wall to ensure eligible diffuse-only BVH
leaves; the original four large triangles share unsupported leaves with BALLs
and yield zero normal-map clusters in production.
Selecting it follows existing trace-sample backend selection without changing
quality defaults. Its comparison uses BVH maps8, eight interactions and matched
seeds/sample counts with ordinary, targeted-only replacement and both broad
suppression flags. Report unclipped linear indirect luminance tails and mean
energy, separately from full-view light reflections; suppression is not required
to eliminate every outlier. This is assessment of existing RND-R066..068, not a
new transport guarantee.

## Test Plan

| Requirement | Evidence |
| --- | --- |
| RND-R065 | test/conformance/pathtracer/reflection-targets.test.ts validation/defaults/budget0 |
| RND-R066 | same: posed grouping/membership/ranking/limits/material/BALL; browser.test.ts capture/reuse/rejection |
| RND-R067 | browser.test.ts actual GPU planar/sphere connections, material weights, occlusion and default equivalence |
| RND-R068 | browser.test.ts actual ordinary replacement/broad chain gates, primary-prefix preservation; wrapper targeted-mode controls; wrapper `64 mirror spheres sample supports normal maps, long paths and suppression` |

Owner explicitly requests focused validation rather than the full suite for this
delivery. Run tagged CPU tests, affected existing normal-map tests, actual targeted
GPU fixtures, wrapper focused tests, type/lint/spec/traceability and builds. Record
this scope; do not run npm run check or all test suites just to complete workflow.
Independent spec and conformance review precede Verified status.

## Parity Notes

Port the spike's replacement/connections approach, not its additive normal-bin
heuristic or scene-specific proxy/plane ID ranges. Largest64 registry and multiple
lights generalize its bounded registry while preserving accepted bias.

## Open Questions

Curved mesh targets, richer selection distributions, chained connections and
emissive-mesh light replacement remain follow-up designs.

## Changelog

- 2026-12-01 — Mixed glass RND-R103 compatibility implemented and independently
  verified in SPEC0370. Existing target GPU regression passes planar123/sphere31/
  camera-prefix230; glass-containing specular segments retain ordinary emission,
  opaque segments and diffuse reset retain replacement/suppression.

- 2026-12-01 — Companion amendment approved under ADR-0009 with SPEC0370 RND-R103: allow
  ordinary glass transport beside opaque targets; no refractive connections and
  no suppression of segments containing glass specular events.

- 2026-11-29 — Approved SPEC0260 photonMapping API/cross-reference after independent review; alternative to targeted reflection replacement, compatible with diffuse maps.

- 2026-11-29 — Proposed owner-authorized targeted reflection plus suppression as
  an independent optional feature; record bounded connections and focused checks.

- 2026-11-29 — Approved under ADR-0009 after self-review and independent
  reflection_targets_review. Clarified failed-slot normalization, mixed-material
  group scoring, canonical ties, posed tolerance and focused verification scope.

- 2026-11-29 — Conformance review identified cancellation-padding inflation of
  plane tolerance. Self-reviewed/approved actual posed-coordinate extent before
  implementation; preserve conservative traversal bounds independently. Add
  affine-cancellation plane-separation regression.

- 2026-11-29 — Implemented then Verified under the owner-authorized focused test
  plan, after independent conformance review (reflection_targets_review). Review
  fixed proposal/validation origin mismatch and padded-coordinate plane merging;
  tests include an actual origin-crossing rejection and large affine cancellation.
 17 focused engine CPU tests pass (targets5/normal maps5/baseline7), as do the
  tagged real-WebGPU target suite and wrapper controls/scene test. GPU evidence
  covers planar/sphere contribution, multiple-light weighting, primary mirror
  preservation, budget0 equivalence, occlusion, pose/reuse/rejected-frame/capture
  isolation, actual two-mirror chain suppression and standalone suppression gates.
  Typecheck, lint, spec lint/traceability, library/wrapper builds and six wrapper
  adapter cases pass. Full npm run check/all tests intentionally not run.
- 2026-11-29 — Added trace-mirror-targets.mdg without editing existing sample
  sources; validated directives/compile and three-target registry, then visually
  inspected /tmp/reflection-target-web.png at128/8. Suppression remains explicitly
  biased and may darken unsupported paths; no firefly-free or speed claim.

- 2026-11-29 — Specify the owner-requested64 mirror-sphere webapp comparison before implementation. Preserve spike layout using explicit materials/finite light; assess matched linear indirect tails and energy without promising firefly elimination. Approved under ADR-0009 after author checklist self-review and independent sphere_scene_review (no blockers): fixed layout, explicit light/material adaptation and measurable existing behavior. Assessment fixes candidates1 (production default) for targeted arms, seeds0/1,128×128 at64samples, reports p99/p99.9/max/mean and counts above linear luminance1/10/100; both flags false versus both true.

- 2026-11-29 — Approved after self-review: tessellate only the comparison floor/wall (same bounds/colors) because measured original4-triangle room produced zero eligible clusters among68 packed primitives; ensure assessment exercises existing normal-map estimator rather than all-fallback transport.

- 2026-11-29 — Approved assessment-plan adjustment after self-review: use production-default1 candidate in matched64-sample measurements;8-candidate SwiftShader rendering exceeded practical interactive wait budgets. Keep128²/seeds0,1/maps8/eight interactions and all luminance metrics. UI integration still verifies8-candidate operation with a longer completion wait; no radiometric acceptance threshold changes.

- 2026-11-29 —64-sphere comparison implemented and independently reviewed
  (sphere_scene_review). Nine matched SwiftShader captures: indirect two-seed
  mean luminance ordinary/replacement/suppression .0340566/.0340414/.0295355;
  mean of seed p99.9 .900805/.589106/.267659; worst1.10867/1.05416/.491259;
  counts>1 per seed1,1 /2,0 /0,0; none>10 or100. Broad suppression lowers the
  observed p99.9 tail70.3% and mean energy11.5–15.0% per seed, not unbiased error.
  Full seed0 captures all retain28pixels>10, peak23.4383 and p99.9=13.8226;
  full-minus-indirect luminance agrees across modes within2.73e-7 per pixel.
  Visual inspection confirms preserved bright light reflections on mirrors.
  README records methodology, results and caveats; diagnostic script saves raw
  luminance/PNGs/results under /tmp/mirror-spheres-assessment. No hardware speed
  claim, no new requirement IDs, no changes to engine transport/defaults.

- 2026-11-29 —64-sphere comparison Verified after independent conformance review
  (sphere_scene_review). Final standalone wrapper GPU case passes43.1s/no skips:
  maps8/eight interactions/eight candidates/both flags, positive clusters and
  exactly64 targets; inspected screenshot. Full library check passes786tests,
  eight optional skips; wrapper build/six adapter cases and final spec/traceability
  pass. Measured table uses1candidate, distinct from the8candidate UI smoke.
  No legacy edits; .git metadata unavailable/empty so no commit was possible.

### Optional photon mapping (2026-11-29)

SPEC-0260 adds optional photonMapping, exported PathTracerPhotonMappingOptions/Stats
and getPhotonMappingStats() to ./render. It is independent of diffuse maps and
mutually exclusive with targeted reflection replacement. Existing modes/defaults
remain unchanged; SPEC-0260 defines caustic replacement and cache lifecycle.

### Glossiness extension (2026-11-29)

SPEC0290 supersedes the ideal-only glossiness deferral for production tracing:
glossiness1 remains ideal, lower values use single-scattering GGX. Ideal-only
photon/target caches and terminal explicit-material normal maps require gloss1.
No new library API or DSL property is added. Existing authored mirror fixtures
explicitly use1; material default0.5 is unchanged and now produces rough reflection.

- 2026-11-29 — Cross-reference approved SPEC0290 glossiness and cache semantics.
