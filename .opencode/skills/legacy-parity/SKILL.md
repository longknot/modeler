---
name: legacy-parity
description: Compare new behavior against the legacy Pascal/pas2js implementation. Use when validating a model renders/exports the same, investigating behavioral differences, or studying parity fixtures.
---

# Legacy parity

The legacy implementation lives in `../modeler/` and is **read-only**. It is
evidence, not truth: where the new spec intentionally diverges, record it in the
spec's `Parity Notes`.

## Assets

- Legacy build: `../modeler/js/modeler.js`.
- Use `../modeler/models/*.mdg` and `test/fixtures/reference/legacy-models/`
  only as references.
- `npm run parity` checks prerequisites via `scripts/parity.ts`. It runs no comparisons.

Per ADR-0003, legacy models are **not** a compatibility target and need not
parse. New fixtures are authored independently in
`test/fixtures/models/`.

## Workflow

1. Pick a fixture model.
2. Run legacy in a headless browser (Playwright) and export STL/PNG.
3. Run the new implementation with the same params.
4. Compare structurally: triangle counts, bounding boxes, normalized vertex
   hash, image dimensions. Pixel-exact comparison only where float paths match.
5. Record intentional differences in the spec `Parity Notes`.

## Rules

- Never edit `../modeler/` to make a comparison pass.
- Treat legacy bugs as findings to decide on, not behavior to copy blindly.
- Keep library checks independent of the legacy checkout. Report missing
  prerequisites and distinguish manual comparisons from the parity stub.

## Checklist

- [ ] Differences classified (bug / intentional / undecided).
- [ ] Spec `Parity Notes` updated.
- [ ] Isolated fixtures authored, legacy untouched.
