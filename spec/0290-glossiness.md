---
id: SPEC-0290
title: Path Tracer Glossiness
status: Verified
owners: [core]
created: 2026-11-29
updated: 2026-12-14
---

# SPEC-0290 — Path Tracer Glossiness

## Summary

Honor existing surface-v1 glossiness in production WebGPU tracing with isotropic
GGX single-scattering reflection. Raster shaders and transmission are unchanged.

## Motivation

Stored glossiness currently has no effect; metals and mirrors are always sharp.

## Goals and Non-goals

Rough reflection, direct highlights, deterministic captures and existing diffuse
mixture. No refraction, textures, anisotropy, multiscattering compensation or MIS.

## Terminology

Smooth is glossiness exactly1. Rough alpha=max(.001,(1-glossiness)^2).

## Requirements

- **RND-R082** (MUST) Existing glossiness0..1 MUST control explicit material
  reflection:1 retains the ideal branch, lower values use GGX NDF normal sampling,
  Smith height-correlated G2 and Schlick Fresnel at V.H. PDF is D(N.H)N.H/(4V.H).
  Rejected below-shading/geometric-surface samples return zero without resampling.
  Rough throughput is F*G2*(V.H)/(N.V*N.H), divided by mixture selection q.
  Existing view-Fresnel diffuse weight remains the documented approximation;
  no energy compensation or radiance clamp is added. Legacy diffuse is unchanged.
- **RND-R083** (MUST) Rough specular direct LIGHT contribution MUST evaluate
  F*D*G2/(4N.V*N.L), with existing light PDF/visibility and cosine. Immediate finite
  LIGHT hits following rough scattering MUST be excluded to avoid duplicate NEE;
  environment and emissive geometry remain visible. RNG remains seeded; captures
  remain deterministic. Pure rough metals must receive direct illumination.
- **RND-R084** (MUST) Photon/targeted ideal-mirror caches MUST include only gloss1
  surfaces, including actual chain membership. Rough chains MUST retain ordinary
  transport without broad targeted suppression. Normal-map terminal eligibility MUST exclude explicit gloss<1, including
  F0zero dielectrics, to preserve rough scattering; intended Lambertian fixtures
  explicitly author1. Existing ideal-mirror fixtures/samples MUST explicitly author
  glossiness1 to retain intended appearance/eligibility; default material .5 stays.
- **RND-R085** (MUST) Webapp MUST expose a glossiness comparison scene with sharp
  and rough colored metals, plus glossiness parameter on green tendrils (default1).
  CPU packing/cache-eligibility and independent numerical GGX/actual GPU finite,
  repeatability, direct-metal and changed-image witnesses MUST cover the port.

## Grammar and Interface

No API option or DSL change. Pack material as3vec4: baseColor/reflectivity,
emission/metallicity, glossiness/0/0/0. Existing material default .5 now shades rough.

## Semantics

SPEC-0830 explicitly amends RND-R085 and public-demo prose throughout
this document: named sample sources, collections and manifest resources are
isolated test-owned feature witnesses, not permanent public inventory/design
obligations. Preserve every active rendering, control, loading, failure/race,
seek/export and native integration assertion against those fixtures. The live
gallery instead satisfies RND-R139/RND-R176 for its current registry.

Let V=-incoming, L=outgoing, H=normalize(V+L), positive shading cosines required.
D=a²/(pi*((N.H)²*(a²-1)+1)²). Lambda(c)=.5*(sqrt(1+a²*(1-c²)/c²)-1),
G2=1/(1+Lambda(N.V)+Lambda(N.L)). NDF inversion cosTheta=sqrt((1-u)/(1+(a²-1)u)).
Rough q is1 when the diffuse max-channel weight is0; otherwise clamp(f/(f+d),
.05,.95), using view-Fresnel maxima. This preserves support for Schlick reflection
even at F0=0/normal incidence. Ideal q retains its previous exact formula. Rough event2 is
non-delta; ideal event1 remains delta. Direct-light NEE excludes immediate emitter
hits after non-delta events; subsequent ideal events restore visibility. No MIS.
Track rough events in post-diffuse chains to invalidate ideal suppression coverage.

