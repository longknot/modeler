---
id: SPEC-0480
title: Biology Scene Collection
status: Superseded
owners: [core]
created: 2026-12-03
updated: 2026-12-14
---

# SPEC-0480 — Biology Scene Collection

## Summary

Superseded by SPEC-0830 following the owner’s approval on 2026-12-14 to retire
permanent gallery design/inventory contracts. The original requirements below
remain historical; they do not constrain shipped samples. Engine behavior remains
covered by active engine specifications and isolated regression fixtures.

Ten original standalone biology scenes in webapp/public/samples/biology.

## Motivation

Owner requests ten editable biology scenes following the recursive-model studies.

## Goals and Non-goals

Distinct illustrative subjects, nested/recursive constructions, useful framing,
a local guide and webapp discovery. No engine/API changes, external assets,
scientific simulation, anatomical precision or manufacturing guarantees.

## Terminology

Specimen: one complete scene. Recursive rules shrink toward a positive minsize;
nested rules assemble finite repeats of reusable components.

## Requirements

- **GEO-R047** (MUST) The biology directory MUST contain exactly the ten .mdg
  files below. Each default MUST compile through createModeler without external
  resources, with nonempty finite positions/normals/colors/weights, fewer than
  120000 triangles, and no diagnostic indicating an evaluation limit. Recompile
  and seek0 after seek1 MUST reproduce the initial positions exactly.
- **GEO-R048** (MUST) Each scene MUST implement its named construction using
  editable named rules and document the subject, construction and repetition/
  recursion bound in source comments. Neuron, fern, coral and mycelium MUST use
  shrinking recursion with positive minsize; other constructions MUST be finite.
  All ten complete default position-buffer hashes MUST differ.
- **RND-R114** (MUST) The webapp selector and direct sample URLs MUST expose all
  ten scenes. Each source MUST define a camera, look-at target and lights, with
  geometry bounds inside its default square and16:9 camera frusta. A local README
  MUST list all ten files, construction/editing ideas and opening instructions.
  Browser verification MUST load all ten, show nonempty rendered specimens,
  expose selector entries, and report no page errors. Inspect all ten previews.

| File | Subject and construction |
| --- | --- |
| 01-dna-double-helix.mdg | Paired twisting backbone tubes and colored base-pair rungs |
| 02-pyramidal-neuron.mdg | Soma, recursively forked dendrites and long axon |
| 03-fern-frond.mdg | Curved tapering rachis, paired pinnae and repeated pinnules |
| 04-branching-coral.mdg | Recursive fan-like branches, terminal polyps and seabed |
| 05-mushroom-colony.mdg | Nested fruiting bodies with revolved caps and radial gills |
| 06-sunflower-phyllotaxis.mdg | Golden-angle spiral seed placement and radial petals |
| 07-diatom-shell.mdg | Perforated circular shell, radial pores and rim ribs |
| 08-virus-capsid.mdg | Repeated capsid units and outward radial spikes |
| 09-mycelium-network.mdg | Recursive spreading hyphae and terminal nodes |
| 10-jellyfish-medusa.mdg | Revolved bell, radial canals and curled tentacles |

## Grammar and Interface

Existing .mdg syntax only; .mdg files load independently with no imports.

## Semantics

Static deterministic studies. Finite repeats and scale cutoff bound expansion;
maxiter is a guard and MUST NOT be the intended termination mechanism. Modest
support surfaces and stylized color are allowed. Precomputed placement values
may supplement rules where the DSL lacks procedural numeric expressions.

## IR Mapping

Existing rule/repeat/profile/vertex/segment/BALL/camera/light semantics only.

## Errors and Edge Cases

Arbitrary edits retain existing engine diagnostics. Intentional overlaps or
separate biological components are allowed. No exact geometry parity required.

## Acceptance Criteria

Given each named file, compiling and seeking0,1,0 emits finite bounded geometry
and reproduces the initial positions. Given source/rule inspection and output
hashes, subjects have the specified constructions and all outputs differ.
Given selector/direct URLs, all scenes open and render with useful default views.

## Test Plan

| Requirement | Test |
| --- | --- |
| GEO-R047 | ../webapp/test/conformance/geometry/biology-scenes.test.ts — compile/buffers/budgets/repeatability |
| GEO-R048 | same file — bounded rule constructions and distinct hashes; independent source review |
| RND-R114 | same file — catalog/README/frustum tests; webapp browser gallery regression and preview inspection |

## Parity Notes

Original v2 scenes; legacy remains read-only. No migration or external references.

## Open Questions

None. Biology-inspired visual studies are the scope of the requested collection.

## Changelog

- 2026-12-03 — Approved under ADR-0009 after spec-authoring self-review: explicit
  ten-subject catalog, bounded existing syntax, deterministic output witnesses,
  camera/browser acceptance and no engine expansion. Independent review requested
  before sample implementation. Independent spec_review approved without blockers.

- 2026-12-03 — Implemented the ten standalone scenes, selector entries and local
  guide. Eleven conformance tests pass, including finite/bounded output, exact
  seek/recompile repeatability, distinct hashes and both camera-frustum aspects.
  Browser initially passed all ten selector/direct URLs; visual review refined
  fern joins, coral density, sunflower backing and jellyfish canal/ribbon normals.
  Independent construction/termination and preview review passed; final full and
  browser verification rerun against the refined sources follows.

- 2026-12-03 — Verified after final independent conformance review pass, including
  all ten refreshed browser previews and identical five-buffer output when the
  maxiter guard is doubled6000->12000. Final npm run check exits0:
  /tmp/biology-verified-check.log —940 tests pass,19 existing optional skips,
  235 passing files; typecheck/lint/spec-lint/trace/build/declarations pass.
  Coverage413 IDs/407 covered, six pre-existing Draft gaps unchanged, no orphans
  or new gaps. Final browser /tmp/biology-browser-final.log passes1/0skips for
  all ten selector/direct URLs, nonempty renders and no page errors. Web build
  passes; Chromium SwiftShader used, no native GPU claim. Final contact sheet
  /tmp/biology-review-contact-final.png inspected. All three requirements covered.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.
