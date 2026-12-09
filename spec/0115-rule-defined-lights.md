---
id: SPEC-0115
title: Rule-Defined Lights
status: Verified
owners: [core]
created: 2026-11-15
updated: 2026-12-05
---

# SPEC-0115 — Rule-Defined Lights

## Summary

Defines lights as scene entities produced by ordinary rule evaluation rather than
host shader uniforms. A program may name a `lightrule`; evaluating that rule
collects `LIGHT` commands (position from the frame, color from the frame) into a
per-time-sample light list consumed by the renderer. This makes lights composable
with rules, selectors, and transforms and ready for animation.

## Motivation

Legacy lighting was supplied by the GUI's shader preamble and, in some models, by
`uniform lightPos`/`specColor`/`phongPower` declarations applied directly to the
shader. Those uniforms were global, not rule-composable, and could not be
animated by scene evaluation. We want lights that:

- are authored with the same rules/transforms/selectors as geometry;
- are evaluated per time sample (and thus animatable once `ANIM` lands);
- do not require shader-specific uniform names;
- have deterministic ordering and clear limits.

## Goals and Non-goals

**Goals**

- A `lightrule NAME` directive and a `LIGHT` command.
- Light position and color derived from the evaluated frame.
- Rule nesting, selectors, recursion, and weights work for lights.
- Deterministic light lists with a documented cap.
- Renderer/API use the evaluated lights for screen and PNG rendering.
- No dependence on legacy `uniform light*` shader names.

**Non-goals**

- Directional, spot, area, or textured lights.
- Shadows, HDR, light baking, or lightmaps.
- Per-light Phong power/intensity tuning in v1 (color scaling is enough).
- Timeline playback itself; lights are sampled from the current time sample by
  the evaluator.
- Legacy uniform-lighting compatibility (a separate mapping may be added later).

## Terminology

| Term | Meaning |
| --- | --- |
| Light rule | The rule named by `lightrule`. |
| Light command | A `LIGHT` invocation inside a rule. |
| Light pass | Evaluation of the light rule to collect lights. |
| Light list | Evaluated lights for one time sample. |
| Light frame | The frame used to resolve a `LIGHT` command. |

## Requirements

- **LIGHT-R001** (MUST) A program MAY declare at most one `lightrule NAME`.
  Without one, the program produces no model lights. A duplicate declaration is
  a parse error (`LANG-E011`).
- **LIGHT-R002** (MUST) The parser MUST accept `LIGHT [shape]` as a command,
  case-insensitively. Its body applies transforms to the current frame. The
  geometry pass MUST ignore `LIGHT`. The light pass MUST execute transforms,
  rule invocations, `FRAME`, and frame-control commands (`MOVETO`, `PUSH`,
  `POP`, `RESET`), but MUST ignore geometry-emitting drawables (`VERTEX`,
  `LINETO`, `SLINETO`, `BLENDTO`, `ALINETO`, `AMOVETO`, `HASH`) and isosurface
  invocations entirely, including their body transforms and frame effects. The
  light pass MUST NOT emit geometry. A `LIGHT` body applies transforms to a copy
  of the current frame and leaves the current frame unchanged (like `VERTEX`).
- **LIGHT-R003** (MUST) A light's position MUST be the light frame's world
  position after transforms; its color MUST be the frame's RGB. Alpha is ignored
  and intensity is fixed at `1` in v1.
- **LIGHT-R004** (MUST) The light pass MUST evaluate the `lightrule` with the same
  rules, selectors, params, time `t`, and limits as geometry, including nested
  rule references, recursion, and weighted/sequential/hash selection.
- **LIGHT-R005** (MUST) The light pass MUST use deterministic state independent
  of the geometry pass: its own RNG reset from the same seed, its own
  `sequential` cursor map, its own `hash`/`autohash` tables, and its own
  depth/frontier state. Geometry selection MUST NOT affect lights and light
  selection MUST NOT affect geometry. `sequential` remains order-dependent
  within the light pass; pure selectors are preferred for lights.
- **LIGHT-R006** (MUST) The evaluator MUST cap the light list deterministically.
  More than four emitted lights is `EVAL-E010`; an unknown `lightrule` is
  `EVAL-E009`.
- **LIGHT-R007** (MUST) Light order MUST follow emission order. Identical inputs
  MUST produce an identical light list.
- **LIGHT-R008** (MUST) The API and renderer MUST use the evaluated light list for
  on-screen rendering and `exportPNG`; `exportSTL` MUST remain unaffected.
