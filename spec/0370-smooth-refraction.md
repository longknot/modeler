---
id: SPEC-0370
title: Smooth dielectric refraction
status: Verified
owners: [core]
created: 2026-12-01
updated: 2026-12-14
---

# Smooth dielectric refraction

## Summary

Implement clear smooth dielectric camera-path transport using existing transmission/ior.

## Motivation

Authored glass currently renders opaque despite material metadata existing.

## Goals and Non-goals

Support closed non-overlapping objects in air, analytic BALL and consistently outward
wound closed triangle meshes, including cameras inside one object. No nested/overlapping
media, absorption tint, dispersion, rough glass or dedicated refractive caustic
estimation. Topology is an
authoring precondition, not automatically validated. Shadow rays remain opaque.

## Terminology

eta is incident IOR divided by transmitted IOR; outside is air with IOR1.

## Requirements

- **RND-R099** (MUST) Tracer material packing MUST retain transmission and IOR in
  lanes9/10 of the existing12float record, without changing opaque records (both
  lanes stay zero when transmission=0) or mutating input. Positive transmission
  MUST reject rough (glossiness!=1), metallic (metallicity!=0), or IOR>4 materials
  with RND-E006. Existing material validation requires IOR>=1.
- **RND-R100** (MUST) Positive transmission MUST use exact unpolarized dielectric
  Fresnel from IOR and oriented geometric normal, ignoring authored reflectivity
  for this material. Incoming/outgoing ratio MUST invert on exit, with total internal
  reflection forcing reflection. Selection probabilities MUST be F for reflection,
  (1-F)*transmission for refraction and (1-F)*(1-transmission) for diffuse. Corresponding
  throughput factors MUST be1, eta^2 (radiance transport), and baseColor. Refraction
  is untinted. Opaque reflection/glossiness behavior MUST remain unchanged.
- **RND-R101** (MUST) Transmitted paths MUST cross the surface with correct origin
  offset, consume one interaction per boundary, and see emission/environment like
  ideal reflection. Transmission MUST have a distinct event and MUST NOT count as
  mirror-chain cache transport. Any scene with positive transmission combined with
  photon mapping or BVH normal maps MUST reject
  RND-E006 before upload acceptance. Rejected upload MUST preserve the last accepted
  scene. Ordinary stochastic transport, opaque shadow rays and seeded capture
  determinism MUST remain effective. No refractive point-light caustics promised.
- **RND-R102** (MUST) Verification MUST include GPU Fresnel/direction/throughput
  probes (normal/oblique/critical/inside/IOR1), actual BALL and closed-mesh transmission
  with an emissive/background target, opaque comparisons and repeat captures. A glass
  sample MUST include a lit floor, contrasting backdrop, opaque reference objects
  and separated glass objects with nonempty finite geometry, and document interaction budget and unsupported lighting/media, and the
  VS Code bundled engine MUST be refreshed only after full engine checks pass.
- **RND-R103** (MUST) Targeted replacement MUST accept supported smooth glass when
  photon mapping and BVH normal maps are disabled. Glass MUST remain excluded from
  the mirror target registry; connection visibility MUST treat glass as an occluder.
  Ordinary finite-LIGHT transport with any glass reflection or transmission since
  the latest sampled diffuse continuation MUST bypass both registered replacement
  suppression and broad suppression switches. An opaque mirror later in that same
  segment MUST NOT restore suppression. Each sampled diffuse continuation MUST
  reset segment eligibility, allowing existing opaque-mirror replacement afterward.
  Glass camera prefixes, environment/material emission, candidate-zero equivalence,
  seeded determinism and opaque-only replacement MUST retain their existing behavior.
  Combining targets with BVH maps MUST NOT bypass the glass/map rejection.

- **RND-R104** (MUST) WebGPUPathTracerOptions MUST accept suppressFresnel:boolean,
  default false; malformed nonboolean values MUST reject RND-E008 before platform
  acquisition. False/omission MUST retain existing output. True MUST replace opaque
  Schlick reflection F with authored normal-incidence F0 (including metallic color),
  in smooth/rough scattering, direct GGX, targeted connection weights and photon
  baking. The matching diffuse weight MUST use the same F. For smooth glass, true
  MUST set dielectric reflection probability to zero except total internal reflection
  (TIR), where it MUST remain one. Transmission, partial-transmission diffuse weights
  and branch PDFs MUST use the resulting F; Snell directions, eta² transport, IOR1,
  offsets, authored mirror strength, emission and existing admission limits remain.
  Webapp and VSCode ray settings MUST expose an unchecked-by-default checkbox named
  Suppress Fresnel, explain glass/grazing reflection suppression and retained TIR,
  and recreate/recompile the backend on changes for preview and PNG capture. Toggling
  MUST preserve source, chosen renderer/other quality controls and open VSCode backend
  overlay. Raster behavior MUST remain unchanged; this is an artistic override.

## Grammar and Interface

