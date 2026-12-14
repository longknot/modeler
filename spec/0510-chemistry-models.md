---
id: SPEC-0510
title: Chemistry Model Collection
status: Superseded
owners: [core]
created: 2026-12-04
updated: 2026-12-14
---

# SPEC-0510 — Chemistry Model Collection

## Summary

Superseded by SPEC-0830 following the owner’s approval on 2026-12-14 to retire
permanent gallery design/inventory contracts. The original requirements below
remain historical; they do not constrain shipped samples. Engine behavior remains
covered by active engine specifications and isolated regression fixtures.

Ten original standalone chemistry models in webapp/public/samples/chemistry.

## Motivation

Owner requests chemistry models and explicitly permits read-only reference to
legacy modeler/models/sic.mdg, including its continuation-based crystal assembly.

## Goals and Non-goals

Editable molecular/lattice models, meaningful continuation, structural witnesses,
useful views and discovery. Existing native raster DSL only; no engine/API changes,
external runtime assets, quantum chemistry, optimized conformers or simulations.

## Terminology

Atom: a named element rule emitting one BALL. Bond: a centerline connector;
dashed hydrogen-bond guides and benzene's extra double-bond rails are separate.
Crystal/graphene links show nearest-neighbor connectivity; finite surfaces have
missing neighbors. Coordinates and atom radii are illustrative model units.

## Requirements

- **GEO-R053** (MUST) The directory MUST contain exactly the ten .mdg files below.
  Every default MUST compile through createModeler without external resources,
  emit nonempty finite positions/normals/colors/weights and fewer than150000
  triangles, and return no evaluation-limit diagnostics. Recompile and seek0
  after seek1 MUST reproduce initial positions exactly; hashes MUST differ.
- **GEO-R054** (MUST) Named rules and source comments MUST document each model's
  formula/construction/finite bounds. Emitted atom/connector witnesses MUST verify
  the table's counts, geometry and connectivity. SiC and NaCl MUST use actual
  v2 backslash continuation to advance lattice cells/rows/layers: removing markers
  MUST break the intended unique atom placement. Doubling maxiter MUST preserve
  all five geometry attribute buffers. Cite structural references in README.
- **RND-R117** (MUST) Selector and direct URLs MUST expose all ten models. Each
  MUST define camera, target and lights, with geometry bounds inside square and
  16:9 default camera frusta. Native R/G/B and LIGHT only, no MATERIAL. README MUST
  list models, colors, editing/opening instructions and idealized/finite-boundary
  scope, including the distinction between new3C SiC and legacyABCB stacking.
  Browser verification MUST load all ten by selector/direct URL on WebGL2,
  render visible structures without page errors and capture all ten for inspection.

| File | Construction/witness |
| --- | --- |
| 01-water-hydrogen-bonds.mdg | Three H2O units,104.5-degree H-O-H angle,6covalent bonds and2dashed guides |
| 02-methane-tetrahedron.mdg | CH4, four equal bonds and regular tetrahedral directions |
| 03-benzene-ring.mdg | C6H6 planar hexagon,12primary links and3extra Kekule double-bond rails |
| 04-ethanol.mdg | Idealized staggered C2H6O,9atoms and8primary bonds |
| 05-buckminsterfullerene.mdg | Ideal truncated-icosahedral C60 cage,90edges,degree3 and12pentagonal/20hexagonal faces |
| 06-diamond-cubic.mdg | 64carbon sites in2x2x2 eight-site conventional cells, tetrahedral nearest links |
| 07-graphene-sheet.mdg | 32carbon sites in4x4 two-site honeycomb cells, planar nearest links |
| 08-sodium-chloride.mdg | 4x4x4 alternating32Na/32Cl grid,144nearest links and6fold interior coordination |
| 09-silicon-carbide.mdg | 3C/zincblende2x2x2 lattice,32Si/32C,only heteronuclear nearest links, interior coordination4 |
| 10-hexaamminecobalt.mdg | Idealized [Co(NH3)6]3+ cation,1Co/6N/18H,24links and octahedral donor geometry |

