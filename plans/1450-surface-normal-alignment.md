# Implement surface-normal alignment

[SPEC-1450](../spec/1450-surface-normal-alignment.md) extends SPEC-1420.
Start with failing library tests in
`test/conformance/evaluator/surface-alignment.test.ts`.

| Requirement | Implementation | Test evidence |
| --- | --- | --- |
| LANG-R049 | Parse the contextual target in src/language/parser.ts using the shared projection type. | Compare AST and span, bare identifiers and malformed forms. |
| IR-R051 | Extend src/ir/types.ts and validate the optional flag in src/ir/validate.ts. Check existing namespace and lowering behavior. | Qualify both forms, round trip them, reject malformed flags. |
| EVAL-R042 | Use the hit normal in src/evaluator/projection.ts and compose the local tilt with existing frame math. | Verify tilted axes, scale, offsets, winding, back faces, parallel and near-opposite cases. |
| EVAL-R043 | Keep the current lookup, capture, miss and replay paths for both forms. | Compare displaced geometry with host queries, count index builds, skip misses and repeat dynamic seeks. |

Document both forms in README.md. Check the built library against the
Lumen fixture in memory. Run the projection and compiled-model suites,
independent conformance review and npm run check before verification.
