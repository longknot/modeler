---
id: SPEC-0200
title: Backend-Independent Surface Materials
status: Verified
owners: [core]
created: 2026-11-19
updated: 2026-12-21
---

# SPEC-0200 — Backend-Independent Surface Materials

## Summary

SPEC-0980 amendment supersedes conflicting defaults below. MAT-R014 now permits untextured surface-v1 on standard WebGPU and opt-in WebGL2 previews.

SPEC-0930 extends base-color texture support to the built-in WebGL2 Phong
shader for hosts supplying `images`. SPEC-0940 defines spherical coordinates
for textured BALLs on both raster backends.

Owner-approved authoring model: base color, glossiness, reflectivity, metallicity,
transmission, IOR and emission. This delivery implements DSL evaluation, resolved
material-table storage and renderer admission. Shading is defined by each
renderer profile, including the untextured previews in SPEC-0980.
[ADR-0018](../adr/0018-material-table-and-triangle-sampling.md) defines shared-table
storage and first-vertex triangle selection.

## Motivation

Procedural rules need inherited material properties without repurposing RGBA or
u/v/H/L weights. Shared immutable records avoid repeating identical material data
for every vertex. Authoring/transport must work independently of renderer shading.

## Goals and Non-goals

Goals: deterministic authoring, scope, material tables, source diagnostics,
validation, legacy preservation and explicit renderer admission.
Non-goals for this delivery: shading, texture/UV support, emission light sampling,
material animation in FRAME tracks, material overrides in profile definitions,
and relative material arithmetic.

## Terminology

| Term | Meaning |
| --- | --- |
| Patch | Authored properties; absent means legacy behavior. |
| Resolved material | Complete `surface-v1` record, immutable after sampling. |
| Legacy ID | `0xffffffff`, selecting existing RGBA/weight interpretation. |
| First sample | First logical vertex before winding/packing/reordering. |

## Requirements

- **MAT-R001** (MUST) Resolved materials MUST expose the domains/defaults below.
- **MAT-R002** (MUST) Absent material authoring MUST preserve existing command
  attributes, geometry arrays, legacy renderer behavior and exported STL bytes,
  except the explicitly reserved MATERIAL declaration name.
- **MAT-R003** (MUST) MATERIAL syntax MUST resolve literals/numeric parameters
  deterministically and return diagnostics for invalid input rather than throw.
- **MAT-R004** (MUST) Patches MUST inherit through calls, restore on return and
  PUSH/POP, clear on RESET, and snapshot without mutating earlier samples.
- **MAT-R005** (MUST) Assignments MUST be absolute; omitted properties inherit,
  and absent basecolor MUST resolve from current RGB at the selected sample.
- **MAT-R006** (MUST) Triangles, BALL fallback/analytic metadata, isosurfaces,
  lines, blends, profile sweeps and caps MUST follow the first-sample rules below.
- **MAT-R007** (MUST) An unsupported or undescribed backend MUST reject explicit
  surfaces with RND-E006 before upload, without silently dropping materials.
- **MAT-R008** (MUST) Material data MUST be validated and snapshotted, including
  reused-array mutation, bad IDs, malformed records and inconsistent BALL ranges.
- **MAT-R009** (MUST) Material-only changes MUST count as geometry shading-input
  changes; accepted material values MUST not be hidden by geometry reuse.
- **MAT-R010** (MUST) Material output MUST be deterministic for fixed inputs;
  authoring in reachable track/profile definitions MUST return MAT-E004 rather
  than be silently dropped or incorrectly classified as bone-only animation.
- **MAT-R011** (MUST) Alpha and existing weights MUST remain independent of
  transmission and all other material properties except generated BALL fallback weight.xy under GEO-R072.
- **MAT-R012** (MUST) Emission MUST preserve finite HDR values independently of
  basecolor and MUST NOT synthesize or reorder LIGHT outputs.
