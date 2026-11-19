---
id: SPEC-0200
title: Backend-Independent Surface Materials
status: Draft
owners: [core]
created: 2026-11-19
updated: 2026-11-19
---

# SPEC-0200 — Backend-Independent Surface Materials

## Summary

Defines a proposed explicit material model shared by raster and tracing
backends: base color, roughness, metallic and emission. Existing RGBA and generic
weight channels keep their current semantics. Material state belongs to DSL
evaluation and geometry; the renderer interprets the resulting surface values.
This companion to [SPEC-0190](0190-webgpu-path-tracer.md) separates material
authoring/transport from ray traversal, sampling and GPU work organization.
It remains Draft; the interface and integration decisions below precede any
implementation approval.

## Motivation

Current vertices carry position, normal, RGBA, four generic weights and one
bone index. Their final appearance is shader-defined: weights can select hue
or the wrapper's lighting branch, but neither a grey color nor a Phong
highlight specifies a metal or a reflective surface. Tracing needs an explicit
way to distinguish a matte object, polished plastic, a metal disc and an
emitting surface. These meanings should not change when the host switches
between rasterization and tracing.

The owner's older raytracer has explicit material coefficients and refraction
state. Its separation of material data from ray-processing passes is useful
evidence. This proposal uses a compact metallic/roughness model instead of
independent diffuse/reflection coefficients, with glass reserved for a later
extension.

## Goals and Non-goals

**Goals**

- Stable material meanings independent of backend and shader language.
- Explicit authoring, inheritance and resolved per-surface values.
- Smoothly varying material properties across generated geometry.
- Existing-source compatibility and explicit unsupported-backend behavior.
- A shared basis for future reflective shading and geometry emission.

**Non-goals**

- Implementing the raytracer, a microfacet BRDF, or raster PBR shaders here.
- Reassigning u/v/H/L, changing existing RGBA operations or treating generic
  weights as bone-blending coefficients.
- Glass/transmission, configurable refractive index, volume absorption,
  subsurface scattering, clearcoat, anisotropy, textures or normal maps.
- Defining material tables, a shader graph, glTF import/export or new STL colors.
- Treating emission automatically as an evaluated LIGHT command.

## Terminology

| Term | Meaning |
| --- | --- |
| Legacy surface | Geometry with no explicit material opt-in; existing shader behavior applies. |
| Explicit surface | Geometry opting into metallic-roughness-v1 semantics. |
| Base color | Linear RGB diffuse color for nonmetals, and normal-incidence reflection color for metals. |
| Roughness | Scalar controlling the spread of the specular reflection. |
| Metallic | Scalar blending dielectric and conductor responses, not reflection strength. |
| Emission | Nonnegative linear RGB radiance leaving the surface independently of illumination. |
| Material patch | Authored overrides inherited along a turtle/rule frame. |
| Resolved material | Complete validated values evaluated at an emitted vertex/surface. |

## Requirements

- **MAT-R001** (MUST) An explicit material MUST expose baseColor, roughness,
  metallic and emission with the meanings, domains and defaults below, without
  assigning additional meanings to the existing generic weight channels.
- **MAT-R002** (MUST) A scene with no explicit material authoring MUST preserve
  its existing evaluated geometry attributes and default raster image behavior;
  adding this feature MUST NOT opt existing scenes into new shading implicitly.
- **MAT-R003** (MUST) Material authoring MUST use explicit named properties,
  resolve numeric literals and numeric parameter references deterministically,
  and report malformed or invalid input as diagnostics rather than throwing.
- **MAT-R004** (MUST) Material state MUST inherit and restore with the frame
  scoping rules below, without mutation of parent frames or captured snapshots.
- **MAT-R005** (MUST) Resolving a material MUST preserve original color/weight
  attributes and apply the base-color fallback and property-assignment rules
  below without a hidden hue or lighting transformation.
- **MAT-R006** (MUST) Geometry generation MUST retain resolved materials on
  isosurfaces, vertex-built triangles and line/profile/cap geometry, using the
  interpolation and discrete material-model policy settled before approval.
- **MAT-R007** (MUST) A backend receiving explicit materials MUST either
  declare and implement their model or reject their use with RND-E006; it MUST
  NOT silently ignore material attributes or render them as legacy surfaces.
- **MAT-R008** (MUST) Material geometry data MUST obey the shared layout,
  finiteness, accepted-value snapshot and atomic-rejection guarantees, including
  reused-array mutation and in-flight captures.
- **MAT-R009** (MUST) Changes in accepted material values MUST invalidate
  shading/progressive accumulation without requiring position topology or
  acceleration-bound changes when positions and bones remain identical.
