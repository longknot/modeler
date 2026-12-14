---
id: SPEC-0260
title: Caustic Photon Mapping
status: Verified
owners: [core]
created: 2026-11-29
updated: 2026-12-14
---

# SPEC-0260 — Caustic Photon Mapping

## Summary

Optional deterministic world-space caustic photon cache in the production WebGPU
path tracer, using light-to-mirror emission and indexed diffuse gathering. Ordinary
transport remains default. Compatible with BVH normal maps; an alternative to
SPEC0250 targeted replacement, never added to the same replaced path class twice.

## Motivation

Restore estimated mirror-mediated illumination while reducing rare bright
stochastic paths, including mirror chains, in the64-sphere and mesh scenes.

## Goals and Non-goals

Point/finite spherical LIGHTs, multiple lights, posed pure ideal mirror triangles
and native BALLs,1..4 reflections, CPU deterministic indexing of GPU deposits,
world-cache reuse, capture snapshots and wrapper controls. No general diffuse GI
photon map, partial-mirror forwarding, transmission, emission-mesh launches,
progressive photon radius, view-gather cache, denoising or unbiasedness guarantee.

## Terminology

A supported mirror has an explicit non-transmissive material with metallicity=1
or reflectivity=1 AND metallicity=0 (thus no diffuse lobe); its actual Fresnel RGB weights still apply.
A caustic path is camera -> optional mirror prefix -> first sampled diffuse event
->1..maxReflections supported pure mirrors -> LIGHT. Other path classes remain
ordinary. Photon deposits store incident flux before receiver albedo/pi.

## Requirements

- **RND-R069** (MUST) Optional photonMapping MUST accept mode off (default) or
  caustics, photons integer1..262144 (default65536), radius finite0.0001..1000
  (default0.2), maxReflections integer1..4 (default4). Off accepts mode only;
  unknown/null/invalid fields and simultaneous targeted-replacement MUST reject
  RND-E008 before device acquisition. Options MUST be snapshotted and exported.
- **RND-R070** (MUST) Caustics MUST deterministically launch the requested global
  photon budget across LIGHTs and eligible posed mirror primitives, with correct
  emitter/target selection compensation and actual mirror Fresnel RGB. The original
  BVH/geometry and finite LIGHT visibility MUST validate the sampled first target
  point and every subsequent segment. Point and finite emitters MUST be supported;
  the first receiver with a diffuse lobe after1..maxReflections supported mirrors
  MUST receive at most one deposit per launch. Unsupported hits terminate baking.
- **RND-R071** (MUST) Deterministic indexed radius gathering MUST match a flat
  reference, enforce distance/normal/tangent-plane/depth filters, normalize its
  disk kernel and apply receiver diffuse/pi and path throughput exactly once.
  Gather MUST apply at first-diffuse receivers including camera mirror prefixes,
  before optional normal-map termination, respecting remaining interaction budget.
  Matching ordinary finite-LIGHT paths MUST be replaced even when gather is zero;
  primary/pure-mirror, unsupported mirror and later-diffuse paths MUST remain traced.
- **RND-R072** (MUST) World photons MUST rebuild for geometry/material/pose/LIGHT
  changes and reuse for camera/size/sample refinement. Pending work MUST NOT render
  with stale photons. Publication MUST be atomic/current-revision-only; captures
  MUST await their own frozen frame/cache even during edits. Superseded unobserved
  work MUST stop at batch boundaries; disposal/device loss MUST free scratch/cache
  resources and reject affected captures. Numeric/storage limits MUST retain the
  previous accepted synchronous state or fail an asynchronous preparation visibly.
- **RND-R073** (MUST) getPhotonMappingStats() MUST expose mode, builds, preparing,
  targets, launches, deposits, depthDeposits, cacheBytes and preparationMs. The
  webapp MUST expose photon mode/count/radius/depth, preparation progress and costs,
  and support the64-sphere sample with maps and eight interactions. No per-sample
  preparation statistics DOM updates are required.

## Grammar and Interface

No DSL/IR changes. Export PathTracerPhotonMappingOptions and
PathTracerPhotonMappingStats through ./render and add photonMapping to
WebGPUPathTracerOptions. Options immutable per backend. Stats builds count only
published accepted caches, memory persistent GPU payload only, timings diagnostic.
PhotonMappingOptions is {mode:'off'|'caustics'; photons?:number; radius?:number;
maxReflections?:number}; supplying object requires mode. Stats depthDeposits is a
readonly four-element count array. With caustics, reflectionSampling must be
omitted/ordinary; normal-map mode and indirect isolation remain independent.
Webapp Mirror light adds Photon mapping and controls16384/65536/262144 photons,
radius0.1/0.2/0.4, depth1/2/3/4; disable targeted candidates/broad suppression for
photon mode. Photon replacement uses only the covered path class, not broad
suppression. Existing quality/default mode selections remain unchanged.

