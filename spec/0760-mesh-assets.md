---
id: SPEC-0760
title: OBJ and STL Mesh Assets
status: Verified
owners: [core]
created: 2026-12-05
updated: 2026-12-13
---

# SPEC-0760 — OBJ and STL Mesh Assets

## Summary

SPEC0820 supersedes implicit rigid/whole-scene CPU fallback allowances below.
Only explicit dynamic constructions may rebuild geometry; unsupported rigid
retention returns ANIM-E005. Mixed raster scenes use optional uploadParts;
incapable backends return ANIM-E006. Preserve prior source/output guarantees
under explicit dynamic where the approved authoring contract now requires it.

Named static triangle mesh resources from OBJ and ASCII/binary STL, placed with
MESH("name") { transforms }, transported through ordinary geometry/material paths,
and managed/previewed/saved by Assets.

## Motivation

Owner approved imported OBJ and STL meshes after discussion of geometry assets.
Preserve OBJ normals/UVs and use existing MATERIAL, without MTL/texture sidecars.

## Goals and Non-goals

Goals: bounded parsers, copied host resources, deterministic transformed geometry,
all existing backends, named Assets editing and portable scenes. Non-goals: GLB,
MTL/material import, vertex colors from files, units conversion, GPU instancing,
mesh skin/morph/animation import, procedural components or retained mesh animation.

## Terminology

MeshData is non-indexed local triangle positions/normals plus optional complete UVs.
MESH placement inherits turtle frame/material; source coordinates retain their
units, axes and origin. Static refers to imported data: DSL may still animate its
placement through the existing reference evaluator.

## Requirements

- **MSH-R001** (MUST) OBJ decoding MUST preserve supported polygon positions, supplied normal directions and complete UVs, triangulate simple planar faces deterministically, generate missing corner normals, and reject malformed/unsupported geometry with error values.
- **MSH-R002** (MUST) ASCII and binary STL decoding MUST yield deterministic triangles with winding-derived flat normals, handle binary solid-prefixed headers, and reject truncated, malformed, nonfinite or degenerate geometry with error values.
- **MSH-R003** (MUST) Mesh resources MUST enforce encoded/decoded/triangle/name bounds and copied snapshots so mutation of caller buffers cannot alter accepted compile/seek state.
- **MSH-R004** (MUST) The language and serializable IR MUST represent literal named MESH placement with existing scoped transforms; unsupported scopes and missing resources MUST produce clear diagnostics without parser throws.
- **MSH-R005** (MUST) Geometry building MUST apply placement position/orientation/scale/bone/color/material to imported triangles, preserve UVs, correct reflected winding/normals and reject unsupported textured meshes without UVs or expanded-size overflow.
- **MSH-R006** (MUST) Scene manifests/loading and ModelerOptions MUST provide decoded mesh resources for deterministic compile/seek/capture/STL export and existing renderer paths, preserving unmeshed behavior and existing backend material limits.
- **MSH-R007** (MUST) Assets MUST support explicit named mesh Add/Replace/Cancel, bounded on-demand previews/metadata, source reference copying/usage protection and portable Save scene/reopen, with stale-operation isolation and a bundled OBJ/STL demonstration.

## Grammar and Interface

command = existing | MESH '(' STRING ')' [transformBlock] ;
MESH name is a nonempty literal <=256 UTF16 units; argument errors LANG-E009.
Existing punctuation syntax diagnostics (LANG-E014) remain unchanged.
MESH is reserved case-insensitively for rules/selectors/isosurfaces; collisions use
existing LANG-E015/IR-E002. No string parameters. Body follows existing drawable
transform rules; placement does not advance turtle pen. AST/CommandInvocation gain
optional mesh:string, owned only by built-in MESH. Stream adds
{kind:'mesh',name:string,frame:Frame}, IR version1 additive, no bytes/GPU handles.
MESH is valid only in geometry evaluation; profile/track/light/camera scopes fail
MSH-E004. Mesh scenes conservatively disable retained plans and use existing
reference evaluation/geometry-key reuse (static camera-only playback reuses the
GeometryBuffers identity; existing backend upload/admission notifications remain).