- **MAT-R010** (MUST) Material evaluation and sampling MUST be deterministic
  for fixed source, parameters, seed and explicit scene time; time-varying
  material values MUST NOT be misclassified as bone-only animation.
- **MAT-R011** (MUST) Material alpha/coverage MUST remain distinct from
  transmission, and the initial explicit profile MUST remain opaque to traced
  visibility rays regardless of output alpha.
- **MAT-R012** (MUST) Emission MUST be transported independently from base
  color, scene lights and exposure, and MUST NOT synthesize LIGHT outputs or
  change their order/count.
- **MAT-R013** (MUST) Material-only changes MUST preserve position/normal/bone
  buffers and STL bytes when the execution plan is unchanged; when material
  animation requires a different plan, world-posed geometry MUST remain
  equivalent under SPEC-0160's reference-conformance rules rather than requiring
  identical bind-space buffers or cross-plan STL bytes.
- **MAT-R014** (MUST) Every implemented material profile MUST provide tagged
  numerical and real-device shading tests; transport-only tests MUST NOT claim
  visual material conformance.

## Grammar and Interface

### Proposed authoring syntax

The proposed inline form is a shape item, not an implicit interpretation of
existing transforms or weights:

```text
rule DISC {
  MATERIAL {
    basecolor 0.9 0.9 0.9
    roughness 0.1
    metallic 1
    emission 0 0 0
  }
  // Invoke the scene's disc geometry here.
}
```

```ebnf
material_item = "MATERIAL" , "{" , { material_property } , "}" ;
material_property = "basecolor" , scalar , scalar , scalar
                  | "roughness" , scalar
                  | "metallic" , scalar
                  | "emission" , scalar , scalar , scalar ;
scalar = signed_number | param_ref ;
```

MATERIAL follows built-in command case handling; property names are lowercase
and case-sensitive. Whitespace/comments separate values; commas and units are
not accepted. A property occurs at most once per block; later blocks may
override earlier blocks. Only finite numeric parameters are valid, using the
existing parameter resolver rather than introducing a text preprocessor.
An empty block opts into explicit material defaults. The block updates the
current frame for subsequent items in its enclosing shape.

This is a proposed new reserved shape item. Before approval, review existing
rule-name compatibility and specify whether MATERIAL-name declarations are
rejected/reserved or whether different syntax avoids the collision. Material
blocks in drawable bodies, repeat transform lists and non-geometry passes also
need an explicit grammar/evaluator policy; they must not accidentally be parsed
as rule calls or treated as additive numeric transforms.

### Logical types

```ts
export interface SurfaceMaterial {
  readonly model: 'metallic-roughness-v1';
  readonly baseColor: readonly [number, number, number];
  readonly roughness: number;
  readonly metallic: number;
  readonly emission: readonly [number, number, number];
}

export interface MaterialPatch {
  readonly baseColor?: readonly [number, number, number];
  readonly roughness?: number;
  readonly metallic?: number;
  readonly emission?: readonly [number, number, number];
}

// Proposed additions; not current runtime fields or exports:
// Frame.material?: MaterialPatch
// GeometryBuffers: optional resolved material attributes/model metadata
// BackendCapabilities: explicit supported-material-model metadata
```

An absent material patch means legacy mode. Presence, including an empty patch,
opts into the explicit profile. These are semantic types; this Draft does not
freeze GPU buffer packing, integer IDs or a material-table ABI. Per-vertex
attributes can represent gradients. Constant materials may be deduplicated
internally as long as that does not force interpolation of categorical IDs or
change resolved surface values. Public exports require SPEC-0100 amendments.

## Semantics

### Property model

| Property | Domain | Default after explicit opt-in |
| --- | --- | --- |
| baseColor | Three finite linear RGB components in [0,1] | clamp(current frame RGB,0,1), without weight-driven hue |
| roughness | Finite scalar in [0,1] | 0.5 |
| metallic | Finite scalar in [0,1] | 0 |
| emission | Three finite nonnegative linear components, representable in f32 | [0,0,0] |

Emission may exceed1; it is not an 8-bit display color. Finite JS inputs that
cannot be stored as finite f32 are invalid. Intermediate rendering arithmetic
still requires the backend's separately specified numerical safeguards.
Explicit out-of-domain properties fail validation; they are not silently
clamped. The base-color fallback clamps because existing RGB accumulators are
not restricted to [0,1]; original RGB is preserved unchanged alongside it.