## Semantics

SPEC-0830 explicitly replaces selectable metallic-tendrils/tendrils-mirrors
public-sample obligations throughout this document with frozen test-owned feature
witnesses. Photon, normal-map, material/target, controls and native behavior
assertions remain active; no particular gallery model is permanent inventory.

Select nondegenerate supported posed triangles and native BALLs, no64-target
truncation. Primitive ascending order; target choice proportional geometric area.
Area CDF is accumulated/uploaded in Float32; reject any non-increasing/overflowed
interval, and use its actual interval/last-CDF selection probability in flux
compensation. Triangular points use uniform barycentric area; sphere points uniform whole surface.
Choose LIGHT uniformly, sample a finite emitter uniformly over its surface (point
uses its center), then direct toward the sampled target point. A finite launch is
valid only in the emitter's outward hemisphere. The selected primitive AND sampled
point must be the first hit (sphere points must explicitly satisfy
dot(n_target,-direction)>0 before visibility, and are checked within position
tolerance max(4*EPSILON,2e-5*sampleDistance)). All segment LIGHT
intersections also stop photons; other geometry occludes regardless of shadow UI.
For target area A, selection probability p, separation d, geometric target cosine
c=abs(dot(n_target,-direction)), light power I, N global launches and L lights,
launch flux is I*L*A*c/(N*p*d²) for point LIGHT; finite LIGHT uses4*I times emitter
cosine instead of I. This follows Le=I/(pi*r²), uniform emitter surface area and
area-to-solid-angle conversion. Zero-area/zero-separation samples yield zero.
Reflect deterministic ideal branches with actual surfaceWeights.mirror and
mirrorDirection from production (no branch probability compensation). After each
reflection the first hit with nonzero diffuse lobe deposits incident flux and its
oriented shading normal, then ends. Pure mirrors may continue to maxReflections;
unknown/unsupported non-diffuse hits and emitters stop. Per-launch fixed slots
make scheduling/order irrelevant. Never import spike runtime code into src.

Use the spike's cone disk kernel K(d)=3*(1-d/R)/(pi*R²) for d<R, zero otherwise.
Require normal dot>=0.95 and |dot(delta,n_receiver)|<=max0.0004,0.1*d. Depth filter
allows depth<=min(maxReflections,interactionBudget-currentHitIndex-2); a LIGHT
endpoint consumes an iteration. No receiver albedo in deposited flux; gather
adds throughput*currentDiffuse/pi*sum(flux*K). If the first diffuse contribution
occurs on a mixed receiver, ordinary reflection prefix remains possible; gathering
uses its physical diffuse coefficient, independently of scatter branch choice.
Once a diffuse scatter has been sampled, count supported mirrors until another
diffuse scatter. Suppress ordinary finite-LIGHT emission only when this is the
first diffuse event and every intervening mirror is supported and the depth is
1..maxReflections. A zero/empty estimate is still replacement, never rare-hit
fallback. Unsupported/longer/later-diffuse chains and camera-only light stay traced.
Point caustics have no ordinary finite-emitter hit counterpart.

Quantize Float32 world positions into2R-size cells with Float32 inverse cell width;
stable sort deposits by hash bucket, cell coordinates, original launch index.
Store exact integer cell coordinates in the cache, not reconstructed positions.
Traverse27 neighbor cells in fixed z/y/x order, checking exact cell on collisions,
then stored launch order. CPU flat oracle scans all deposits with geometric radius/normal/plane/depth
filters and no neighbor-cell prefilter; compare sums with floating tolerance,
allowing different accumulation order. The doubled cell width
and bounded cell magnitude keep rounding error safely below the neighbor-search
margin; the gather radius/kernel remain R.
A nonfinite deposit is an error, never silently discarded. Bounds/cell coordinates
must fit exact Float32 integer addressing (abs cell<=1048574); radius reciprocal,
areas, normalized flux and uploaded data must remain finite. Validate conservative
posed extent/radius and target/output capacities before accepting work.