- **MAT-R013** (MUST) Material-only changes MUST preserve non-material geometry
  and STL for fixed execution plans except for generated BALL fallback weight.xy under GEO-R072; static materials MUST preserve eligible
  retained rigid animation, including material records on retained BALLs.
- **MAT-R014** (MUST) Built-in backends MUST advertise surface-v1 exactly when their
  selected profile supports it, including the previews in SPEC-0980. Material
  table validation MUST precede unsupported-model rejection for direct backend uploads.
- **MAT-R015** (MUST) Geometry MUST use a shared deterministic material table and
  one reference per triangle; exact-equal records MUST share the first-used entry,
  without approximate merging or interpolation of IDs.
- **MAT-R016** (MUST) Each triangle MUST use its immutable first-sample material
  or legacy state, independent of later samples and winding/packing changes.

## Grammar and Interface

SPEC-0970 adds named patch declarations and uses, including inheritance and local overrides. Binding errors return MAT-E005 before evaluation.

```ebnf
material_item = "MATERIAL" , "{" , { property } , "}" ;
property = "basecolor" , scalar , scalar , scalar
         | "glossiness" , scalar | "reflectivity" , scalar
         | "metallicity" , scalar | "transmission" , scalar
         | "ior" , scalar | "emission" , scalar , scalar , scalar ;
scalar = numeric_literal | "$" , parameter_name ;
```

MATERIAL is case-insensitive and reserved as a rule/selector/isosurface name.
Property names are lowercase/case-sensitive; duplicate/unknown properties,
incorrect arity and units are errors. Empty blocks opt into defaults. Numeric
parameters use the existing resolver and PARAM diagnostics. No expressions,
commas, relative arithmetic, implicit t or text preprocessing is introduced.
MATERIAL is a shape item, also allowed directly within ordinary command/call
bodies alongside transforms. Material assignments nested inside another ignored
command/repeat within such a transform-only body return MAT-E004 rather than
being silently dropped; general command-body execution is outside this change.
Repeat bodies allow it, repeat transform lists do not (MAT-E004).

```text
rule SILVER_BALL {
  MATERIAL { basecolor 0.95 0.95 0.95 glossiness 1 metallicity 1 }
  BALL {}
}
```

Public additive types (root export and IR/geometry types where appropriate):
`MaterialPatch` uses optional camel-case `baseColor`, scalar names as above,
`emission`; `SurfaceMaterial` has `model: 'surface-v1'` and all resolved fields.
`Frame.material?: MaterialPatch` transports authored state, not a premature RGB
fallback. IR uses the existing command kind:
`{kind:'command', name:'MATERIAL', body:null, material:MaterialPatch, source?}`;
AST retains property numeric tokens/parameter references and spans until lowering.
IR version remains 1: only an optional command field is added, with no new IR
node kind. Older evaluators reject the reserved unknown command rather than
silently ignoring it. MATERIAL commands require that patch and a null body;
other command names must not carry the material field.
`GeometryBuffers.materials?: readonly SurfaceMaterial[]` and
`materialIds?: Uint32Array` occur together when any selected triangle is explicit;
IDs length equals positions.length/12 (complete triangles required).
Legacy-only geometry omits both fields. Table length MUST be at most 0xffffffff; explicit IDs range from 0 to
0xfffffffe. Builders reject exhaustion with MAT-E003. IDs may be the legacy sentinel, otherwise
must index the table. Host-supplied tables may contain valid duplicate or unreferenced records;
exact deduplication and first-use ordering are builder guarantees, not host
canonicalization requirements.
`BallPrimitive.materialId?: number` mirrors its fallback triangle range selection;
explicit BALL metadata requires a matching ID on every fallback triangle. This
is bidirectional: an explicit fallback range requires a present equal materialId;
a legacy range allows only absent materialId or the legacy sentinel. Mixed IDs
inside a BALL range are invalid.
`BackendCapabilities.supportedMaterialModels?: readonly string[]` defaults to []
for old/undescribed backends. Existing built-ins report []; declaring surface-v1
is a promise to shade it and requires a separate approved renderer profile.

## Semantics