Public root exports parseMesh(bytes:Uint8Array,format:'obj'|'stl'):MeshParseResult,
snapshotMeshResources(value:MeshResources):MeshResources and MeshData/MeshResources/
MeshFormat types, plus MeshError with code/message. MeshResources is
Readonly<Record<string,MeshData>>; snapshots return a new null-prototype own-key
map with copied arrays. Nonunit caller normals are normalized; zero/nonfinite
normals and invalid shapes/limits throw MeshError(MSH-E002). Modeler compile and
direct buildGeometry catch snapshot failures into their normal diagnostic results,
not uncaught exceptions. MeshData has
positions:Float32Array (9 floats/triangle), normals:Float32Array (same length),
uvs?:Float32Array (6 floats/triangle). Result is {ok:true,mesh,diagnostics:[]} or
{ok:false,mesh:null,diagnostics:[{code,message,...optional line}]}; malformed byte
input never throws. ModelerOptions.meshes?:MeshResources is snapshotted at compile,
then retained with that compiled scene for seek; later compiles see host changes.
GeometryOptions.meshes?:MeshResources supports direct buildGeometry calls.

SceneResource kind expands with mesh; optional format:'obj'|'stl' is required for
mesh resources and forbidden on other kinds. URI is existing embedded/relative URI.
Version1 remains; all old manifests retain meaning. LoadedScene adds optional
meshes:MeshResources only when mesh resources exist, preserving old empty result
shape. loadScene eagerly validates all declared mesh resources like fonts. Existing
image/HDR lazy/eager rules remain. No network/filesystem I/O inside evaluator.

## Semantics

Bounds: encoded input <=16MiB, each mesh1..100000 triangles; positions/UV absolute
<=1e6 and finite Float32, normals finite/nonzero and normalized. Max16 named meshes,
<=200000 total source triangles, names nonempty <=256. Snapshots own every buffer;
resource keys use own-property/null-prototype handling including __proto__ and
constructor. At most200000 expanded MESH triangles per geometry build; reject
before allocating/emitting the over-budget placement. Existing non-mesh limits and
other geometry counts unchanged. Limits fail MSH-E002; malformed source/unsupported
format/records MSH-E001; missing resource MSH-E003; invalid scope or texture-without-
UV MSH-E004. Scene loader uses existing API-E006 for schema errors and API-E007 for resource decode/load failures.

OBJ is UTF8 (fatal decode), accepts BOM/comments/blank lines and backslash-newline
continuation. v xyz [w] (w finite/nonzero, Cartesian divide), vn xyz, vt u [v [0]],
and f with v, v/vt, v//vn, v/vt/vn are supported. Indices are nonzero integers,
positive1-based or negative relative to records defined so far; forward/missing/
out-of-range indices reject. Position color extensions and nonzero third texture
coordinates reject. o/g/s/usemtl/mtllib records are ignored; no external files are
fetched and no imported material assignment. Other records (points, lines, curves,
freeform surfaces etc.) reject. At most900000 total v/vt/vn records and256 corners
per face. Each face >=3 distinct positions, simple/non-self-intersecting, planar
within1e-5 times face extent. Planarity uses a normalized Newell normal computed from Float32 positions,
first corner as plane origin, and extent=max(Xspan,Yspan,Zspan)>0. Distance to
that plane must be <=1e-5*extent. Projection drops the largest absolute normal
component; ties choose X before Y before Z. Nonadjacent projected edge crossings/
touches/overlap reject using double-precision predicates (zero is collinearity).
Repeated positions, including repeated closing/consecutive corners, reject.
Collinear intermediate corners are allowed and may be omitted by earcut; adjacent
backtracking/overlapping edges reject. Existing earcut triangulates the simple
projected polygon, with output winding corrected to the Newell orientation;
retained corners preserve their original UV/normal. Triangle area sum must match
polygon area within max(1e-12*extent²,1e-8*polygonArea). Reject degenerate
triangles after Float32 conversion. Supplied vn normalized; missing normals generated
per triangle/corner. UVs must be supplied for every emitted corner or none; mixed
coverage rejects. No smoothing-group reconstruction, normalization of UV ranges,
auto UV generation, centering, rescaling or axis conversion.

