---
description: Verify a spec through the full check suite, traceability and conformance review.
agent: build
---

Work from the library root containing `spec/0000-conventions.md`. From the
parent workspace, enter `modeler-v2/` first. Resolve the spec path from this
root, stripping an existing `modeler-v2/` prefix once. Keep absolute paths intact.

Verify the spec at `$ARGUMENTS`.

Steps:

1. Run `npm run check` and report the result.
2. Summarize coverage from `spec/TRACEABILITY.md`. For playground work, also run
   `npm run check` in `../modeler-playground/` and return here for
   `npm run traceability:workspace`.
3. Delegate to the `conformance-reviewer` agent with the spec path and the
   current diff. Report its verdict.
4. If everything passes and every requirement has a tagged test, update the spec
   `status` to `Implemented` (or `Verified` if end-to-end evidence exists) and
   add a `Changelog` entry. Otherwise, list the exact blockers.
