---
id: SPEC-0126
title: Multiple Line Profiles
status: Verified
owners: [core]
created: 2026-11-16
updated: 2026-12-27
---

# SPEC-0126 — Multiple Line Profiles

## Summary

SPEC-1180 — Resolve named profile bindings to their source before applying the existing line-profile rules.

Adds explicit per-segment line-profile selection to `LINETO` and `ALINETO` using
`LINETO(PROFILE)` / `ALINETO(PROFILE)`, while keeping the global `linerule` as
the default. Each referenced profile is evaluated once per time sample and
exposed to geometry as a named profile.

## Motivation

`SPEC-0125` supports one global line profile. The original implementation also
allowed drawable commands to carry a rule name so different segments could use
different profiles. The legacy bare-identifier form is ambiguous in v2 with a
following rule reference, so `ADR-0013` chooses an explicit parenthesized
selector.

## Goals and Non-goals

**Goals**

- Select a line profile per `LINETO`/`ALINETO` command.
- Keep the global `linerule` as the default profile.
- Evaluate each distinct profile once per `t` with independent profile state.
- Preserve fixed-width quad behavior when no profile applies.
- Keep path ids and caps deterministic when profiles change.

**Non-goals**

- `SLINETO`, `BLENDTO`, or `AMOVETO` profile alignment.
- Custom cap shapes or per-profile cap rules.
- Per-path profile declarations.
- Replacing the global `linerule` default.

## Terminology

| Term | Meaning |
| --- | --- |
| Default profile | Profile named by `settings.linerule`, exposed as `lineProfile`. |
| Named profile | Explicit profile selected by a command, exposed in `lineProfiles`. |
| Effective profile | Named profile if selected, otherwise the default profile, otherwise none. |

## Requirements

- **LANG-R022** (MUST) The parser MUST accept an optional profile selector
  `(NAME)` or `(profile(NAME))` immediately after a `LINETO` or `ALINETO` command name and before
  its optional shape body. `NAME` is an identifier preserved case-sensitively.
  An empty selector is `LANG-E014`; a selector on any other command or rule
  reference is `LANG-E009`.
- **IR-R031** (MUST) Lowering MUST copy a present AST `Command.profile` string
  after lexical qualification and SPEC-1180 alias resolution to `CommandInvocation.profile`. Evaluation MUST expose every distinct
  explicit profile used by an evaluated `LINETO`/`ALINETO` segment as an entry in
  `CommandStream.lineProfiles`, except a selector equal to the default
  `linerule`. Any such segment whose effective profile differs from the default
  MUST carry `segment.profile` naming that entry. Selecting the same rule as the
  default MUST be normalized to the default and MUST NOT add either a
  `lineProfiles` entry or a `segment.profile` field.
- **IR-R032** (MUST) `lineProfiles`, when present, MUST be an object whose values
  each satisfy the existing `LineProfile` shape. `CommandInvocation.profile` and
  `segment.profile`, when present, MUST be non-empty strings. For
  `SceneDef` validation, `CommandInvocation.profile` MUST appear only when
  `validateDocument` resolves the name to the built-in `LINETO`/`ALINETO`
  (exact rule-group and isosurface names win over the case-insensitive built-in).
  For `CommandStream` validation, `segment.profile` MUST appear only when
  `segment.command` is `LINETO` or `ALINETO` (case-insensitive) and MUST name an
  entry in `lineProfiles`. Structural violations are `IR-E002`; non-finite
  numeric values inside a profile are existing `IR-E003` validation failures.
  Validation reports the first failure it encounters; no cross-category order is
  required.
- **EVAL-R018** (MUST) When a segment emitted by the geometry pass has an explicit
  profile selector, the evaluator MUST resolve it against rule groups, failing
  with `EVAL-E009` if unknown. Every distinct profile used by such a segment,
  plus the default `linerule` when present, MUST be evaluated once per `t` in its
  own independent profile pass. Each such pass uses the collection, non-`VERTEX`
  ignoring, `CLOSE`/`CAP`, and pass-local RNG/selector/hash/frontier rules of
  `EVAL-R016`. The default profile MUST remain `CommandStream.lineProfile`;
  explicit profiles MUST be exposed in `CommandStream.lineProfiles`. This applies
  whether or not a global `linerule` exists; named-profile `CAP` without `CLOSE`
  is `GEO-E005`. Selectors in every non-geometry pass (profile, light, camera,
  camera-target, and track) are inert: those passes ignore segment commands,
  never resolve selectors, and create no profile passes or errors.
