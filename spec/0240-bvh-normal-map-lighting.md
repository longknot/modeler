---
id: SPEC-0240
title: BVH Normal-Map Indirect Lighting
status: Verified
owners: [core]
created: 2026-11-28
updated: 2026-11-29
---

# SPEC-0240 — BVH Normal-Map Indirect Lighting

## Summary

Optional biased terminal indirect-light estimator inside the existing production
path tracer. Port the spike's runtime-lit material summaries, not its baked RGB
radiance or mirror-guiding modes. Stochastic transport remains default.

## Motivation

Compare stable cluster-averaged indirect illumination with ordinary exact-hit
stochastic transport, retaining exact primary visibility, direct shadows and mirrors.

## Goals and Non-goals

Two antipodal pyramid maps, selectable4/8 resolution, CPU material preparation,
runtime point/spherical lighting, existing BVH reuse and webapp comparison.
No new backend, DSL, glossy shading, reflective bins, photon estimator or denoiser.
No claim of unbiased transport, mirror firefly removal or performance improvement.

## Terminology

A bin stores side area A, area-weighted color C and normalized area-weighted
geometric normal n. y is the exact secondary hit, v points back along its ray.

## Requirements

- **RND-R060** (MUST) WebGPUPathTracerOptions MUST accept indirectLighting with
  mode stochastic (default) or bvh-normal-maps, resolution4/8 (default8, maps only),
  and isolate boolean (defaultfalse, either mode). Invalid/unknown fields MUST
  reject RND-E008 before device acquisition. Default output MUST remain unchanged.
- **RND-R061** (MUST) Normal maps MUST deterministically aggregate two sides of
  nondegenerate eligible posed triangles into disjoint BVH clusters, conserve area
  and area-weighted color, and retain dark occupied bins. Preparation MUST NOT
  evaluate light/radiance or read GPU data. Map grid follows the spike convention.
- **RND-R062** (MUST) Immediately after diffuse scatter, an eligible exact hit MUST
  use the terminal estimator below when normalization is valid; missing/invalid
  summaries and unsupported hits MUST continue existing transport. Primary and
  immediately-after-mirror hits MUST retain existing shading. Visibility MUST
  use original geometry and the actual hit, not a cluster center or proxy.
- **RND-R063** (MUST) Geometry/material changes and relevant bone changes MUST
  rebuild summaries; camera/light changes, sample refinement and capture MUST
  reuse them. Capture MUST preserve its own cache snapshot. Installation/rejection
  MUST be atomic; owned buffers MUST obey existing cleanup and device limits.
- **RND-R064** (MUST) getIndirectLightingStats() MUST report mode, builds,
  preparationMs (last accepted CPU build), cacheBytes, clusters and occupiedBins.
  isolate MUST retain only paths after at least one diffuse scatter, in either
  mode. Webapp comparison MUST expose mode,4/8 grid,isolation and cache costs.

## Grammar and Interface

No DSL change. New exported PathTracerIndirectLightingOptions type:
{mode:'stochastic'|'bvh-normal-maps'; resolution?:4|8; isolate?:boolean}.
WebGPUPathTracerOptions.indirectLighting is optional; when the object is supplied,
mode is required. Only omission of the entire object defaults to stochastic.
Resolution supplied for
stochastic mode is invalid. Options are snapshotted. Export a typed stats record
and backend method above. Modes/options are immutable per backend instance.

## Semantics

Eligible primitives: nondegenerate triangles with legacy material, or explicit
material with reflectivity=metallicity=transmission=0 and zero emission. All
analytic BALLs and other materials fall back unchanged. Eligible explicit r0
materials are approximated as Lambertian by this terminal estimator, including
omission of their grazing Fresnel response; primary shading is unchanged.
A homogeneous cluster can contain differently colored eligible triangles.

