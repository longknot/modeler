---
id: SPEC-0800
title: Playground GitHub CI and Pages Deployment
status: Verified
owners: [webapp]
created: 2026-12-09
updated: 2026-12-25
---

# SPEC-0800 — Playground GitHub CI and Pages Deployment

## Summary

SPEC-1100 extends the same build and smoke checks with a showcase and nested application documents.

Prepare the separate playground repository for checked builds and GitHub Pages
hosting at either a custom-domain root or /modeler-playground/ using the same build.

## Motivation

The fixed /modeler-playground/ build prefix causes JavaScript404s on custom-domain
roots. Relative build/runtime asset references let one artifact serve either
mount. The playground also needs sibling library source/spec/test tooling in CI.

## Goals and Non-goals

Provide a reviewable workflow, base-aware bundled assets, regression evidence and
setup instructions. No remote writes, repository creation, live publication,
package renaming, dependency decoupling or renderer changes.

## Terminology

Portable build means document-relative assets with Vite base ./, mounted at / or
/modeler-playground/. Library means longknot/modeler checked out as modeler-v2;
playground means longknot/modeler-playground checked out as modeler-playground.

## Requirements

- **RND-R174** (MUST) Playground builds MUST use document-relative entrypoint assets (Vite base ./). The identical dist artifact MUST load at both / and /modeler-playground/, including query-selected samples. Gallery catalogs, sample manifests, bundled fonts and icon assets MUST resolve beneath the actual document mount. Manifest-relative source, mesh, image, font and environment dependencies MUST retain their existing response-URL resolution. Local root loading MUST remain functional.
- **GOV-R005** (MUST) The playground MUST supply a GitHub Actions validation job on ubuntu-24.04 for main pushes, pull requests and manual runs that checks out both repositories under the required sibling names, installs each lockfile with Node 24 using Actions with a Node 24 JavaScript runtime, runs both full checks and combined traceability, builds one portable Pages artifact and verifies that same artifact at both / and /modeler-playground/. Default checks MUST not require native GPU/browser execution; the explicit Pages browser smoke MAY use software rendering.
- **GOV-R006** (MUST) Pages deployment MUST depend on a successful validation/build job, run only for main pushes or main manual runs, publish only the uploaded modeler-playground/dist artifact, and use the github-pages environment with pages:write and id-token:write confined to the deployment job.
- **GOV-R007** (MUST) The workflow's library checkout revision MUST default to main and accept the MODELER_REF repository variable for a pinned commit/tag.
- **GOV-R008** (MUST) Playground setup documentation MUST describe the sibling checkout layout, library-first publication, installation and checks, Pages enablement, library revision pinning and local production preview.

- **GOV-R009** (MUST) After building the playground and before smoke verification/upload, Pages CI MUST copy the checked library revision's dist/modeler.umd.cjs unchanged to modeler-playground/dist/lib/modeler.umd.js and its dist/modeler.umd.cjs.map to modeler-playground/dist/lib/modeler.umd.cjs.map. At both supported mounts the smoke MUST fetch both assets successfully, verify a JavaScript content type for the bundle, load it as a classic script in an isolated browser page without playground imports, verify Modeler.createModeler, compile an isolated minimal model, observe rendered geometry pixels through WebGL2 and dispose the view. Documentation MUST describe the endpoint, classic-script API, mutable revision semantics and equivalent local copy commands.

## Grammar and Interface

No library API changes. Vite base is ./ for ordinary and deployment builds;
GITHUB_PAGES no longer selects a deployment prefix. Runtime bundled-resource paths
use Vite's import.meta.env.BASE_URL (./), resolved by the browser against the
current document URL. The playground uses query parameters, not path-based routing.
npm run test:pages checks both supported mounts by default; optional positional
paths restrict the smoke run to those mounts.
MODELER_REF is an optional GitHub repository variable selecting the library ref.

## Semantics

The build remains static and includes public assets. Generated HTML JavaScript
and CSS entry URLs are relative to the document; CSS-managed public URLs are
relative to their built stylesheet. No domain name or repository prefix is baked
into the artifact. Browser runtime bundled requests remain relative; query strings
do not change their document-directory resolution. Relative scene dependencies
are resolved against the fetched manifest URL. Tests exercise root and prefixed
URLs, and a production smoke check validates built HTML/CSS/JS and actual bundled
manifest/resource fetches under the prefix without native GPU requirements.
Minimum smoke coverage includes the catalog, a query-selected current manifest/source
when nonempty, bundled font selection, icon font, and every declared dependency
of each current entry. SPEC-0830 retires fixed model/kind inventory: removal of
the last mesh/image/HDR example does not invalidate deployment. Empty catalogs
remain valid; isolated UMD geometry still verifies rendering.
Explicit browser smoke uses the existing launcher with MODELER_BROWSER=swiftshader
in Linux CI; it does not claim native hardware conformance.
The browser-bearing validation job pins the x64 ubuntu-24.04 runner supported by
the locked Playwright 1.60.0 browser/dependency tables. It MUST NOT use the floating
ubuntu-latest alias or override Playwright host detection to claim compatibility.
The deployment-only job and standalone library workflow do not install Chromium;
this runner constraint applies only to the playground validation job.
The library CI and playground CI use Node 24 for build/test commands. Local
.nvmrc files select 24 and both development dependency sets use @types/node version ^24.
Use checkout@v6, setup-node@v6, configure-pages@v6, deploy-pages@v5 and
upload-pages-artifact@v5 (including its Node24 artifact uploader); no force-runtime
or insecure-runtime override is required. The library's existing engine minimum
and browser API compatibility are unchanged; this amendment selects the development
and CI toolchain rather than introducing new Node APIs into engine code.

