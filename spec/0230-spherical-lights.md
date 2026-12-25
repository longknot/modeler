---
id: SPEC-0230
title: Scale-Based Spherical Lights
status: Verified
owners: [core]
created: 2026-11-28
updated: 2026-12-25
---

# SPEC-0230 — Scale-Based Spherical Lights

## Summary

SPEC-1050 adds optional raster shadow attenuation. PCSS uses the emitter radius to filter visibility while retaining point-light shading. Missing or zero radius keeps a point emitter. The playground explains the optional effect alongside mapped lighting.

Use LIGHT's absolute accumulated scale as spherical emitter radius. Extend the
production path tracer with solid-angle light sampling and visible emitters.

## Motivation

Reuse existing DSL transforms and spike sampling to provide soft shadows and
finite lights in mirrors, without another radius directive or experimental maps.

## Goals and Non-goals

Spherical area emitters, animated radius, deterministic shadows and reflection.
No participating media, roughness, emissive mesh sampling, light caches or MIS.
Do not edit bundled .mdg scenes. Existing positive minsize pruning stays unchanged.

## Terminology

I is the nonnegative RGB light color (point-source intensity); r is radius.
EPS is the existing 1e-4 world-space intersection tolerance.

## Requirements

- **RND-R056** (MUST) LIGHT MUST emit radius=abs(accumulated scale), including
  default radius1 and LIGHT {s 0} radius0, in evaluated and retained animated
  lights. Existing rule-invocation size termination MUST remain unchanged.
- **RND-R057** (MUST) Light and RenderLight MUST accept optional finite nonnegative
  radius, omitted meaning point light. IR/frame validation MUST reject invalid
  radius; frame snapshots MUST retain it without aliasing. Raster backends MUST
  accept radius and keep their existing point-light shading approximation.
- **RND-R058** (MUST) The path tracer MUST sample each spherical light's visible
  solid angle with at most one visibility ray per light at each eligible surface
  hit per image sample,
  preserving point total power, deterministic independent streams and radius0
  behavior. Radius changes MUST reset refinement and be captured in snapshots.
- **RND-R059** (MUST) Spherical emitters MUST be intersectable by camera and mirror
  rays, be hidden by closer geometry, and support multiple lights. Emitter hits
  after diffuse scatter MUST terminate without emission to avoid double counting
  direct light sampling. Nearest emitter intersections MUST block further path
  traversal and other lights' shadow rays, independent of emission contribution.

## Grammar and Interface

LIGHT { x -3 y 6 z 4 s 0.5 R 100 G 95 B 85 }
uses existing syntax only. Add readonly radius?: number to IR Light and RenderLight.
Missing radius in host records means0. DSL output always includes radius. No
renderer options added. Raster appearance stays unchanged. Default DSL scale1
now gives area lights; bundled sources are intentionally untouched by owner choice.

## Semantics

LIGHT applies its body before taking abs(scale); parent scaling is inherited.
LIGHT {s 0} emits even under positive minsize when its containing rule is reached;
a parent rule invoked at zero scale can still be pruned. Position transforms
before s0 remain effective; subsequent translations follow existing zero scale.
Retained playback computes radius from each sampled light frame, not bind pose.

Clamp RGB to nonnegative for transport. For r>EPS, outgoing radiance is
Le=I/(pi*r*r), so total power remains4*pi*I. For a receiver outside the sphere,
sample directions uniformly in the visible cone. With d=center distance,
cmax=sqrt(1-r*r/(d*d)), Le/pdf=2*I/(d*d*(1+cmax)). Trace visibility only to the
sampled near sphere surface. Receivers on/inside the emitter receive no direct
illumination from it. Direct sample below surface normal contributes zero.
For r<=EPS use point illumination (I/d²) and no visible emitter geometry; this
explicit small-radius approximation avoids unstable radiance/intersections.
Use random dimensions5+2*j and6+2*j for light index j; preserve dimensions0..4.