- **LIGHT-R009** (MUST) Lights MUST be evaluated for the current time sample and
  MUST NOT be baked into `SceneDef`. Advancing `t` MUST be able to change the
  light list without recompiling.
- **LIGHT-R010** (SHOULD) The light list SHOULD be part of the evaluated output
  (adjacent to the command stream), not a renderer-only side channel, so hosts
  and tests can inspect it.
- **LIGHT-R011** (MUST) A rule definition MAY be used both as the `lightrule`
  and as an ordinary geometry rule. The light pass extracts `LIGHT` output and
  emits no geometry; the geometry pass draws geometry and ignores `LIGHT`. Both
  passes evaluate at the same `t` with independent state. A shared rule MUST be
  deterministic across passes; authors SHOULD use pure selectors and explicit
  tracks so the light and drawn object coincide.

## Grammar and Interface

```ebnf
directive = "lightrule" , ident , newline | ... ;
command   = "LIGHT" , [ shape ] | ... ;
```

```ts
export interface Light {
  readonly position: Vec3;
  readonly color: Vec3;
}

export interface Settings {
  readonly lightRule: string | null;
  // ... existing settings
}

export interface CommandStream {
  readonly irVersion: 1;
  readonly commands: readonly Command[];
  readonly lights?: readonly Light[];
}
```

Example:

```text
lightrule LIGHTS

rule LIGHTS {
  LIGHT { x  2.0 y  3.0 z  2.0 R 1.0 G 1.0 B 1.0 }
  LIGHT { x -2.5 y -1.0 z  1.5 R 0.9 G 0.55 B 0.45 }
}

rule SCENE {
  R 0.95 G 0.65 B 0.2 A 1
  SPHERE
}
```

## Semantics

- `LIGHT` inside a nested `FRAME` or rule inherits the accumulated frame
  position/orientation/scale; `x/y/z` and body transforms move the light. The
  light body is evaluated on a copy and does not move the current frame.
- The light color is the frame's RGB; `A` and `u/v/H/L` do not affect it.
- The light pass starts at `SceneDef.settings.lightRule`; absent → empty list.
  It uses a fresh evaluator state and RNG reset to the same seed as geometry.
- Geometry and light passes ignore each other's output, so rules may be shared.
  Geometry-emitting drawables in the light pass are inert, including their body
  transforms and frame effects; use explicit transforms, `FRAME`, or frame
  control to position a light.
- A shared rule can also draw the light object: name it with `lightrule`, invoke
  it from geometry, and put `LIGHT` plus the object geometry in the same body.
  The light pass takes the light and the geometry pass draws the object.
- More than four emitted lights is an error, not truncation. Zero lights is valid.
- Light positions/colors are sampled at the evaluation `t`. The same light pass
  runs at each time sample and the renderer receives the new list.
- The light pass is a separate evaluation pass with pass-local state
  (`ADR-0010`). Geometry, lights, and a future scene camera MUST NOT share
  selector/RNG/hash/traversal state.
- `sequential` is allowed in a light rule but is order-dependent within the
  light pass. `weight`, `hash`, `autohash`, and `depth` are the preferred
  selectors for lights.
- The list is not part of `SceneDef`; it is evaluated output only.

## IR Mapping

- `SceneDef.settings.lightRule: string | null` (additive IR field).
- `CommandStream.lights: Light[]` (additive evaluated output).
- `RenderFrame.lights` is populated from `CommandStream.lights`.
- No legacy uniform names are involved.

## Errors and Edge Cases

- Duplicate `lightrule` → `LANG-E011`.
- `lightrule` with missing/invalid name or extra values → `LANG-E013`.
- `lightrule` names an undeclared rule → `EVAL-E009`.
- More than four lights → `EVAL-E010`.
- A geometry-emitting drawable or isosurface in the light pass is ignored
  entirely (no geometry, no frame change).
- A `LIGHT` in the geometry pass is ignored (no light emitted there).
- Recursion/depth/stack failures retain existing `EVAL-E003` behavior.
- Non-finite positions/colors fail the existing finite checks (`EVAL-E008`).

## Acceptance Criteria

