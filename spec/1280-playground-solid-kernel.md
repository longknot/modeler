---
id: SPEC-1280
title: Playground solid kernel selection
status: Verified
owners: [webapp]
created: 2026-12-28
updated: 2026-12-28
---

# SPEC-1280 — Playground solid kernel selection

## Summary

Expose SPEC-1270 in the playground with local, on-demand Manifold assets.

## Motivation

Authors need to compare exact and approximate solid evaluation without
changing the language or renderer.

## Goals and Non-goals

Cover the standard playground, development server and static production
build. Exclude showcase changes, a default change, and new library APIs.

## Terminology

A pending compile is a requested view compilation awaiting a kernel.

## Requirements

- **RND-R229** (MUST) The preview MUST provide an accessible Solid kernel selector independent of rendering and recompile the current source on selection.
- **RND-R230** (MUST) Development and built playgrounds MUST serve versioned local Manifold JS and WASM, loading them only on solid demand.
- **RND-R231** (MUST) The playground MUST report pending and failed loads and prevent obsolete completion or stale export after changes.

## Grammar and Interface

Use #solid-kernel with Native and Manifold choices. Only the exact query
value solidKernel=manifold selects Manifold. Switching updates that key
with replaceState and removes it for native. Preserve other query settings
including automatic raster selection. No MDG or scene manifest changes.

## Semantics

Use a stable loadManifold function with the SPEC-1270 view. Native remains
the default. Keep the kernel across renderer and document changes. On a
kernel switch reuse preview restart with the current parameter overrides
and playback snapshot where applicable. Compiling ordinary scenes or
unused solid declarations requests no optional assets. Resolve both files
under the deployment base including nested Pages deployments. Use the
library's pinned manifold-3d installation and ship its license with them.

## IR Mapping

UI selection maps to ModelerOptions.solidKernel. No IR changes.

## Errors and Edge Cases

During loading show progress and block exports. A newer compile, edit,
document load, renderer restart or kernel change invalidates pending work.
Only current results may update diagnostics, preview or export state.
On initialization failure report API-E008, offer retry or native, and
keep the selection. Never silently change kernels. Normal compile errors
and renderer fallback follow existing rules.

## Acceptance Criteria

- Given a WebGL2 scene, when switching kernels, then WebGL2 remains
  selected and the URL retains unrelated settings.
- Given an ordinary scene, when selecting Manifold, then no Manifold
  files load until a solid is compiled and subsequent loads reuse setup.
- Given a delayed load, when editing the source, then its completion
  leaves the document edited and exports disabled.
- Given an unavailable module, when compiling a solid, then the user
  sees a recoverable failure and can explicitly return to native.

## Test Plan

Playground-owned test/browser.test.mjs and test/conformance/deployment/solid-kernel.test.ts.

| Requirement | Test |
| --- | --- |
| RND-R229 | selects solid kernel independently |
| RND-R230 | loads local assets on demand and resolves deployment paths |
| RND-R231 | rejects stale completions and reports load failures |

## Parity Notes

The legacy application has no selectable solid kernel.

## Open Questions

None for opt-in evaluation.

## Changelog

- 2026-12-28 — Verified by independent conformance review, both repository checks, nine native browser checks and both production Pages mounts.

- 2026-12-28 — Implemented selector, portable hosting and cancellation. Targeted unit and native browser tests passed.

- 2026-12-28 — Approved under ADR-0009 after independent and self-review. The opt-in UI keeps native behavior and portable, local deployment.

- 2026-12-28 — Drafted to integrate SPEC-1270 in the playground.