Baking uses at most4096 launch threads per fenced batch, reads fixed slots back,
indexes CPU-side and uploads an immutable cache. It is asynchronous behind the
synchronous render contract: samples remain0/refining while preparing; a complete
cache starts refinement. Camera/resize edits reuse current work. Geometry/pose/
light revisions stage a new job with private geometry/frame GPU buffers; stale
jobs cannot publish. Capture pins its job before awaiting it, preserving old
geometry/light/pose data; superseded jobs with no capture stop before another
batch. No need to expose a new backend-ready API. Failures set backend unavailable
and preserve a coded preparation error for capture. No silent stale result.

## IR Mapping

No IR change. Main shader reuses storage binding10 alternatively for reflection
registry or photon index (modes exclusive); alongside normals there are still
8 storage bindings. Separate bake entry shares the production ray, material,
reflection and emitter helpers, with private writable slots. Main-cache header,
lookup and buckets precede64-byte photon records (position/depth, normal, flux,
exact cell). Bake input has target area CDF and posed points/sphere metadata.
Each launch48-byte raw output; bake target and final-cache payload individually
capped64MiB and device limits, with transient CPU/readback/capture memory extra.

## Errors and Edge Cases

RND-E008 for malformed options, exact-index/cell/finite/storage limits. Defaults
retain existing image/RNG streams and allocate only the existing dummy resources.
No targets/lights/deposits publishes a valid empty cache; replaced supported paths
remain zero. Finite-radius smoothing can leak between nearby similarly oriented
surfaces; no extra photon-to-receiver visibility test is claimed. Point lights,
black reflectors, back faces, overlapping targets, nonuniform pose and grazing
rays require directed tests. Cancellation is lifecycle control, not device failure.

## Acceptance Criteria

Given no photon options/off, fixed-seed pixels match the existing ordinary tracer.
Given a diffuse enclosure around a mirror and point/finite LIGHT, weighted photon
flux agrees with an independent energy oracle and respects occlusion/first-hit
selection. Given bins/collisions/negative cells, indexed and flat sums agree.
Given a mirror chain, deposited depth and camera budget select the same transport
class; later diffuse and unsupported mirror paths are retained. Given two builds
with same seed/scene, deposits/index/captures repeat. Given camera/size edits, build
count stays fixed; light/pose/geometry edits rebuild. An in-flight capture retains
its old cache while preview is updated; cleanup leaves no live scratch buffers.
Given64 mirror spheres with maps/eight interactions, the webapp completes, reports
64 targets and nonzero deposits, and can return to ordinary mode.

Additional wrapper sample `trace-metallic-tendrils.mdg` combines preview-density
metallic tendrils (baseColor0.82/0.86/0.92, metallicity1), two pure dielectric
mirror planes (floor and rear wall), tiled diffuse side cards/floor and finite
spherical LIGHTs. Reuse the current tendrils growth/profile rules in an independent
static scene, with uniform scale0.25 and minsize0.075 (equivalent relative cutoff
0.3), translated above the mirror floor. Original tendrils sample stays untouched.
A static authored camera frames the room; loading follows existing trace-sample
backend selection and does not change quality defaults. CPU evidence verifies
metallic line geometry, exactly four planar-mirror triangles and diffuse receivers;
wrapper GPU smoke verifies normal maps/eight interactions/photon completion with
more than64 targets and nonzero deposits. No new transport or requirement IDs.
This is an isolated current-DSL scene inspired by the spike's metallic tendrils,
not a legacy corpus migration or exact spike image-parity claim.

Additional spike-scene acceptance (RND-R070/RND-R073): add a separate
`trace-tendrils-mirrors.mdg` selectable ray-tracing sample corresponding to the
spike's green `tendrils-mirrors-preview` studio. Keep per-vertex green/gold
branch colors and diffuse tendrils by default, preview relative cutoff0.3, static normalized
placement above the floor, diffuse floor/rear wall, exactly four pure planar
mirror triangles (floor/rear panel) and a finite studio LIGHT at[-3,7,-4] with
power[60,56,50]/radius0.5. Use current DSL and a static authored camera; do not
import spike runtime code or change existing samples, rendering controls or
quality defaults. Expose `param float metallicity = 0 [0,1]` on the tendrils only. Material
basecolor MUST resolve from each branch sample color (no silver override);
metallicity0/.5/1 MUST preserve positions and green/gold palette while changing
only branch metallicity. Fractional metals use existing ordinary paths; only1
adds branch triangles to photon targeting. CPU tagged evidence checks deterministic
geometry, finite bounds, green/gold colors,4mirror triangles at default, diffuse receivers, static bone0,
and authored light. Native wrapper smoke loads the sample, verifies ordinary
reflection and BVH maps/eight interactions/photon gathering with4targets and
nonzero deposits, captures scene-only PNG and exercises orbit/reset. Exact seeded
spike mesh, dynamic bounds normalization, camera/image parity and experimental
spike-only estimators are excluded: the current DSL wrapper root can change
seeded branch selection, so normalization/room placement are fixed for this scene.

