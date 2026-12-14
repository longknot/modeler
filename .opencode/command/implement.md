---
description: Implement an approved spec with TDD, tagging every test with requirement IDs.
agent: build
---

Work from the library root containing `spec/0000-conventions.md`. From the
parent workspace, enter `modeler-v2/` first. Resolve the spec path from this
root, stripping an existing `modeler-v2/` prefix once. Keep absolute paths intact.

Implement the approved spec at `$ARGUMENTS`.

Only implement specs with status `Approved`, `Implemented` or `Verified`.

Procedure:

1. Load `spec-driven-development` and the matching domain skill(s).
2. For each requirement, write a failing test whose title contains
   `[AREA-RNNN]`.
3. Implement the smallest change that makes the tests pass.
4. Refactor, keep TypeScript strict, no `any` in public APIs, no `Math.random()`.
5. Run `npm run typecheck`, `npm run lint`, `npm test` as you go.
6. Finish with `npm run check` (includes traceability). For changes spanning the
   playground, also check that repository and audit combined coverage here.
7. Do not mark the spec `Implemented`; leave that to `/verify`.

Report changed files and the requirement IDs covered.
