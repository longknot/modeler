---
id: SPEC-0530
title: Compact Sample Models, Second Batch
status: Superseded
owners: [core]
created: 2026-12-04
updated: 2026-12-14
---

# SPEC-0530 — Compact Sample Models, Second Batch

## Summary

Superseded by SPEC-0830 following the owner’s approval on 2026-12-14 to retire
permanent gallery design/inventory contracts. The original requirements below
remain historical; they do not constrain shipped samples. Engine behavior remains
covered by active engine specifications and isolated regression fixtures.

Rewrite five existing webapp models through reusable native rules and transforms.

## Motivation

Owner requests inspection, five equivalent compact rewrites and physical line
counts before/after. Literal-transform DSL permits rotations, repeats, rule
products, indexed track attachment and continuation, without new engine syntax.

## Goals and Non-goals

Readable geometric construction with measurable reduction; preserve authored
appearance and finite boundaries. No engine/API changes, unrelated samples,
legacy edits, line packing or resolution reduction to manufacture savings.

## Terminology

Physical lines include comments/blanks, measured by splitlines with final newline.
Noncomment counts strip // tails then count nonempty trimmed lines (these sources
use no block comments).
Baseline witnesses are captured from unedited sources: SHA256/line count,
emitted primitives/profiles and geometry counts/bounds. Reordering equivalent
primitives is allowed. Literal rounded vertices may differ by at most1e-6 units.

## Requirements

- **GEO-R057** (MUST) Rewrite exactly these five defaults in place:
  chemistry/06-diamond-cubic.mdg (138lines),
  chemistry/09-silicon-carbide.mdg (141lines),
  sacred-geometry/04-metatrons-cube.mdg (135lines),
  sci-fi/10-holographic-star-map.mdg (130lines), and
  sacred-geometry/10-yantra-inspired-relief.mdg (158lines).
  Each MUST have fewer physical lines through reusable atomic rules/repeats/
  transforms/continuation, rather than deleting commentary or packing a vertex
  list onto one line. Profile samples, atom counts and connector counts MUST
  remain unchanged. Preserve existing scientific/finite-boundary semantics.
- **GEO-R058** (MUST) Captured baseline witnesses MUST verify equivalent emitted
  primitives, endpoints/colors/scales, and local profile contours within1e-6.
  Round links MAY reverse endpoints only when their posed cross-section
  positions/normals and endpoint attributes agree as multisets (including the
  regular hexagon symmetry). Other extrusion orientations MUST remain equivalent.
  Raw triangle vertices MUST preserve position/normal/color/weight and ordered
  triangle grouping. All existing paths/caps and analytic atom frames stay intact.
  Contour count/winding/cap/sample count
  and final triangle count MUST agree. Camera/target/light declarations MUST
  remain unchanged. Compilation MUST produce finite nonempty geometry without
  limit diagnostics; seek0 after1 and recompilation MUST reproduce positions,
  and doubling maxiter MUST preserve all5 geometry buffers exactly. Existing
  collection geometry/chemical tests MUST still pass without weakened assertions.
- **RND-R119** (MUST) A repository report MUST list reproducible before/after
  physical and nonblank noncomment line counts, percentage/total reductions and
  explain all five substitutions. Actual WebGL2 browser checks MUST load and
  capture all five by existing selector/direct URLs, show visible geometry and
  no page errors. Before/after previews MUST be inspected for equivalent views.

## Grammar and Interface

Existing native literal-transform DSL only. No semantic parameters required.
Use rule products for Cartesian cell arrays and rotational connector sectors;
backslash prefixes adopt explicit exit frames per SPEC0350.

## Semantics

Static equivalents, allowing numerical differences from replacing rounded
coordinate tables by geometric construction. Preserve contour order, profile
tessellation, all atom/bond topology, raw triangle
winding/grouping, palette, lighting and views. Posed cross-section comparison
permits equivalent direction reversal without permitting arbitrary tube roll.
Numerical differences in rounded coordinates are allowed within tolerance;
visual/structural witnesses and unchanged triangle counts govern parity.

## IR Mapping

Existing streams, line profiles, BALL/segment commands and native geometry.

## Errors and Edge Cases

Keep finite boundary bond exceptions; do not generate wraparound or duplicate
links. Repeat counts must fit existing guards. No unsupported arithmetic slots.

## Acceptance Criteria

Given captured original witnesses, when all five replacements compile, then
primitive/profile geometry and counts match within tolerance, determinism and
raised-guard checks pass, and each file has strictly fewer lines. Given the
webapp, all five existing entries/URLs display equivalent authored views.

## Test Plan

| Requirement | Test |
| --- | --- |
| GEO-R057 | ../webapp/test/conformance/geometry/compact-samples-second.test.ts — line/shape counts and native constructions |
| GEO-R058 | same file — baseline emitted primitives/profiles, views, geometry, determinism and guard equality; existing collections |
| RND-R119 | same file — report/counts/catalog; wrapper browser all-five before/after and independent visual review |

## Parity Notes

No legacy reads/edits required. Original v2 sample witnesses are retained as
compact test data, avoiding duplicate maintained application source files.

## Open Questions

None. Five additional models, disjoint from SPEC0520. Other models remain outside
this bounded rewrite.

## Changelog

- 2026-12-04 — Drafted after inspection of the remaining library. Five models
  selected for repeated finite cell arrays, cyclic connectors, offset octagons
  and duplicate petal halves. Independent review requested before implementation.

- 2026-12-04 — Approved under ADR-0009 after self-review against spec-authoring
  and conformance checklists: explicit selection/count methods, original witness
  capture before edits, multiplicity/posed-section/triangle-group preservation,
  native browser views and report. Independent review requested in parallel;
  resolve blockers before asset rewrites.

- 2026-12-04 — Independent spec_review approved without blockers. Tests additionally
  compare complete ordered segment groups per path, not only segment counts;
  opposite endpoint attributes and posed cross-sections preserve directed/reversed
  round links without allowing arbitrary section roll. No prior tests weakened.

- 2026-12-04 — Implemented: five additional defaults reduce702physical lines
  to509 (193saved/27.5%), code675->474. All52focused tests pass: five new
  baseline/path parity cases plus chemistry19/sacred17/sci-fi11 unchanged.
  Triangle counts remain63160/63160/12696/20288/15588. Original before-browser
  capture passes; final build/browser/full check/independent conformance underway.

- 2026-12-04 — Verified after independent conformance and visual approval. Original
  fixtures authenticated against all five saved sources before throwaway copies
  removed; physical702->509, code675->474 independently reproduced. Holo maximum
  profile error7.51e-10; other local profiles unchanged. All52focused tests pass.
  Final npm run check exits0:997pass/19existing optional skips,240passing files/
  7skipped; typecheck/lint/spec-lint/trace/ESM/UMD/declarations pass.60specs/
  428IDs/422covered, six prior Draft gaps/no new gaps/orphans. Wrapper before/
  after builds and both browser galleries pass, all5 selector/direct URLs,
  native WebGL2 via Chromium SwiftShader, visible/export enabled/no page errors.
  Root/reviewer inspect all10 images and comparison sheets. Selected source/build
  copies identical. No engine/API/legacy edits or existing assertion changes.
  Evidence /tmp/compact2-{focused,full-check,before-browser,after-browser}.log,
  /tmp/compact2-after-build.log, /tmp/compact2-comparison.png and independent
  /tmp/compact2-before-after-contact.png. No native GPU claim.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
