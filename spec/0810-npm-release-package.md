---
id: SPEC-0810
title: npm Release Package Preparation
status: Verified
owners: [core]
created: 2026-12-10
updated: 2026-12-31
---

# npm Release Package Preparation

## Summary

SPEC-1190 uses native polygon clipping. Notices cover the remaining bundled dependencies.

Prepare `@longknot/modeler` for public npm distribution and verify its actual
packed consumer surface before an owner performs publication.

## Motivation

Source-checkout checks do not prove an npm tarball contains all runtime files,
declarations, browser assets and license notices needed by independent consumers.

## Goals and Non-goals

Provide public-registry metadata, fresh build packaging, CDN-friendly UMD and
independent tarball verification. No registry publication, authentication changes,
release tags, remote writes, distribution branches or plugin URL changes.

## Terminology

The artifact is the npm tarball from this checkout. Consumer means a fresh
temporary directory with no sibling checkout or access to library node_modules
through project resolution. Test tooling may be supplied by this repository.

## Requirements

- **API-R034** (MUST) The manifest MUST use the name `@longknot/modeler` and the owner-selected release version synchronized under API-R001, permit publication (private omitted or false), set publishConfig access public and registry https://registry.npmjs.org/, and declare library repository, documentation homepage (https://docs.modelerjs.org/) and issue-tracker URLs. A prepack hook MUST build fresh distribution files. Preparation commands MUST NOT publish or authenticate.
- **API-R035** (MUST) A library build MUST retain dist/modeler.umd.cjs and its map, ship dist/modeler.js as the preferred classic script and dist/modeler.umd.js for compatibility (both byte-identical to dist/modeler.umd.cjs and referencing modeler.umd.cjs.map), and generate dist/THIRD_PARTY_NOTICES.txt containing the installed bundled earcut and @fredli74/typr versions and full license texts. The library manifest, lockfile, built modules and notices MUST exclude polygon-clipping, robust-predicates and splaytree. The jsdelivr and unpkg fields MUST both equal ./dist/modeler.js. Package contents MUST include ESM chunks, declarations, maps, README and project LICENSE without source tests, tooling or node_modules.
- **API-R036** (MUST) An explicit test:package command MUST create a tarball and install it as a copied dependency into an independent temporary npm project with lifecycle scripts disabled. It MUST verify public root and four subpath ESM imports, VERSION, malformed/valid parsing, and strict consumer TypeScript compilation (skipLibCheck false) in both NodeNext and Bundler resolution without relying on library dev types. It MUST inspect archive paths and metadata, check the installed CDN fields, compare both installed browser scripts byte for byte with the installed .cjs and check the map reference. For each .js UMD filename it MUST serve the installed file with JavaScript MIME to a fresh software browser page, compile an isolated model, observe geometry pixels distinct from clear color, and dispose the view. Failures MUST return nonzero; the tarball path and SHA256 MUST be reported for review. The verified artifact MUST be retained, and temporary servers/browser handles closed on success or failure.

## Grammar and Interface

No public API or DSL changes. SPEC0100 defines exports and version consistency.
Built .js UMD is a classic script exposing Modeler; ESM remains the npm API.
Any declaration dependencies revealed by strict consumer checking must be made
available through the package rather than hidden by skipLibCheck or ambient dev
types. Such packaging fixes must preserve API signatures and engine behavior.

## Semantics

Keep files:[dist] and the existing explicit export map. npm automatically includes
README and LICENSE. The prepack build includes companion generation and notices.
The consumer install may download declared runtime dependencies from the public
registry; it must not link to the source checkout. Tooling (TypeScript/Playwright)
may run from the source checkout, but module/type resolution starts at the copied
consumer source and installed package. Browser verification uses explicit software
rendering and never claims live CDN or ChatGPT compatibility.

## IR Mapping

No IR changes. Outputs are package metadata, built files, a tarball, installed
consumer imports/types and browser pixels.

## Errors and Edge Cases

Missing build/license files, bad archive paths, missing declarations, npm install,
consumer compile and browser failures stop verification. All server/browser
resources are released in finally. Existing .cjs consumers remain supported.
Automatic builds do not need a browser; test:package explicitly requires a
Playwright Chromium installation. Publication remains an owner release operation.

## Acceptance Criteria

Given the owner-selected version 0.7.0, when preparing that release, then the
manifest and packed package both identify `@longknot/modeler` at 0.7.0,
and the runtime and both root lockfile versions match under API-R001.

