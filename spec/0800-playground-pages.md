---
id: SPEC-0800
title: Playground GitHub CI and Pages Deployment
status: Verified
owners: [webapp]
created: 2026-12-09
updated: 2026-12-09
---

# SPEC-0800 — Playground GitHub CI and Pages Deployment

## Summary

Prepare the separate playground repository for checked builds and GitHub Pages
hosting at /modeler-playground/, retaining local development at /.

## Motivation

Runtime requests currently assume the domain root. The playground also needs the
library's source, specs and test tooling in a sibling checkout during CI.

## Goals and Non-goals

Provide a reviewable workflow, base-aware bundled assets, regression evidence and
setup instructions. No remote writes, repository creation, live publication,
package renaming, dependency decoupling or renderer changes.

## Terminology

Pages build means GITHUB_PAGES=true. Library means longknot/modeler checked out
as modeler-v2; playground means longknot/modeler-playground checked out as webapp.

## Requirements

- **RND-R174** (MUST) Playground builds MUST use /modeler-playground/ when GITHUB_PAGES=true and / otherwise. Gallery catalogs, sample manifests (including query-selected samples), bundled fonts and icon assets MUST resolve beneath that base. Manifest-relative source, mesh, image, font and environment dependencies MUST retain their existing response-URL resolution. Existing local root loading and query links MUST remain functional.
- **GOV-R005** (MUST) The playground MUST supply a GitHub Actions validation job for main pushes, pull requests and manual runs that checks out both repositories under the required sibling names, installs each lockfile with Node 24 using Actions with a Node 24 JavaScript runtime, runs both full checks and combined traceability, builds the Pages artifact and verifies its prefixed asset loading. Default checks MUST not require native GPU/browser execution; the explicit Pages browser smoke MAY use software rendering.
- **GOV-R006** (MUST) Pages deployment MUST depend on a successful validation/build job, run only for main pushes or main manual runs, publish only the uploaded webapp/dist artifact, and use the github-pages environment with pages:write and id-token:write confined to the deployment job.
- **GOV-R007** (MUST) The workflow's library checkout revision MUST default to main and accept the MODELER_REF repository variable for a pinned commit/tag.
- **GOV-R008** (MUST) Playground setup documentation MUST describe the sibling checkout layout, library-first publication, installation and checks, Pages enablement, library revision pinning and local production preview.

## Grammar and Interface

No library API changes. GITHUB_PAGES=true selects the Pages build base; other
values keep /. Runtime bundled-resource paths use Vite's import.meta.env.BASE_URL.
MODELER_REF is an optional GitHub repository variable selecting the library ref.

## Semantics

The build remains static and includes public assets. Relative scene dependencies
are resolved against the fetched manifest URL. Tests exercise root and prefixed
URLs, and a production smoke check validates built HTML/CSS/JS and actual bundled
manifest/resource fetches under the prefix without native GPU requirements.
Minimum smoke coverage includes the catalog, query-selected manifest/source,
bundled font selection, icon font, and representative mesh/image/HDR dependencies.
Explicit browser smoke uses the existing launcher with MODELER_BROWSER=swiftshader
in Linux CI; it does not claim native hardware conformance.
The library CI and playground CI use Node 24 for build/test commands. Local
.nvmrc files select 24 and both development dependency sets use @types/node version ^24.
Use checkout@v6, setup-node@v6, configure-pages@v6, deploy-pages@v5 and
upload-pages-artifact@v5 (including its Node24 artifact uploader); no force-runtime
or insecure-runtime override is required. The library's existing engine minimum
and browser API compatibility are unchanged; this amendment selects the development
and CI toolchain rather than introducing new Node APIs into engine code.

CI builds pull requests but never deploys them. The Pages artifact is rebuilt with
the Pages base after ordinary checks. Local development defaults remain unchanged.

## IR Mapping

No changes to geometry, scene IR or rendering. Observable outputs are request
URLs, dist assets, CI job gates and the workflow artifact destination.

## Errors and Edge Cases

