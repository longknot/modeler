# Playground Pages implementation plan

Approved source: spec/0800-playground-pages.md.

| Requirement | Implementation | Evidence |
| --- | --- | --- |
| RND-R174 | shared bundled-resource URL helper, three runtime fetch sites, environment-selected Vite base | tagged root/subpath URL regressions, production browser smoke covering gallery/query/font/icon and real mesh/image/HDR dependencies |
| GOV-R005 | sibling repository build/check job, explicit Linux software browser smoke, dist artifact | tagged parsed workflow contract tests, full checks and local Pages smoke |
| GOV-R006 | dependent main-only deployment job, scoped permissions and Pages environment | tagged workflow gate/permission/artifact tests |
| GOV-R007 | optional MODELER_REF Actions variable with main fallback | tagged workflow ref assertion |
| GOV-R008 | README checkout/install/check/Pages/pinning/preview instructions | tagged documentation check and locally exercised build/preview |

Sequence: tagged tests fail first; implement; run focused tests, both full checks,
combined traceability and production root/Pages browser smoke; independent
conformance review; update spec evidence and durable handover. No staging, remote
changes or deployment. Existing dirty library and uncommitted playground preserved.

## Node24 amendment — 2026-12-09

GOV-R005: amend spec first; update tagged workflow expectation to Node24 and add
actions/local-version/type-dependency checks for both repositories; observe red.
Then upgrade action majors, node-version, .nvmrc and @types/node version ^24 plus
lockfiles, and update development instructions. Run both full checks and Pages
smoke using the isolated /tmp/modeler-node24 Node24 executable; keep project npm
API dependencies and the library engine floor unchanged. Independent conformance
review precedes renewed Verified status.
