---
name: spec-authoring
description: How to write or edit a modeler-v2 specification. Use when drafting, amending, or reviewing spec files, assigning requirement IDs, writing acceptance criteria, or resolving spec-review findings.
---

# Spec authoring

Specs live in `spec/NNNN-kebab-name.md`. Start from
`spec/_template.md`.

## Metadata frontmatter

```yaml
---
id: SPEC-0010
title: Language Grammar
status: Draft        # Draft | In review | Approved | Implemented | Verified | Deferred | Superseded
owners: [core]
created: YYYY-MM-DD
updated: YYYY-MM-DD
---
```

## Required sections

`Summary`, `Motivation`, `Goals and Non-goals`, `Terminology`, `Requirements`,
`Grammar and Interface`, `Semantics`, `IR Mapping`, `Errors and Edge Cases`,
`Acceptance Criteria`, `Test Plan`, `Parity Notes`, `Open Questions`,
`Changelog`. `npm run lint:specs` enforces these.

## Requirements

- One behavior per requirement.
- Stable ID `AREA-RNNN`, never renumbered after approval.
- RFC 2119 keyword: **MUST**, **MUST NOT**, **SHOULD**, **MAY**.
- Format: `- **LANG-R001** (MUST) The lexer MUST ...`
- Each requirement must be observable through the public API, IR, or output
  artifact — otherwise it is untestable; rewrite it.

## Acceptance criteria

Use Given/When/Then. One block per requirement group. They must be executable as
tests.

## Test plan

Map each requirement to at least one test file and test name. The test title must
contain `[AREA-RNNN]`. Example:

| Requirement | Test |
| --- | --- |
| LANG-R001 | `test/conformance/language/tokenizer.test.ts` — `[LANG-R001] classifies tokens and records line/column spans` |

Record new playground-owned IDs in `spec/test-ownership.json` under SPEC-0790.
All other IDs belong to the library. Keep the two owners' tests separate.

## Amending

Bump `updated`, add a `Changelog` bullet describing the change and why. Never
silently change an approved requirement's meaning; mark superseded requirements.

## Anti-patterns

- Vague verbs ("handles", "supports") without a concrete observable result.
- Bundling several behaviors into one requirement.
- Requirements that only make sense by reading the legacy code.
- Acceptance criteria that cannot fail.
