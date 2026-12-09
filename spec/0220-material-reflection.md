---
id: SPEC-0220
title: Material Reflection — First Production Milestone
status: Verified
owners: [core]
created: 2026-11-28
updated: 2026-12-01
---

# SPEC-0220 — Material Reflection

## Summary

Extend the production path tracer with ideal reflection and metallicity from
surface-v1 materials. This supersedes SPEC-0190's postponement of these two
properties, not its remaining transport, lifecycle or validation guarantees.

## Motivation

Material authoring already exists. Rendered mirrors and metals should respond to
those authored values before migrating experimental indirect-light estimators.

## Goals and Non-goals

Implement energy-bounded diffuse/mirror mixtures, Fresnel and colored metals.
Glossiness is stored but all reflection is ideal in this milestone; transmission
is stored but ignored (opaque). Refraction, rough reflection, finite-area light
sampling, denoising and biased firefly suppression remain deferred.

## Terminology

F is RGB reflection weight; D is RGB diffuse weight; q is the discrete mirror
selection probability. c is the clamped absolute incoming cosine against the
oriented shading normal. r is resolved reflectivity, m metallicity, a baseColor.

## Requirements

- **RND-R053** (MUST) Explicit surface-v1 materials MUST use the Fresnel mixture
  below, including colored pure-metal reflection and no metal diffuse term.
  Legacy triangles without material IDs MUST retain pure Lambertian shading.
- **RND-R054** (MUST) Path continuation MUST select one mirror or diffuse event
  using the mixture estimator below, support repeated mirror interactions within
  the existing interaction budget, and include emission/environment through mirrors.
  Point lights MUST remain direct-diffuse samples with no invented visible size.
- **RND-R055** (MUST) Packed material records MUST preserve baseColor, emission,
  reflectivity and metallicity without changing source material tables; analytic
  BALL and triangle hits MUST use the same resolved material semantics.

## Grammar and Interface

No DSL or options change. Material reflection is intrinsic to surface-v1 shading,
not gated by the optional `reflections` feature request (still unsupported).
The webapp supplies a comparison scene with matte, partial mirror, mirror and
colored metallic BALLs over a colored floor, plus an emissive reflection target.

## Semantics

Let f0 = mix(vec3(r), a, m), F = f0 + (1-f0)*(1-c)^5,
and D = (1-m)*(1-F)*a. Thus D+F <= 1 componentwise.
Direct point-light evaluation uses D/pi in place of albedo/pi. This view-dependent
D is a simplified energy-sharing model, not a complete reciprocal dielectric BRDF.
For explicit materials let f=max(F.r,F.g,F.b), d=max(D.r,D.g,D.b).
If f=0 set q=0; else if d=0 set q=1; otherwise set
q=clamp(f/(f+d),1e-6,1-1e-6), so neither nonzero lobe is dropped.
Random dimension4 selects mirror when
u<q; mirror throughput is F/q, diffuse throughput D/(1-q). Cases q=0 or q=1
select only the possible branch without division by zero. Diffuse direction
retains dimensions2/3. The sampler remains deterministic.
Mirror direction reflects the incoming direction about the oriented shading
normal. If this crosses the geometric surface, use geometric reflection instead.
Ray offsets continue to use geometric normals. Emission is added before scatter,
independent of branch, and existing budget counts all surface hits including
mirrors. No untraced terminal environment or light contribution is added at the
budget limit. Point sources have zero solid angle and are not visible in ideal
mirrors; emissive geometry and environment provide reflected illumination.
An all-zero continuation weight terminates early. No additional ray per hit.
Materials with reflectivity=0, metallicity=0 still have grazing Fresnel reflection;
the material comparison scene is labeled accordingly, not claimed exact Lambertian.

## IR Mapping

No IR change. Reuse unused w components of two vec4 GPU material records:
(baseColor.rgb, reflectivity), (emission.rgb, metallicity). Eight floats per entry
remain sufficient. Glossiness, transmission and IOR remain in CPU snapshots;
IOR-derived reflectivity is already resolved by the material authoring layer.

## Errors and Edge Cases

Existing validation and limits apply. No new errors. Zero/one reflectivity,
black metals, back faces, analytic spheres and bounded mirror chains are covered.
Glossiness is deliberately ignored until a separately specified rough BRDF.

## Acceptance Criteria

Given a white environment and an explicit colored metal surface,
when rendered with sufficient interactions, then its reflected environment is
colored and it has no direct diffuse response.
Given a mirror facing an emissive surface, when the interaction budget permits,
then that emission appears in reflection; a one-hit budget excludes it.
Given legacy geometry, when the same inputs are rendered, then its previous
Lambertian shading is retained.