## Test Plan

| Requirement | Test |
| --- | --- |
| RND-R069 | photon-mapping.test.ts validation/defaults/pre-device rejection |
| RND-R070 | photon-mapping.test.ts area targets/packing; GPU photon suite flux/visibility/material/chain/batches |
| RND-R071 | photon-mapping.test.ts flat/indexed oracle; GPU analytical gather/main render/path-class/budget/default images |
| RND-R072 | GPU photon suite reuse/invalidation/capture/revision/cancel/dispose/rejected limits |
| RND-R073 | GPU stats and wrapper photon controls/64-sphere combined smoke; wrapper `metallic tendrils sample has pure metal growth, four plane triangles and diffuse receivers` / `metallic tendrils and planar mirrors render with photon mapping` |

Additional sample tests: `[RND-R070] [RND-R073] spike tendrils mirror sample keeps
green diffuse growth and two mirror panels` in
`test/conformance/pathtracer/tendrils-mirrors-regression.test.ts`; wrapper
`spike green tendrils and planar mirrors support normal maps and photons`.

Plan: independent review/approval, tagged failing CPU tests, target/index module,
shared GPU bake/gather shaders, backend job/capture lifecycle, wrapper controls,
actual GPU main-path probes and independent energy oracle, full npm run check,
existing tracer GPU regressions and focused wrapper GPU tests; independent
conformance review before Verified. Report samples/adapter, preparation cost,
cache memory and approximation without a speed or firefly-free claim.

## Parity Notes

Port the spike's multi-reflection first-diffuse caustic estimator and indexed
cone-kernel gather. Surface-area targeting replaces its cone target proposals;
PDF compensation explicitly follows the selected measure. Only pure ideal mirror
materials are forwarded in this first production version; partial mirrors remain
ordinary so their diffuse/specular mixture is not silently approximated. No fixed
camera pattern or view gather cache is introduced; ordinary antialiasing remains.

## Open Questions

Partial-reflector forwarding, view-gather caching and richer target proposals are
future improvements, not required by this port.

## Changelog

- 2026-11-29 — Proposed owner-requested optional caustic photon mapping; specify
  covered paths, deterministic light/area launch PDF, GPU/CPU index, bounded
  asynchronous world-cache lifecycle and normal-map coexistence before code.

- 2026-11-29 — Approved under ADR0009 after author checklist self-review and
  independent photon_review. Resolved conservative2R cells, independent flat
  oracle, explicit sphere front-face rejection and representable CDF/PDF intervals.
  Pure-mirror-only scope, replacement class and async snapshots are testable.

- 2026-11-29 — Approved eligibility clarification before code after photon_review
  found reflectivity1 plus fractional metallicity can retain diffuse energy.
  Conservative pure mirrors require metallicity1 OR (reflectivity1 AND metallicity0);
  fractional mixed materials remain ordinary. The physical replacement scope is
  unchanged; record material-formula rationale and regression membership test.

- 2026-11-29 — Implemented after tagged CPU7 cases, canonical actual GPU photon
  test (52.5s), wrapper64sphere combined smoke (31.1s), full npm run check
  (793tests/9optional skips), wrapper builds/six adapter tests. Production source
  has passed independent conformance review. Full six-case tracer GPU regression
  run, including added negative-cell flat/index comparison, completed below.

- 2026-11-29 — Verified after independent photon_review conformance signoff.
  Final /tmp/photon-all-gpu.log: all six production tracer GPU suites pass, no
  skips (baseline/materials/lights/maps/targets/photons), photon case30.3s including
  negative-cell/hash/depth/normal/plane gather versus independent flat oracle.
  Final /tmp/photon-final-web-test.log:64sphere/maps8/eight interactions,16384
  launches,2171deposits/64targets, about0.39MiB photon cache, ordinary recovery,
 31.1s/no skips. Inspected /tmp/photon-spheres-web.png; visible light reflections,
  coarse photon smoothing and residual noise remain, no outlier-elimination claim.
  Full check793tests/9optional skips and six adapter tests/builds pass; all five
  requirements tagged and covered, no new orphan/untested IDs. Preparation time
  in final software-GPU smoke was about1.98s, diagnostic not a hardware speed claim.