- **GEO-R022** (MUST) For `LINETO` and `ALINETO`, geometry MUST use
  `lineProfiles[segment.profile]` when the segment has an explicit profile,
  otherwise `CommandStream.lineProfile` when a default exists. A segment with no
  effective profile retains fixed-width quad geometry. An explicit profile naming
  a missing `lineProfiles` entry is `GEO-E005`; a `profile` on any other segment
  command is also `GEO-E005`.
- **GEO-R023** (MUST) A path receives caps only when every segment in it is a
  profiled `LINETO`/`ALINETO` with the same effective profile, that profile is
  closed, and its profile requests `CAP`. A path that mixes effective profiles,
  contains a segment with no effective profile, or uses an open/non-capped
  profile receives no caps. Separate paths with different profiles each follow
  their own profile's cap setting.

## Grammar and Interface

```ebnf
command         = profile_command
                | ident , [ shape ] ;
profile_call = "profile", "(", ident, ")" ;
profile_selector = "(", ( ident | profile_call ), ")" ;
profile_command = ( "LINETO" | "ALINETO" ), [ profile_selector ], [ shape ] ;
```

Only `profile_command` may use the parenthesized selector. The `LINETO` and
`ALINETO` terminals follow the built-in case-insensitive command rule; the
profile name itself is case-sensitive. Whitespace around the parentheses and
name is insignificant. The shape body remains optional and comes after the
selector. `LINETO()` and an unterminated selector are `LANG-E014`; a selector on
any other command or rule reference is `LANG-E009`. The AST `Command` gains
`profile?: string`, which lowering resolves to the canonical name in `CommandInvocation.profile`.

```ts
export interface CommandInvocation {
  readonly kind: 'command';
  readonly name: string;
  readonly body: Shape | null;
  readonly profile?: string;
  readonly source?: SourceRef;
}

// SPEC-0030 CommandStream gains:
readonly lineProfiles?: Readonly<Record<string, LineProfile>>;

// SPEC-0030 segment command gains:
readonly profile?: string;

// AST command (SPEC-0010/0035) gains:
readonly profile?: string;
```

## Semantics

- `LINETO(PROFILE)` selects `PROFILE` for that segment; `LINETO` without a
  selector uses the default profile.
- A selector does not change `settings.linerule`.
- An explicit selector is legal without a global `linerule`; only unqualified
  `LINETO`/`ALINETO` commands remain fixed-width quads in that case.
- Profile selector names are case-sensitive rule names. Default-equal comparison
  is exact, case-sensitive rule-name equality. Built-in command names in IR
  profile checks are compared case-insensitively, consistent with geometry.
- Profile passes use independent state (`ADR-0010`) and the same injected seed.
- Profile selectors are resolved only for segments emitted by the geometry pass.
  In every non-geometry pass (profile, light, camera, camera-target, and track)
  they are inert because the containing segment command is ignored; they do not
  create profile passes or errors.
- A selector equal to the default is not a distinct profile and gets no extra
  profile pass.
- `lineProfiles` contains only explicit profiles actually used by evaluated
  geometry segments, excluding the default profile and selectors equal to the
  default. It is omitted when empty and its keys follow first-use order. Unused
  entries supplied in a hand-built stream are validated but ignored by geometry.
- Path ids are active when `settings.linerule` is non-null or any IR
  `CommandInvocation` with a present `profile` exists in a rule reachable from
  `settings.startshape` through command invocations. Reachability is syntactic
  and ignores selector/state resolution; it does not depend on what is emitted at
  `t`. This keeps one deterministic `CommandStream` shape for a given scene and
  keeps selectors in auxiliary-only rules inert.
- Caps are path-aware as in `SPEC-0125`; changing the effective profile inside a
  path disables caps for that path rather than guessing a cap profile.
- `SLINETO`, `BLENDTO`, and `AMOVETO` retain `GEO-R020` behavior and never use a
  profile selector.

## IR Mapping

- `CommandInvocation.profile?: string` preserves the source selector.
- `segment.profile?: string` is emitted only when the selected profile differs
  from the default `linerule`; an explicit selector equal to the default is
  normalized and omitted.
- `CommandStream.lineProfiles?: Record<string, LineProfile>` is additive within
  `irVersion` 1.
- `CommandStream.lineProfile` remains the default profile and keeps its existing
  shape and behavior.

## Errors and Edge Cases

- Empty or malformed selector → `LANG-E014`.
- Selector on a non-profile command or rule reference → `LANG-E009`.
- Unknown explicit profile rule → `EVAL-E009`.
- Structural IR violations, including `segment.profile` without
  `segment.command` `LINETO`/`ALINETO` → `IR-E002`.
