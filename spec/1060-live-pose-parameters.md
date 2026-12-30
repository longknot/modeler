---
id: SPEC-1060
title: Live rigid pose parameters
status: Verified
owners: [core]
created: 2026-12-25
updated: 2026-12-30
---

# SPEC-1060 — Live rigid pose parameters

## Summary

SPEC-1070 — Supersede the collected-camera exclusion only for the specified single untargeted frame. Also admit live fov operands.

Expose bounded joint controls to a running retained scene through parameter metadata and a synchronous patch API.

## Motivation

Moving a robot elbow should move the hand immediately and leave the base and bench fixed, even on a large model.

## Goals and Non-goals

Support rigid hierarchies with or without a timeline. Exclude geometry reconstruction, inverse kinematics and changes to the renderer ABI.

## Terminology

A live parameter supplies the scalar operand of a rigid transform during retained frame sampling. A patch is a partial map in author units.

## Requirements

- **PARAM-R007** (MUST) The parser and semantic binder MUST accept the live modifier only as specified below, retain live metadata and enforce the supported use sites across modules.
- **IR-R041** (MUST) Lowering MUST retain both the initial numeric transform and its optional live binding in SceneDef v1, with validation and serialization as below.
- **ANIM-R080** (MUST) Compilation MUST retain live transforms as motion roots under SPEC-0820, including zero initial poses, and reject unsupported dependencies and capacity overflow.
- **ANIM-R081** (MUST) Sampling MUST compose nested live transforms with ordinary transforms and tracks in source order at the current time, preserving static geometry and current pose exports without grammar evaluation, mesh generation or vertex uploads on an already uploaded backend.
- **API-R050** (MUST) ModelerView MUST expose live metadata and atomic setLiveParams patches as specified below, preserving playback state and separate staged overrides.
- **ANIM-R082** (MUST) The playground MUST apply live slider input on unchanged compiled source immediately without scheduling compilation, resetting playback or replacing controls, and retain the values for subsequent scene compilation.

- **PARAM-R008** (MUST) Bind live-only quaternion declarations with implicit identity, module qualification and exclusive q operand use as specified below.
- **IR-R049** (MUST) Round-trip and structurally validate the quaternion transform and parameter values in SceneDef v1.
- **ANIM-R090** (MUST) Compose quaternion transforms in local source order during initial evaluation and retained playback, preserving existing live motion, bounds, replay, seek, anchor, batch and export guarantees.
- **API-R067** (MUST) Accept, normalize and snapshot live XYZW values using the atomic patch and staged override semantics below.
- **ANIM-R091** (MUST) The playground MUST omit quaternion controls and empty groups while retaining supported parameter controls and quaternion values during edits.

## Grammar and Interface

    quaternion_declaration = "param", "live", "quaternion", identifier ;
    quaternion_transform = "q", "$", identifier ;

Use the single-line declaration without initializer, range or items. Lowercase
q is contextual before a parameter reference in a transform position.
Preserve existing calls to q, including before a parameterized repeat.
Only quaternion declarations can supply q. No implicit scalar conversions
or angle units. Existing scalar productions below remain unchanged.

    param live float Shoulder = 30 [-90, 90]
    param live int Slide = 0 [0, 5]
    view.setLiveParams({ Shoulder: 40, Slide: 2 })

The contextual modifier follows param. Require an inclusive finite numeric range. Ordinary declarations, type checks, defaults, module scope, presets and compile overrides keep SPEC-0025 semantics. Param, ParamDef and ParamMetadata gain optional live?: true. ModelerView gains setLiveParams(patch: Readonly<Record<string, number>>): void.

## Semantics

### Quaternion extension

The following extends the scalar-only clauses of this spec and SPEC-0025.
Defaults are [0,0,0,1] with live metadata, type quaternion, null bounds and
null items. Apply existing qualified module lookup and validated resolver
defaults. The scalar scene manifest and preset literal formats do not change.
Use the same allowed live placement contexts as rx, including an eligible
single-frame live camera. Exclude repeat increments, collected tracks,
profiles, shared and dynamic contexts under existing live restrictions.
Postmultiply the caller's unit orientation by the normalized XYZW operand,
renormalize the result and leave position, scale and attributes untouched.
An identity initial rotation still starts a motion root. No angle conversion,
Euler extraction, angle bounds or operation folding. Unit rotation preserves
the existing conservative position and scale bounds.