Missing assets, bad responses, missing sibling checkouts or failed checks stop
verification/build. A manual workflow run from a non-main ref cannot deploy.
Private library checkouts require owner-provided access configuration and are
outside the default public-repository setup. Library revisions lacking this spec
or matching tooling can fail traceability; publish coordinated library changes first.

## Acceptance Criteria

Given a root build and a Pages build, when bundled assets are loaded, then URLs
stay within the respective base and manifest-relative dependencies load correctly.
Given a pull request or non-main manual run, when CI completes, then deployment
is ineligible. Given a main push/manual run, deployment requires the checked
Pages artifact and uses only the deployment job's Pages permissions.

## Test Plan

| Requirement | Test |
| --- | --- |
| RND-R174 | webapp/test/conformance/deployment/pages.test.ts — base-aware requests and built-asset smoke coverage; webapp/scripts/check-pages.mjs validates the built site under the Pages prefix |
| GOV-R005 | webapp/test/conformance/deployment/pages.test.ts — parsed workflow triggers, sibling checkouts, Node24 action/toolchain declarations in both repositories, installs, checks and smoke/artifact build steps |
| GOV-R006 | same file — deployment dependency, main-only gate, artifact destination, environment and permission scope |
| GOV-R007 | same file — configurable library revision with main default |
| GOV-R008 | same file — documented reproducible checkout, checks, Pages configuration and preview commands |

## Parity Notes

No legacy edits. Root hosting continues to work; project-subpath hosting is added.

## Open Questions

None.

## Changelog

- 2026-12-09 — Drafted owner-requested GitHub CI/Pages preparation, with scoped deployment permissions and base-path regression evidence.

- 2026-12-09 — Independent review requested separate governance IDs and explicit production smoke resource coverage; split CI, deployment, revision selection and documentation criteria before approval.

- 2026-12-09 — Approved under ADR-0009 after independent spec-reviewer approval and authoring self-review: all requirements have observable URL/workflow/documentation outputs, tagged evidence plans, explicit hosting defaults and deployment gates; no open questions.

- 2026-12-09 — Implemented after tagged red tests: base-aware bundled URLs, isolated CI/build and deployment jobs, configurable library revision, setup docs and strict production smoke. Smoke exposed three bundled absolute font URIs; made those manifest references relative without changing font bytes, thumbnails or provenance. Initial smoke request classification included blob thumbnail URLs; corrected it to audit HTTP requests. Seven focused tests and independent conformance review pass; prefixed software smoke verifies 127 manifests and 265 built URLs plus actual query mesh/gallery/font/icon loading. Full checks and root smoke pending.

- 2026-12-09 — Implemented → Verified after independent conformance PASS, both full npm run check gates (library1029pass17optional skips; playground190pass17optional skips plus four tracer-adapter cases), combined traceability, and production software browser smoke at both / and /modeler-playground/ (127 manifests/265 built URLs each). No native GPU conformance or live GitHub deployment is claimed.

- 2026-12-09 — Proposed owner-requested Node24 amendment before implementation: replace deprecated Node20-based Actions throughout both CI workflows, select Node24 for build/test, local version files and type declarations. Existing engine minimum remains unchanged; validate both full gates and Pages smoke on a real Node24 executable before restoring Verified.

- 2026-12-09 — Node24 amendment approved under ADR-0009 after independent spec review and authoring self-review. It separates action execution runtime from project Node selection, preserves the library engine floor and existing acceptance gates, and maps both repositories to tagged tooling tests plus actual Node24 verification. Official tagged action manifests confirm Node24, including upload-pages-artifact v5 delegating to upload-artifact v7.0.0.

- 2026-12-09 — Node24 amendment Verified after independent conformance PASS, eight focused Node24 regressions, and actual Node24.23.0 full checks: library1029pass17optional skips; playground191pass17optional skips plus four tracer-adapter cases. Production software smoke passes at / and /modeler-playground/ (127manifests/265builtURLs each); both builds and declarations pass. Local validation used an isolated Node24 executable; no remote CI/deployment or user-shell changes were performed.
