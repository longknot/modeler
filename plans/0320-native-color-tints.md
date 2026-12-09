# SPEC0320 native H/L implementation

Owner confirmed H turns and signed L toward black/white. Independent spec review
approved before source changes. Requirements RND089–092.

- RND089: CPU golden HSL vectors, neutral/full-turn/achromatic/negative/bounded L,
  and nearblack/nearwhite precision tests; shared CPU +GLSL/WGSL color functions.
- RND090: default raster fragment tinting after RGB/H/L interpolation; tracer
  surfaceAt after barycentrics, analytic BALL invocation weights, material bypass.
  Actual native GPU probe/captures distinguish interpolation order and boundary
  precision, rather than checking shader strings alone. Custom shader ABI retained.
- RND091: append immutable H/L tail in existing material storage binding (including
  physical144byte min padding); no triangle stride or extra binding. CPU centroid
  cache tint, geometry-only BVH identity, caller-mutation/capture/map/photon update
  witnesses in CPU and real backend. No alpha, emission or material changes.
- RND092: wrapper uses native defaults and submits unmodified geometry. Retain
  lighting adapter and tests, remove obsolete CPU-hue witnesses, replace with
  native color/ownership tests. Shader modules remain deprecated forwarding exports.
  New self-lit color-tints sample; document intentional legacy appearance changes.
- Verify full core suite and wrapper build/native browser regression, review final
  conformance independently, update handover. Lighting/DSL additions remain separate.
