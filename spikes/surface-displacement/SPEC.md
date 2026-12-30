# CPU surface displacement spike

Status: Verified · 2026-12-30

## Scope and decisions

Throwaway spike only. No library, production grammar, renderer, scene loader or
gallery changes. Test the proposed MATERIAL properties as a host-side record
on one static smooth patch per model. Defer parsing, inheritance, file codecs,
hard creases, animation of the field and intersection repair. Use synthetic
scalar images in memory. Do not fetch assets. Build against modeler.js 0.5.0.

## Requirements and test plan

- DSP-S001. Sample top-first grayscale grids (2–257 samples on each axis)
  numerically with bilinear or separable Catmull–Rom reconstruction. Clamp
  patch coordinates, extrapolate slopes at endpoints and wrap longitude on
  periodic charts. Check ramps, texel centers, overshoot, seams and poles.
- DSP-S002. Subdivide indexed triangles uniformly into four children per level.
  Compare linear and cubic PN triangle positions on smooth input and exact
  spherical projection on the unit BALL. Reuse shared edge points. Test a
  non-grid triangle pair, edge counts, sphere radii and the 100,000 triangle
  MESH limit before subdivision.
- DSP-S003. Offset along undisplaced unit normals by amplitude times sampled
  height minus midpoint (subtract midpoint before multiplication). Rebuild
  smooth normals and measure actual bounds. Reject invalid settings, collapsed
  triangles and nonfinite coordinates. Preserve per-corner UV seams, weld
  known sweep boundaries and use one displacement per pole. Check constant
  offsets, duplicate positions, watertight sphere edges, deterministic output
  and the absence of stale analytic spheres.
- DSP-S004. Exercise an island, a cratered BALL, a LINETO tube and an engraved
  LINETO lathe. Render displaced geometry via the engine and verify static
  GLB and STL counts. Check that camera seeks do not rebuild geometry. Check
  geometry reuse across appearance variants and invalidation on changed inputs.
- DSP-S005. Record CPU stage timings, triangle counts, expanded mesh bytes and
  process peak memory for representative cases. No timing thresholds. Provide
  a reproducible interactive comparison with subdivision, filter, reconstruction
  and relief controls. Verify with a real browser and inspect captures.

Use tagged Node checks for DSP-S001–004, a separate browser check for DSP-S004–005
and a benchmark for DSP-S005. These are local experimental IDs only. Report
limitations in README.md before proposing any production spec.

Approved after independent and self-review on 2026-12-30. The indexed
experiment can run entirely through the existing headless and MESH APIs.
Document the periodic chart, pole rule and cache key with the findings.

Verified on 2026-12-30 after independent conformance review and a fix for
invalid settings reusing a cached mesh. All eight CPU checks and the offline
Chromium 148 WebGL2 checks passed. The library check passed with 1,477 tests
passed and 21 skipped. See README.md for measurements and limitations.

## Second experiment · Verified · 2026-12-30

Investigate boundaries separately from the verified single-chart cases. Stay
within the spike. Use trusted, consistently wound planar triangle charts with
unit face normals, per-chart UVs, an integer smoothing group, one height map
and material settings each. Each chart has distinct local vertices with
explicit nonnegative integer source IDs, shared only across intended joins.
Use uniform linear subdivision with the same level on every chart. No inference
of adjacency from exported coordinates, curved patch joins, T-junction repair,
general intersection checks or production changes.

- DSP-S006. Subdivision MUST carry source corner IDs and undirected source edge
  IDs plus orientation-independent lattice offsets across charts. Never join
  coincident independent IDs. Reject conflicting base positions at a join and
  budgets over 100,000 triangles in aggregate before subdivision.
- DSP-S007. Compare independent offsets, pinning joined points, arithmetic mean
  of incident chart offset vectors, and intersecting offset planes. Each joined
  policy MUST emit the same Float32 position for every use of a shared point.
  The plane solver MUST average requested signed heights for identical normals
  (one vote per incident chart), then find the shortest offset satisfying up to
  three independent constraints n·offset = height. Fall back to the vector mean
  and count it if dependent, more than three unique normals, a Gram-Schmidt
  residual length below 1e-6 or offset length over four times the largest
  absolute requested height. Keep independent displacement for unshared points.
- DSP-S008. Joined policies MUST rebuild area-weighted normals per source point
  and smoothing group, retain independent UVs and hard shading splits, and
  reject nonfinite output, collapsed or reversed triangles (nonpositive dot
  with original face normal). The split control keeps chart-local shading.
- DSP-S009. Demonstrate all four policies on a closed box with sharp corners,
  a smooth material transition with conflicting heights and a continuous
  UV-only split. Report maximum position gap and normal offset error at joins,
  fallbacks, and unmatched edges. Verify opposite edge pairing on the actual
  Float32 positions of joined GLB and STL exports. Include a browser comparison
  and document the failure cases and trade-offs.

### Test plan and acceptance

Local tagged Node tests in joins.test.mjs cover DSP-S006–009. Exercise reversed
edges, unrelated coincident charts, budget and invalid joins, a nonorthogonal
crease, three planes, conflicting heights, near-opposed normals, discontinuous
UVs and shading, foldover rejection and exported topology. Given positive relief
the split box must have gaps. Joined variants must have none. For the box the
plane solution must retain requested offsets on compatible sides within 1e-6.
Extend browser.mjs for DSP-S009 to compare the offline WebGL previews and
controls. Record findings in README.md. Experimental IDs only.

Measure gap as maximum pairwise distance between emitted positions sharing a
source key. Measure offset error as the maximum absolute difference between
the emitted displacement projected onto each incident unit normal and that
chart's requested height. Check all fallback branches separately.

Approved on 2026-12-30 after independent and self-review. The comparison can
isolate connectivity, UV and shading with no changes to engine semantics.

### Inward relief follow-up · Verified · 2026-12-30

- DSP-S010. The Edges demo MUST allow signed amplitudes from −0.24 to +0.24.
  When a fold is detected it MUST hide the previous mesh, explain the failure,
  disable exporting and allow recovery on a valid setting. No automatic repair.

Test plan. For the box at −0.04, spline sampling and intersected planes,
joins.test.mjs MUST verify paired edges at level 4 and rejection of a folded
or collapsed triangle at 5. In browser.mjs exercise rejection, export blocking
and recovery at those settings. Record the observed limits across amplitudes.

Approved after independent and self-review on 2026-12-30. This makes the
measured fold limit reproducible without changing any input geometry or
silently reducing the requested relief.

Verified DSP-S006–010 on 2026-12-30 after independent conformance review.
Seven boundary tests passed, including Float32 UV overflow, orientation
checks, and GLB and STL position readback. The eight smooth-surface checks
passed. Offline Chromium 148 with SwiftShader exercised every policy, signed
relief, fold rejection, download blocking and recovery. The full library
check passed. See README.md for the measurements and remaining limitations.
