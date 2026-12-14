---
id: SPEC-0840
title: Retired Sample Contracts
status: Superseded
owners: [core, webapp]
created: 2026-12-14
updated: 2026-12-14
---

# SPEC-0840 — Retired Sample Contracts

## Summary

Superseded by SPEC-0830. Original sample-only requirements extracted from mixed specifications are retained verbatim below so their stable IDs and historical meaning remain inspectable. They no longer require gallery membership/design.

## Motivation

Historical only; see SPEC-0830 for the active gallery lifecycle and verification policy.

## Goals and Non-goals

Historical only; see SPEC-0830 for the active gallery lifecycle and verification policy.

## Terminology

Historical only; see SPEC-0830 for the active gallery lifecycle and verification policy.

## Requirements

Originally 0330-two-rail-profiles.md.

- **RND-R093** (MUST) The wrapper MUST offer two-rail-text.mdg with opt-in Open Sans
  Bold loading using existing stale-load protections, showing capped curved MODEL
  text between two sampled arc rails. README MUST explain the new syntax and limits.

Originally 0340-knots-sample.md.

- **RND-R094** (MUST) The webapp MUST offer knots.mdg in its selector and direct
  sample URL. It MUST construct a pentagonal tube with radial normals using
  RING * ZPATH : YPATH : XPATH and ALINETO, with default frequencies16/80/73,
  radius0.4, step_size1, steps4000 and color0. Controls MUST use semantic numeric
  parameters X/Y/Z/radius/step_size/steps/color; steps MUST be int1..10000 and
  maxiter MUST accommodate10001 track captures. All ten legacy frequency/steps
  presets MUST be preserved under identifier-safe names. color MUST drive H hue.
  Default and all presets MUST compile to finite nonempty geometry and default
  seek0 MUST repeat exactly after seek1. Sample MUST include explicit camera and
  lighting for a visible default view, require no font/network asset, and README
  MUST explain parameters, sampled construction and possible self-intersections.

Preset values (all retain radius0.4, step_size1 and color0 unless separately edited):

| Name | X | Y | Z | steps |
| --- | --- | --- | --- | --- |
| p_5_16_18 | 5 | 16 | 18 | 2000 |
| p_5_85_1 | 5 | 85 | 1 | 2000 |
| p_63_33_20 | 63 | 33 | 20 | 4000 |
| p_56_9_75 | 56 | 9 | 75 | 4000 |
| p_71_24_39 | 71 | 24 | 39 | 4000 |
| p_93_15_67 | 93 | 15 | 67 | 4000 |
| p_16_80_73 | 16 | 80 | 73 | 4000 |
| p_64_16_73 | 64 | 16 | 73 | 4000 |
| p_64_32_91 | 64 | 32 | 91 | 4000 |
| p_59_15_84 | 59 | 15 | 84 | 4000 |

Originally 0350-rule-continuations.md.

- **RND-R095** (MUST) The webapp MUST offer continuation-track.mdg demonstrating
  straight/left/up modular pieces joined by backslashes with a swept profile.
  The sample MUST compile without fonts and show connected nonempty finite
  geometry. README MUST describe syntax, frame isolation and local DFS behavior.

Originally 0430-profile-bevels.md.

- **RND-R109** (MUST) Webapp MUST expose experimental/beveled-disc.mdg via selector
  and direct URL showing sharp, chamfered and rounded discs. Source/README MUST
  explain syntax, width/depth/segments, scaling and initial restrictions. An actual
  browser screenshot MUST visibly distinguish the three edge treatments.

Originally 0440-compound-profile-bevels.md.

- **RND-R110** (MUST) text-cutout-circle.mdg MUST add profile-level
  `BEVEL { width .001 depth .02 segments 4 }` while retaining MODEL text, radius2,
  thickness.28 and its O/D material islands. README MUST explain compound bevel
  limits and width editing. Actual browser verification MUST load bundled font,
  compile this sample, show rounded outer/letter rims with open letter strokes
  and retained islands, and prove deterministic repeat capture. No font or sample
  outline changes merely to bypass an offset validation failure.

Originally 0450-permissive-bevels.md.

- **RND-R111** (MUST) text-cutout-circle.mdg MUST demonstrate
  `BEVEL { width .02 depth .02 segments 4 permissive true }`, retaining original
  MODEL outlines/font/size and thickness. README/source comments MUST explain
  permissive artifacts and how to restore strict mode. Actual browser verification
  MUST compile/render the wider bevel, retain deterministic PNG capture and
  visually inspect cavity artifacts. Existing strict .001 acceptance and .02
  rejection MUST remain separately tested on the same unaltered outlines.

Originally 0460-clipped-miter-bevels.md.

- **RND-R112** (MUST) text-cutout-circle.mdg MUST demonstrate width/depth.02,
  segments4, permissive true, miterlimit1.1 without font/outline changes. Source
  and README MUST explain the experiment and remaining folds. Browser evidence
  MUST compare limited and unlimited M close-ups and repeat PNG captures.

Originally 0470-edge-collapse-bevels.md.

- **RND-R113** (MUST) text-cutout-circle.mdg MUST demonstrate width/depth.02,
  segments4, edgecollapse true, without permissive or miterlimit, retaining exact
  font/outline/scale/thickness. README MUST explain MVP restrictions. Browser
  comparison MUST show the event-aware M against raw permissive .02 output and
  repeated deterministic PNG; tests MUST retain all previous mode witnesses.

Originally 0630-environment-demo-scenes.md.

- **RND-R129** (MUST) The webapp MUST list three self-contained manifest demos named Studio metals, Daylight diffuse and Glass gallery, with distinct source/material compositions and directional HDR environments as specified below.

## Grammar and Interface

Historical only; see SPEC-0830 for the active gallery lifecycle and verification policy.

## Semantics

Historical only; see SPEC-0830 for the active gallery lifecycle and verification policy.

## IR Mapping

Historical only; see SPEC-0830 for the active gallery lifecycle and verification policy.

## Errors and Edge Cases

Historical only; see SPEC-0830 for the active gallery lifecycle and verification policy.

## Acceptance Criteria

Historical only; see SPEC-0830 for the active gallery lifecycle and verification policy.

## Test Plan

Historical only; see SPEC-0830 for the active gallery lifecycle and verification policy.

## Parity Notes

Historical only; see SPEC-0830 for the active gallery lifecycle and verification policy.

## Open Questions

Historical only; see SPEC-0830 for the active gallery lifecycle and verification policy.

## Changelog

- 2026-12-14 — Owner-approved retirement under SPEC-0830. Relocated declarations verbatim; active engine requirements remain in their original specifications. IDs remain in ownership/traceability history.