Select highest BVH subtrees with at most64 primitives and all primitives eligible;
otherwise descend; mixed/unsupported leaves fall back. Visit children/preorder
and reduce triangle IDs ascending. Posed cross-product normals and areas are used;
all-zero bone-slot triangles and zero-area triangles are ineligible. Triangle
color is explicit baseColor or mean of per-vertex clamped RGB (an approximation
for legacy gradients crossing clamp bounds). Store both n and -n with full side
area, keeping opposing sides separate. Bin addressing: d=|x|+|y|+|z|,
sign=sign(z || x || y), s=sign*(x+y)/d,t=sign*(x-y)/d. Quantize s,t into grid
cells; negative side uses index2*size²-1-positiveIndex. Each occupied bin stores
normalized area-weighted normal, A and C. No quantized RGB in this first version.

For an eligible hit directly after diffuse scatter, compute
Z=sum_b A_b*max(dot(n_b,v),0). If Z<=1e-6*sum_b A_b, fall back.
For each light j, use the same sample direction l_j and radianceOverPdf W_j as
existing direct lighting at y (same RNG dimensions). Its aggregate outgoing RGB is
sum_b C_b*max(dot(n_b,v),0)*max(dot(n_b,l_j),0) / (pi*Z).
Apply exact-hit geometric offset and existing full geometry/other-emitter shadow
visibility once per light. Sum W_j times that RGB, multiply incoming path
throughput once, then terminate. No extra exact source albedo, normal cosine,
emission, environment or continuation is added. A valid black summary is black,
not fallback. This is a direct-lit secondary-source approximation; it omits later
bounces and environment lighting at the summarized source. Disabling shadows
follows existing behavior. Budget cutoff still applies before any additional hit.

Isolation suppresses primary/pure-mirror emission, environment and direct light
until at least one diffuse scatter has occurred. Later mirror/emitter behavior
continues existing accounting. Sampler streams/seed remain unchanged.

## IR Mapping

No IR change. One extra read-only GPU storage binding. Default mode binds only
a minimal dummy buffer (existing minimum144 bytes); the real cache is opt-in.
WGSL pipeline overrides do not remove statically accessed binding requirements.
CPU canonical cache uses a16-byte lookup per packed primitive and at most two
32-byte occupied-bin records per primitive (opposite sides): allocate80*N bytes
for stable-size pose updates. Headers store first vec4 offset/count; each bin is
vec4(n,A),vec4(C,0). Unused records are zero. Max cache64MiB; larger inputs reject
RND-E008 atomically in maps mode. Empty scenes use a minimal dummy buffer.
All index/area/color accumulations must remain finite Float32-representable.
Pose updates stage CPU data before accepted GPU writes; cache rebuilds never
re-evaluate the DSL. Captures allocate private cache buffers as with geometry.

## Errors and Edge Cases

RND-E008 for bad options, numeric/cache/device limits. No unsupported-material
error introduced: exact fallback includes mirrors, emissive objects and BALLs.
Cache memory counts persistent GPU payload, excluding driver overhead/private
captures and transient CPU construction; stats timings are diagnostics only.

## Acceptance Criteria

Given a flat colored patch split into coplanar triangles, summaries conserve side
area/color and render its analytical diffuse response independent of subdivision.
Given opposed normals, both hemispheres remain distinct and dark bins affect Z.
Given light/camera edits, summary build count stays fixed; bone/material edits
rebuild. Fixed-seed captures repeat and in-flight captures retain prior maps.
Given isolate, primary-only lighting vanishes while indirect light remains.

## Test Plan

| Requirement | Evidence |
| --- | --- |
| RND-R060 | test/conformance/pathtracer/normal-maps.test.ts option/default validation |
| RND-R061 | same: bins, area/color, opposed/black, pose, mixed-material eligibility |
| RND-R062 | browser.test.ts actual WGSL analytical point/area/material/throughput, fallback and isolation images |
| RND-R063 | same: reuse/invalidation, capture/rejection lifecycle and CPU limits |
| RND-R064 | same plus wrapper browser tests: stats, UI controls, boxes/tendrils comparison |

