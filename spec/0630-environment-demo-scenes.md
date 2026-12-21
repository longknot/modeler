---
id: SPEC-0630
title: Webapp Environment Mapping Demos
status: Verified
owners: [core]
created: 2026-12-05
updated: 2026-12-21
---

# SPEC-0630 — Webapp Environment Mapping Demos

## Summary

SPEC-0830 retires only RND-R129's artwork/inventory contract (preserved in
SPEC-0840). RND-R130/RND-R131 remain active feature contracts, exercised using
isolated browser/CPU fixtures rather than shipped gallery membership.

Three selectable manifest-backed demos expose SPEC-0620 environment mapping in
the separate webapp, with environment intensity and rotation controls.

## Motivation

Environment mapping currently has library/GPU tests but no selectable visual demo.

## Goals and Non-goals

Goals: self-contained, deterministic bundled HDR resources; distinct material
demonstrations; selector/direct-link access; explicit host integration and controls.
Non-goals: raster IBL, general manifest/file import UI, HDR uploads, preset UI,
importance sampling, repairing unrelated existing sample paths or library API changes.

## Terminology

Demo is a bundled scene manifest plus isolated current-DSL source and HDR panorama.
Active environment is host-owned map data retained across compilation/backend changes.

## Requirements

Historical RND-R129 is retired in SPEC-0840.

- **RND-R130** (MUST) Selecting or directly linking a demo MUST atomically prepare its source/environment through the existing scene APIs, honor the selected renderer under SPEC-1000 and illuminate it without injected preview lights; failures/stale loads MUST preserve the previously accepted source/environment.
- **RND-R131** (MUST) Ray-tracing controls MUST expose the active environment name, intensity and rotation, recreating the backend with retained source/settings on valid changes, rejecting invalid values, and removing the environment when a plain source sample/file is loaded.

## Grammar and Interface

Bundled samples under modeler-playground/public/samples/environments/:

| Selector label | Manifest | Source | Environment |
| --- | --- | --- | --- |
| Environment · Studio metals | 01-studio-metals.scene.json | 01-studio-metals.mdg | studio.hdr |
| Environment · Daylight diffuse | 02-daylight-diffuse.scene.json | 02-daylight-diffuse.mdg | daylight.hdr |
| Environment · Glass gallery | 03-glass-gallery.scene.json | 03-glass-gallery.mdg | studio.hdr |

`?sample=environments/01-studio-metals.scene.json` (and corresponding other paths)
is supported, with optional existing backend URL selection. A demo retains the selected raster or tracing backend under SPEC-1000. The source editor displays
the loaded DSL rather than manifest JSON. Manifest source/HDR URIs are relative.
No new library exports or DSL directives.

## Semantics

SPEC-1000 extends the built-in mapped profile to WebGL2. Library-created views accept optional environmentMap alongside images. A map replaces studio lighting and survives automatic fallback.

SPEC-0830 supersedes collection names/counts/design obligations throughout this
document. RND-R130/RND-R131 apply to environment-bearing scenes generally; named
demos and maps are frozen feature fixtures, not permanent public inventory.

All three scenes use explicit cameras, bounded static geometry, explicit surface-v1
materials, no authored LIGHTs or emission. Studio metals includes sharp and rough
metal spheres plus diffuse ground. Daylight diffuse includes at least three
differently coloured diffuse spheres and diffuse ground. Glass gallery includes
at least two transmissive spheres with IOR >1 and a contrasting opaque material
plus diffuse ground. Each source produces fewer than 10000 triangles and at least
three balls; geometry is finite and deterministic. Scene defaults do not override
existing ray-tracer sample/interaction/quality settings; the existing default
three-interaction budget can show directly reflected/refracted environments.

Both HDR assets are authored here from deterministic analytic studio/daylight
patterns, with a committed generator and documented origin. Assets are 128x64
Radiance RGBE, contain nonconstant chromatic linear radiance with maximum >1,
and use broad luminous features for reasonable convergence without importance
sampling. They are genuine equirectangular maps, not emissive scene cards. Studio
uses warm/cool softboxes; daylight uses sky/ground and a broad warm sun. No external
network/assets, Math.random, dependencies, legacy edits or corpus migration.

Preparing a demo uses parseSceneManifest, loadScene and loadSceneEnvironment with
explicit fetchSceneResource and the manifest response URL as base. Decode/resource
errors show existing source-load failure UI without accepting partial source/map.
An existing load generation counter prevents stale success/failure acceptance.
Only successful preparation replaces source/environment and then switches backend.
Demo rendering passes the map via environmentMap; tracerPreviewFrame injects no
default lights when a map is active, regardless of preview-lighting selector.
Authored lights remain honoured for subsequent edits. Source edits/compilation,
quality changes, PNG capture, hide/show editor and raster/tracer switching retain
the active map. SPEC-0650 and SPEC-1000 provide mapped lighting and controls on both raster backends. Switching back to
ray tracing restores the retained map/settings.
A plain sample or
file clears the map and returns to existing lighting semantics. Failed loads and
cancelled loads do not clear/replace the accepted map or controls.

In ray-tracing controls, Environment shows the selected manifest resource name
(or None). Intensity is a labelled numeric input, finite [0,10], step0.1; rotation
is a labelled numeric input in degrees, finite [0,360], step15, converted to radians.
Both are disabled without a map and default from the accepted manifest settings
(these bundled manifests remain inside these control bounds). A valid change
may be off-step: step values are UI increments, not extra validation constraints.
It recreates the immutable backend using existing switchBackend behavior and retains
the current DSL and other renderer settings. Invalid/empty/nonfinite/out-of-range
values leave accepted rendering untouched and restore the previous displayed
value. Intensity0 disables environment radiance; rotation changes directional
background/reflections. UI names/ranges/defaults are visible and meaningful;
existing resolution/sample budgets and export sizing remain unchanged.

