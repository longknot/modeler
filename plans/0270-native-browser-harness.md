# SPEC0270 implementation plan

| Requirement | Work | Tests |
| --- | --- | --- |
| RND-R074 | pure mode/env config; native default/no silent fallback | tagged configuration invalid/default/software tests |
| RND-R075 | supported native PS/CDP launcher and actual NVIDIA gate; explicit software branch | fake gate/flag tests + unchanged real six GPU suites + software smoke |
| RND-R076 | predetermined owned profile, bounded launch/connect/probe, cleanup/close idempotence | injected connect/probe/cleanup failures + live profile deletion |
| RND-R077 | context CDP Windows export dir and GUID path resolver | pure path/name/failure tests + full native UI STL/PNG byte tests |
| RND-R078 | wrapper, spike helper, CLI browser fixtures and assessment migrate to shared session | native wrapper full suite, CLI4 profiles, native6 GPU cases; explicit software focused test |

No renderer code/public API changes; Node tooling module owns launch/configuration
and profiles. Keep spike prototype historical. Approve after independent review;
write tagged failing unit tests first, implement shared module/declarations, migrate
consumers preserving assertions, run CPU/GPU/UI/CLI checks and full npm run check,
independent conformance review, Verified metadata and durable handover.