CI builds pull requests but never deploys them. The Pages build has no
GITHUB_PAGES flag or per-domain base variable. The smoke command serves the same
unchanged dist directory under two strict mount points in sequence and exercises
actual browser loading at each; it must not rebuild between mounts. Existing
main-only deployment and permission scopes remain intact. Local development
continues at /. GitHub custom-domain DNS/settings remain host-owned.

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

Given the checked library build, when Pages is prepared, then lib/modeler.umd.js
and its referenced source map are included before verification and upload.
Given either supported mount, when an isolated page loads the classic script,
then Modeler.createModeler compiles and renders geometry without playground imports.
This validates local software browser loading; it does not claim live publication,
cross-origin policy compatibility in a consuming host, or native GPU conformance.

Given one built artifact, when it is served at / and /modeler-playground/ with
query-selected models, then its JavaScript, styles, icons, gallery, fonts and
manifest-relative dependencies load within each mount without rebuilding.
Given a pull request or non-main manual run, when CI completes, then deployment
is ineligible. Given a main push/manual run, deployment requires the checked
Pages artifact and uses only the deployment job's Pages permissions.

## Test Plan

| Requirement | Test |
| --- | --- |
| RND-R174 | modeler-playground/test/conformance/deployment/pages.test.ts — relative Vite base, root/project document URL resolution (including queries), and built-asset smoke coverage; modeler-playground/scripts/check-pages.mjs validates the same built site at root and project mounts |
| GOV-R005 | modeler-playground/test/conformance/deployment/pages.test.ts — parsed workflow triggers, sibling checkouts, Node24 action/toolchain declarations in both repositories, ubuntu-24.04 validation runner and no host overrides, installs, checks and smoke/artifact build steps |
| GOV-R006 | same file — deployment dependency, main-only gate, artifact destination, environment and permission scope |
| GOV-R007 | same file — configurable library revision with main default |
| GOV-R008 | same file — documented reproducible checkout, checks, Pages configuration and preview commands |
| GOV-R009 | modeler-playground/test/conformance/deployment/pages.test.ts — copy paths/order and documented endpoint; modeler-playground/scripts/check-pages.mjs — real HTTP bundle/map checks and isolated classic-script compile/render at both mounts |

## Parity Notes

No legacy edits. Root hosting continues to work; project-subpath hosting is added.

## Open Questions

None.

## Changelog

- 2026-12-25 — Added SPEC-1100 to publish multiple independent entry points from one dist.

- 2026-12-09 — Drafted owner-requested GitHub CI/Pages preparation, with scoped deployment permissions and base-path regression evidence.

- 2026-12-09 — Independent review requested separate governance IDs and explicit production smoke resource coverage; split CI, deployment, revision selection and documentation criteria before approval.

- 2026-12-09 — Approved under ADR-0009 after independent spec-reviewer approval and authoring self-review: all requirements have observable URL/workflow/documentation outputs, tagged evidence plans, explicit hosting defaults and deployment gates; no open questions.

- 2026-12-09 — Implemented after tagged red tests: base-aware bundled URLs, isolated CI/build and deployment jobs, configurable library revision, setup docs and strict production smoke. Smoke exposed three bundled absolute font URIs; made those manifest references relative without changing font bytes, thumbnails or provenance. Initial smoke request classification included blob thumbnail URLs; corrected it to audit HTTP requests. Seven focused tests and independent conformance review pass; prefixed software smoke verifies 127 manifests and 265 built URLs plus actual query mesh/gallery/font/icon loading. Full checks and root smoke pending.

- 2026-12-09 — Implemented → Verified after independent conformance PASS, both full npm run check gates (library1029pass17optional skips; playground190pass17optional skips plus four tracer-adapter cases), combined traceability, and production software browser smoke at both / and /modeler-playground/ (127 manifests/265 built URLs each). No native GPU conformance or live GitHub deployment is claimed.

- 2026-12-09 — Proposed owner-requested Node24 amendment before implementation: replace deprecated Node20-based Actions throughout both CI workflows, select Node24 for build/test, local version files and type declarations. Existing engine minimum remains unchanged; validate both full gates and Pages smoke on a real Node24 executable before restoring Verified.

- 2026-12-09 — Node24 amendment approved under ADR-0009 after independent spec review and authoring self-review. It separates action execution runtime from project Node selection, preserves the library engine floor and existing acceptance gates, and maps both repositories to tagged tooling tests plus actual Node24 verification. Official tagged action manifests confirm Node24, including upload-pages-artifact v5 delegating to upload-artifact v7.0.0.

