# Implementation Status

> Durable handover for fresh autonomous sessions. Treat this as a map, not
> ground truth: verify its claims against the specs, tests, and git before
> acting.

## Handover

### Snapshot

- Iteration: 0 (bootstrap)
- Objective: continue the spec-driven rebuild in `modeler-v2`
- Status: TASK_PROGRESS

### Completed

- `0010-language-grammar`: **Verified** — tokenizer, parser, AST, diagnostics,
  fixtures, golden AST snapshots, tagged tests.
- `0015-expression-language`: **Verified** — shared-token Pratt parser,
  evaluator, whitelist/arity, nesting caps, tagged and property tests.
- `0030-ir`: **Implemented** — versioned types, validation/parsing, JSON
  serialization, source refs, span normalization, tagged tests. Independent
  verification was still conditional; re-verify before claiming `Verified`.
- `0020-preprocessor`: **Superseded** by ADR-0008. Do not implement it.
- `0025-parameters-and-modules`: **Draft** — semantic parameters, presets, and
  modules replace the text preprocessor; needs review/approval.

Evidence: `git -C modeler-v2 log`, `npm run check`, `npm run traceability`,
`spec/TRACEABILITY.md`.

### Next task

- Requirement: re-verify `0030-ir` and close its remaining gaps, or review and
  approve `0025-parameters-and-modules`.
- Spec: `spec/0030-ir.md`, `spec/0025-parameters-and-modules.md`.
- First step: run `npm run check` and `npm run traceability`; inspect the latest
  conformance findings for `0030`; if it is clean, run `/verify spec/0030-ir.md`.
  Otherwise fix the gaps (finite `paramValues`, plain-object enforcement,
  `Frame`/`IsoProperty` alignment) or move to `0025` review.
- Acceptance evidence: every affected requirement has a tagged passing test and
  traceability shows it covered.

### Decisions

- ADR-0008: semantic parameters/modules replace the text preprocessor.
- ADR-0009: autonomous spec approval, local commits, bounded runs.
- `0010`/`0015` are `Verified`; do not regress them.

### Open questions / blockers

- `0030` has no end-to-end lowering/evaluator pipeline; verification evidence is
  contract-level.
- `0025` requires grammar additions; `0010` must be amended after approval.
- The legacy corpus is not a target; `modeler/` is read-only.

### Repo state

- Branch: `main`
- Last commit: see `git -C modeler-v2 log -1`
- Verification: run `npm run check`; traceability via `npm run traceability`
- Worktree: clean at bootstrap; inspect `git -C modeler-v2 status`

### Cautions

- Do not reintroduce a text preprocessor or `$param` substitution.
- Do not edit `modeler/` or the loop control plane.
- Do not weaken tests, traceability, or acceptance criteria.
- Commit significant verified changes; never push or rewrite history.
