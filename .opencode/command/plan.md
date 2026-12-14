---
description: Produce a requirement-to-task and requirement-to-test implementation plan for a spec.
agent: plan
---

Work from the library root containing `spec/0000-conventions.md`. From the
parent workspace, enter `modeler-v2/` first. Resolve the spec path from this
root, stripping an existing `modeler-v2/` prefix once. Keep absolute paths intact.

Read the approved spec at `$ARGUMENTS` and the matching domain skill.

Produce a plan containing:

1. **Scope guard** — confirm the spec is `Approved`, `Implemented` or `Verified`.
2. **Requirement map** — each `AREA-RNNN` -> implementation files -> test file
   and test name (`[AREA-RNNN] ...`).
3. **Ordered tasks** — TDD order: fixtures/types, failing tests, implementation,
   integration, docs.
4. **Risks/open questions** — anything blocking a clean implementation.
5. **Definition of Done** — the checklist for this spec.

Do not write code in this step. Do not edit the spec.