| Field | Domain | Default |
| --- | --- | --- |
| baseColor | linear RGB [0,1] | clamp first-sample RGB to [0,1] |
| glossiness | [0,1], 1 sharp | 0.5 |
| reflectivity | [0,1], nonmetal normal-incidence reflection | ((ior-1)/(ior+1))² |
| metallicity | [0,1], conductor blend | 0 |
| transmission | [0,1], non-reflected nonmetal transmission | 0 |
| ior | finite Float32-representable, >=1 | 1.5 |
| emission | nonnegative finite Float32-representable RGB | [0,0,0] |

Explicit reflectivity overrides IOR-derived reflectivity, independently of later
IOR assignments; omitted reflectivity remains derived at resolution time. An
explicit basecolor stops live RGB fallback. Domain validation does not clamp
explicit values. Store resolved numeric values as JS f64 numbers; require finite Math.fround
(not exact f32 equality), without quantizing values for interning. Normalize
negative zero for table equality. Overflow of Float32 representation is invalid.

The future shader must interpret metallicity1 as colored reflection with no
diffuse component; reflectivity controls the nonmetal response. Glossiness affects
spread, not energy. Reflection/transmission/diffuse must share energy with Fresnel
behavior. These descriptions define authoring intent, not an implemented BRDF.
Alpha remains existing clamp(1+A,0,1); u/v/H/L remain generic weights, not texture UVs.

Calls copy patch state; local changes do not leak to caller. FRAME/MOVETO and
other existing state-changing drawable bodies apply material assignments alongside
transforms; drawable sample-only bodies remain sample-local. PUSH/POP and RESET
follow existing frame behavior. Repeat assignments are not divided by total.
Light passes may carry patches but do not interpret them or alter lights.
Camera FRAME tracks follow the track restriction below. Any material item reachable through a track rule or profile rule,
including inside command bodies/calls/repeats, is rejected with MAT-E004. Profile
points retain existing color/weight composition; their resulting RGB participates
in fallback to the sweep material. Material animation remains deferred.

Triangle source first sample: VERTEX triples select their first emitted vertex;
plain strip quads use the from endpoint for both triangles; blends use the from
endpoint of each subdivision (discrete material from the original from endpoint
until t=1, no property interpolation). Profile side/cap triangles select their
first constructed vertex, using its sweep frame patch and composed profile RGB.
Isosurface triangles use their invocation frame; BALL uses its invocation frame
for analytic and fallback geometry. Later winding correction never changes the
selected first sample. A first legacy sample selects legacy even if later samples
are explicit. If any emitted vertex carries material state, incomplete trailing triples
(including trailing legacy vertices) return MAT-E003, not partial IDs.

Static material patches survive retained rigid/camera animation. Track RGB changes
retain the existing conservative animation classification; material evaluation
must not introduce a stale table. No promise of material-only GPU updates or BVH
refit optimization is made before a tracing shading profile exists.

## IR Mapping

AST property samples -> resolved numeric IR patch -> scoped Frame patch -> first
vertex resolution -> exact-value interning -> triangle IDs and BALL metadata.
Shared validation is used by lowering, IR admission, geometry and renderer boundary;
accepted snapshots own their arrays/records. Existing attributes are not modified.
Modeler compile remains CPU-first: exports remain available after unsupported GPU
admission; the backend upload must not receive unsupported material data.

## Errors and Edge Cases

| Code | Meaning |
| --- | --- |
| MAT-E001 | Unknown/duplicate property, malformed block or reserved name. |
| MAT-E002 | Invalid/nonnumeric/out-of-domain/non-Float32 property. |
| MAT-E003 | Invalid table/reference/frame layout, incomplete explicit triples or BALL mismatch. |
| MAT-E004 | Unsupported authoring context (track/profile/repeat transforms). |

