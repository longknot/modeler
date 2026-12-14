---
description: Run the independent spec-reviewer on a spec file until it is unambiguous and testable.
agent: spec-reviewer
---

Work from the library root containing `spec/0000-conventions.md`. From the
parent workspace, enter `modeler-v2/` first. Resolve the spec path from this
root, stripping an existing `modeler-v2/` prefix once. Keep absolute paths intact.

Review the specification at `$ARGUMENTS`.

Follow your review checklist and produce the verdict plus blocking findings.
Do not edit files. If the spec is not found, list candidates in
`spec/`.