## Test Plan

| Requirement | Evidence |
| --- | --- |
| RND-R053 | `test/conformance/pathtracer/material-reflection.test.ts` material packing; `browser.test.ts` GPU Fresnel/energy vectors and metal images |
| RND-R054 | `test/conformance/pathtracer/browser.test.ts` real WGSL branch weights (q=0/1), mirror emission, two-mirror chain, back faces, interaction budget and repeat capture |
| RND-R055 | `test/conformance/pathtracer/material-reflection.test.ts` compact packing; `browser.test.ts` triangle and analytic BALL reflection |

Implementation order: approve; tagged failing packing/browser tests; packing and
WGSL mixture; webapp comparison scene/docs; full npm run check and required GPU
script; conformance review. Browser opt-in markers remain explicit.

## Parity Notes

No legacy shading coefficients are copied. Legacy no-material transport remains
Lambertian. Wrapper legacy brightness adaptation remains a separate host policy.

## Open Questions

None for this milestone. Roughness conversion, transmission, emissive light
sampling and noise reduction require follow-up designs and measurements.

## Changelog

- 2026-11-28 — SPEC-0230 extends light records/evaluation/transport with scale-based
  radius; previous point-only assumptions are superseded for the path tracer.

- 2026-11-28 — Proposed first owner-authorized material-shading milestone; bounded
  ideal-reflection mixture, compact storage and comparison scene before code.

- 2026-11-28 — Approved under ADR-0009 after self-review and independent
  reflection_spec_review: bounded mixture, explicit approximation/deferred scope,
  compact ABI and GPU edge/chain test plan are unambiguous and testable.

- 2026-11-28 — Conformance review caught saturated mixed-metal endpoint loss
  with maxF-only branch probability. Amended and self-approved throughput-based
  lobe selection before code; added saturated-color GPU regression.

- 2026-11-28 — Implemented then Verified after independent conformance review
  (reflection_spec_review); endpoint blocker resolved with positive probability
  for both nonzero lobes. Full npm run check passes: 773 tests, five optional
  browser cases skipped; all ten focused path-tracer tests additionally pass with
  MODELER_WEBGPU_BROWSER=1, including both actual GPU suites. Wrapper build and
  six adapter checks pass. Four unaffected focused webapp cases pass; the scene
  integration passes after rebuilding and correcting sample scale notation.
  Visually inspected /tmp/modeler-trace-materials.mdg.png. No biased estimators,
  roughness/transmission shading, additional GPU material storage or DSL changes.

### Scale-based spherical light extension (2026-11-28)

SPEC-0230 supersedes earlier point-only/finite-light deferrals: IR Light and
RenderLight add optional readonly radius:number (missing means0); DSL LIGHT
resolves abs(accumulated scale). Retained playback preserves radius. Raster
backends accept radius and retain point-light shading; the production tracer
samples spherical lights and shows them on primary/delta paths. Existing rule
pruning and bundled scene sources are unchanged.

### Glossiness extension (2026-11-29)

SPEC0290 supersedes the ideal-only glossiness deferral for production tracing:
glossiness1 remains ideal, lower values use single-scattering GGX. Ideal-only
photon/target caches and terminal explicit-material normal maps require gloss1.
No new library API or DSL property is added. Existing authored mirror fixtures
explicitly use1; material default0.5 is unchanged and now produces rough reflection.

- 2026-11-29 — Cross-reference approved SPEC0290 glossiness and cache semantics.


## Smooth transmission amendment

SPEC-0370 supersedes opaque transmission for supported smooth nonmetal glass in
ordinary path tracing and alongside opaque targeted replacement (SPEC0370 RND-R103).
Existing DSL/API remain; photon/BVH-map glass combinations
reject RND-E006. Opaque and raster behavior remain unchanged.

Changelog: 2026-12-01 — Approved SPEC-0370 cross-reference before implementation.


### Fresnel suppression override (2026-12-01)

Approved SPEC0370 RND-R104 adds the explicit false-default artistic option
suppressFresnel. When true, opaque smooth/GGX/direct/target/photon shading uses
normal-incidence F0 instead of angular Schlick Fresnel, with matching diffuse
weights. Existing default behavior and mirror eligibility remain unchanged.

Changelog: 2026-12-01 — Approved companion RND-R104 cross-reference after independent
fresnel_spec_review; public API amendment lives in SPEC0100.