Use SPEC-0100's readonly four-number Quaternion tuple and LiveValue union.
At host boundaries accept dense four-element JS arrays of finite numbers
with norm above 1e-12 and normalize with SPEC-0570. Preserve sign. Accept
typed values through compile options, setParams and setLiveParams. Reject
invalid patches in full before mutation. Only supplied live entries merge.
getLiveParams returns effective normalized live values, getParamValues the
stored overrides and getParams the declaration metadata. Copy arrays on
input and output so callers cannot mutate engine state. Existing staging,
batching, submission and lifecycle semantics apply. The playground filters
these parameters before grouping controls, including module parameters.

### Scalar parameters

Allow direct live operands on x, y, z, rx, ry and rz in ordinary shape and invocation bodies, including rigid light placement. Apply the source angle mode or explicit unit at every sample. Allow degrees, radians, arcdegrees, orbits and tangent with their existing aliases. Require finite converted endpoints. Exclude repeat increment operands, other numeric slots, collected tracks (including camera and target) and evaluated profile definitions including their helpers. A repeat body can use live transforms.

When a scene declares live parameters, exclude dynamic rules and require a safe retained plan. Use the maximum absolute translation over the declared range in precision proofs. Treat each executed live transform as a possible latest moving ancestor. All fixed descendants sharing it follow the usual root sharing and static slot zero rules. Replaying a patch may resample the whole palette and lights. Render with the same retained buffers, time, camera and timeline position. Later seeks, playback and geometry, STL and image exports use the updated pose. Backend shadow and acceleration updates follow ordinary pose changes.

A patch must be a plain object (Object.prototype or null prototype) of finite numbers inside the declared inclusive bounds, integral for int. It requires a compiled scene, validates all own enumerable string keys against its live definitions and merges successful values into both current pose and stored compile overrides. Empty patches do nothing on a compiled scene. setParams still replaces only the stored overrides. Pending overrides cannot influence the current pose before recompilation. An absent or unavailable backend permits a logical update and later upload on restoration. Failed validation or submission leaves the previous logical pose, playback state, time and overrides intact. Patches emit no progress event. Presets and ordinary controls retain the existing playground recompile path. When an ordinary change is pending, include subsequent live changes in that compile.

## IR Mapping

A quaternion transform retains kind transform, key q, unit null, normalized
four-element value, live binding {name} with a nonempty string and source.
No scalar min, max or angleMode fields. Scene paramValues may also contain
normalized XYZW arrays. Require unit length within 1e-12 for stored tuples.
Other transforms retain numeric values and their existing live format.

Transform.live optionally stores {name, min, max, angleMode}, with string name, finite ordered numeric bounds and effective angle unit string on rotations or null on translations. Structural validation checks the six supported transform keys, excludes repeat increments, checks nonempty names, field types, bounds, permitted angle modes and finite endpoint conversions. Explicit rotation units must agree with angleMode. Lowering guarantees declaration identity, matching range and initial value from scene.paramValues. The IR carries no declarations, so structural validation does not cross-check names, ranges or initial values against parameters. Transform.value remains the compiled initial value in engine units. Absence preserves existing IR.

## Errors and Edge Cases

Malformed grammar retains LANG diagnostics. Reject non-live quaternion
declarations with PARAM-E001, unknown references with PARAM-E003, mismatched
transform bindings or live increments with PARAM-E005, scalar preset
assignments with PARAM-E004 and wrong bound override types with PARAM-E002.
Bad host tuple shapes, components, norms or live patches use API-E004.
Malformed IR uses IR-E002, nonfinite IR numbers IR-E003.

