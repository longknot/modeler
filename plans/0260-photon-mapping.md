# SPEC0260 implementation plan

| Requirement | Work | Evidence |
| --- | --- | --- |
| RND-R069 | Typed immutable options, pre-device validation/export | tagged CPU malformed/options/default tests |
| RND-R070 | Posed area-CDF pure-mirror targets; fixed-slot bounded GPU launches using shared production intersection/reflection helpers | CPU target area/pose; GPU independent enclosure energy, first-hit/occlusion, point/finite, Fresnel and depth |
| RND-R071 | Stable world hash index, cone kernel, budget/first-diffuse covered-path replacement before maps | CPU collision/negative/boundary/depth flat oracle; actual WGSL analytical gather and render-class probes |
| RND-R072 | Photon job owns private GPU geometry/frame, capture pins old jobs, revision-safe current-only publication, disposal/cancellation/limits | GPU world reuse/light/pose rebuild, in-flight capture, superseded bake, cleanup/limit rejection |
| RND-R073 | Stats, progress and wrapper Mirror light photon controls | GPU stats; required-WebGPU64-sphere/maps/eight interactions smoke |

Order: spec independent review and ADR0009 approval; failing CPU tests; pure target/index
utilities; GPU bake/gather; async backend integration/captures; controls; focused
GPU tests and existing tracer regressions; full library check and wrapper builds/
adapters; independent conformance review, spec metadata/changelog/handover.
