---
name: spec-driven-development
description: Master workflow for any change in modeler-v2. Use when starting, planning, implementing, reviewing, or verifying a feature or fix, or when unsure which process step comes next. Enforces spec-before-code, requirement IDs, and traceability.
---

# Spec-Driven Development (master)

`spec/` at the library root is the source of truth. Implement only behavior
covered by an Approved, Implemented or Verified spec.

## Lifecycle

```
Draft -> In review -> Approved -> Implemented -> Verified
  |                                \-> Superseded
  \-> Deferred (parked; not gated, not implemented)
```

A human normally approves specs. During a bounded run under ADR-0009, the
agent may also move a spec from
`Draft`/`In review` to `Approved` after self-reviewing it against the
`spec-authoring` skill and `spec-reviewer` checklist. Record the approval and
rationale in the `Changelog`. Agents may move `Implemented -> Verified` only after the evidence
in the spec's Test Plan exists. `Deferred`/`Superseded` specs are intentionally
parked: do not implement them or require tests for them.

## The loop

1. **Spec.** Use `/spec-new` or edit an existing file in `spec/`. Load the
   `spec-authoring` skill. Every requirement gets a stable `AREA-RNNN` ID and an
   RFC 2119 keyword (MUST/SHOULD/MAY).
2. **Review.** Run `/spec-review spec/NNNN-*.md`. Resolve every blocking finding
   from the `spec-reviewer` agent. Target: unambiguous, testable, complete.
3. **Approve.** Obtain human approval or apply ADR-0009 during an authorized
   bounded run. Record approval and rationale in the changelog.
4. **Plan.** Run `/plan spec/NNNN-*.md`. Produce a requirement-to-task and
   requirement-to-test map.
5. **Implement (TDD).** Run `/implement spec/NNNN-*.md`. Write tests tagged
   `[AREA-RNNN]` first; then the smallest code that satisfies them.
6. **Verify.** Run `/verify spec/NNNN-*.md`. `npm run check` must pass and
   `conformance-reviewer` must confirm code-vs-spec parity.
7. **Settle.** Set `status: Implemented`, then `Verified` when tests plus
   end-to-end evidence exist. Update the spec `Changelog` and `updated` date.

## Hard rules

- No code without an approved spec. Spikes live in `spikes/` only.
- Every requirement is tested before a spec moves to `Implemented`; test titles
  carry `[AREA-RNNN]`. `Approved` specs without tests only warn.
- `Deferred`/`Superseded` specs are not implemented and are exempt from test gating.
- Fresh autonomous sessions resume from `IMPLEMENTATION_STATUS.md`'s
  `Handover` section: verify it before acting, update it before `TASK_PROGRESS`.
- Autonomous approvals follow ADR-0009: self-review, record rationale, and never
  weaken tests, traceability, or acceptance criteria.
- Spec edits precede behavior changes; bump `updated` + `Changelog`.
- Never weaken tests or `scripts/traceability.ts` to pass CI.
- `../modeler/` is read-only; parity is evidence, not truth.
- `.mdg` grammar yes; legacy corpus migration no (ADR-0003).

## Definition of Done

- [ ] Spec approved and updated (status, dates, changelog).
- [ ] Each implemented requirement has a tagged test under its designated owner
  (SPEC-0790). For playground changes check both repositories and run
  `npm run traceability:workspace` from the library.
- [ ] `npm run check` passes.
- [ ] No orphan test tags, no untested Implemented or Verified requirements.
- [ ] Relevant domain skill checklist satisfied.

## References

- `spec/0000-conventions.md`, `spec/_template.md`
- `scripts/spec-lint.ts`, `scripts/traceability.ts`
