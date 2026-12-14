---
id: SPEC-0310
title: Local Font Profile Resources
status: Verified
owners: [core]
created: 2026-11-29
updated: 2026-12-14
---

# SPEC-0310 — Local Font Profile Resources

## Summary

Host-bound local font resources produce compound line profiles through GLYPHS.
The core does not fetch files or enumerate installed fonts.

## Motivation

The verified font spike and SPEC-0300 provide the parsing and compound geometry
foundation. This delivery connects them while keeping compilation synchronous.

## Goals and Non-goals

Local single-face TTF/OTF, NFC scalar mapping, pair kerning and fixed text literals.
No shaping/bidi, variable axes, color glyphs, WOFF/WOFF2/collections or persistence.
Core URL fetching remains excluded; the wrapper may fetch opt-in bundled assets.
No bevels or glyph placement along a baseline path. No parser worker/timeout guarantee
in this first integration; selected files are parsed synchronously on the host.

## Terminology

Font resource: host-supplied object with an outline(text,tolerance) method returning
closed XY rings in em units. Resource name: case-sensitive opaque string.

## Requirements

- **LANG-R025** (MUST) GLYPHS("resource", "text" [, tolerance]) MUST parse into
  a command with glyphs:{font,text,tolerance}; default tolerance is .002 em,
  explicit tolerance MUST be a finite positive number literal. No shape body or
  profile selector is allowed. Invalid arguments MUST return LANG-E009 or LANG-E014.
  Existing exact custom rules named GLYPHS MUST retain ordinary rule semantics.
- **IR-R035** (MUST) Lowering MUST preserve glyphs unchanged. Document validation
  MUST require glyphs only on built-in GLYPHS, nonempty resource string, text string,
  finite positive tolerance and null body. Missing glyphs on an unshadowed GLYPHS
  MUST be IR-E002; nonfinite numbers MUST be IR-E003.
- **API-R024** (MUST) ModelerOptions.fonts and EvalOptions.fonts MUST accept a
  readonly name-to-FontResource map. Missing resource, thrown outline callback or
  malformed/nonfinite outline output MUST become GEO-E005 diagnostics, not escape
  compilation. A compile MUST snapshot the resource map for later seek evaluation;
  rebinding affects the next compile. Resource methods MUST be deterministic for
  fixed text/tolerance. Core/font resources MUST perform no network or system font access.
- **EVAL-R023** (MUST) In a profile pass GLYPHS MUST append closed compound contours
  using its current frame transform, additive color/weight and outward averaged XY
  edge normals rotated by frame orientation. It MUST normalize nonzero boundaries
  before normals and retain disconnected components/holes. It MUST reject mixing
  with bare VERTEX/CLOSE or nesting inside CONTOUR as GEO-E005. GLYPHS is inert in
  non-profile passes. CAP remains profile-wide; empty/space-only text with CAP
  MUST emit no geometry. Input text MUST normalize NFC and be limited to 128 scalars;
  output MUST be bounded to 8192 points per GLYPHS and per closed compound profile.
- **GEO-R029** (MUST) loadFont(ArrayBuffer) exported by the separate ./fonts entry
  MUST return a result value containing a FontResource or GEO-E005 diagnostic.
  It MUST copy input bytes, accept only single-face SFNT TrueType/OTTO up to16MiB,
  reject invalid table directory bounds, and reject unsupported headers explicitly.
  Outlines MUST use deterministic adaptive quadratic/cubic subdivision at requested
  em tolerance (maximum depth12), NFC scalar mapping plus pair kerning, baseline
  y=0 and pen x=0, with missing glyphs rejected explicitly. Spaces advance without
  contours. Bounds/point/tolerance failures MUST become diagnostics at compile.
- **RND-R086** (MUST) The wrapper MUST provide a local font file picker binding
  successfully loaded TTF/OTF as "local-font", show loading/success/error status
  with the chosen filename, and recompile the current document on success. Failure
  MUST retain the previous valid binding. It MUST provide an opt-in glyph-profile
  sample, without loading fonts on ordinary startup or sending font bytes over network.
  Explicit bundled-font/sample selection may load same-origin assets under RND-R087.