DSL unchanged: MATERIAL { transmission 1 ior 1.5 glossiness 1 } BALL.
WebGPUPathTracerOptions adds readonly suppressFresnel?: boolean (default false).

## Semantics

SPEC-0830 explicitly amends RND-R102 and public-demo prose throughout
this document: named sample sources, collections and manifest resources are
isolated test-owned feature witnesses, not permanent public inventory/design
obligations. Preserve every active rendering, control, loading, failure/race,
seek/export and native integration assertion against those fixtures. The live
gallery instead satisfies RND-R139/RND-R176 for its current registry.

cosI=clamp(-dot(incoming,N),0,1), N points into incident medium; eta is1/ior entering
and ior exiting. sinT2=eta²*(1-cosI²); if sinT2>=1 use F1 (except IOR1, F0).
Otherwise cosT=sqrt(1-sinT2), F=(Rs²+Rp²)/2 with exact dielectric amplitudes.
Probabilities partition unity; sample one lobe with the existing seeded choice.
Directions use Snell's law; geometric normals avoid invalid smooth-normal crossings.
Direct diffuse weight is (1-F)*(1-transmission)*baseColor. Glass reflectivity is
IOR-controlled; metallicity and rough transmission are explicitly unsupported.

Targeted mode estimates only existing opaque one-mirror connections. Its visibility
rays stop at glass; there is no refractive connection solver. Track eligibility of
specular transport since the most recent sampled diffuse continuation: any glass
specular event (including Fresnel reflection/TIR) invalidates suppression until the
next diffuse continuation. A diffuse component on partial-transmission glass may
serve as a receiver for an opaque mirror connection, using its existing diffuse
weight; the glass itself never becomes a target. This permits ordinary noisy
refractive paths but adds no dedicated caustic estimator. Photon/maps remain rejected,
including combinations with targets; validation MUST check every enabled mode.

With suppressFresnel true, glass first checks IOR1 and the TIR condition as before,
then returns F=0 for all non-TIR interfaces. This overrides RND-R100's exact Fresnel
probability only when explicitly selected. Opaque F0=mix(reflectivity,baseColor,
metallicity) replaces Schlick at every cosine, overriding the angular term in
SPEC0220/0290. Perfect mirrors remain mirrors. Photon bake and camera shading MUST
receive the same immutable option. No new cache eligibility or media support.

## IR Mapping

Existing material table reaches packScene; no IR version change. GPU record stride12.

## Errors and Edge Cases

IOR1 transmits without reflection, including grazing incidence. Total internal
reflection never normalizes a zero vector. IOR1..4 bounds keep eta weights finite.
Open/reversed/nested geometry has no supported physical interpretation in this milestone.

## Acceptance Criteria

Given smooth glass surrounding an emissive target
When captured with sufficient boundary interactions
Then target is visible through BALL/mesh while opaque comparison blocks it

Given entry and exit through parallel glass boundaries
When both transmit
Then direction and eta weighting cancel at normal incidence

Given a glass interface or opaque material with grazing-angle reflection
When Suppress Fresnel is enabled
Then non-TIR glass transmits without Fresnel reflection, opaque reflection uses F0,
and TIR still reflects; disabling restores the original seeded image

Given targeted replacement and a scene containing smooth glass and opaque mirrors
When a diffuse-to-emitter specular segment includes glass, before or after a mirror
Then its ordinary radiance survives all suppression flags; glass is never a target

Given a later diffuse continuation followed only by opaque mirrors
When targeted replacement is enabled
Then the existing mirror replacement/suppression behavior resumes

## Test Plan

| Requirement | Test |
| --- | --- |
| RND-R099 | test/conformance/pathtracer/refraction.test.ts and test/conformance/pathtracer/glass-fixture.test.ts — packing/admission |
| RND-R100 | scripts/refraction-browser.mjs — GPU interface/scatter probes |
| RND-R101 | refraction.test.ts + refraction-browser.mjs — admission/capture/determinism |
| RND-R104 | fresnel-suppression.test.ts validation; scripts/fresnel-suppression-browser.mjs GPU math/finite/TIR/rough+smooth/capture/photon option; webapp and extension actual toggle/recompile/export tests |
| RND-R103 | refraction.test.ts admission/registry; scripts/glass-targets-browser.mjs actual GPU path-segment, glass/mirror mixed captures, reset, candidate-zero/determinism, rejection and opaque regressions |
| RND-R102 | refraction-browser.mjs + glass-studio-browser.mjs + refraction.test.ts studio geometry/position/nonoverlap + extension sync evidence |

## Parity Notes

No legacy parity claim. Supersedes transmission-opaque deferral in SPEC0220/0290
only for explicitly supported smooth nonmetal materials.

## Open Questions

None for this milestone. Medium stacks, rough transmission and caustics deferred.

## Changelog

- 2026-12-01 — RND-R104 Verified after independent fresnel_conformance_review
  with no remaining findings: clean native NVIDIA GPU run exits0, full engine
  875pass/19optional skips, actual webapp checkbox/source/settings/image test passes
  without skips. Initial successful GPU assertions encountered owned-profile
  cleanup failure; guarded cleanup retry succeeded and clean full GPU rerun passed.
  See implementation handover for final extension package/browser/host evidence.