Plan: independent review/approve; failing CPU/GPU tests; bounded CPU summaries;
backend resource/capture integration; shared WGSL runtime-light estimator; wrapper
controls and diffuse comparison sample; full npm run check, required GPU/browser
checks and independent conformance review. Record quantitative evidence, including
preparation/render wall time, cache memory and limitations, without a speed claim.

## Parity Notes

Reuses spike bin addressing and runtime-lighting estimator. No imports from spike
into production. Uses area-weighted normals instead of bin-center directions;
source shading/material visibility remains deliberately spatially averaged.

## Open Questions

Reflective-bin targeting, BALL summaries, larger clusters, compressed storage and
radiance/environment approximations are follow-up experiments.

## Changelog

- 2026-11-29 — SPEC-0250 specifies optional reflection targets/replacement and
  biased suppression; keeps existing defaults and adds focused verification.

- 2026-11-28 — Proposed owner-authorized optional cluster-normal indirect mode;
  record explicit bias, strict material fallback, bounded cache and comparison UI.

- 2026-11-28 — Approved under ADR-0009 after self-review and independent
  normal_map_production_review: mathematical normalization,80N bound, pose/capture
  lifecycle, required mode and explicit r0 comparison eligibility clarified.

- 2026-11-28 — GPU integration revealed auto-layout retains statically accessed
  cache binding despite overridefalse. Self-reviewed/approved minimal default
  dummy binding before adjusting resource integration; image defaults unchanged.

- 2026-11-28 — Implemented then Verified after independent conformance review
  (normal_map_production_review). Added unequal-area main-render witness after
  review correctly rejected flat-only evidence: source red/blue1:3 area ratio
  matches cached RGB and differs from exact sampling. CPU tests cover weighted
  mass/subdivision/frontier/mixed leaves; actual WGSL probes distinguish valid
  black, invalid Z and source color weighting. Canonical tagged GPU case passes
  (/tmp/normal-production-canonical-gpu.log), as do all three prior GPU suites
  (/tmp/normal-production-regressions.log). Final npm run check passes781 tests,
  seven optional browser cases skipped; wrapper new/default integrations, build
  and six adapter tests pass. No new untested IDs or orphan tags.
- 2026-11-28 — Software-WebGPU comparison: tendrils128/8 source-load/compile/
  refinement wall13.386s, last CPU map preparation1.639s, cache34.72MiB with8192
  clusters. Tiny weighted fixture captures4/8 grids .772/.560s vs stochastic
  .233/.087s, cache240bytes. These exploratory wall times include capture overhead
  and variable compiler/system load; neither a speed nor variance win is claimed.
  Isolated boxes retain stochastic grain at8samples; source geometry/light and
  spatial averaging can bias brightness. Hardware quality/performance evaluation
  remains follow-up, not a prerequisite inferred after this milestone.

### Optional targeted reflection replacement (2026-11-29)

SPEC-0250 adds reflectionSampling options and PathTracerReflectionSamplingOptions
through ./render, independently of diffuse indirectLighting. It adds registry
counts/bytes/preparation/builds to getIndirectLightingStats(). A separately
estimated reflected-LIGHT connection term precedes an eligible normal-map
terminal estimate; ordinary is still default. Optional broad post-diffuse
suppression deliberately removes unhandled/chained energy.

### Glossiness extension (2026-11-29)

SPEC0290 supersedes the ideal-only glossiness deferral for production tracing:
glossiness1 remains ideal, lower values use single-scattering GGX. Ideal-only
photon/target caches and terminal explicit-material normal maps require gloss1.
No new library API or DSL property is added. Existing authored mirror fixtures
explicitly use1; material default0.5 is unchanged and now produces rough reflection.

- 2026-11-29 — Cross-reference approved SPEC0290 glossiness and cache semantics.
