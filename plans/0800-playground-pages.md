# Playground Pages implementation plan

Approved source: spec/0800-playground-pages.md.

| Requirement | Implementation | Evidence |
| --- | --- | --- |
| RND-R174 | shared bundled-resource URL helper, three runtime fetch sites, portable relative ./ Vite base | tagged root/subpath URL regressions, production browser smoke covering gallery/query/font/icon and real mesh/image/HDR dependencies |
| GOV-R005 | sibling repository build/check job, explicit Linux software browser smoke, dist artifact | tagged parsed workflow contract tests, full checks and local Pages smoke |
| GOV-R006 | dependent main-only deployment job, scoped permissions and Pages environment | tagged workflow gate/permission/artifact tests |
| GOV-R007 | optional MODELER_REF Actions variable with main fallback | tagged workflow ref assertion |
| GOV-R008 | README checkout/install/check/Pages/pinning/preview instructions | tagged documentation check and locally exercised build/preview |

Sequence: tagged tests fail first; implement; run focused tests, both full checks,
combined traceability and production root/Pages browser smoke; independent
conformance review; update spec evidence and durable handover. No staging, remote
changes or deployment. Existing owner changes are preserved.

## Node24 amendment — 2026-12-09

GOV-R005: amend spec first; update tagged workflow expectation to Node24 and add
actions/local-version/type-dependency checks for both repositories; observe red.
Then upgrade action majors, node-version, .nvmrc and @types/node version ^24 plus
lockfiles, and update development instructions. Run both full checks and Pages
smoke using the isolated /tmp/modeler-node24 Node24 executable; keep project npm
API dependencies and the library engine floor unchanged. Independent conformance
review precedes renewed Verified status.

## Browser runner compatibility amendment — 2026-12-09

GOV-R005: assert ubuntu-24.04 and absence of host detection overrides in the
existing tagged workflow test; observe red. Pin only the playground build job,
document locked browser compatibility, then run focused and full checks, a
Playwright install --with-deps --dry-run and real Pages smoke on local Ubuntu24.04
with Node24. Preserve deployment/library runner choices and all browser gates.

## Portable relative deployment assets — 2026-12-09

RND-R174: approve relative ./ Vite base, preserve all absolute-base helper tests,
add root/project query-document resolution tests and actual config assertion.
GOV-R005/008: remove deployment prefix flag, default smoke to both mounts of the
same dist without rebuilding, update custom-domain deployment/preview docs.
Observe tagged red before code; build once and exercise both strict production
mounts, run full checks/traceability, independent conformance, then Verified.
Separate baseline issue: owner commit7e52ccd deleted Human Dancer files but left
catalog/source selectors/conformance references; owner explicitly chose complete removal. Supersede SPEC0680 and reconcile gallery membership; preserve Skirt Dancer limits against an immutable captured six-pose witness. Do not silently restore or skip missing assets to make checks pass.

## Standalone UMD publication — 2026-12-10

GOV-R009: add tagged workflow copy-path/order and endpoint documentation tests,
observe red, then copy the checked UMD and original-named map after the Pages
build. Extend strict two-mount smoke to fetch both and check JavaScript MIME,
then load the classic script in an isolated page, compile a minimal model,
assert visible geometry pixels and dispose. Document mutable endpoint and local
copy commands. Run both full checks, combined traceability and two-mount software
smoke; independent spec/conformance review before Verified. No remote writes.