STL chooses binary first when length exactly84+50*littleEndianCount, including
headers beginning solid; otherwise strict ASCII facet syntax. Binary header ignored,
attribute/color bits ignored; normals must be finite but triangle normals are
recomputed from winding in both formats. ASCII accepts solid/endsolid optional names,
facet normal xyz / outer loop / three vertex xyz / endloop / endfacet records,
whitespace/case-insensitive keywords; no trailing non-whitespace data. Empty meshes,
invalid numeric tokens, truncation, nonfinite coordinates and zero-area triangles
reject. Binary counts checked before allocation; no source unit inference.

Geometry uses usual frame quaternion and uniform scale; scale0 emits no triangles
but still validates the resource and UV requirements. Negative scale reverses
triangle corners and uses inverse-transpose normal direction as existing isosurfaces.
Source UV is added to turtle u/v offsets; H/L and color remain inherited. Without
source UV, untextured mesh weights use turtle weights; texture bindings reject.
MATERIAL applies to the whole placement, not OBJ usemtl groups. Complete preceding
VERTEX triples are required like BALL. Existing backend material/texture restrictions
still apply; legacy-colored untextured mesh output works on all three backends.
Mesh commands keep assigned bone ownership in geometry. No stochastic importer work.

Assets adds Meshes list and .obj/.stl file picker, with filename-derived format and
stored manifest format. Existing explicit staging/collision/replace/cancel/global
last-operation-wins guards apply. MESH literals are discovered through AST for usage;
known referenced removal disabled. Copy snippet MESH("name") { R .8 G .8 B .8 }
uses existing lexer-compatible quoting. All file bytes/format survive portable Save,
including special property names; invalid resource/late request retains old state.
New mesh resource maps flow into the existing active Modeler through host pool, just
like fonts. No automatic source rewrite or backend switch solely for meshes.

Mesh preview is bounded deterministic projected wireframe (no separate GPU context),
with source-space bounds/dimensions, triangle count, format/encoded size and UV status.
Preview may sample <=5000 triangles and labels sampling when used. It never mutates
main scene. All mesh parsing is bounded before preview. Add a portable-compatible
local original OBJ/STL demo in gallery with real rendered PNG/dependency provenance;
show repeated placement, inherited appearance and explicit OBJ UVs. Use separate
WebGPU/native test for textured OBJ to verify material UV integration.

## IR Mapping

Optional mesh literal in AST/scene command, mesh stream frame/reference, decoded
buffers stay outside serializable IR. Standard non-indexed GeometryBuffers/material
IDs/bones are emitted. Compile snapshots meshes, geometry-key includes mesh reference
and frame, and seek uses those snapshots with deterministic reference fallback.

## Errors and Edge Cases

Negative/independent OBJ indices, concave planar faces, missing attributes, zero
normals, mixed UVs, self-intersection/nonplanarity, corrupt ASCII/binary solid header,
byte offsets, nonfinite/oversize/count overflow, reflections/zero scale, incomplete
VERTEX triples, unsupported scopes, retained fallback, special keys, stale edits,
missing names, texture capability errors and portable reopen have explicit tests.

## Acceptance Criteria

Given valid OBJ with UVs/custom normals and negative indices, decoding and repeated
placement preserve attributes and deterministic winding. Given malformed/over-limit
OBJ/STL, return diagnostics and retain accepted webapp state. Given binary STL whose
header says solid, decode binary exactly. Given reference/transform/material/bone,
geometry matches expected pose and export. Given camera-only seeks, static meshes
reuse geometry; DSL placement animation samples reference output deterministically.
Given Assets Add/Replace/Save/reopen, all names/formats/bytes remain and model renders.

## Test Plan