Given a clean build, when npm pack runs, then it rebuilds and includes the browser
scripts, notices, README/LICENSE, declarations and all ESM dependencies.
Given the installed package, when checking both CDN fields, then each selects
`./dist/modeler.js`. Both .js UMD files match the original .cjs bytes and
reference the same installed source map.
Given the tarball installed outside the repository, when consumer verification
runs, then all five imports and both strict TypeScript modes work and each browser
filename independently exposes Modeler and renders visible geometry with no GL error. Any failure exits nonzero.

Given a clean build with native clipping, when inspecting its manifest,
lockfile, source maps and notices, then no former clipping package appears
and both remaining dependency notices contain their full licenses.

## Test Plan

| Requirement | Evidence |
| --- | --- |
| API-R034 | test/conformance/api/npm-package.test.ts — package name, metadata and lifecycle contract. `test/smoke.test.ts` checks API-R001 and `scripts/verify-package.mjs` checks packed identity. |
| API-R035 | same file — [API-R035] generates byte-identical browser scripts, CDN defaults and bundled notices. scripts/verify-package.mjs checks packed files and bundled module sources in maps |
| API-R036 | same file — [API-R036] exposes the explicit packed-consumer verification command; scripts/verify-package.mjs executes real install/import/type/browser assertions with reported artifact/hash |

## Parity Notes

No legacy edits. Existing library/playground .cjs paths are preserved.

## Open Questions

None blocking preparation. npm authentication, name/version availability and
actual publication are confirmed at the subsequent owner release step.

## Changelog

- 2026-12-31 — Verified 0.7.0 under API-R001 and API-R034 through API-R036.
  The smoke test detected the previous runtime version before synchronization.
  Independent conformance review and npm run check passed on Node 24.
  A clean npm ci and npm run test:package verified all five imports, both
  strict TypeScript modes and both browser scripts in software Chromium.
  The installed ESM and UMD builds aligned 298 Lumen placements with the
  queried normals. The checkout reproduced the verified archive byte for byte.

- 2026-12-31 — Approved the 0.7.0 acceptance example under ADR-0009
  after independent and self-review. Existing version and consumer
  checks cover the release without changing the packaging contract.

- 2026-12-31 — The owner selected 0.7.0 for queryable compiled models
  and surface-normal alignment. Apply API-R001 and API-R034 through
  API-R036 to synchronize all four versions and verify the installed
  package before publication.

- 2026-12-30 — Verified 0.6.0 under API-R001 and API-R034 through API-R036.
  The smoke test caught the old runtime before synchronization. Independent
  conformance review, npm run check and npm run test:package passed on
  Node 24. The installed archive passed all five imports and both strict
  TypeScript modes. Both browser scripts rendered 63 colored pixels each
  without GL errors in software Chromium.

- 2026-12-30 — Approved the 0.6.0 example under ADR-0009 after independent
  and self-review. The existing version, package and installed consumer
  checks cover the release without changing the package contract.

- 2026-12-30 — The owner selected 0.6.0. Apply API-R001 and API-R034
  through API-R036 to synchronize the package, lockfile and runtime
  and verify the installed archive before publication.

- 2026-12-29 — Verified 0.5.0 under API-R001 and API-R034 through API-R036.
  The smoke test detected the old runtime before synchronization. Independent
  conformance review, library checks, workspace traceability and installed
  package verification passed. Both browser scripts rendered 63 colored pixels
  without GL errors. The final archive matched the clean rehearsal byte for byte.

- 2026-12-29 — Approved the 0.5.0 example under ADR-0009 after independent
  and self-review. Existing version and consumer checks cover this change.

- 2026-12-29 — The owner selected 0.5.0. Apply API-R001 and API-R034
  through API-R036 to synchronize the manifest, lockfile and runtime
  and verify the installed artifact before the separate npm publication.

- 2026-12-29 — Approved after self-review of the owner’s domain migration. API-R034 uses https://docs.modelerjs.org/ as the documentation homepage. Keep the existing repository, registry and package identity.

- 2026-12-28 — Verified by independent conformance review, npm run check
  and npm run test:package. Both installed browser scripts rendered 63
  colored pixels each in separate Chromium pages with no GL error. The
  three bundles matched byte for byte. All five ESM imports and both
  strict consumer type checks passed. No publication or CDN test.

- 2026-12-28 — Implemented API-R035 and API-R036. The tagged regression
  caught the missing modeler.js before the change. Preparation now copies
  the UMD to both names and the verifier tests both installed scripts.

- 2026-12-28 — Approved under ADR-0009 after independent and self-review.
  Both browser paths, byte equality, map reference, CDN metadata and
  independent browser checks are explicit. The ESM export map stays intact.

- 2026-12-28 — Proposed modeler.js as the browser entry for API-R035 and
  independent packed checks of both filenames for API-R036. This keeps
  existing plugin and hosted script links valid while simplifying examples.

