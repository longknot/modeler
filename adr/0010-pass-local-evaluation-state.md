# 0010 — Pass-local evaluation state and sequential selectors

- **Status:** Accepted
- **Date:** 2026-11-15
- **Deciders:** core, owner
- **Related specs:** `spec/0040-evaluator.md`, `spec/0070-animation.md`,
  `spec/0110-camera-and-interaction.md`,
  `spec/0115-rule-defined-lights.md`
- **Related ADRs:** `0005-ir-shape-versioning-and-v1-engine-scope.md`,
  `0007-public-api-packaging-and-editor-separation.md`

## Context

The `.mdg` grammar is context-free, but evaluation is a deterministic ordered
rewrite. Selector state is part of that evaluation:

- the injected RNG stream;
- `sequential` cursors per rule group;
- `hash`/`autohash` spatial counters;
- traversal, depth, and frontier state.

This was previously invisible because there was only one evaluation pass:
geometry. Lights and a scene `camerarule` introduce additional rule passes. If
they share state with geometry, adding geometry can change lighting or camera
selection, and adding lights can change the camera. That coupling is undesirable
for composition and testing.

`sequential` is the clearest case: it is intentionally order-dependent. It
does not make the grammar context-sensitive, but it makes evaluation
non-compositional.

## Decision

1. **Grammar context-freeness is separate from evaluator compositionality.**
   Time, cameras, and lights remain evaluation inputs, not grammar parameters.
2. **Evaluation state is pass-local.** Geometry, lights, and camera each run as
   a distinct pass with its own:
   - RNG reset from the same seed;
   - `sequential` cursor map;
   - `hash`/`autohash` tables;
   - depth/frontier state.
3. **Passes are mutually independent.** Geometry selection cannot affect lights
   or camera; light selection cannot affect geometry or camera; camera selection
   cannot affect geometry or lights.
4. **`sequential` remains supported** for legacy parity. It is a stateful
   traversal selector: its result depends on invocation order within its pass,
   and its cursors reset at the start of each pass. It is not removed or
   redefined.
5. **Prefer pure selectors for auxiliary passes.** `lightrule` and `camerarule`
   SHOULD use `weight`, `hash`, `autohash`, or `depth`. Using `sequential` there
   is valid but explicitly order-dependent.
6. **Auxiliary pass state is not shared with each other.** Using the same seed
   does not mean sharing a stream. Lights and camera each get their own state.
7. **Track collection remains part of the geometry pass** for now. It currently
   shares geometry selector/RNG state; making tracks independently sampled is a
   separate decision.
8. **A future explicit sequence context** (for example an invocation path or
   author-supplied index) is the preferred route if fully compositional
   `sequential` selection is ever required.

## Alternatives considered

- **One shared evaluator state for all passes.** Simplest, but couples geometry,
  lights, and camera. Rejected.
- **Different seeds per pass.** Independent but changes deterministic selection
  expectations and makes parity/reproduction harder. Rejected; use the same seed
  with separate state.
- **Remove `sequential`.** More compositional, but breaks legacy semantics.
  Rejected; keep it and document its scope.
- **Make `sequential` pure now via an explicit path/index.** A larger language
  change with parity impact. Deferred.

## Consequences

**Positive**

- Adding geometry does not change lights or camera selection.
- Adding a light does not change the camera or geometry.
- Each pass is independently testable and deterministic.
- `sequential` retains legacy behavior with an explicit, documented scope.
- The grammar remains context-free.

**Negative**

- The evaluator needs separate state instances and a way to construct them from
  the injected RNG/seed.
- `sequential` remains order-dependent and cannot be treated as compositional.
- Lights and camera can select the same rule alternative when each pass starts
  from the same seed and cursor state; this is intentional.

## Follow-ups

- Install and approve `0115-rule-defined-lights` with independent light-pass
  state as a requirement.
- When a scene `camerarule` is specified, require an equivalent independent
  camera pass and define precedence relative to the host orbit camera.
- Add tests proving that adding geometry does not change lights/camera and that
  adding lights does not change camera/geometry.
- Document `sequential` as a stateful traversal selector in `0040`.
- Revisit independent track sampling separately if needed.
