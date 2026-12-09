# 0011 — Auxiliary rule pass drawable semantics

- **Status:** Accepted
- **Date:** 2026-11-15
- **Deciders:** core, owner
- **Related specs:** `spec/0040-evaluator.md`,
  `spec/0115-rule-defined-lights.md`, future camera-rule spec
- **Related ADRs:** `0010-pass-local-evaluation-state.md`

## Context

`lightrule` and a future `camerarule` are separate evaluation passes. We want to
allow a single rule definition to be used both for an auxiliary pass and for
ordinary geometry, so an animated light can also be drawn as an object, and so
shared subrules do not need duplication.

That requires deciding what ordinary drawables mean in an auxiliary pass. They
must not emit geometry there, but some commands legitimately change the turtle
frame. Ignoring everything would prevent frame-control composition; executing
everything would silently emit or mutate geometry state.

## Decision

1. **Full rule syntax is allowed** in `lightrule` and `camerarule`. There is no
   separate auxiliary-rule grammar.
2. **Frame processing executes** in auxiliary passes:
   - transforms;
   - rule invocations and selectors;
   - `FRAME` (body transforms only);
   - frame-control commands `MOVETO`, `PUSH`, `POP`, `RESET`.
3. **Geometry-emitting commands are ignored entirely** in auxiliary passes:
   `VERTEX`, `LINETO`, `SLINETO`, `BLENDTO`, `ALINETO`, `AMOVETO`, `HASH`, and
   isosurface invocations. Their bodies and frame effects are ignored too, so a
   shared geometry rule cannot unexpectedly move a light or camera.
4. **Auxiliary passes never emit geometry.** A light pass emits lights only; a
   camera pass computes camera state only. Geometry output belongs to the
   geometry pass.
5. **A geometry pass ignores light/camera-only commands.** `LIGHT` emits
   nothing in the geometry pass. A future camera-only command follows the same
   rule.
6. **Shared rule definitions are supported.** The same rule may be named by
   `lightrule`/`camerarule` and also invoked by geometry:
   - the light/camera pass extracts its auxiliary output;
   - the geometry pass draws its geometry;
   - each pass uses independent state (`ADR-0010`) at the same `t`.
7. **Matching transforms are the author's responsibility.** A shared rule must
   be deterministic across passes. Prefer pure selectors and explicit tracks;
   stateful `sequential`/RNG behavior is allowed but can make the light/camera
   frame differ from the drawn object.
8. **Dedicated object rules are also supported.** A lighter alternative is
   `rule SUN_LIGHT : TRACK { LIGHT ... }` plus
   `rule SUN_OBJECT : TRACK { SPHERE ... }`, sharing the animated track.
9. **This ADR does not decide camera mapping or precedence** relative to the
   host orbit camera; that remains a camera-rule spec decision.

## Alternatives considered

- **Reject geometry-emitting drawables in auxiliary rules.** Clearer
  diagnostics, but prevents sharing mixed geometry/animation rules and needs
  context-sensitive validation. Rejected.
- **Let auxiliary passes execute drawables and emit geometry.** Would let a
  lightrule draw itself, but duplicates output, couples passes, and complicates
  ordering and export. Rejected.
- **Introduce a separate transform-only rule subset.** Duplicates the language
  and prevents reuse. Rejected.
- **Execute drawable frame effects while suppressing output.** Rejected because
  `LINETO`/`HASH` would silently move or mutate auxiliary state.

## Consequences

**Positive**

- One rule definition can provide both a light/camera and a visible object.
- Shared subrules remain composable without duplicating animation.
- Auxiliary passes cannot accidentally emit or move geometry.
- Rule syntax and recursion stay uniform.

**Negative**

- Drawables in auxiliary rules are silently inert; authors must use explicit
  transforms/frame-control for auxiliary positioning.
- Shared rules must be written deterministically if the object and light/camera
  must coincide.
- Evaluation still expands ignored rule structure, so a geometry-heavy shared
  rule can cost time without output.

## Follow-ups

- Update `0115-rule-defined-lights` with these drawable semantics and a
  shared-rule acceptance test.
- Create a camera-rule draft that uses the same policy and resolves camera
  mapping/precedence.
- Add tests for a shared rule used as both light and geometry, and for ignored
  drawables in both auxiliary passes.
- Keep pass-local selector/RNG state independent (`ADR-0010`).