## Grammar and Interface

Existing .mdg only; no fonts/textures/imports. Prefix backslash semantics per
SPEC0350; legacy source is reference only and remains unchanged.

## Semantics

All models static and finite. Atom colors/radii distinguish elements, not exact
van der Waals or covalent radii. Molecules are idealized; hydrogen-bond arrangement
is illustrative, benzene's rails are a schematic Kekule depiction, C60 is an ideal
uniform-edge cage, lattice surfaces unpassivated. NaCl sticks indicate ionic
neighbors. Co complex is an isolated cation with idealized ligand geometry.

## IR Mapping

Existing BALL/segment/profile/continuation/camera/light representations unchanged.

## Errors and Edge Cases

Arbitrary edits retain existing engine diagnostics. Intentional atom/stick overlap
is expected; no watertightness/export or physically optimized geometry guarantee.

## Acceptance Criteria

Given each model, compiling/seeking0,1,0 yields finite bounded geometry and exactly
repeats initial positions. Raising the guard does not change any buffer. Given
emitted atoms/links, formula/graph/geometry witnesses match the table. Removing
continuation breaks unique crystal placements. All ten open with useful views.

## Test Plan

| Requirement | Test |
| --- | --- |
| GEO-R053 | ../webapp/test/conformance/geometry/chemistry-models.test.ts — compile/finite/budget/repeatability/distinctness |
| GEO-R054 | same file — emitted atom/link/angle/lattice/cage/continuation/guard witnesses; independent review |
| RND-R117 | same file — catalog/README/frusta; wrapper WebGL2 gallery and all-ten preview inspection |

## Parity Notes

Legacy sic.mdg inspected read-only: its ABCB4H example inspires continuation-based
assembly. New SiC uses a distinct standard3C cubic basis, explicit finite counts,
current v2 prefix syntax and native BALL/profile primitives; no corpus migration.

## Open Questions

None. Structural illustrations and educational graph/geometry are the scope.

## Changelog

- 2026-12-04 — Approved under ADR-0009 after spec-authoring checklist self-review:
  explicit catalog, finite/chemical structural witnesses, real continuation,
  native-raster framing/browser tests and clear idealization scope. Independent
  review requested before models; independent spec_review approved without
  blockers. No engine changes necessary.

- 2026-12-04 — Implemented: ten native-raster models, selector/README, nineteen
  tagged tests. Focused run passes all19, including emitted formula/graph/angle/
  cage/lattice witnesses and continuation deletion checks. Wrapper build passes;
  full-suite, browser and independent conformance verification in progress.

- 2026-12-04 — Verified: independent spec_review and conformance_review pass;
  nineteen focused tests pass independently. Final npm run check exits0:
  987tests pass/19existing optional skips,238passing files/7skipped; typecheck,
  lint,58specs/422IDs,416covered (six prior Draft gaps), builds/declarations pass.
  Wrapper build passes and all11 chemistry source/build files match. Actual
  Chromium SwiftShader gallery passes all ten selector/direct URLs, explicitly
  WebGL2, visible geometry/export enabled/no page errors. Root and independent
  reviewer inspected all ten captures plus contact sheet; final ethanol camera
  exposes all9atom silhouettes. No native GPU claim or engine changes. Legacy
  sic.mdg SHA256 unchanged. Logs: /tmp/chemistry-full-check-final.log,
  /tmp/chemistry-web-build-final.log, /tmp/chemistry-browser-final.log and
  /tmp/chemistry-independent-focused.log; previews /tmp/chemistry-contact.png.

- 2026-12-04 — SPEC0520 extracts benzene atom orbits and finite graphene/NaCl
  bond arrays. Named-child source assertion follows BENZENE->CARBON_RING after
  extraction; all emitted atom/bond/angle/determinism/framing assertions remain
  unchanged. Additional baseline witnesses preserve original geometry/counts.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