Lexer/general syntax and missing/nonnumeric parameters retain existing LANG/PARAM
codes when those fail before material validation. IR validation reports MAT-E002
for invalid patches. Geometry reports material diagnostics as values. Render
boundary maps malformed data to RND-E008, unsupported valid data to RND-E006.
Rejection precedes replacement of accepted buffers. Legacy-only empty geometry
continues its existing behavior; empty MATERIAL with no emitted samples creates
no material table. No reserved texture handles or placeholder texture storage.

## Acceptance Criteria

```gherkin
Given inherited glossiness0.4 and metallicity1
When a child overrides glossiness0.95 and emits a triangle
Then that triangle selects glossiness0.95 and metallicity1
And later caller geometry retains glossiness0.4

Given first vertex material A and later vertex material B
When a triangle is emitted with winding correction
Then its ID selects an immutable A record across the entire triangle

Given an explicit table and a backend with no surface-v1 capability
When compilation reaches GPU submission
Then RND-E006 occurs before upload and CPU export remains available

Given repeated identical resolved materials and one almost-equal material
When geometry is built twice
Then identical values share IDs, distinct values remain distinct and output repeats

Given a static material on a rigid animated BALL
When seek changes only its bone pose
Then its material table remains unchanged and geometry does not regenerate
```

## Test Plan

| Requirement | Test evidence |
| --- | --- |
| MAT-R001 | `test/conformance/materials/model.test.ts` — domains/defaults/IOR derivation |
| MAT-R002 | `test/conformance/materials/geometry.test.ts` — legacy bytes/STL |
| MAT-R003 | `test/conformance/materials/language.test.ts` — valid/invalid syntax and parameters |
| MAT-R004 | `test/conformance/materials/evaluator.test.ts` — nested calls/PUSH/POP/RESET snapshots |
| MAT-R005 | Same — absolute assignments/live RGB fallback |
| MAT-R006 | `test/conformance/materials/geometry.test.ts` — geometry families and BALL consistency |
| MAT-R007 | `test/conformance/materials/backend.test.ts` — described/legacy preflight rejection |
| MAT-R008 | Same — invalid tables/IDs and reused mutation |
| MAT-R009 | Same — changed material snapshots invalidate equality |
| MAT-R010 | `test/conformance/materials/evaluator.test.ts` — repeatability and context rejection |
| MAT-R011 | Same — independent RGBA/weights/transmission |
| MAT-R012 | Same — HDR emission and unchanged LIGHT output |
| MAT-R013 | `test/conformance/materials/animation.test.ts` — static material retained BALL and STL |
| MAT-R014 | `test/conformance/materials/backend.test.ts` — built-in admission metadata and precedence |
| MAT-R015 | `test/conformance/materials/geometry.test.ts` — deterministic exact interning |
| MAT-R016 | Same — first-sample/legacy boundary/winding |

Implementation order: shared model/validation (MAT-R001/008/011/012);
parser/lowering/IR (MAT-R003); scoped evaluator (MAT-R004/005/010); geometry
interning and first samples (MAT-R002/006/015/016); renderer/API admission and
retained integration (MAT-R007/009/013/014). Write tagged tests first for each.

All executable test titles carry their requirement IDs. Full engine check is
required for this production change; spike rendering tests are outside this scope.

## Parity Notes

Legacy modeler/ remains read-only. Explicit material state is an opt-in addition;
RGBA/weight and legacy render semantics do not change. MATERIAL is newly
reserved, so prior rules/selectors/isosurfaces using that name must be renamed. No old raytracer's packing,
transparency or coefficient model is copied. Metallic-roughness draft names are
replaced with the owner's accepted glossiness/metallicity controls.

## Open Questions

None blocking authoring/storage. Future shading profiles must specify BRDFs,
roughness conversion, transmission/nested media, absorption, light sampling and
backend resource layouts. Textures, relative arithmetic and material animation
need later specifications; they are not silently enabled by this data model.

### Production diffuse path-tracer admission