- 2026-12-01 — RND-R104 implemented after tagged validation tests failed then
  passed. Full engine check875pass/19optional skips; public option reaches both
  camera and independent photon pipeline. Native GPU assertions cover glass/opaque/
  rough/partial/TIR/IOR1 math and default/false/true deterministic captures. Webapp
  build and actual checkbox/source/settings/image test pass. Final clean native GPU
  and refreshed extension package/browser/host evidence pending in handover.

- 2026-12-01 — Approved RND-R104 under ADR-0009 after independent
  fresnel_spec_review and author checklist self-review: bounded false-default
  artistic semantics, explicit TIR and consistent shared weights/bake options,
  preacquisition validation and observable host lifecycle/capture tests.

- 2026-12-01 — Proposed owner-requested Fresnel suppression artistic override
  (RND-R104). Global false-default boolean, opaque F0 retained, glass non-TIR F=0,
  consistent diffuse/PDF/direct/cache math, retained TIR and host settings toggles.

- 2026-12-01 — Mixed targeted/ordinary glass implemented and Verified after
  independent glass_targets_conformance_review (no findings). Full engine check
  873pass/18optional skips. Native NVIDIA production trace probes preserve glass
  transmission, entering Fresnel and TIR before/after mirrors under registered and
  broad suppression; opaque control/diffuse reset pass against direct baseline.
  BALL/BOX prefix/emission/environment captures, K0/determinism, registry and atomic
  photon/maps/rough rejection pass, as does existing target GPU regression suite.
  Actual webapp glass sample targeted/stochastic preview passes and is visually
  inspected; webapp build passes. See IMPLEMENTATION_STATUS.md for bundle evidence.

- 2026-12-01 — Approved mixed-target amendment under ADR-0009 after independent
  glass_targets_spec_review and author checklist self-review: observable admission,
  registry and complete segment suppression rules; explicit diffuse reset, no
  refractive connection solver, all enabled unsupported modes validated.

- 2026-12-01 — Proposed owner-requested mixed targeted/ordinary glass transport
  (RND-R103). Preserve opaque target membership/visibility; exempt all glass specular
  segments from suppression, reset on diffuse, retain photon/maps rejection. Plan:
  tagged CPU admission/registry tests first; GPU production trace fixtures for glass
  reflection/transmission before/after mirrors, diffuse reset and opaque control;
  backend captures/rejection, full check, webapp build, extension sync/package smoke.

- 2026-12-01 — Studio sample implemented: two separated glass balls, three opaque
  colored props, gridded floor, striped lightly emissive backdrop and two area lights.
  Repeat helpers isolate turtle transforms to preserve scene framing. Core full check
  872pass/17optional skips; final focused geometry/position/nonoverlap and typecheck
  pass. Native NVIDIA capture mean brightness213.6/255,7298colored pixels; image
  /tmp/glass-studio.png visually inspected. No transport/extension changes.


- 2026-12-01 — Approved RND-R102 studio sample amendment under ADR-0009 after
  independent glass_scene_review and self-review. Add actual GPU image/brightness
  evidence and keep fixture/wrapper sample synchronized.


- 2026-12-01 — Proposed RND-R102 sample enhancement: bright studio floor/backdrop,
  contrasting stripes, opaque reference objects and separated glass spheres, with
  strong finite-area lights and a mildly emissive backdrop to make bending visible.
  Keep documented opaque shadows/no caustics; no engine transport changes.


- 2026-12-01 — Implemented and Verified after independent refraction_conformance_review.
  Core full checks871pass/17optional skips; native NVIDIA probes and BALL/BOX opaque0
  versus glass252 captures, determinism and atomic rejection pass. Webapp build,
  refreshed extension24unit/25requirements, native glass-preview browser and isolated
  VSCode host pass. Actual sample compile verified against refreshed archive.


- 2026-12-01 — Approved under ADR-0009 after independent refraction_spec_review
  and spec-authoring self-review; scope/error/transport and test plan are explicit.


- 2026-12-01 — Drafted owner-authorized smooth-glass milestone. Plan tagged tests
  first, packing/sampling/event changes, GPU probes and captures, full check then
  extension engine sync/package/browser/host. Strict rejection avoids biased caches.

- 2026-12-03 — Path-only verification integration after the existing workspace
  sample-folder reorganization: The workspace now stores trace-glass.mdg under webapp/public/samples/pathtracer/. The conformance fixture reader follows that location; exact source equality with the glass fixture and every material/geometry assertion remain unchanged.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved SPEC-0830 fixture-witness amendment, explicitly reviewed: public-demo clauses now require test-owned feature witnesses; active engine/UI semantics and native gates remain enforced. No particular gallery name/design/count is permanent.

- 2026-12-14 — SPEC-0830 updates current test-plan paths to isolated library regressions; historical location entries remain in prior changelog evidence.