- Non-finite numeric values in IR validation → existing `IR-E003`.
- In validated IR, `segment.profile` naming no `lineProfiles` entry → `IR-E002`.
  In a direct unvalidated geometry stream, the missing entry or a profile on a
  non-`LINETO`/`ALINETO` segment → `GEO-E005`.
- A non-finite raw `LineProfilePoint` position, normal, color, or weight in a
  direct geometry stream → `GEO-E005`. A finite profile vertex that overflows
  `Float32Array` storage after endpoint transformation → `GEO-E003`.
- The zero-length segment skip in `GEO-R007` applies before both fixed-ribbon
  and profiled emission, so zero-length profiled segments emit no triangles.
- Mixed-profile path → no caps, not an error.
- No global default and no explicit profiles → existing fixed-quad behavior.
- An explicit selector equal to the default adds no `lineProfiles` entry and no
  `segment.profile` field.
- Explicit profile with fewer than two points → no profile triangles for that
  segment, as in `SPEC-0125`.
- `CAP` without `CLOSE` in any evaluated profile → `GEO-E005`.

## Acceptance Criteria

```gherkin
Given a four-point open ROUND profile and a three-point open SQUARE profile
When the scene contains LINETO(ROUND){ x 1 } and LINETO(SQUARE){ y 1 }, is evaluated, and built
Then both segments carry their profile selection and geometry has 18 + 12 vertices

Given a global linerule DEFAULT with a four-point open profile
When an unqualified LINETO{ z 1 } is evaluated and built
Then stream.lineProfile deep-equals the evaluated DEFAULT profile, stream.lineProfiles is absent,
the segment has no profile field, and geometry has 18 vertices

Given no global linerule and a four-point open PROFILE
When LINETO(PROFILE){ z 1 } is evaluated and built
Then stream.lineProfile is absent, stream.lineProfiles.PROFILE exists,
the segment.profile is PROFILE, and geometry has 18 vertices

Given a global linerule DEFAULT and LINETO(DEFAULT){ z 1 }
When the scene is evaluated
Then the segment is normalized to the default, stream.lineProfiles is absent,
and the segment has no profile field

Given LINETO(ROUND){ x 1 }
When parsed
Then the command profile is ROUND

Given alineto(round){ y 1 }
When parsed
Then the command name is ALINETO and the profile is round

Given LINETO()
When parsed
Then LANG-E014 is returned

Given LINETO(ROUND
When parsed
Then LANG-E014 is returned

Given SLINETO(ROUND){ z 1 }
When parsed
Then LANG-E009 is returned

Given RULE(ROUND){ z 1 }
When parsed
Then LANG-E009 is returned

Given isosurface LINETO { xyz -1 1 4 function { 0 } } and then LINETO(ROUND){ z 1 }
When parsed
Then LANG-E009 is returned because the isosurface shadows the built-in

Given a Document whose scene contains a hand-built command invocation SLINETO and profile "ROUND"
When validateDocument runs
Then IR-E002 is returned with a profile-field path

Given a Document whose scene declares isosurface LINETO and contains a hand-built
command invocation LINETO with profile "ROUND"
When validateDocument runs
Then IR-E002 is returned with a profile-field path

Given a CommandStream { irVersion: 1, commands: [segment with command "BLENDTO" and profile "ROUND"] }
When validateCommandStream runs
Then IR-E002 is returned with a profile-field path

Given a CommandStream { irVersion: 1, commands: [LINETO segment with profile "ROUND"], lineProfiles: {} }
When validateCommandStream runs
Then IR-E002 is returned with a profile-field path

Given a direct geometry stream with a four-point open ROUND profile and segment.profile "MISSING"
When geometry is built without IR validation
Then GEO-E005 is returned

Given a direct geometry stream whose LineProfilePoint position, normal, color, or weight is NaN
When geometry is built
Then GEO-E005 is returned

Given LINETO(MISSING){ z 1 }
When the scene is evaluated
Then EVAL-E009 is returned

Given a two-segment path alternating closed capped four-point ROUND and SQUARE profiles
When CAP is requested
Then geometry has 48 side vertices and no caps

Given one closed capped four-point ROUND segment
When CAP is requested
Then geometry has 24 side vertices plus 12 cap vertices

Given an unknown selector inside a profile rule only
When the scene is evaluated
Then evaluation succeeds, lineProfiles is absent, and the error is not raised

Given an unknown selector inside a light rule only
When the scene is evaluated
Then evaluation succeeds, lineProfiles is absent, and geometry is unchanged

Given an unknown selector inside a camera rule only
When the scene is evaluated
Then evaluation succeeds, lineProfiles is absent, and geometry is unchanged

Given an unknown selector inside a camera-target rule only
When the scene is evaluated
Then evaluation succeeds, lineProfiles is absent, and geometry is unchanged

Given an unknown selector inside a track rule only
When the scene is evaluated
Then evaluation succeeds, lineProfiles is absent, and geometry is unchanged
```