- 2026-11-29 — Specify owner-requested metallic tendrils/planar mirrors webapp
  sample before implementation, within existing RND-R070/073 sample integration.
  Static preview density and explicit metallic/plane/diffuse materials make the
  photon path class and frame/cost testable; Approved under ADR0009 after author-checklist self-review and independent
  metallic_sample_review (no blockers). Geometry counts/bounds are measured after
  compile because wrapper calls can change seeded growth relative to the source.

- 2026-11-29 — Metallic tendrils sample implemented/Verified after independent
  metallic_sample_review source conformance and actual GPU/image checks. CPU sample
  witness:18048metal triangles,4plane triangles,482diffuse triangles, staticbone0,
  bounds[-1.4434,.0331,-1.9086]..[1.4128,3.9399,2.0249]. Final wrapper GPU case
  passes29.2s/no skips with maps8/eight interactions/16384photons/radius.2/depth4:
  18052targets,1759deposits,30normal clusters, about0.43MiB photon cache. Inspected
  photon and ordinary renders; raised finite lights above the direct camera view,
  preserving reflected highlights. Full check793tests/9optional skips, seven
  wrapper CPU tests and wrapper build pass. No engine/default/legacy changes;
  original tendrils source retained. Evidence /tmp/metallic-{cpu,browser-final,check,build}.log.

- 2026-11-29 — Proposed separate green tendrils/planar mirrors spike scene before
  sample implementation, within existing RND-R070/073 integration. Preserve
  per-vertex branch palette, studio light/room/panel arrangement and existing
  metallic scene; record current-DSL seeded/camera parity limits explicitly.

- 2026-11-29 — Approved green-scene amendment under ADR0009 after author checklist
  self-review and independent green_tendrils_review: separate sample, explicit
  current-DSL parity limits, exact mirror/light/material witnesses and native
  completion/image tests. CPU bounds must keep tendrils above floor/in room.

- 2026-11-29 — Owner confirmed green tendrils and permitted metallicity. Approve
  parameter amendment under ADR0009 after author self-review before code: bounded
  metallicity0default,0..1 on branches only, sampled color preserved, unchanged
  geometry and default4mirror targets. Existing material/parameter semantics apply;
  add CPU default/.5/1 witnesses and native parameter control/render check.

- 2026-11-29 — Green tendrils/planar mirrors sample implemented and Verified.
  Tagged CPU witness passes default/.5/1 positions/palette/material/eligibility,
  bounds, lights and deterministic recompilation. Native wrapper smoke passes
  ordinary/maps8/eight interactions/16384photons (1763deposits,4targets), scene-only
  PNG, orbit/reset and metallicity1 control/render with>1000targets,28.5s/no skips.
  Inspected /tmp/spike-green-tendrils-photons.png: green/gold branches and mirror
  reflections visible; residual8sample noise remains. Independent conformance
  green_tendrils_review approved. Full check804tests/9existing optional skips,
  type/lint/specs/trace/build and wrapper build pass. Evidence
  /tmp/green-check.log, /tmp/green-tendrils-browser.log. No engine/default changes.

### Glossiness extension (2026-11-29)

SPEC0290 supersedes the ideal-only glossiness deferral for production tracing:
glossiness1 remains ideal, lower values use single-scattering GGX. Ideal-only
photon/target caches and terminal explicit-material normal maps require gloss1.
No new library API or DSL property is added. Existing authored mirror fixtures
explicitly use1; material default0.5 is unchanged and now produces rough reflection.

- 2026-11-29 — Cross-reference approved SPEC0290 glossiness and cache semantics.

- 2026-12-03 — Path-only verification integration after the existing workspace
  sample-folder reorganization: The workspace now stores trace-tendrils-mirrors.mdg under webapp/public/samples/pathtracer/. The conformance fixture reader follows that location; exact geometry/material/animation assertions remain unchanged.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved SPEC-0830 fixture-witness amendment extends to named photon/normal-map/tendrils sample prose; active engine and native feature assertions remain enforced with test-owned sources.

- 2026-12-14 — SPEC-0830 updates current test-plan paths to isolated library regressions; historical location entries remain in prior changelog evidence.
