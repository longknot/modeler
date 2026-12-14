---
description: Validate spec structure/metadata and run traceability checks.
agent: build
---

Work from the library root containing `spec/0000-conventions.md`. From the
parent workspace, enter `modeler-v2/` first.

Run the following checks.

1. `npm run lint:specs`
2. `npm run traceability`

Summarize failures precisely: file, section or requirement ID, and the fix.
Do not modify specs to silence the tooling unless the change is genuinely
correct. If traceability regenerated `spec/TRACEABILITY.md`, report the diff in
coverage.