## IR Mapping

Existing resolved glossiness reaches packed GPU material. No geometry ABI change.

## Errors and Edge Cases

Retain existing material validation. Guard grazing/degenerate half vectors and
zero denominators, return zero for invalid samples. More noise at low sample counts
is expected. GGX single scattering can lose energy at high roughness.

## Acceptance Criteria

Given fixed source/seed, repeated captures match. Changing gloss changes highlights
and reflected scene detail. Ideal caches include sharp surfaces only; rough-only
scenes have zero targets and still render under finite LIGHTs. Exact gloss1 follows
existing ideal transport. Pure rough metal remains illuminated at one interaction.

## Test Plan

R082/083: tagged glossiness.test.ts numerical distribution/finite guards and
GPU glossiness browser witness, independent CPU formula vs GPU evaluation.
R084: tagged cache eligibility regression plus all six existing GPU suites.
R085: tagged packing witness, native comparison/tendrils render controls.
| Requirement | File and tagged title |
| --- | --- |
| RND-R082 | glossiness.test.ts — `[RND-R082] [RND-R084] [RND-R085] packs glossiness and excludes rough ideal-cache targets`; glossiness-browser.mjs through tagged browser test — `[RND-R082] [RND-R083] [RND-R085] evaluates GGX and renders rough metals` |
| RND-R083 | same GPU browser witness, independent formula and finite-light image |
| RND-R084 | same CPU cache witness plus six existing GPU suites |
| RND-R085 | same CPU packing/GPU render witness plus webapp comparison render |

Full npm run check, build, independent conformance and screenshot inspection.

## Parity Notes

Supersedes ideal-only gloss deferral in0220. Existing ideal fixtures explicitly
use1; this is semantic migration, not relaxed image assertions. Source material
records and validation/defaults remain unchanged. No legacy renderer changes.

## Open Questions

Visible-normal sampling/MIS and multiple-scattering compensation are future work.

## Changelog

- 2026-11-29 — Proposed owner-authorized glossiness before implementation.

- 2026-11-29 — Approved under ADR0009 after self-review and independent
  gloss_review: resolved rough q support at F0zero and concrete tagged test map.

- 2026-11-29 — Implemented GGX packing/evaluation/NDF sampling, rough direct NEE,
  delta/non-delta light partition, exact-gloss1 cache eligibility and rough-chain
  suppression protection. Explicit ideal fixtures migrated to1; material default
  stays.5. Added gold comparison and green-tendrils glossiness parameter/default1.
  Independent gloss_review source conformance approved after raw GPU direction/
  PDF/throughput/F0zero/rejection witnesses passed. Final regression checks pending.

- 2026-11-29 — Verified after independent gloss_review conformance approval.
  Full check807passed/11optional skips (type/lint/specs/trace/tests/build), all7
  native GPU suites pass153.8s, new raw GPU GGX direction/PDF/throughput/F0zero/
  rejection guards pass,3focused native UI cases pass plus final comparison/control
  rerun23.4s. Inspected /tmp/glossiness-comparison.png (sharp/glossy/rough left-to-right)
  and glossy green capture. Residual16sample noise remains; single-scattering energy
  loss and no MIS are documented. Every migrated trace sample parses. Evidence
  /tmp/gloss-verified-check.log, gloss-all-gpu-final.log, gloss-gpu-final.log,
  gloss-web.log and gloss-web-final.log. No new untested IDs or orphan tags.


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

- 2026-12-14 — Owner-approved SPEC-0830 fixture-witness amendment, explicitly reviewed: public-demo clauses now require test-owned feature witnesses; active engine/UI semantics and native gates remain enforced. No particular gallery name/design/count is permanent.
