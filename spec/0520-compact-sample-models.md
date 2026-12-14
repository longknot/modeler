---
id: SPEC-0520
title: Compact Sample Models
status: Superseded
owners: [core]
created: 2026-12-04
updated: 2026-12-14
---

# SPEC-0520 — Compact Sample Models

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

- **GEO-R055** (MUST) Rewrite exactly these five defaults in place:
  mandala/06-silken-orbits.mdg (1177lines),
  mandala/07-moonwater-lotus.mdg (1372lines),
  chemistry/03-benzene-ring.mdg (60lines),
  chemistry/07-graphene-sheet.mdg (74lines), and
  chemistry/08-sodium-chloride.mdg (192lines).
  Each MUST have fewer physical lines through reusable atomic rules/repeats/
  transforms/continuation, rather than deleting commentary or packing a vertex
  list onto one line. Profile samples, atom counts and connector counts MUST
  remain unchanged. Preserve existing scientific/finite-boundary semantics.
- **GEO-R056** (MUST) Captured baseline witnesses MUST verify equivalent emitted
  primitives, endpoints/colors/scales, and local profile contours within1e-6.
  Roll by integer60-degree steps for the selected six-sided circular profiles
  and arbitrary atom orientation are allowed; noncircular extrusion
  orientations MUST remain equivalent. Contour count/winding/cap/sample count
  and final triangle count MUST agree. Camera/target/light declarations MUST
  remain unchanged. Compilation MUST produce finite nonempty geometry without
  limit diagnostics; seek0 after1 and recompilation MUST reproduce positions,
  and doubling maxiter MUST preserve all5 geometry buffers exactly. Existing
  collection geometry/chemical tests MUST still pass without weakened assertions.
- **RND-R118** (MUST) A repository report MUST list reproducible before/after
  physical and nonblank noncomment line counts, percentage/total reductions and
  explain all five substitutions. Actual WebGL2 browser checks MUST load and
  capture all five by existing selector/direct URLs, show visible geometry and
  no page errors. Before/after previews MUST be inspected for equivalent views.

## Grammar and Interface

Existing native literal-transform DSL only. No semantic parameters required.
Use reusable rule products/track attachment for paired rotations where helpful;
backslash prefixes adopt explicit exit frames per SPEC0350.

## Semantics

Static equivalents, allowing numerical differences from replacing rounded
coordinate tables by geometric construction. Preserve ring holes, contour order,
profile tessellation, all atom/bond topology, palette, lighting and views.
No claim of byte-identical old meshes where cap triangulation or round-profile
angular phase changes; visual/structural witnesses and fixed counts govern parity.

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
| GEO-R055 | ../webapp/test/conformance/geometry/compact-samples.test.ts — line/shape counts and native constructions |
| GEO-R056 | same file — baseline emitted primitives/profiles, views, geometry, determinism and guard equality; existing collections |
| RND-R118 | same file — report/counts/catalog; wrapper browser all-five before/after and independent visual review |

## Parity Notes

No legacy reads/edits required. Original v2 sample witnesses are retained as
compact test data, avoiding duplicate maintained application source files.

## Open Questions

None. Selection balances large profile tables with cyclic and finite-lattice
examples. Other models remain outside this bounded rewrite.

## Changelog

- 2026-12-04 — Drafted after inspection of sample sizes/constructions. Independent
  review requested before implementation; original witnesses precede rewrites.

- 2026-12-04 — Approved under ADR-0009 after spec-authoring checklist self-review
  and independent spec_review approval without blockers. Defined literal count
  method, multiplicity-preserving baseline comparison and exact hexagonal roll
  symmetry. Scope limited to five assets plus verification/report/documentation.

- 2026-12-04 — Implementation review: preserve benzene's native sphere frames
  with indexed counterrotation, so rendered mesh bounds also match. SPEC0510's
  named-child source assertion follows the new CARBON_RING helper; all behavior
  assertions retained. NaCl repeats isolated capped bonds, preserving interior
  caps/triangle counts; each graphene direction array is isolated from siblings.

- 2026-12-04 — Implemented: five model rewrites reduce2875physical lines to481
  (2394saved,83.3%). Twenty-four focused tests pass: five captured baseline
  parity cases plus all nineteen original chemistry checks. Triangle counts
  unchanged:64332/106700/11820/31460/64320. Wrapper build and original browser
  captures pass; final browser/full-suite/independent conformance underway.

- 2026-12-04 — Verified after independent conformance and visual approval. Original
  witness fixtures authenticated against source hashes before throwaway backups
  removed. Maximum curve errors4.98e-8/8.34e-8; opposite hole winding retained.
  Final npm run check exits0:992pass/19existing optional skips,239passing files/
  7skipped,59specs/425IDs/419covered, six prior Draft gaps/no new gaps/orphans;
  typecheck/lint/spec/trace/ESM/UMD/declarations pass. Twenty-four focused pass.
  Before/after browser galleries each1pass/0skips: all5 selector/direct URLs,
  native WebGL2 via Chromium SwiftShader, visible/export enabled/no page errors.
  Root and reviewer inspect all10 images and comparison sheets. Original bundled
  mandala PNG/render metadata retain historical capture provenance; README says
  so. Final physical2875->481 (83.3%), code2832->418; no engine/API/legacy edits.
  Logs /tmp/compact-{focused,full-check,before-browser,after-browser}.log and
  /tmp/compact-after-build.log; /tmp/compact-comparison.png and independent
  /tmp/compact-before-after-contact.png. No native GPU claim.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