SPEC-0190's owner-approved initial diffuse profile accepts valid surface-v1
records and evaluates baseColor/emission. Other property shading is explicitly
postponed, not rejected, per the owner's 2026-11-28 decision. This documented
approximation is limited to that tracer. The new ./render factory exports
WebGPUPathTracerOptions, PathTracerProgress and WebGPUPathTracerBackend. Its
projection/bone/native-BALL restrictions do not narrow either raster backend.

## Changelog

- 2026-12-21 — SPEC-0980. MAT-R014 now permits untextured surface-v1 on standard WebGPU and opt-in WebGL2 previews.

- 2026-12-21 — Extend anonymous patches with named composition under SPEC-0970.

- 2026-12-20 — Approved under ADR-0009 after independent spec review and self-review. Keep legacy shading intact and share the raster UV and image contracts.

- 2026-12-20 — Proposed raster texture extensions for portable textured spheres under SPEC-0930/0940.

- 2026-12-05 — SPEC0650 authorizes surface-v1 on the opt-in WebGPU environment
  profile. MAT-R014 continues to govern no-map/default raster and WebGL2; no
  existing unsupported admission tests are weakened.

- 2026-11-28 — SPEC-0220 supersedes initial reflection/metallicity postponement;
  remaining production-baseline guarantees stay intact.

- 2026-11-28 — Integrated SPEC-0190 production diffuse tracer factory/profile,
  accepting material data while postponing non-diffuse property shading per owner.

- 2026-11-28 — Implemented then Verified for the owner-selected engine-only
  delivery. All MAT-R001–016 are covered by 21 focused tests. Independent
  conformance review PASS; prototype-property key handling fixed and tested.
  Full npm run check PASS: 765 tests passed, three optional browser tests skipped,
  typecheck/lint/spec lint/traceability and ES/UMD/declaration builds passed.
  No shading profile was added; current backends reject explicit materials.

- 2026-11-28 — Conformance review clarified that material authoring inside
  otherwise ignored nested command-body constructs is rejected with MAT-E004;
  camera FRAME tracks follow the same deferred-track policy.
- 2026-11-28 — Approved under ADR-0009 after independent material_spec_review
  PASS and self-review of authoring/traceability checklists. Owner explicitly
  approved this model and selected engine-only delivery. IR compatibility,
  complete triples, BALL ID consistency and numeric equality clarified.

- 2026-11-28 — Owner selected engine DSL/material table first, shading separately.
  Replaced prior Draft metallic-roughness scope with accepted properties/syntax;
  froze first-sample/table/legacy/admission rules, generated sampling and explicit
  deferred contexts. Existing MAT IDs preserved and mapped to focused tests.
- 2026-11-28 — Owner accepted ADR-0018 for shared-table/first-vertex selection.
- 2026-11-19 — Initial Draft of backend-independent surface material properties.

### First production material shading milestone (2026-11-28)

SPEC-0220 now defines ideal reflection, Fresnel energy sharing and metallicity
for the production path tracer. Glossiness and transmission shading remain
postponed. This extends the earlier baseColor/emission-only admission decision.


## Smooth transmission amendment

SPEC-0370 supersedes opaque transmission for supported smooth nonmetal glass in
ordinary path tracing and alongside opaque targeted replacement (SPEC0370 RND-R103).
Existing DSL/API remain; photon/BVH-map glass combinations
reject RND-E006. Opaque and raster behavior remain unchanged.

Changelog: 2026-12-01 — Approved SPEC-0370 cross-reference before implementation.

### Material base-color textures — 2026-12-05

SPEC0740 adds optional material texture/UV/sampler fields, WebGPU options.images
with copied RGBA8 TextureImage records, render snapshot/mip helpers and optional
BackendCapabilities.supportedMaterialTextures boolean. The opt-in images profile
uses mapped surface shading even without an environment, with the same limits.
Other backends reject textures. Assets supports PNG/JPEG and portable dependencies.
Existing non-opt-in behavior and material records remain unchanged. MATERIAL gains
texture STRING, uvscale numeric numeric, uvoffset numeric numeric, wrap STRING and
filter STRING. Empty texture clears inherited mapping. See0740 for exact semantics.
