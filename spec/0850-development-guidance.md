---
id: SPEC-0850
title: Repository-owned development guidance
status: Verified
owners: [core]
created: 2026-12-14
updated: 2026-12-14
---

# SPEC-0850 — Repository-owned development guidance

## Summary

Keep the development workflow in the library checkout so it travels with the specifications.

## Motivation

Workspace-only instructions disappear on clone and can drift from the branch being developed.

## Goals and Non-goals

Preserve the existing development workflow in a standalone checkout. Plugin authoring skills, runtime behavior, installation of OpenCode and loop configuration are outside this change.

## Terminology

The library root contains this spec under `spec/`. The workspace is its optional parent with sibling checkouts.

## Requirements

- **GOV-R011** (MUST) The library MUST contain a regular `AGENTS.md` naming the development skills and a regular `.opencode/skills/<name>/SKILL.md` with a name matching its directory, a nonempty description and nonempty instructions for each skill listed below.
- **GOV-R012** (MUST) The library MUST contain the command and reviewer files listed below as regular Markdown files with descriptions and instructions. Commands MUST use the stated agent and resolve paths relative to the library root. Review agents MUST retain read-only settings.

## Grammar and Interface

Each skill has a one-line `name` and `description` in Markdown frontmatter. The required skills are
`spec-driven-development`, `spec-authoring`, `conformance-testing`, `language-grammar`,
`parameters-and-modules`, `evaluator-and-ir`, `animation-timeline`, `geometry-drawables`,
`webgl2-renderer`, `isosurfaces-marchingcubes`, `export-stl-png`, `modeler-video`, `legacy-parity` and `preprocessor` (historical).

Under `.opencode/command/`, `adr-new.md`, `spec-new.md`, `spec-lint.md`, `implement.md` and `verify.md` target `build`. The command `plan.md` targets `plan` and `spec-review.md` targets `spec-reviewer`.
Under `.opencode/agent/`, `spec-reviewer.md`, `conformance-reviewer.md` and `legacy-analyst.md` declare `mode: subagent` with `edit: deny` and `bash: ask` under `permission`.

## Semantics

Use library-relative paths from a checkout of any name. From this workspace, locate the library under `modeler-v2/` first. The workspace may link to the tracked files. Standalone library checks require no such links or sibling. Additional skills and commands are allowed.

## IR Mapping

The artifacts are contributor files. No changes to the IR, public API or npm distribution.

## Errors and Edge Cases

Missing files or mismatched metadata fail the governance tests. The legacy and playground checkouts are needed only for workflows using them.

## Acceptance Criteria

- Given an isolated checkout, when the contributor files are read, then every required skill and workflow entry is available locally.
- Given a spec argument such as `spec/0000-conventions.md`, when a command is read in either layout, then its instructions resolve the same file without adding a second checkout prefix.

## Test Plan

`test/conformance/governance/development-guidance.test.ts` checks GOV-R011 for skill metadata and registration and GOV-R012 for command targets, path conventions and reviewer permissions.
Verify the migration separately by checking workspace links, inspecting a Git archive in isolation and comparing npm pack contents under SPEC-0810.

## Parity Notes

Legacy sources remain read-only.

## Open Questions

None.

## Changelog

- 2026-12-14 — Proposed versioning the existing development guidance alongside its specifications.
- 2026-12-14 — Approved under ADR-0009 after independent review and self-review. Both requirements are observable in a standalone checkout and preserve reviewer permissions without adding runtime dependencies.
- 2026-12-14 — Implemented GOV-R011 and GOV-R012. The tagged governance checks pass. OpenCode discovered the original skills, commands and read-only reviewers from the workspace, library and isolated Git export.
- 2026-12-14 — Verified after independent conformance review, library checks, workspace traceability and discovery in both layouts. The pre-migration and rebuilt npm dry runs produced identical package hashes and file lists.
- 2026-12-14 — Approved the SPEC-0860 video exporter under ADR-0009 after independent and self-review. Added it to the required skill inventory for standalone discovery.
