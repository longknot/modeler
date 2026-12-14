---
id: SPEC-0490
title: Futuristic and Sci-Fi Scene Collection
status: Superseded
owners: [core]
created: 2026-12-03
updated: 2026-12-14
---

# SPEC-0490 — Futuristic and Sci-Fi Scene Collection

## Summary

Superseded by SPEC-0830 following the owner’s approval on 2026-12-14 to retire
permanent gallery design/inventory contracts. The original requirements below
remain historical; they do not constrain shipped samples. Engine behavior remains
covered by active engine specifications and isolated regression fixtures.

Ten original standalone sci-fi scenes in webapp/public/samples/sci-fi.

## Motivation

Owner requests ten futuristic and science-fiction scenes following the biology set.

## Goals and Non-goals

Distinct subjects and silhouettes, editable nested rules, lit default views,
standalone assets and webapp discovery. No engine/API extensions, external assets,
physical simulation, interactive gameplay or manufacturing guarantees.

## Terminology

Assembly: a named rule combining reusable components. Recursive assemblies
shrink toward a positive minsize; other assemblies use finite repeats.

## Requirements

- **GEO-R049** (MUST) The sci-fi directory MUST contain exactly the ten .mdg
  files below. Each default MUST compile through createModeler without external
  resources, emit nonempty finite positions/normals/colors/weights and fewer than
  150000 triangles, and return no evaluation-limit diagnostics. Recompile and
  seek0 after seek1 MUST reproduce the initial positions exactly.
- **GEO-R050** (MUST) Every scene MUST implement its listed construction through
  named assembly/component rules, document subject/construction/bounds in source
  comments, and produce a distinct complete default position-buffer hash.
  Recursive rules MUST shrink with positive minsize; finite assemblies MUST have
  explicit finite repeat counts. Doubling maxiter MUST leave all five output
  attribute buffers unchanged, demonstrating guards do not truncate defaults.
- **RND-R115** (MUST) The selector and direct sample URLs MUST expose all ten
  files. Each scene MUST define a camera, look-at target and lights, with geometry
  bounds inside square and16:9 default camera frusta. A local README MUST list
  filenames, construction/editing ideas and opening instructions. Actual browser
  verification MUST load every scene through selector and direct URL, render a
  visible model without page errors, and capture all ten for visual inspection.

| File | Subject and construction |
| --- | --- |
| 01-orbital-ring-station.mdg | Habitation wheel, radial spokes, central hub and docking modules |
| 02-deep-space-explorer.mdg | Layered spacecraft hull, swept wings, engines and antenna |
| 03-warp-gate.mdg | Segmented upright portal with concentric energy rings and support pylons |
| 04-neon-megacity.mdg | Varied stepped towers, illuminated windows and elevated bridges |
| 05-fusion-reactor.mdg | Toroidal plasma chamber, repeated containment coils and service base |
| 06-survey-mech.mdg | Bipedal machine with armored torso, articulated limbs and sensor head |
| 07-lunar-outpost.mdg | Modular domed habitat, connecting corridors, solar arrays and landing pad |
| 08-dyson-swarm.mdg | Central star with multiple orbital swarms of solar collectors |
| 09-quantum-computer.mdg | Suspended cryogenic plate stack, support rods, cables and processor core |
| 10-holographic-star-map.mdg | Projector table, wireframe planet, orbital paths and constellation markers |

## Grammar and Interface

Existing .mdg syntax only; independent files without fonts, textures or imports.

## Semantics

Static authored scenes. Existing profiles, revolutions, tubes, solids, native R/G/B colors and finite/
scale-bounded rules suffice. The current WebGL2 backend does not support
surface-v1 MATERIAL blocks, so defaults MUST use native colors and LIGHT rules
without MATERIAL. Bright accents do not imply emission or bloom. No ray-tracer
dependency.

## IR Mapping

Existing scene/evaluator/geometry/material/camera/light representations unchanged.

## Errors and Edge Cases

Arbitrary source edits retain existing engine diagnostics. Intentional overlap
and disconnected components are allowed; no exact topology or physical parity.

## Acceptance Criteria

Given each named file, compiling and seeking0,1,0 yields finite bounded geometry
and exact initial positions. Raising the iteration guard does not change any
attribute buffer. Given all files, their hashes and constructions differ.
Given selector/direct URLs, all ten open with visible usefully framed models.

## Test Plan

| Requirement | Test |
| --- | --- |
| GEO-R049 | ../webapp/test/conformance/geometry/sci-fi-scenes.test.ts — compile/finite/budget/repeatability |
| GEO-R050 | same file — constructions/bounds/distinct hashes/guard independence; independent source review |
| RND-R115 | same file — catalog/README/frusta; wrapper gallery browser test and all-ten preview inspection |

## Parity Notes

Original v2 models; no legacy migration or edits.

## Open Questions

None; this is a creative collection using existing features.

## Changelog

- 2026-12-03 — Approved under ADR-0009 after spec-authoring checklist self-review:
  explicit catalog, finite deterministic outputs, guard independence, bounded
  geometry and camera/browser witnesses. Independent review requested before
  production samples; independent spec_review approved without blockers. No
  engine expansion authorized or necessary.

- 2026-12-03 — Conformance review caught an incorrect design assumption about
  WebGL2 material support before browser verification. Preserve default-raster
  acceptance and no-engine-change scope: author native R/G/B colors and LIGHT
  rules, omit unsupported MATERIAL blocks. Tests use an undescribed backend
  with no surface-v1 support so unsupported authoring cannot be hidden by mocks.

- 2026-12-03 — Implemented all ten scenes, selector entries, local guide and11
  tagged tests. Native-raster focused suite passes with no material support in
  the test backend; every scene also preserves all five buffers when maxiter
  doubles. Corrected city street repeat scope, station/gate front-offset order,
  holo marker/color scope and explorer framing before browser verification.

- 2026-12-03 — All ten actual Chromium WebGL2 selector/direct-URL previews and
  independent visual review pass. Full suite exposed three pre-existing sample
  reader paths after the workspace moved older files to legacy/ and pathtracer/.
  Updated only those readers and their spec notes, retaining every assertion and
  the moved files. No unrelated runtime catalog/URL changes or model restoration.

- 2026-12-03 — Verified after independent conformance review pass. Final full
  npm run check /tmp/sci-fi-verified-check.log exits0:951 tests pass,19 existing
  optional skips,236 passing files; typecheck/lint/spec-lint/trace/build/ESM/UMD/
  declarations pass.56specs/416IDs/410covered; six prior Draft gaps unchanged,
  no orphan tags/new gaps. /tmp/sci-fi-browser.log passes1/0skips for all ten
  selector/direct loads, explicitly on WebGL2; no page errors. Chromium
  SwiftShader used, no native GPU claim. Native web build passes and all ten
  captures plus /tmp/sci-fi-contact.png inspected. All three requirements covered.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
