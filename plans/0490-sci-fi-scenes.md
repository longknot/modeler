# Sci-fi scene collection

GEO-R049: tagged tests first, ten standalone scenes, finite buffers, geometry
budget and exact seek/recompile repeatability.
GEO-R050: named subject assemblies, bounded recursion/repeats, distinct hashes,
all-five-buffer equality when maxiter doubles; independent source review.
RND-R115: selector and README, square/widescreen resolved-camera frustum checks,
actual browser selector/direct URL gallery and ten preview inspections.
Finish with full check/build, independent conformance review and handover.

Verified:11 new conformance tests,951 full-suite passes/19 existing optional skips,
56specs/416IDs/410covered (six prior Draft gaps unchanged). All ten distinct,
finite and framed;1856..20288triangles, five buffers identical when guard doubles.
Actual Chromium SwiftShader gallery1pass/0skips explicitly checks WebGL2; native
RGB/LIGHT only after rejecting unsupported MATERIAL authoring. Independent source,
stream-count and all-ten preview review pass. Three moved older sample readers
corrected without changing assertions or the owner's folder reorganization.
Evidence: /tmp/sci-fi-verified-check.log, /tmp/sci-fi-browser.log,
/tmp/sci-fi-native-web-build.log, /tmp/sci-fi-contact.png.