- **RND-R087** (MUST) The wrapper MUST bundle unmodified Open Sans Regular,
  Italic, Bold and Condensed Regular TTFs with their OFL license and attribution.
  A labelled bundled-font selector MUST bind the chosen style as local-font and
  recompile the current document; local-file selection remains available. A new
  extruded-text.mdg sample MUST produce capped extruded "Open Sans" text and
  load Open Sans Bold automatically on explicit selection/direct sample URL.
  Bundled fonts MUST load only on explicit font or sample selection, from same
  origin. Failed loads retain the last valid binding; superseded font/source loads
  and page disposal MUST NOT install stale fonts or overwrite newer status.
  The selector MAY show a pending/failed choice while status explicitly reports loading/error and the previous binding remains active.
  Successful local-file selection clears bundled-font selection. The wrapper MUST
  also offer text-cutout-circle.mdg, automatically binding Open Sans Bold under
  the same explicit-selection and stale-load rules. It MUST sweep a capped
  circular compound profile with readable MODEL text removed through its full
  thickness, preserving letter counters as islands, with outward solid normals
  on both outer and cavity walls. No engine API or GLYPHS syntax change.

## Grammar and Interface

```ebnf
glyph_command = "GLYPHS", "(", string, ",", string, [",", number], ")" ;
```

```ts
type FontLoadResult = {ok:true;font:FontResource;diagnostics:readonly []}
  | {ok:false;font:null;diagnostics:readonly {code:string;message:string}[]};
// loadFont(bytes: ArrayBuffer): FontLoadResult
interface FontResource {
  outline(text: string, tolerance: number): readonly (readonly (readonly [number, number])[])[];
}
type FontResources = Readonly<Record<string, FontResource>>;
// ModelerOptions/EvalOptions gain fonts?: FontResources
// CommandInvocation/AST Command gain glyphs?: {font:string;text:string;tolerance:number}
```

## Semantics

SPEC-0830 explicitly amends RND-R086/RND-R087 and public-demo prose throughout
this document: named sample sources, collections and manifest resources are
isolated test-owned feature witnesses, not permanent public inventory/design
obligations. Preserve every active rendering, control, loading, failure/race,
seek/export and native integration assertion against those fixtures. The live
gallery instead satisfies RND-R139/RND-R176 for its current registry.

Resource loading precedes compilation. No font bytes enter serialized SceneDef;
command resource references remain portable but require host rebinding. Units are
font em; users scale through profile/path transforms. Changing text requires a
new compile; expressions and semantic string parameters are future work.
Modeler compile snapshots the map; direct evaluate snapshots at call entry and has
no later seek lifecycle. Space means U+0020; tabs/newlines/C0 controls and DEL are
rejected, not laid out. Transforms leaving the XY plane retain SPEC-0300 rejection.
This spec overrides SPEC-0300 empty compound CAP rejection only for a profile whose
GLYPHS emissions are empty: evaluation normalizes its cap request to false.
Multiple GLYPHS or authored CONTOUR blocks may coexist; intersections/touching
boundaries continue to fail SPEC-0300. A glyph command marks an empty compound
profile even if the font returns no contours. Resource map snapshots retain object
identities; hosts must not mutate a resource's behavior after loading.

The circle cutout sample uses existing nonzero fill: a clockwise enclosing circle
and positive glyph outer contours cancel in the letter strokes. Glyph counters
remain filled islands. All boundaries are strictly nested or disjoint. A negative
uniform glyph scale plus a 180-degree Z rotation preserves readable XY placement
while reversing the existing rotation-based glyph normals toward the cavities.
This is an authored profile construction, not general polygon subtraction.

## IR Mapping

GLYPHS arguments are command metadata; evaluated output uses LineProfile.contours.
IrVersion remains1. Runtime resources are supplied separately, never serialized.

## Errors and Edge Cases

Unknown/missing font, unsupported file, missing glyph and malformed resource output
are GEO-E005. Empty text is valid and produces zero surfaces. GLYPHS inside a
CONTOUR fails even if empty. Existing limits and compound cap rules otherwise apply.

## Acceptance Criteria

```gherkin
Given a locally bound font and GLYPHS("local-font", "B") CAP
When compiled and swept
Then the section has two holes, end-only caps and deterministic geometry

Given the same source without its font resource
When compiled
Then GEO-E005 is returned

Given an existing profile without GLYPHS
When compiled
Then its behavior is unchanged
```

## Test Plan

