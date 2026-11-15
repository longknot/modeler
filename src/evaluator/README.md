# evaluator

Expands a `SceneDef` into a `CommandStream` for `(params, seed, t)`.

Spec: `spec/0040-evaluator.md`. Skill: `evaluator-and-ir`.

Deterministic; RNG and clock are injected. No `Math.random()`.