| Requirement | Test |
| --- | --- |
| MSH-R001 | conformance/meshes/import.test.ts OBJ numeric/indices/polygons/normals/UV/unsupported/error fixtures |
| MSH-R002 | same ASCII/binary STL/solid-header/truncation/count/normal fixtures and exported STL roundtrip |
| MSH-R003 | same bounds/snapshots/caller mutation/aggregate/special-key cases |
| MSH-R004 | conformance/meshes/placement.test.ts parse/lower/IR JSON roundtrip/scope/missing resource |
| MSH-R005 | same positions/normals/winding/UV/color/material/bone/zero scale/budget/textured rejection |
| MSH-R006 | same Modeler compile/seek/cache/export/snapshots and scene load/save; native backend/PNG cases |
| MSH-R007 | native Assets mesh stage/replace/invalid/race/preview/copy/usage/save/reopen and rendered gallery demo |

Tests first, full check/library+wrapper builds, native rendering/asset/pixel cases,
independent spec/conformance review and handover precede Verified.

## Parity Notes

No legacy edits. Reserved MESH intentionally prevents user rule/isosurface/selector
name collisions. Existing unmeshed AST/IR/geometry/scene result records unchanged.
No claim of imported materials, watertightness repair, automatic units or instancing.

## Open Questions

None for this slice. Later GLB, imported materials, procedural components and mesh
retained instancing remain separate specifications.

## Changelog

- 2026-12-05 — Proposed owner-approved OBJ/STL mesh assets, bounded resource import,
  named MESH placement and shared geometry/API/Assets/portable integration.

- 2026-12-05 — Review revision defines public resource/snapshot signatures, normalized caller normals and diagnostic conversion, and precise polygon plane/projection/duplicate/collinear/intersection policy.

- 2026-12-05 — Approved under ADR0009 after independent re-review and authoring self-review; parser boundaries, polygon/snapshot semantics, diagnostics, scoped IR transport and portable Assets lifecycle are explicit. Companion amendments and requirement/test plan are in place.

- 2026-12-05 — Corrected scene loader diagnostic mapping to existing API-E007 resource failures (API-E006 remains schema); no existing loader error contract changes.

- 2026-12-05 — Clarified existing API-R022 geometry reuse as buffer identity reuse; retained reference-path upload/admission notifications remain unchanged. Mesh tests assert strict buffer identity, posed STL and caller-mutation isolation rather than imposing a new no-upload-notification contract.

- 2026-12-05 — Implemented bounded decoders, copied compile snapshots, grammar/IR/reference evaluation, transformed geometry, manifest transport and staged Assets previews/portable saves. Seventeen CPU mesh cases and three native NVIDIA browser cases pass; demo thumbnail generated from WebGL2 output. Independent source conformance reports no remaining blockers; full regression verification follows.

- 2026-12-05 — Approved lifecycle clarification under ADR0009 after independent review: on accepted source/document changes, refresh Assets and reset its forms before starting compilation/material-image preparation or backend initialization. A refresh caused by that same accepted document must not invalidate its new async operation. Subsequent source/asset edits still cancel stale work. Existing RND-R166/MSH-R007 cover missing-resource diagnostics and lifecycle isolation; no new API or requirement IDs. Regression evidence exposed a missing-image error discarded by the trailing openSource refresh.

- 2026-12-05 — Verified after independent final conformance PASS for MSH-R001–007. Full check exits0:1189 tests pass/33 optional skips,267 files pass/9 skipped, builds pass. Final native Chrome158/NVIDIA suite10/10 pass0skip includes all three backends, staged mesh Assets/portable saves/UV textures and accepted-document missing-image lifecycle recovery.83specs526IDs520covered; six preexisting uncovered approved requirements unchanged. Shared9files match final wrapper build.

- 2026-12-13 — Owner-approved SPEC0820 supersession recorded before implementation: strict retained/default geometry, explicit dynamic partitions and optional backend part submission replace contrary fallback allowances. Stable existing requirement IDs and reference-output evidence remain; new behavior/tests are traced in0820.
