# model fixtures

Purpose-built `.mdg` files, authored to exercise specific features as they are
added. Each fixture should be small and isolated, and should map to one or more
requirements.

Naming: `<area>-<feature>.mdg` (e.g. `lang-rule-weights.mdg`,
`expr-precedence.mdg`). One feature per file; no `@` directives in v1 fixtures.
Every fixture is referenced by at least one Test Plan row in the relevant spec.

These are **ours**, not the legacy corpus (ADR-0003). Keep the grammar
`.mdg`-shaped, but do not assume legacy files compile. Legacy copies live in
`../reference/legacy-models/` for reference only.