Before geometry shading or escape at each path iteration, find the nearest
emitter with positive effective radius before geometry/far limit. Add its Le only
for a primary ray or immediately after a delta mirror event, then terminate.
After diffuse events terminate with zero emitter contribution because next-event
sampling covers it. Emission from ordinary material geometry is unchanged.
Emitters are outward only: an exit hit from inside terminates with zero radiance.
Other emitter spheres participate in direct shadow visibility; target light is
excluded from that test. Shadows-disabled bypasses direct visibility tests, not
camera/path intersections. Nearest ties use light array order; geometry wins
exact ties. Lights count at most MAX_LIGHTS as before. Trace numeric radius limit
is1e6, matching positions, with atomic RND-E008 rejection above that bound.

## IR Mapping

IR/API light records carry radius. Reuse w in existing GPU lights[j] vec4 for
radius, with no new GPU buffers or uniform size changes. Tracer frame equality
and private capture snapshots include radius. Raster code ignores that field.

## Errors and Edge Cases

Malformed IR radius uses existing IR-E002 (type/domain) or IR-E003 (nonfinite)
validation. Malformed frame radius
is RND-E008. Existing evaluator finite-scale checks apply. Negative accumulated
scale becomes positive radius. No changes to minsize, recursion or depth limits.

## Acceptance Criteria

Given minsize0.1, a reached LIGHT {s0} emits radius0; a called rule at s0 is pruned.
Given an animated LIGHT scale, retained and reference evaluation agree at seeks.
Given a blocker between receiver and extended emitter, progressive direct samples
contain partial visibility; radius0 produces a hard shadow instead.
Given a mirror facing a spherical light, its reflection is visible only when the
interaction budget permits and no nearer geometry blocks that reflected ray.

## Test Plan

| Requirement | Evidence |
| --- | --- |
| RND-R056 | test/conformance/lighting/radius.test.ts — scale, zero/minsize, retained seek parity |
| RND-R057 | same — frame/IR invalid and snapshot cases; existing raster regressions |
| RND-R058 | test/conformance/pathtracer/browser.test.ts — actual GPU cone/power vectors, penumbra, reset/capture |
| RND-R059 | same — multi-light visibility, geometry occlusion, mirrored emitter, diffuse exclusion |

Plan: approve after independent review; write failing tagged tests; carry radius
through shared records/evaluation/animation/validation; reuse spherical sampling
and intersection in production WGSL; full check and required GPU/browser checks;
independent conformance review; record evidence and Verified status.

## Parity Notes

Raster shading remains a point-light approximation. DSL ray-traced legacy scenes
may change shadows because default scale1 now defines radius1. This intentional
change is owner approved; no bundled scene edits or pruning exemptions.

## Open Questions

None for this delivery. Separate shadow budgets and caches remain future work.

## Changelog

- 2026-11-28 — Proposed owner-authorized scale-based emitters with unchanged
  minsize semantics and bundled sources; reuse existing spike light equations.

- 2026-11-28 — Approved under ADR-0009 after self-review and independent
  spherical_light_review: bounded scope, power normalization, last-event emitter
  accounting, retained playback and explicit compatibility/edge cases reviewed.

- 2026-11-28 — Clarify per-hit visibility-ray bound per independent review;
  self-reviewed and approved before transport implementation.

- 2026-11-28 — Implemented then Verified after independent conformance review
  (spherical_light_review), full npm run check (776 passed, six optional browser
  cases skipped), actual spherical GPU vectors/images/accounting/reset/capture
  (/tmp/lights-gpu.log), both existing GPU suites (/tmp/lights-gpu-regressions.log),
  and all five required-WebGPU wrapper checks (/tmp/lights-web-browser.log).
  Retained seek spy confirms no evaluator calls; wrapper build/six adapter cases
  and final lint pass. No scene source or pruning edits. Tiny radius approximation
  and raster point approximation remain explicit; no denoising/suppression added.
- 2026-12-25 — SPEC-1050 adds optional raster shadow attenuation. PCSS uses the emitter radius to filter visibility while retaining point-light shading. Missing or zero radius keeps a point emitter. The playground explains the optional effect alongside mapped lighting.