- 2026-12-27 — Verified with independent conformance review, npm run check
  and npm run test:package. The installed ESM and browser UMD each
  compiled a capped profile with a hole. All packed JS maps passed.
- 2026-12-27 — Implemented API-R035 changes. Removed all three clipping
  packages and added source map and installed Boolean checks.
- 2026-12-27 — Approved the API-R035 notice and dependency change under
  ADR-0009 after independent native_spec review and self-review. Keep
  licenses for all remaining dependencies and check packed source maps.

- 2026-12-27 — Proposed API-R035 update for native clipping. Verify
  dependency removal alongside full notices for every bundled package.

- 2026-12-27 — SPEC-1190 includes notices for the bundled polygon clipping library and its dependencies.

- 2026-12-25 — Verified 0.4.0 under API-R001 and API-R034 through API-R036. The smoke test identified the previous runtime before synchronization. Independent conformance review, full library checks, workspace traceability and installed consumer verification passed. No tag or publication.

- 2026-12-25 — Approved the 0.4.0 acceptance example under ADR-0009 after independent and self-review. The existing synchronization and tarball checks cover the requested version.

- 2026-12-25 — The owner selected 0.4.0. Apply API-R001 and API-R034 through API-R036 to synchronize the release version and verify the installed package before committing locally.

- 2026-12-23 — Implemented and verified 0.3.1 under API-R001 and API-R034 through API-R036. The smoke test detected the old runtime before synchronization. Independent conformance review, library checks and installed package verification passed. No publication or tag.

- 2026-12-23 — Approved the 0.3.1 acceptance example under ADR-0009 after self-review and independent review. The version synchronization and package verification requirements are unchanged.

- 2026-12-23 — The owner selected 0.3.1. Apply API-R001 and API-R034 to the manifest, both root lockfile values, runtime and packed identity. Publication remains separate.

- 2026-12-21 — Verified API-R001, API-R034 through API-R036 for 0.3.0. The smoke check first detected the old runtime. Both root lock values, runtime and manifest now agree. The installed tarball passed metadata, ESM, NodeNext, Bundler, classic UMD and both raster HDR checks. Publication remains separate.

- 2026-12-21 — Approved the 0.3.0 acceptance example after independent and self-review. Existing synchronization requirements cover this version.

- 2026-12-21 — The owner selected 0.3.0. Apply the existing API-R001 and API-R034 synchronization and packed identity checks without publication.

- 2026-12-20 — Implemented and verified API-R034 for 0.2.3. The tagged
  metadata test now asserts the exact package name. API-R001 caught a
  version mismatch before synchronization. Independent conformance review
  and the isolated package install, strict type and browser checks passed.

- 2026-12-20 — Approved the API-R034 clarification under ADR-0009 after
  independent review and self-review. API-R001 governs version consistency.
  Check the selected release number against the packed artifact.

- 2026-12-20 — Proposed API-R034 clarification for 0.2.3. The original 0.1.1
  pin described the first release. Keep the package name fixed and apply
  API-R001 to each owner-selected version. Preserve all distribution checks.

- 2026-12-10 — Approved under ADR-0009 after authoring/checklist self-review for owner-requested remaining npm preparation: explicit package contents, independent consumer checks and browser rendering, preserved .cjs compatibility and no publication. Independent review precedes implementation.

- 2026-12-10 — Independent spec-reviewer approved without blockers. Consumer verification explicitly disables ambient types and library-check suppression, asserts copied installation, and reports concrete install/import/type/browser assertions.

- 2026-12-10 — Implemented after tagged metadata/command regressions failed before code; ordinary sandbox blocked the helper subprocess, and focused3pass was verified with child-process permission. Public manifest metadata, prepack build, byte-identical .js companion, installed full dependency license notices and independent consumer verifier are implemented. No declaration fixes or dependency changes were needed.
- 2026-12-10 — Verified after independent conformance PASS, Node24.24.0 full npm run check exit0 (1033pass17existing optional skips; types/lint/spec/trace/ES+UMD/declarations green), and final test:package exit0. Actual copied install passes five ESM imports/valid+malformed parsing, strict NodeNext/Bundler compilation with types:[] and skipLibCheck:false, archive maps/licenses and installed UMD rendering63coloredpixels with GL_NO_ERROR/disposal on software Chromium148. Final artifact /tmp/modeler-npm-release-GzIi4a/artifacts/longknot-modeler-0.1.1.tgz; SHA256 e6c4422b963b9fd85b4fb8a2a8e29236bceaf2742c8df240d8d2668f2c45ae51 independently recomputed by reviewer. No npm publication, authentication, tags or remote writes.