- 2026-12-09 — Node24 amendment Verified after independent conformance PASS, eight focused Node24 regressions, and actual Node24.23.0 full checks: library1029pass17optional skips; playground191pass17optional skips plus four tracer-adapter cases. Production software smoke passes at / and /modeler-playground/ (127manifests/265builtURLs each); both builds and declarations pass. Local validation used an isolated Node24 executable; no remote CI/deployment or user-shell changes were performed.

- 2026-12-09 — Proposed runner amendment before implementation: owner reported ubuntu-latest moved to26.04, which the locked Playwright1.60 browser/dependency tables reject. Pin the browser-bearing validation job to ubuntu-24.04 and protect it in GOV-R005 workflow evidence; keep Node24, browser version, install command and smoke gates unchanged.

- 2026-12-09 — Runner amendment approved under ADR-0009 after independent spec review and authoring self-review: the exact supported runner, unchanged install/smoke gates and no-override rule are observable in tagged workflow tests. Official versioned Playwright1.60 source and installed tables confirm24.04 compatibility; no dependency or rendering behavior changes are required.

- 2026-12-09 — Runner amendment Verified after independent conformance PASS, eight focused regressions, both Node24.23.0 full checks (library1029pass17optional skips; playground191pass17optional skips plus four tracer-adapter cases), accepted Playwright install/dependency dry-run, and real prefixed software smoke on Ubuntu24.04.3 (127manifests/265URLs). Hosted GitHub execution remains owner-triggered; no apt installation or host-detection override was performed locally.

- 2026-12-09 — Proposed owner-requested custom-domain fix before implementation. After switching domains, hardcoded /modeler-playground/ caused script404s; follow-up requested relative paths. Select portable ./ assets and verify the same artifact at root and project mounts, preserving existing manifest URL resolution, Node24, runner pin and deployment gates. No DNS or remote configuration changes.

- 2026-12-09 — Relative-assets amendment approved under ADR-0009 after independent spec review and authoring self-review: ./ assets, query-based document resolution and unchanged-artifact two-mount smoke are observable acceptance criteria; no remote/DNS changes or open design questions.

- 2026-12-09 — Relative deployment amendment Verified after independent conformance PASS,19focused pass1existinggatedskip, full library1029pass17optional skips and standalone playground191pass17optional skips plus four tracer-adapter cases. The same built files pass software browser smoke at / and /modeler-playground/ (126manifests/263URLs each); complete before/after dist SHA maps match. Initial concurrent local validation hit five5second timeouts; unchanged tests/limits pass in the isolated full playground run. No remote deployment or DNS changes.

- 2026-12-10 — Standalone UMD publication amendment approved under ADR-0009 after authoring/spec checklist self-review: reuse the existing checked bundle without API changes, preserve its map filename, and require isolated classic-script compile/render evidence at both mounts before upload. Stable GOV-R009 has an explicit webapp ownership/test plan; local publication does not establish consuming-host policy compatibility. Independent review precedes implementation.

- 2026-12-10 — Independent spec-reviewer approved GOV-R009 with no blockers; require geometry pixels distinct from clear color and label software rendering evidence explicitly.

- 2026-12-10 — GOV-R009 Implemented after two tagged tests failed before code and all13 deployment tests passed afterward. CI copies bundle/map before smoke/upload; strict smoke checks exact bytes and isolated classic-script WebGL2 compile/render with disposal. Independent conformance review found no implementation gaps; full checks and positive two-mount smoke remain required before Verified.

- 2026-12-10 — GOV-R009 Verified after independent conformance review and Node24.24.0 full checks: library1029pass17existing skips; webapp193pass17existing skips plus4tracer-adapter passes. The exact parsed workflow copy step prepared one artifact; software Chromium148 smoke passed at / and /modeler-playground/, each126manifests265URLs, including byte-identical bundle/map, JavaScript MIME, isolated classic-script compile/render, visible orange geometry, GL_NO_ERROR and disposal. Combined traceability covers533active of542IDs with nineSuperseded exemptions. No live publication, consuming-host policy compatibility or native GPU conformance is claimed.

- 2026-12-14 — Owner-approved SPEC-0830 amendment: deployment audits current entries/dependencies and selects a current query witness; no historical mesh name or mandatory gallery resource-kind inventory. UMD/links/fonts/icons/root/project smoke remains.

- 2026-12-14 — Proposed checkout rename to match longknot/modeler-playground. Preserve ownership identifiers, required checks and both deployment mounts.
- 2026-12-14 — Approved under ADR-0009 after independent review and self-review. The repository name defines the checkout path. GOV-R001–004 cover independent checks, stale checkout rejection and evidence paths. GOV-R005–009 cover workflow paths, setup and artifact verification.
- 2026-12-14 — Checkout rename implemented and verified after independent conformance review. Both Node 24 checks and combined traceability passed with unchanged evidence. Software Chromium verified 129 manifests and 271 URLs at each mount, including standalone UMD rendering.
