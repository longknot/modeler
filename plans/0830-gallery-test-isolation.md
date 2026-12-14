# SPEC-0830 implementation and verification plan

- GOV-R010: retire only the sample contracts listed in SPEC-0830/0840. Preserve ownership history. Remove artwork geometry/count/documentation suites. Move unique font cutout/bevel, two-rail font, glass/material, dynamic and nested-retention assertions to library-owned fixtures, retaining active engine tags and numeric thresholds. Keep existing isolated library coverage.
- GOV-R010: use a separate browser fixture build with a frozen test catalog/resources; keep production dist/build/Pages/live gallery checks untouched. Feature CPU tests load fixtures. Native feature gates call the fixture browser runner; retire only category/art collection loops.
- GOV-R010: add tagged governance checks for catalog/build boundaries and no live sample dependency in feature suites. Verify fixture browser build and selected real native workflows. No fixture regeneration during checks.
- RND-R176: add live-registry resource/compile smoke with meaningful valid/invalid/missing-resource helper tests, then implementation. Keep RND-R139 metadata, PNG, exact catalog/registry matching and provenance validation; remove permanent historical absence checks.
- Run both full check suites and combined traceability. Run fixture browser feature witnesses. Verify production and fixture output catalogs separately. Independent conformance review, status/changelog and durable handover follow successful verification.

## Preserved engine regressions

- webapp/test/conformance/fonts/cutout-circle.test.ts → modeler-v2/test/conformance/geometry/font-cutout-regression.test.ts
- webapp/test/conformance/geometry/compound-bevel.test.ts → modeler-v2/test/conformance/geometry/font-compound-bevel-regression.test.ts
- webapp/test/conformance/geometry/permissive-bevel.test.ts → modeler-v2/test/conformance/geometry/font-permissive-bevel-regression.test.ts
- webapp/test/conformance/geometry/edge-collapse-bevel.test.ts → modeler-v2/test/conformance/geometry/font-edge-collapse-regression.test.ts
- webapp/test/conformance/geometry/two-rail.test.ts → modeler-v2/test/conformance/geometry/font-two-rail-regression.test.ts
- webapp/test/conformance/animation/modes.test.ts → modeler-v2/test/conformance/animation/dynamic-profile-regression.test.ts
- webapp/test/conformance/animation/nested-scenes.test.ts → modeler-v2/test/conformance/animation/nested-fixtures.test.ts
- webapp/test/conformance/animation/bone-explorations.test.ts → modeler-v2/test/conformance/animation/articulated-fixtures.test.ts
- webapp/test/conformance/pathtracer/tendrils-mirrors-sample.test.ts → modeler-v2/test/conformance/pathtracer/tendrils-mirrors-regression.test.ts
- webapp/test/conformance/pathtracer/refraction.test.ts → modeler-v2/test/conformance/pathtracer/glass-fixture.test.ts

- Final engine-only metallic-tendrils case from webapp/test/tracer-adapter.test.mjs → test/conformance/pathtracer/metallic-tendrils-regression.test.ts; all material/bounds/count/bone assertions preserved against library fixture. Three adapter behavior cases remain in webapp.

## Verification evidence

- /tmp/modeler-sample-isolation-red.log: new fixture isolation checks fail before implementation; live compile helper absent.
- /tmp/modeler-sample-library-check.log: final full Node24 library gate,1070passed17existing optional skips, types/lint/spec/traceability/build/declarations.
- /tmp/modeler-sample-webapp-check.log: full Node24 webapp gate,178passed17existing optional skips plus3adapter cases;129live entries and34fixture manifest entries plus file-upload animation validated.
- /tmp/modeler-sample-browser.log:6native Chromium159 NVIDIA/Pascal nonfallback editor/environment/gallery cases pass0skip.
- /tmp/modeler-sample-native-gate.log: both existing editor native wrappers pass2/2 through temporary build/TAP runner.
- /tmp/modeler-sample-metallic-focused.log: migrated metallic material/bounds/bone assertions pass after explicit missing-coordinate guard.
- /tmp/modeler-sample-pages.log: same production artifact passes both URL mounts with129manifests271URLs each, isolated UMD geometry rendering, current query/gallery, fonts/icons and external-link behavior.
- /tmp/modeler-sample-train-gallery.log: actual regenerated train thumbnail; explicit SCENE dynamic makes the sample compile without changing its authored design. Image visually inspected. Stale unregistered provenance is pruned generally, not by permanent name-specific absence assertions.

Default optional native tests remain explicitly skipped; these counts do not claim the entire browser suite ran. Historical ownership IDs remain visible; only active requirements count as active coverage.