## IR Mapping

Manifests prepare source/map via ./scene. Source compiles through existing APIs;
map enters WebGPUPathTracerOptions. All integration/UI is wrapper-owned.

## Errors and Edge Cases

Existing API-E006/E007 diagnose manifest/resource failures. Explicitly selected but unsupported WebGPU
uses existing Unavailable/recovery UI; no silent raster imitation of mapping.
Rapid demo/plain selection must not leak a stale map. Loading/editing workflows
remain enabled after a failed dependency load. Existing unrelated sample-path
issues are recorded separately and are not bypassed by weakening tests.

## Acceptance Criteria

Given each demo, when loaded from selector or direct URL, then DSL compiles with
finite bounded geometry, the selected renderer is retained and the named map is active.
Given studio/glass views, when rotation changes, then their background/reflections
change. Given intensity0 without authored/emissive lights, captures become black;
restoring intensity restores lighting. Repeated fixed-budget PNG exports match.
Given a selected demo and failed/malformed HDR request or delayed load superseded
by another sample, then the prior/newer accepted source and environment survive.
Given plain source selection, then environment controls disable and preview
lighting returns to its existing semantics. Controls retain values on quality
and backend changes, while invalid values do not recreate an accepted renderer.

## Test Plan

| Requirement | Test evidence |
| --- | --- |
| RND-R129 | ../modeler-playground/test/conformance/scene/environment-demos.test.ts — manifest/resource decode, HDR variation, camera/material/geometry/determinism; native demo screenshots |
| RND-R130 | same CPU assets/preparation plus gated browser witness invoking modeler-playground/test/browser.test.mjs — three selector/direct URLs, real map texture/light checks and failed/stale-load recovery |
| RND-R131 | native wrapper test — name/controls/rotation/zero intensity/PNG/repeat/quality/backend retention/plain reset/invalid values |

Run full core npm run check, wrapper build and focused native environment/demo/
editor tests; independently review conformance. Record existing unrelated full
wrapper blockers explicitly; do not mark them as passing.

## Parity Notes

New optional wrapper examples using current DSL; legacy is unchanged.

## Open Questions

Future: general manifest picker, external HDR upload, raster IBL and importance sampling.

## Changelog

- 2026-12-21 — SPEC-1000 extends mapped raster lighting to WebGL2 and automatic views, including images and shared playground controls.

- 2026-12-05 — SPEC0650 extends demo hosting to opt-in mapped WebGPU raster,
  preserving tracer defaults and unsupported WebGL2/no-map behavior.

- 2026-12-05 — Implemented, then Verified after independent environment_review
  conformance PASS. CPU asset/material/manifest checks4/4 pass; tests-first
  missing-asset and missing-selector evidence in /tmp/environment-demos-red.log
  and /tmp/environment-demos-browser-red.log. Authored two reproducible HDRs and
  three manifest/source demos; wrapper build passes. Full npm run check exits0
  (/tmp/environment-demos-core-check.log):1126 pass/23 optional skips,253 passing
  files/seven skipped; typecheck/lint/spec/trace/ESM/UMD/declarations pass.
  All three new requirements covered (468 total/462 covered; six prior Draft
  gaps unchanged). Native Chrome158 NVIDIA/Pascal /tmp/environment-demos-browser-final.log:
  5/5 pass, zero skips, including all demo/control/race/export tests plus existing
  editor/edit/layout regressions. Independent review caught the secondary Lighting
  handler injecting default lights: /tmp/environment-demos-lighting-red.log proves
  live preview3!=0 before the fix; final test asserts live0 before PNG rerendering
  as well as a black intensity0 export. Native screenshots inspected for all three
  material views. Existing public share serves all manifests/source/HDRs with200.
  Unrelated old sample-path full-wrapper limitation remains separately documented
  in SPEC0280/handover; no assertions or legacy sample routes weakened/changed.

- 2026-12-05 — Clarified existing raster capability behavior after native test
  exposed an incorrect expectation of raster compilation: surface-v1 demo source
  remains subject to RND-E006 under the existing backend contract. Map/settings
  retention is tested across explicit raster failure and ray-tracer recovery;
  no raster material/IBL support or library API change is introduced.

- 2026-12-05 — Approved under ADR0009 after authoring checklist/self-review and
  independent environment_review approval. Explicit stale-load guards, immutable
  backend transitions and bounded controls are testable; clarified off-step values.

- 2026-12-05 — Proposed owner-requested visual environment demos, bounded
  synthetic HDR assets and explicit scene API integration before implementation.

- 2026-12-06 — Approved test-location amendment under SPEC-0790/ADR-0009: wrapper and shipped-sample assertions move to the explicit ../webapp/test/conformance paths above; mixed suites retain engine assertions locally. Stable IDs, semantics, assertions and native gates are preserved.

- 2026-12-14 — Owner-approved retirement under SPEC-0830: retain IDs and historical requirements; remove artwork-specific acceptance gates. Gallery integrity and engine regression gates remain active.

- 2026-12-14 — Independent review correction: retain RND-R130 atomic loading/failure/race behavior and RND-R131 environment controls under active traceability; only RND-R129 art/inventory is retired to SPEC0840. Feature witnesses use stable fixtures.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
