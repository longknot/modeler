# SPEC-0790 implementation plan

- GOV-R001: split mixed test files using declaration dependencies; move wrapper/sample assertions to webapp/test/conformance; retain library engine assertions and fixtures. Give library browser harness its own Playwright dev dependency. Preserve native integration gates; move sample-only fixture data to webapp. Verify library check in a standalone temporary tree.
- GOV-R002: add explicit registry of webapp-owned IDs, default remaining IDs to library, validate schema/duplicates/known IDs.
- GOV-R003: factor strict auditor from CLI; scan local .test.ts/.test.mjs, enforce designated-owner evidence, fail unavailable roots and orphan tags. Add webapp and combined CLI modes.
- GOV-R004: add tagged governance tests before auditor implementation, owner-specific commands and deterministic matrices; update documentation/handover and spec references.

Validation: negative audit tests, original/migrated assertion comparison, full library check, standalone library check, webapp CPU/typecheck/build/traceability, combined traceability. Native browser gates remain opt-in and execution/skips are reported separately. Independent conformance review before Verified.

## Verification and conformance

Independent specification review approved the ownership contract; independent conformance review passed all four requirements and preservation audit. All original assertions/titles/native gates remain. Ten governance regressions exercise negative CLI exits and strict owner evidence. Library full check and standalone checkout full check pass1029tests/17optional skips. Wrapper CPU conformance passes183tests/17gated skips, build/typecheck/104owned tags green. Native editor/canvas three cases plus one CPU sizing case, and environment two cases pass without skips. All530active IDs covered in combined audit; sixsuperseded exempt. Logs and repository cautions are recorded in IMPLEMENTATION_STATUS.md.
