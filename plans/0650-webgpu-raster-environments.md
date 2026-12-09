# SPEC-0650 implementation plan

1. Review/approve spec; amend companion API/raster/material/demo/disclosure scope first.
2. RND-R134/R135: failing CPU validation, SH/prefilter and material-packing tests.
3. Implement bounded CPU IBL preparation; extract unchanged inverse projection
   helper; optional new private WGSL/background/material pipeline and streams.
4. RND-R136/R137: failing native image/lifecycle/capture tests; resource ownership,
   mapped frame validation, target-independent uniforms and atomic acceptance.
5. RND-R138: failing host demo/direct-link/mode/control tests; pass active map to
   WebGPU and reuse disclosure with raster-specific labels/hidden tracer controls.
6. Full core/build and targeted native baseline/new/host regressions; independent
   conformance review and screenshot inspection; settle spec/trace/handover,
   verify published static assets through the existing share. Preserve dirty baseline.