This model is inspired by the
[glTF metallic/roughness material](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#metallic-roughness-material),
not a promise of glTF interchange or identical defaults. Our emission permits
HDR values, and our legacy alpha convention remains separate.

At metallic0, baseColor describes diffuse reflectance and the dielectric
normal-incidence specular reflectance is fixed at0.04 (equivalent to IOR1.5
against air). At metallic1, baseColor describes the conductor's normal-incidence
reflection color and the diffuse component is zero. Intermediate metallic
values blend those responses; they do not mean semitransparent metal.
Roughness determines reflection spread, not a standalone reflection weight.
The renderer must balance reflected energy rather than independently adding
unbounded diffuse and specular coefficients. Exact BRDF sampling, masking,
Fresnel approximation and treatment of roughness0 belong to an approved
renderer material profile, not to generic weights or DSL evaluation.

Examples of proposed values, not image reference oracles:

| Surface | baseColor | roughness | metallic | emission |
| --- | --- | --- | --- | --- |
| Polished silvery disc | [0.9,0.9,0.9] | 0.1 | 1 | [0,0,0] |
| Red plastic | [0.7,0.03,0.02] | 0.3 | 0 | [0,0,0] |
| Matte grey | [0.4,0.4,0.4] | 0.9 | 0 | [0,0,0] |
| Emitting orange surface | [0,0,0] | 0.5 | 0 | [4,1,0.1] |

### Inheritance and compatibility

A material block assigns properties; it does not add to their previous values.
Omitted properties inherit earlier authored overrides. An omitted baseColor
remains a live fallback to the current RGB at emission, rather than freezing
the color when MATERIAL was first encountered. Once baseColor is assigned,
later legacy RGB changes do not tint it. Existing RGBA and u/v/H/L values still
accumulate and are available unchanged to custom shaders and legacy surfaces.

Rule calls inherit a deep copy of material state and follow existing call
scope; an override in a called rule does not leak back to its caller. PUSH/POP
save and restore patches; RESET clears explicit material state to legacy mode.
Snapshots and geometry buffers own independent copies of their accepted values.
Position/orientation/scale and bone transforms do not themselves change material
values. Repetition repeats an assignment; it does not distribute roughness or
metallic by the repeat divisor.

Existing scenes produce no new material opt-in or changes to shader branches.
On an explicit surface, generic weights carry their original values but do not
implicitly tint baseColor, select the webapp's H-driven lighting branch or become
roughness/metallic. This is a deliberate author-controlled shading boundary.
Supporting explicit materials does not require changing legacy shader images.

### Geometry, interpolation and animation

Material values belong to the emitted surface, not screen pixels. A rasterizer
interpolates continuous vertex attributes perspective-correctly; a raytracer
uses the hit triangle's barycentric coordinates. Base color, roughness,
metallic and emission interpolate component-wise before BRDF evaluation, in
linear space. Material-model tags and integer IDs are never interpolated.

Before approval, freeze representation and rules for triangles crossing
legacy/explicit state, line endpoint interpolation, profile-local versus sweep
overrides, caps and adaptive-isosurface emission. Do not invent those rules by
observing whichever behavior a new builder happens to produce. Existing line
color/weight arithmetic alone does not define material-patch composition.

The same applies to material-bearing FRAME tracks: capture, sparse inheritance,
interpolation and track composition must be specified before supporting material
animation. Prefer replacement/override semantics for absolute material values,
rather than copying additive RGBA track composition. No implicit t is added.
Any animated material attribute invalidates the current rigid-only certificate
unless a separately approved GPU material-update path handles it. It must take
the conservative reference/geometry path, rather than freezing the material or
silently treating it as a bone transform. Static materials must not by themselves
force mesh regeneration during pure bone or camera animation.

If animated materials select the CPU fallback, its world-space buffers and
identity bone bindings may differ from retained bind geometry. Compare the
posed surface using SPEC-0160's position/normal tolerances and exact triangle
order; do not require cross-plan STL byte equality despite valid Float32
rounding differences. For a fixed execution plan, material-only changes leave
positions, normals, bone assignments and STL bytes exact.

### Renderer responsibilities

Transporting a material and implementing its shading are separate milestones.
Before implementation, extend SPEC-0130 with model capability discovery and
geometry validation; choose how ModelerView preflights described and legacy
injected backends so explicit materials cannot be silently dropped. No existing
capability currently promises metallic-roughness-v1. Unsupported explicit use
must reject RND-E006 before replacing accepted GPU geometry, while retaining
SPEC-0100's established CPU-first compile/error state and STL availability.

Raster material shaders may approximate reflection using separately specified
lighting/environment data; this spec does not promise scene-object reflections
from the raster backends. A tracing material profile specifies actual reflected
paths and sampling. Both interpret the same roughness/metallic/emission data.
Cross-backend pixel equality is not required.

Emission contributes outgoing radiance when a ray hits an emitting surface.
That does not automatically make the surface an efficiently sampled area light.
Area-light selection and multiple-importance sampling need renderer approval;
do not insert emission into the evaluator's four-element light list. A raster
profile may display emission without using it to light neighboring geometry.
Exposure/tone mapping occur after lighting in the backend and do not modify
authored or transported emission.

Alpha keeps the existing `clamp(1+A,0,1)` output convention in this revision.
It does not control index of refraction, glass transmission or path branching.
All initial explicit surfaces are opaque to visibility rays. Which visible
compositing modes eventually use alpha is a separate rendering decision.

## IR Mapping

Proposed pipeline: material shape item and source spans -> lowered material
patch operation -> frame patch snapshots -> resolved geometry attributes ->
renderer surface inputs. Preserve existing RGB, weight, position, normal and
bone arrays. Use one shared property-validation/default-resolution definition
across evaluation, geometry and renderer admission instead of implementing
different defaults in each shader.

No material values are graphics handles, and DSL/IR evaluation acquires no GPU
resources. New optional public frame/geometry fields, validation and import/
export behavior require amendments to SPEC-0030/0035/0040/0050/0100/0130. Grammar
and animation/profile amendments also affect SPEC-0010/0070/0125/0126/0160.
Only those actually needed by an approved first-delivery scope should change;
the existing approved contracts remain authoritative until amended.

SPEC-0190 retains its current diffuse-only draft profile until its integrator
is explicitly amended and reviewed for this model. A cross-reference is not
approval for glossy paths or emissive geometry. Backend module organization,
wavefront versus single-kernel execution and BVH algorithms are independent
of this data model.

## Errors and Edge Cases

Proposed material diagnostics, owned by the new MAT area:

| Code | Meaning |
| --- | --- |
| MAT-E001 | Malformed material block, property name, arity or duplicate property; include source span. |
| MAT-E002 | Material value is nonnumeric, nonfinite, outside its domain or not finitely representable in f32. |
| MAT-E003 | Invalid/inconsistent material layout or unresolved material-model boundary in supplied data. |

Parameter declaration/reference failures retain existing PARAM diagnostics;
once a numeric reference resolves, its material-domain validation is MAT-E002.
Parsing/lowering/evaluation/geometry report diagnostics as values through their
existing result types. Renderer submission maps malformed material data to
RND-E008 and unsupported models to RND-E006; capture failures remain RND-E005.
Error phase precedence and reservation conflicts must be fixed with the grammar
before approval. No parser exception or silent material fallback is permitted.

Tests must cover empty blocks/geometry, duplicate properties, unknown/reserved
fields, inherited versus assigned baseColor, zero/one bounds, HDR emission,
NaN/Infinity/overflow, source-span diagnostics, reused-buffer mutation,
categorical model boundaries and unsupported legacy injected backends.

## Acceptance Criteria

```gherkin
Given an existing scene using only RGBA and generic weights
When the material feature is available but no material block is authored
Then its geometry attributes and legacy raster pixels remain unchanged

Given an explicit material with metallic1 and roughness0.1
When geometry is evaluated and sampled by a material-capable backend
Then the surface carries the authored color as conductor reflectance
And the generic weight channels are unchanged

Given an inherited patch without an assigned baseColor
When RGB changes before vertex emission
Then baseColor resolves from that vertex's current RGB
When a nested rule assigns baseColor and returns
Then the caller's inherited patch and RGB remain unchanged

Given a valid HDR emission value and the same evaluated scene lights
When geometry is emitted and inspected
Then its emission preserves the value above1
And no new LIGHT entry is generated

Given explicit material geometry and an unsupported backend
When the modeler attempts GPU submission
Then RND-E006 is reported without replacing accepted GPU geometry
And CPU compile/STL state follows the established API contract

Given a material-only change with fixed geometry and bones
When it is accepted by a progressive tracer
Then accumulated shading resets
And the position topology and acceleration bounds remain reusable
```

## Test Plan

Planned tagged tests; none are claimed to exist for this Draft.

| Requirement | Planned file and tagged title |
| --- | --- |
| MAT-R001 | `test/conformance/materials/model.test.ts` — `[MAT-R001] validates material domains and explicit defaults` |
| MAT-R002 | `test/conformance/materials/compatibility.test.ts` — `[MAT-R002] preserves legacy attributes and raster pixels` |
| MAT-R003 | `test/conformance/materials/language.test.ts` — `[MAT-R003] parses named properties and resolves numeric parameters with diagnostics` |
| MAT-R004 | `test/conformance/materials/evaluator.test.ts` — `[MAT-R004] inherits restores and snapshots independent frame patches` |
| MAT-R005 | Same — `[MAT-R005] assigns absolute properties and resolves live RGB fallback without hue` |
| MAT-R006 | `test/conformance/materials/geometry.test.ts` — `[MAT-R006] carries materials through triangles profiles caps and isosurfaces` |
| MAT-R007 | `test/conformance/materials/backend.test.ts` — `[MAT-R007] rejects explicit models unsupported by the selected backend` |
| MAT-R008 | Same — `[MAT-R008] snapshots material arrays and rejects invalid replacements atomically` |
| MAT-R009 | `test/conformance/materials/invalidation.test.ts` — `[MAT-R009] resets shading on material changes without acceleration work` |
| MAT-R010 | `test/conformance/materials/animation.test.ts` — `[MAT-R010] reproduces material sampling and rejects unsafe rigid-only reuse` |
| MAT-R011 | `test/conformance/materials/browser.test.ts` — `[MAT-R011] keeps output alpha separate from opaque ray visibility` |
| MAT-R012 | `test/conformance/materials/emission.test.ts` — `[MAT-R012] preserves independent HDR emission without synthesizing lights` |
| MAT-R013 | `test/conformance/materials/api.test.ts` — `[MAT-R013] preserves plan-local buffers and equivalent posed geometry across fallback` |
| MAT-R014 | `test/conformance/materials/browser.test.ts` — `[MAT-R014] validates the implemented profile on a real graphics device` |

Before approval, freeze geometry/animation policies and map each to executable
fixtures. CPU tests prove resolution/interpolation and transport; backend image
tests prove shading under their approved renderer profile. Initial visual
fixtures should compare a grey dielectric and metal under the same explicit
environment, a roughness ramp and visible HDR emission. Define analytical/CPU
references and tolerances in the renderer profile rather than blessing a first
implementation screenshot. Device absence is an explicit skip, not proof.

Implementation plan after approval: amend the owning contracts; add failing
language/model/compatibility tests; implement shared state/validation/resolution;
carry attributes through all approved geometry paths; add capability admission
and retained-animation classification; implement one approved shading profile;
run full npm run check and independent conformance review. Do not label a
transport-only implementation Verified as a complete material renderer.

## Parity Notes

Legacy modeler/ and the owner's raytracer/ are read-only behavioral references
for this task. The old raytracer's explicit material identity and separate
reflection/refraction state inform the separation of concerns. This proposal
does not reproduce its fixed-point coefficients, byte-color layer composition,
texture mapping or transparency model. Existing v2 RGBA/weights remain intact;
explicit metallic/roughness authoring is an intentional opt-in extension.

## Open Questions

Decisions required before implementation approval:

1. Finalize inline MATERIAL syntax and reservation policy, or select named
   declarations/references. No material table or DSL reservation is implemented.
2. Freeze resolved geometry layout, optional compatibility fields, capability
   metadata and preflight of legacy injected backends; decide whether constant
   material IDs supplement continuous attributes in the first delivery.
3. Specify mixed legacy/explicit triangles, line/profile/cap composition and
   track patch capture/interpolation/composition. Either cover each affected
   path in the first delivery or explicitly defer it with deterministic errors.
4. Choose the first renderer profile using these properties and amend SPEC-0190
   if it gains reflective transport/emission. Freeze exact BRDF behavior,
   perceptual-roughness-to-BRDF mapping, roughness0 handling, front/back emission
   policy, numeric safeguards and image oracles there. This data specification
   alone does not make the current diffuse-only integrator metal.

Reserved for a later extension: transmission, configurable IOR, absorption/
thickness and nested-medium rules. They must not be encoded through alpha or
unused generic weights. Initial dielectric IOR remains fixed at1.5.

## Changelog

- 2026-11-19 — Independent draft review clarified MAT-R013: exact buffer/STL
  preservation applies within an unchanged execution plan; material-animation
  fallback compares posed surfaces under SPEC-0160's existing rounding rules.
  No material shading or runtime implementation is claimed.

- 2026-11-19 — Drafted at the owner's request after agreement on explicit
  material properties. Initial scope is base color, roughness, metallic and
  emission; transmission/IOR are future extensions. Records legacy preservation,
  inheritance, transport, renderer admission and related raytracer decisions
  without changing runtime code or approved renderer semantics.