| Requirement | Test |
| --- | --- |
| LANG-R025 | test/conformance/fonts/profiles.test.ts — parses glyph arguments |
| IR-R035 | test/conformance/fonts/profiles.test.ts — preserves and validates metadata |
| API-R024 | test/conformance/fonts/profiles.test.ts — resource errors and snapshot binding |
| EVAL-R023 | test/conformance/fonts/profiles.test.ts — holes, scopes, empty and deterministic outlines |
| GEO-R029 | test/conformance/fonts/loader.test.ts — SFNT/curves/layout/invalid formats |
| RND-R086 | ../modeler-playground/test/conformance/fonts/wrapper.test.ts — native wrapper font picker witness |
| RND-R087 | ../modeler-playground/test/conformance/fonts/bundled.test.ts — asset/license/real geometry; cutout-circle.test.ts — cutout cap area, signed volume, normals and seek; wrapper.test.ts — native bundled font/sample witness; modeler-playground/test/browser.test.mjs — cutout selector and direct URL |

All test titles carry the associated stable ID. Loader fixtures use constructed
portable SFNT data; native validation additionally uses available OS TTF/CFF fonts.


## Parity Notes

New additive feature. Existing profile syntax and exact GLYPHS rule names remain valid.

## Open Questions

None for this delivery. Async isolated font parsing and shaping remain future work.

## Changelog

- 2026-11-29 — Drafted following owner approval of the compound-profile extension.

- 2026-11-29 — Approved under ADR-0009 after independent font_dsl_review and
  self-review, clarifying empty caps, resource snapshots, spaces and XY transforms.

- 2026-11-29 — Implemented and Verified after independent font_dsl_review
  conformance approval. Twelve font CPU cases pass; full check828pass/12optional
  skips. Tagged native picker witness passes, plus layout/editor regression3/3
  native NVIDIA. Wrapper builds pass. Real OS TTF/CFF loader checks pass.
  Added ./fonts to API-R016 exact export list; parser stays in a separate entry.

- 2026-11-29 — Draft amendment for owner-requested bundled fonts and extruded text.
  RND-R087 and RND-R086 exception specify opt-in same-origin loading. Independent
  review pending before implementation; existing GLYPHS/font APIs unchanged.

- 2026-11-29 — Amendment Approved under ADR0009 after independent
  docs_spec_review and self-review. Clarified pending/failed selector status and
  core/wrapper URL distinction; moved coverage row into table. Bounded same-origin
  assets and sample require no public engine API changes.

- 2026-11-29 — Bundled-font amendment Implemented and Verified after independent
  docs_spec_review conformance approval. Four unmodified static Open Sans TTFs,
  original OFL and attribution bundled; opt-in selector and lit capped "Open Sans"
  extrusion sample added. Fixed delayed sample-source/newer-font intent race.
  All four fonts pass actual loader/geometry/deterministic-seek tests; native
  Chrome158 NVIDIA/Pascal passes font switching, file compatibility, failure
  retention, stale font/source handling, direct sample URL and mobile layout.
  Core check829pass/13optional skips; final wrapper build and sample CPU pass.
  Evidence /tmp/bundled-fonts-core-check.log, /tmp/bundled-fonts-native-verified.log,
  /tmp/bundled-fonts-cpu-verified.log and /tmp/bundled-fonts-web-verified.log.

- 2026-11-30 — Cutout sample amendment Approved under ADR-0009 after self-review
  against spec-authoring: explicit sample/font behavior, filled-region and normal
  expectations are observable and testable; no new engine semantics or IDs.
  RND-R087 coverage adds cap-area/volume/determinism evidence and wrapper selection
  plus direct-URL loading. Existing intersections remain invalid.

- 2026-11-30 — Circle cutout amendment Implemented and Verified. RND-R087 CPU
  witness checks both cap areas against circle minus glyph area, signed solid
  volume (including cavity orientation), finite/outward exterior normals and
  deterministic seek. Native Chrome158 NVIDIA/Pascal fallback=false passes sample
  selection and a fresh-context direct URL; screenshot visually inspected.
  Full npm run check passes:835 tests,16 optional skips,217 passing test files;
  wrapper typecheck/build passes. Evidence: /tmp/circle-cutout-check.log,
  /tmp/circle-cutout-web-build.log, /tmp/circle-cutout-browser.log and
  /tmp/text-cutout-circle-native.png. No engine behavior changed.

## Two rail glyph deformation

Approved [SPEC-0330](0330-two-rail-profiles.md) adds scoped RAILWARP and
UVRECT commands, metadata and planar profile deformation. Existing GLYPHS,
contour and additive attribute behavior outside that scope remains unchanged.

Changelog: 2026-11-30 — Approved additive SPEC-0330 integration under ADR-0009.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved SPEC-0830 fixture-witness amendment, explicitly reviewed: public-demo clauses now require test-owned feature witnesses; active engine/UI semantics and native gates remain enforced. No particular gallery name/design/count is permanent.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