Use PARAM-E001 for invalid declarations and PARAM-E005 for disallowed live references or units. Retain normal syntax and binding errors for malformed inputs. Use IR-E002 for invalid live metadata (IR-E003 for nonfinite fields) and ANIM-E005 for unsupported retention including dynamic rules. API-E004 covers absent scene, invalid patch shape, non-live keys and invalid values. Preserve disposal and renderer diagnostics.

## Acceptance Criteria

- Given a namespaced quaternion declaration, when compiled and serialized, then its normalized initial pose and binding survive a round trip.
- Given a moving chassis with a child pivot, when patched with scalar and quaternion values, then the nested pose matches ordered rotations without an additional upload. Invalid patches preserve the last accepted pose and overrides.
- Given mixed or quaternion-only parameters, when editing in the playground, then only ordinary controls appear and remain functional.

- Given a bounded live joint, when lowered and serialized, then its initial transform and binding survive a round trip. Invalid declarations and uses return diagnostics.
- Given a static base, elbow and wrist, when a joint changes, then the current pose matches a fresh ordinary compile at the same time and upload count stays constant. Unsupported motion fails at compile.
- Given a staged replacement and an active pose, when a patch fails, then both are unchanged. When a patch succeeds, then seeks retain the change.
- Given an active playground slider, when dragged, then the pose updates immediately and the same control and playback position survive.

## Test Plan

Implement binding and validation first, then recording and replay, then the view and editor. Library rows use test/conformance/animation/live-params.test.ts.

| Requirement | Task and tagged test |
| --- | --- |
| PARAM-R007 | Parse, bind and check allowed uses including modules |
| IR-R041 | Lower, round-trip and reject malformed bindings |
| ANIM-R080 | Retain static and moving roots, reject unsafe plans and overflow |
| ANIM-R081 | Compare nested poses and exports to reference with evaluator, build and upload counters |
| API-R050 | Validate and submit patches atomically, check staging, lifecycle and playback |
| ANIM-R082 | Dispatch live joint input and check rendering and controls in modeler-playground/test/browser.test.mjs |
| PARAM-R008 | `test/conformance/animation/quaternion-params.test.ts` — declarations, module qualification and restrictions |
| IR-R049 | Same file — quaternion round trips and malformed records |
| ANIM-R090 | Same file — ordered pose, live anchors, playback and geometry reuse |
| API-R067 | Same file — mixed patches, isolation and staging |
| ANIM-R091 | `modeler-playground/test/browser.test.mjs` — programmatic rotations have no controls. `test/conformance/scene/modules.test.ts` checks edits and scalar-only manifests |

## Parity Notes

This is a new extension to native Modeler. No legacy syntax changes.

## Open Questions

None.

## Changelog

- 2026-12-30 — Implemented and verified the quaternion extension after
  independent conformance review. The five library regressions, module
  edit and save test and two targeted playground browser tests passed.
  Built ESM and UMD retained one geometry upload through 1,000 pose
  changes and reproduced the same GLB on returning to the reference pose.

- 2026-12-30 — Approved PARAM-R008, IR-R049, ANIM-R090/091 and API-R067
  with the companion amendments under ADR-0009 after independent and
  self-review. A typed pose operand preserves scalar validation and keeps
  automatic controls independent of physics input.

- 2026-12-30 — Proposed quaternion bindings for unrestricted live orientations without scalar promotion or additional controls.

- 2026-12-25 — SPEC-1070 — Supersede the collected-camera exclusion only for the specified single untargeted frame. Also admit live fov operands.

- 2026-12-25 — Drafted bounded controls and retained pose updates.
- 2026-12-25 — Approved under ADR-0009 after independent review and self-review. Bounded rigid operands permit deterministic replay with existing precision proofs. Specified structural IR validation, atomic lifecycle and the SPEC-0710 debounce exception.
- 2026-12-25 — Implemented. All six library cases and the playground browser regression pass, including rollback, playback and geometry upload counters.
- 2026-12-25 — Verified after independent conformance review and regressions for rail helpers and scale operands following rotations. Both npm run check suites passed, along with three targeted Chromium tests. A 10,900-triangle arm retained one mesh upload over 1,000 edits. WebGL2 and WebGPU with PCSS each reproduced the starting PNG after a pose round trip.