## Test Plan

| Requirement | Test |
| --- | --- |
| LANG-R022 | `test/conformance/language/multiple-profiles.test.ts` — `[LANG-R022] ...` |
| IR-R031 | `test/conformance/ir/multiple-profiles.test.ts` — `[IR-R031] preserves selectors through lowering`; `test/conformance/evaluator/multiple-profiles.test.ts` — `[EVAL-R018] evaluates named profiles` |
| IR-R032 | `test/conformance/ir/multiple-profiles.test.ts` — `[IR-R032] ...`; invalid command/profile placement |
| EVAL-R018 | `test/conformance/evaluator/multiple-profiles.test.ts` — `[EVAL-R018] ...` |
| GEO-R022 | `test/conformance/geometry/multiple-profiles.test.ts` — `[GEO-R022] ...` |
| GEO-R023 | `test/conformance/geometry/multiple-profiles.test.ts` — `[GEO-R023] ...` |
| EVAL-R017 | `test/conformance/evaluator/multiple-profiles.test.ts` — `[EVAL-R017] explicit selector activates paths` |
| GEO-R015 | `test/conformance/geometry/multiple-profiles.test.ts` — `[GEO-R015] explicit-selector paths are cap-aware`; `test/conformance/geometry/linerule-path.test.ts` — `[GEO-R015] ...` |

## Parity Notes

Legacy allowed a bare rule name after a drawable (`LINETO PROFILE`) as a
per-command override. v2 deliberately uses `LINETO(PROFILE)` because a bare
identifier would be ambiguous with a following rule reference. Profile
evaluation remains template-based rather than legacy endpoint-based
(`SPEC-0125`).

## Open Questions

- Whether `SLINETO`/`BLENDTO` should gain profile alignment and selectors later.
- Whether mixed-profile paths should eventually split into implicit subpaths
  instead of suppressing caps.
- Whether named profiles may be cached across `t` when time-independent.

## Changelog

- 2026-12-27 — SPEC-1180 — Resolve named profile bindings to their source before applying the existing line-profile rules.

- 2026-11-17 — Implemented and verified: parser/AST/lowering selectors, IR
  validation, geometry-only named profile passes, reachable path ids, geometry
  selection, and mixed-profile caps. `npm run check` passes and independent
  conformance review returned PASS.

- 2026-11-17 — Approved under ADR-0009 after four independent `spec-reviewer`
  rounds and self-review. Rationale: the syntax, IR, evaluator, geometry,
  error, path/cap, and acceptance criteria are now explicit and testable.

- 2026-11-17 — Removed the non-observable cross-category validation-order
  requirement, matched the profile AC to the executable fixture, and corrected
  the GEO-R015 test-plan reference.

- 2026-11-17 — Scoped selector resolution to geometry-emitted segments, made
  path activation depend on syntactic reachability from `settings.startshape`, split
  pass-inertness acceptance criteria, and made profile/IR validation cases
  concrete.

- 2026-11-16 — Resolved second review round: validated
  `CommandInvocation.profile`, aligned the path-id predicate across specs,
  defined default-equal normalization, made acceptance criteria concrete, and
  clarified case handling and per-profile pass state.

- 2026-11-16 — Resolved spec-review blockers: made IR producers normative,
  restricted selectors/`segment.profile` to `LINETO`/`ALINETO`, defined the
  path-id predicate syntactically, deferred path behavior to amended
  `EVAL-R017`/`GEO-R015`, clarified profile-pass reuse and mixed-profile caps,
  fixed grammar/error-code ownership, and made acceptance criteria observable.

- 2026-11-16 — Created.


## Compound profile extension (SPEC-0300)

[SPEC-0300](0300-compound-line-profiles.md) adds scoped CONTOUR bodies and optional
LineProfile.contours: readonly { points: readonly LineProfilePoint[]; closed: boolean }[].
When present, legacy points is empty and closed is false; cap is profile-wide.
Single-contour streams and existing profile selection remain unchanged.

Changelog: 2026-11-29 — Approved additive compound-profile extension under ADR-0009;
SPEC-0300 owns its grammar, validation, evaluation and geometry requirements.