```gherkin
Given a lightrule emitting two LIGHT commands
When the scene is evaluated at t=0
Then the light list contains both positions and RGB colors in emission order

Given a LIGHT nested inside FRAME transforms
When the light rule is evaluated
Then the light position reflects the accumulated frame transform

Given a rule containing both LINETO and LIGHT
When geometry runs
Then the line is drawn and no light is emitted by the geometry pass
And when the light pass runs
Then the light is collected and no geometry is emitted

Given five LIGHT commands
When the light rule is evaluated
Then EVAL-E010 is returned

Given the light rule uses a weighted selector and the same seed
When evaluation runs twice
Then the light list is identical

Given a non-default light list
When exportPNG runs
Then the image is lit by those lights
And exportSTL output is unchanged

Given `lightrule SUN` and a rule body containing `LIGHT` and geometry
When `SUN` is also invoked by the geometry rule
Then the light pass collects the light and the geometry pass draws the object
```

## Test Plan

| Requirement | Test |
| --- | --- |
| LIGHT-R001 | `test/conformance/lighting/declaration.test.ts` — `[LIGHT-R001] ...` |
| LIGHT-R002 | `test/conformance/lighting/commands.test.ts` — `[LIGHT-R002] ...` |
| LIGHT-R003 | `test/conformance/lighting/frames.test.ts` — `[LIGHT-R003] ...` |
| LIGHT-R004 | `test/conformance/lighting/rules.test.ts` — `[LIGHT-R004] ...` |
| LIGHT-R005 | `test/conformance/lighting/determinism.test.ts` — `[LIGHT-R005] ...` |
| LIGHT-R006 | `test/conformance/lighting/limits.test.ts` — `[LIGHT-R006] ...` |
| LIGHT-R007 | `test/conformance/lighting/order.test.ts` — `[LIGHT-R007] ...` |
| LIGHT-R008 | `test/conformance/lighting/render-export.test.ts` — `[LIGHT-R008] ...` |
| LIGHT-R009 | `test/conformance/lighting/time.test.ts` — `[LIGHT-R009] ...` |
| LIGHT-R010 | `test/conformance/lighting/output.test.ts` — `[LIGHT-R010] ...` |
| LIGHT-R011 | `test/conformance/lighting/shared-rule.test.ts` — `[LIGHT-R011] ...` |

## Parity Notes

Legacy lighting used GUI shader-preamble uniforms and model
`uniform lightPos`/`specColor`/`phongPower` declarations applied by
`SetUniforms`. This spec intentionally replaces that with rule-defined lights.
The legacy uniform form is not supported by the core; a compatibility mapping
could be added later. Legacy has no rule-based light semantics to match.

## Open Questions

- Maximum lights: four (current shader contract) versus raising the renderer cap.
- Per-light intensity/Phong power/ambient color in a later revision.
- Whether multiple named light rules (groups) are ever needed.
- Directional/spot light types and shadow support.
- Whether to expose the evaluated light list through the public API.

## Changelog

- 2026-11-28 — SPEC-0230 extends light records/evaluation/transport with scale-based
  radius; previous point-only assumptions are superseded for the path tracer.

- 2026-11-15 — Installed under `spec/`, implemented, and verified with tagged
  lighting/API/IR tests; `npm run check` is green. `CommandStream.lights` is
  additive and optional for backward-compatible streams; the evaluator emits it
  when available.
- 2026-11-15 — Recorded `ADR-0011`: full rule syntax in light rules, but
  geometry-emitting drawables/isosurfaces are inert in the light pass; added
  `LIGHT-R011` for shared light/geometry rules. Camera rules follow the same
  policy.
- 2026-11-15 — Recorded owner decisions: a dedicated `lightrule` pass,
  time-dependent tracks for animated lights, and pass-local evaluation state
  (`ADR-0010`). Expanded `LIGHT-R005` to cover sequential cursors, hash state,
  and frontier/depth, and documented that `sequential` is order-dependent within
  the light pass.
- 2026-11-15 — Created as a Draft for rule-defined, animation-ready lights.

### Scale-based spherical light extension (2026-11-28)

SPEC-0230 supersedes earlier point-only/finite-light deferrals: IR Light and
RenderLight add optional readonly radius:number (missing means0); DSL LIGHT
resolves abs(accumulated scale). Retained playback preserves radius. Raster
backends accept radius and retain point-light shading; the production tracer
samples spherical lights and shows them on primary/delta paths. Existing rule
pruning and bundled scene sources are unchanged.

### Shared webapp preview rig (2026-12-05)

SPEC0720 supplies wrapper-only RenderFrame preview lights on every backend when
source lighting and environment are absent. Engine model-light semantics remain
unchanged. Explicit empty lightrule/environment suppress fallback. The ray adapter
retains authored-light compatibility conversion separately; Scene intensities does
not disable a generated preview rig for an otherwise unlit scene.
