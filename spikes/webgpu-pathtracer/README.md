# Diffuse WebGPU tracing experiment

Current automation default (SPEC0270, 2026-11-29): shared browser checks now use
isolated Windows Chrome with a verified NVIDIA adapter. Set
`MODELER_BROWSER=swiftshader` explicitly for software runs. Historical results
below retain their original browser descriptions; see Automated browser rendering
at the end for current configuration.

Throwaway proof of concept related to Draft SPEC-0190 and SPEC-0200. It is not
an approved/production backend or evidence of full specification conformance.
All experimental code stays here; the library and webapp do not import it.

Design notes: [BVH normal-distribution maps for indirect diffuse light](docs/bvh-normal-distribution-diffuse.md)
records the owner-approved design and initial isolated implementation. The
[proposed mirror extension](docs/bvh-normal-distribution-diffuse.md#proposed-mirror-extension-with-reflectivity-weighted-normal-bins)
describes reflectivity-weighted normal bins and fractional reflected-light coverage;
it is documentation only.
The separate [normal-guided specular proposal](docs/bvh-normal-guided-specular-proposals.md)
uses hit-centred planes and bin area to target promising reflected-light paths,
then validates them against actual geometry. The isolated implementation accepts
bias, uses existing bin normals and defers curved-surface refinements.

From `modeler-v2/`, run:

```sh
npm run dev -- --host 127.0.0.1 --port 5175 --strictPort
```

Open `http://127.0.0.1:5175/spikes/webgpu-pathtracer/` in a
WebGPU-capable browser. Drag/scroll uses the existing quaternion camera controls.
Use the controls to compare one surface interaction (direct lighting) with
three (diffuse indirect light), toggle shadows and restart sampling. Light radius
defaults to 0.5 world units; zero gives the original point light, while larger
values (up to 1) produce a broader penumbra. Sample budgets are 8, 32, 128, 256, 512
and 1024; higher counts produce cleaner soft edges.

On desktop the controls occupy a left sidebar beside the scene; scene information
and final measurements stay in the scene column. Tablet/mobile layouts stack the
controls above the canvas without horizontal overflow. CSS layout does not alter
the selected rendering resolution or camera interaction.

The scene is compiled by the existing modeler through an injected experimental
adapter. The box fixture emits 28 static triangles; the presets below add denser
meshes. Each compute invocation traces a pixel sample using the chosen traversal.
Samples accumulate in linear RGB; exponential
exposure and the piecewise sRGB transfer are applied only for display. A seeded
integer sampler depends on pixel/sample/bounce/dimension, not callback timing.
Only one bounded work batch is in flight; changing the view/settings restarts accumulation.
Camera movement retains the triangle buffer.

## Native BALL reference

`BALL { x 1 y 0.85 s 0.85 }` creates a sphere of radius 0.85. The approved
[SPEC-0210](../../spec/0210-analytic-ball.md) retains its identity through the
library, alongside a deterministic 960-triangle mesh for raster renderers/STL.
An explicitly declared isosurface BALL retains its prior meaning; SPHERE remains
available for user definitions.

Select **BALL · analytic mirror sphere** or **BALL · diffuse sphere**. The fixture
places a sphere beside a red box on the floor. Mirror assignment is private to
the scene preset; no new material syntax is introduced. The spike replaces the
fallback interval with one analytic BVH entry (sphere bounds, quadratic roots and
smooth radial reflection normals), so the mesh is never intersected a second time.
Its private triangle-slot tag reuses the existing storage ABI.

These scenes support **Shadow rays**, **Paths/One-bounce rays** and denoising.
They also support **BVH normal-guided mirrors · biased** with **Additive** strategy.
Each mirror BALL gets an analytic area/normal histogram (4096 deterministic
outward surface directions, total area4*pi*r²), while intersection and reflection
remain exact. No fallback mesh is traced. Diffuse BALLs remain ordinary sources.
Planar Replacement is disabled on native BALL scenes; it does not solve curved
mirror connections. The additive guide retains its known weighting bias and
ordinary fireflies can remain. [Design and limitations](docs/analytic-ball-normal-guides.md).
The angular/circular/atlas map and BVH-proxy/surface-probe experiments are disabled
and explicitly reject native-ball input until their geometry treatment supports
spheres. In particular, the existing planar virtual-light cache cannot represent
a curved mirror. The spike remains static/bone-zero; library BALL animation uses
the existing retained bones with raster fallback.

Run `node spikes/webgpu-pathtracer/ball-check.mjs` for focused actual-WGSL probes,
BVH/brute equivalence, mirror/diffuse scene/mode/resize checks and original
triangle-only ray/circular fingerprints. Both original and bounded loops are
covered. This uses the shared native NVIDIA harness by default; select
`MODELER_BROWSER=swiftshader` explicitly for software coverage.

## BVH normal-guided mirror candidates

Select **Indirect lighting → BVH normal-guided mirrors · biased**, then use
**Extra mirror candidates → 0 / 1 / 2 / 4 / 8** (default **1**). Start with **Mirrors ·
colored boxes** or **Tendrils · preview + mirrors**. Ordinary path tracing remains
the application default. Budget 0 matches the existing one-bounce reference.

Each stochastic diffuse ray that hits an eligible mirror discovers its BVH
cluster. Mirror-only area summaries use the existing two opposite pyramid normal
maps and compact storage. Existing bin normals define planes through that exact
hit. The guide now uses the **area-weighted geometric normal within each bin**,
rather than its pyramid-cell centre. This preserves axis-aligned mirror planes
and avoids the previously measured 8.13° mismatch at 8×8. For each bin, sample the virtual spherical emitter and reject candidates
whose predicted mirror point lies farther than sqrt(binArea/pi) from the hit.
Only receiver-facing bins are considered. **Mirror area–proximity balance** ranks
eligible candidates: **0** favours the nearest predicted point, **1** favours the
largest bin area, and **0.5** (default) combines both. A streaming best-eight
selection avoids sorting and keeps the same extra-ray cap. Ties retain bin order.
The existing area-based distance cutoff applies at every balance setting.
Budgets 4 and 8 allow at most 8 and 16 extra traversals respectively. These are
caps, not guaranteed ray counts: each eligible bin still offers one candidate,
so increasing the budget may have no effect on a single-plane cluster.
Balance edits update a uniform and reuse both summaries and compiled pipelines.

At most the selected number of candidates receive validation rays per seed,
including failures. Each costs at most two extra full-scene traversals: first to
the actual surface, then toward the emitter along its actual reflected direction.
The planes never replace geometry. Large mirror panels use BVH-leaf summaries
when their extent exceeds the cluster setting; diffuse triangles in those leaves
are excluded. Size and extent still control the normal summaries, while the
diffuse-map lighting, angular-limit and baked-sample controls are disabled here.

This experiment adds an **explicitly biased** estimate to ordinary transport.
It averages attempted candidates, including failures; unused budget slots do not
dim the result. It omits cluster/bin-selection probability corrections and can
overestimate energy. Original stochastic mirror fireflies can remain; a brighter
or smoother image alone is not evidence of more accurate transport. Averaged
normals can still miss small lights on varied geometry, and area alone does not
describe spatial coverage.
Curved-surface connection refinement remains deferred; native BALL additive
guides now use analytic sphere area/normal summaries as described above.

For this guide only, the unused colour-area payload holds the oriented normal
moment. Dense/sparse-float forms retain it directly; the compact (`rgb8`) storage
choice uses signed octahedral 12+12-bit directions instead of colour. The occupied
record remains eight bytes. Coordinate axes are exact; a 1,000-direction CPU sweep
measured worst angular error 0.055°. Mirror tint comes from actual hit geometry.
Diffuse normal-map colour/radiance packing remains unchanged.

Preparation contains no GPU lighting bake. Light, seed, sample-count and budget
edits reuse the summaries; size, extent, geometry or summary-mode changes rebuild
them. Storage changes repack the same summaries. Requires BVH, shadow-ray mode
and reference path caustics/photon gathering. Existing denoising is supported;
cached shadows, planar-light and photon estimators are not combined with it.
Point lights and insufficient bounce budgets use ordinary transport only.

Focused checks (no full suite):

```sh
node --import tsx spikes/webgpu-pathtracer/normal-guided-data-check.ts
CHROME_PATH=/usr/bin/chromium-browser node spikes/webgpu-pathtracer/normal-guided-check.mjs
```

The browser checks cover both traversal-loop variants and all three storage forms,
failed-attempt limits, real geometry blockers, actual-normal mismatch, receiver
BSDF/light weighting, budget-zero equivalence, deterministic sampling, summary
reuse and UI/denoise integration. Software-GPU checks establish functionality;
they do not establish a native GPU speedup or firefly-reduction result.

### Planar replacement control

In the normal-guided mode select **Mirror lighting strategy → Replacement · planar
control**. Additive remains the default for comparison. Replacement samples a
supported planar group directly at each diffuse receiver, multiplying by the
inverse group-selection probability. It suppresses the matching ordinary
one-mirror-emitter term independently of candidate success. Other reflected paths
and unsupported mirrors retain ordinary sampling. Budget 0 restores ordinary
lighting. Unlike Additive, budgets 2/4/8 draw repeated light proposals even with
one planar group. Each proposal costs at most two visibility traversals.

This initial control handles up to8 coherent contiguous plane groups in scenes
with <=64 mirror triangles (grouping overflow falls back to ordinary). It reuses
the existing planar connection function and normal-map GPU ownership; no new
pixel buffer or light bake. Balance/bin controls are not used. In diagnostics,
Ordinary means the retained ordinary one-mirror term; covered suppressed terms
therefore disappear from that view. Camera-visible light reflections and longer
post-diffuse mirror chains stay outside the one-mirror diagnostic scope.

Focused 64×48/128-sample colored-boxes comparison at radius0.5: replacement budget4
summed RGB energy56.627 versus existing planar reference56.138 (ratio1.0087).
Budget1 gives56.410. These are finite-sample agreement checks, not native timing
or a general curved-surface solution.

[Matched before/after rendering](docs/analysis/mirror-replacement-2026-11-28.png)
shows the ordinary speckles removed at the same exposure. Camera-only light
reflections remain. Controlled GPU fixtures verify failure-independent suppression,
unsupported fallback and retained longer chains. Run the focused check with:

```sh
node --import tsx spikes/webgpu-pathtracer/mirror-replacement-data-check.ts
CHROME_PATH=/usr/bin/chromium-browser node spikes/webgpu-pathtracer/mirror-replacement-check.mjs
```

### Temporary chained-light suppression

In **Replacement · planar control**, enable **Suppress chained mirror light · loses
energy** to discard ordinary emitter hits after two or more mirrors following the
diffuse hit. Default is off. This is independent of candidate budget and can remove
remaining rare bright contributions at Longer paths. It deliberately removes
illumination; no chained-light replacement is computed yet. Camera-only light
reflections and other reflected geometry/environment are retained.

[Suppression scope and future chained-mirror design](docs/chained-mirror-light.md)
describes known-probability sequence sampling, virtual-light construction,
validation of every segment and the eventual path-family replacement.

## Reflected-light pixel diagnostics

In **BVH normal-guided mirrors · biased**, choose **Mirror diagnostic view**:

- **Hit frequency**: red marks ordinary reflected-light samples, green targeted
  candidates, yellow pixels sampled by both methods. Black means neither found
  a qualifying path. Channels measure the fraction of image samples with at least
  one hit, not the number of candidate rays. Several successes in one sample still
  count once. Yellow can combine events from different samples.
- **Hit overlay · dimmed scene**: adds the same colour coding over a dimmed render
  (0.25 × scene + 0.75 × frequency colour).
- **Isolated reflected light**: shows only RGB energy from the chosen source.
- **Render**: normal rendering, the default.

**Mirror diagnostic source** selects Both, Ordinary rays or Targeted candidates.
The scope is diffuse → one mirror → visible emitter; camera-visible mirror/light
paths without a diffuse scatter and longer mirror chains after the diffuse hit
are excluded. Targeted energy retains its existing attempted-candidate average
and additive bias. Isolation is an accounting view, not an unbiased reference.
Use budget 0 to examine ordinary rays alone while retaining this view selector.

View/source changes restart deterministic sampling and reuse geometry summaries.
No new rays, accumulation buffers, atomics, profiling readbacks or per-sample DOM
updates are added. Denoising is automatically disabled when choosing a diagnostic
view and remains unavailable until returning to Render. Diagnostic settings are
retained but ignored in other indirect modes. Frequency display bypasses radiance
exposure mapping; raw `readRadiance()` RGB channels in that view are fractions in
[0,1]. Isolated/overlay views retain normal radiance display conversion. Compiler
optimizations may omit unused source work; do not compare diagnostic render times
as if they were beauty-render benchmarks.

Focused verification:

```sh
node --import tsx spikes/webgpu-pathtracer/mirror-diagnostic-check.ts
CHROME_PATH=/usr/bin/chromium-browser node spikes/webgpu-pathtracer/mirror-diagnostic-check.mjs
```

### Colored-boxes diagnostic findings (2026-11-28)

[Comparison image](docs/analysis/mirrors-diagnostics-2026-11-28.png) ·
[Numerical results](docs/analysis/mirrors-diagnostics-2026-11-28.json).
Matched 128×96, 128 samples, 3 interactions, radius 0.5, balance 0.5, seeds17/18,
shadow rays, denoise off. Software GPU; no timing conclusions.

At seed17 the ordinary sampler finds 572 reflected-light samples in 507 pixels;
the targeted sampler finds 52,229 in 2,668 pixels, including506/507 ordinary-hit
pixels. Targeting is finding useful directions and produces a much smoother
isolated contribution. It supplies only18.1% of the ordinary estimator's summed
linear reflected-light luminance (17.5% over the two seeds). Its addition changes
full-image luminance by0.58%, or2.60% within the pixels with detected reflected
light. Original ordinary bright specks remain: the targeted term is added rather
than replacing them. The isolated target agrees with budget1 minus budget0 to
3.13e-7 per channel. Budget8 is bit-identical to budget1 in this planar scene.

The next issue is estimator weighting/overlap, rather than more candidate slots.
Removing the ordinary term immediately would discard most of its estimated
reflected energy. Compare against the existing planar virtual-light estimator
before selecting a replacement or correction. Pixel coverage alone does not prove
all paths are covered; these two low-resolution seeds are not ground truth.

## BVH normal-distribution diffuse cache

### Runtime-lit material summaries — current default

Choose **Indirect lighting → BVH normal maps · averaged diffuse**, then **Normal
map lighting → Material summary · runtime lighting** (the default for this opt-in
mode). Preparation stores only geometry-derived normal-bin area and area-weighted
linear material colour. It evaluates no illumination, launches no source-lighting
GPU dispatches and performs no GPU cache-data readback.

Each stochastic diffuse continuation still traces an exact nearest hit. At an
eligible diffuse hit, the shader samples the spherical light **at that hit**, sums
the cached colours weighted by receiver-facing projected area and each bin normal's
light cosine, and performs one full-scene shadow test when needed. It applies the
light sample's RGB/PDF factor and Lambertian 1/pi once. The source material is
already in the summary, so it is not multiplied again at the hit.

**The existing render-time diffuse sample selector remains effective.** Each path
gets its own sampled light direction and visibility, driven by pixel, image sample
and bounce. Increasing samples reduces stochastic diffuse/soft-shadow noise around
this approximate material model. No per-hit radiance, light direction or secondary
shadow result is cached in material mode. Primary cached-shadow modes remain
separate and compatible. Denoising is optional; raw output remains available.

Changing the light, radius, shadows, seed, render sample count, camera, query angle
or the historical baked-light budget reuses the material summary. Geometry/material,
map resolution, cluster extent or lighting-mode changes rebuild it. Storage changes
repack the same data. The CPU colour value is the mean of four fixed clamped
barycentric material samples per triangle, weighted by its area, on both sides.
Only persistent bounds/lookup/colour-area data are constructed; the baked mode's
per-side records, bin ranges and lighting buffers are omitted. Canonical float
material data share the CPU histogram allocation; `canonicalExtraCpuBytes` is zero.

The **Baked radiance · comparison** option retains the earlier implementation and
its source-light budget. **Baked-mode light samples** is disabled for material mode;
it does not control runtime stochastic sampling. Isolated lookup profiling still
measures summary access only, and excludes material mode's runtime light/shadow work.

Material mode deliberately shares the actual hit's light position and visibility
across all normals in its cluster. Different surfaces within that volume can have
different shadows, so this can soften, darken or leak illumination. More render
samples do not remove this spatial/angular bias. Existing nearby/mixed/unmapped and
mirror/delta-event fallbacks remain. The estimator still approximates one diffuse
interreflection and does not average mirror-mediated caustic paths.


Select **Indirect lighting → BVH normal maps · averaged diffuse**. This optional
mode keeps exact ray intersections and cosine-weighted diffuse sampling, but
substitutes spatially averaged source lighting at eligible terminal diffuse hits.
The default path tracer and one-bounce reference remain available. This is biased
averaging; additional image samples do not remove its clustering/angular error.

Both modes use **two opposite normal-space pyramid maps** per selected diffuse
BVH subtree. Every bin stores integrated side area and an RGB area-weighted sum:
material colour in material mode, outgoing direct radiance in baked mode. The
current compact RGB8 format stores the corresponding mean colour or radiance,
f32 area and a per-cluster scale. Dense f32 and sparse-float references remain.
The choices are 4×4 (32 total normal bins) and 8×8 (128 bins, default).

In baked mode, four fixed source positions per triangle side evaluate original
interpolated source normals, albedo, spherical emitter and full-scene shadows.
**Baked-mode light samples** selects 1/4/16 samples per source position (default 4).
Baked indexing depends on seed/primitive/side/position, with image and camera bits
removed; light/seed/shadow/budget changes invalidate that radiance cache. These
bake rules do not apply to runtime-lit material summaries.

**Normal cluster extent** limits the longest source AABB edge: 0.2/0.4/0.8/1.6
world units, default 0.4. A deterministic top-down frontier chooses the highest
eligible diffuse-only nodes with 2–64 triangles. **Normal cluster angular limit**
(0.2/0.4/0.8, default 0.8) rejects large nearby clusters; queries inside the source
bounds also fall back. Bigger extents increase averaging and spatial bias. The
sparse Boxes mesh has unsplit 0.9–1.4-unit box faces and requires extent **1.6** to
map them; the default produces zero clusters and exact one-bounce fallback there.

Mirror intersections and delta-event chains retain exact one-bounce transport;
this mode does not cache mirror-reflected emitters or caustics. It can change
indirect diffuse illumination seen through camera-side mirrors. Native BALL and
combined photon/planar estimators are rejected in this first experiment. Selecting
this mode in the UI restores path caustics and reference photon gathering.
Denoising and cached primary shadows are supported. Source normal-space maps do
not encode spatial visibility, and can soften detail, darken or leak illumination.
In particular, mirror-path fireflies can remain even if diffuse-source noise falls.

Dense area + RGB bins cost **512 B / 2 KiB per cluster** at 4×4 / 8×8;
compact storage depends on occupied-bin count (see below). Additional retained
GPU data is 32 B bounds per cluster, a 4 B lookup per source primitive (vec4 padded),
and a shared 2,096 B direction/configuration table. Source records, per-side RGB,
bin ranges and dispatch parameters are temporary. Packed peak memory includes
old committed + new full + new compact buffers and is capped at 256 MiB, with
individual device limits checked; uniforms are reported separately. This budget
excludes existing tracing/denoise/shadow caches and driver allocations.

`spike.stats().normalMaps` reports mapped clusters/triangles, cache/peak scratch/
packed peak bytes, CPU build, bake wall/GPU, compile time, source/reduce dispatches,
submissions (including compact-copy commit), timing readbacks and reuse. Times in
the retained bake record describe its last construction. The final render report
is updated at completion, without per-sample measurement DOM writes. Only complete
caches commit; cancellation/allocation failure releases staged buffers and leaves
a previously committed cache intact.

Focused checks and the manual native benchmark helper:

```sh
node --import tsx spikes/webgpu-pathtracer/normal-map-data-check.ts
CHROME_PATH=/usr/bin/chromium-browser node spikes/webgpu-pathtracer/normal-map-check.mjs
```

`normal-map-fixtures.ts` exercises actual WGSL in both traversal-loop variants:
constant/weighted RGB, antipodal side selection, near/inside/unmapped/zero-area
fallbacks, analytic point-light baking, terminal throughput, nearer geometry and
indirect delta-event fallback. Host fixtures inject allocation failure and verify
that the previous complete cache survives. Browser checks retain the original
baseline fingerprint, demonstrate actual mapped-light use, and cover controls,
validation, cache reuse/invalidation, active denoising, cached shadows, native BALL
rejection and deterministic in-flight disposal. Production specs remain Draft;
no engine/DSL/API changes and no full library suite.

For native evaluation import `benchmarkNormalMaps()` from
`normal-map-benchmark.mjs` with other GPU verification finished. It compares 64
samples against a noisy 1,024-sample one-bounce reference at 128×96, using raw
indirect records on stable primary diffuse pixels. Denoising is enabled solely to
record those values; filtered output is not used. Bake/transport/filter timings
are separate. Two seeds include both sampling and bake variation, not a robust
variance estimate or independent verification of unbiasedness. Saved indirect
PNGs use exposure 4, and total images use exposure 1.

### Runtime material evaluation (2026-11-26)

Native NVIDIA Pascal, full tendrils with planar mirrors, 256×192, RGB8, extent0.4,
angle0.8, eight surface interactions and shadow rays. Two image seeds, raw indirect
records on stable diffuse primary pixels; spatial filter output is not used.
A separate 1,024-sample one-bounce image is a noisy reference, not ground truth.

Material geometry construction plus packing/upload took approximately **0.34–0.76 s**,
with no lighting dispatch or GPU data readback. First trace-pipeline compilation
added about1.03s in the first material run. The corresponding initial baked8
comparison took34.19s end-to-end (including CPU construction/first compilation);
its source preparation was32.85s. The same-grid seed-only baked rebake later took
30.24s end-to-end, with30.22s source preparation; its retained buildMs is historical,
so that CPU time must not be added again.

Mean source-warm GPU transport times across the two seeds:

| Render samples | One-bounce rays | Material4×4 | Material8×8 | Baked8×8 |
| --- | ---: | ---: | ---: | ---: |
| 64 | 0.313 s | 0.439 s | 0.451 s | 0.349 s |
| 256 | 1.446 s | 2.069 s | 1.998 s | 1.570 s |
| 1,024 | 6.311 s | 7.922 s | 8.290 s | 7.145 s |

Material mode trades preparation cost for repeated lighting/shadow work. In this
run it was about31–44% slower than ordinary one-bounce transport at matching
budgets, while eliminating the long source-light bake. These are limited two-seed
measurements on one adapter, not general throughput guarantees. Light/camera/seed
edits in material mode reused the summary; changing the render budget did too.

The 8×8 material indirect relative RMSE against the noisy reference decreased
**1.9505 → 1.0528 → 0.6624** as samples rose64 →256 →1,024. The two seeds' bright-tail
counts were239/211, then3/2, then0/0, using a fixed threshold of four times the
reference99th-percentile luminance. Mean image maxima fell1.30 →0.46 →0.26.
Controls showed essentially the same outlier counts: this demonstrates effective
stochastic convergence, not a separate mirror-firefly fix. Zero pixels above that
threshold does not mean all visible noise or glints disappeared. Saved images show
reduced grain at1,024samples with residual mirror-related structure.

At matching budgets, material8×8 mean indirect brightness was approximately
**0.53 percentage points lower** than one-bounce. The small systematic difference
is consistent with normal-bin/material averaging; more samples cannot remove that
bias. Four/eight grids had very similar error here. The material GPU caches remain
about3.03/3.32MiB, with only7.22/22.69MiB canonical CPU histogram backing, shared
rather than duplicated. Peak new GPU preparation scratch was the selected cache
and configuration only, about3.03/3.32MiB. Source bake buffers are absent.

Use `benchmarkMaterialNormals()` from `normal-material-benchmark.mjs` on an idle
native timestamp-capable GPU. Artifacts: `/tmp/normal-material-benchmark.json` and
its raw indirect PNGs (exposure4); `/tmp/normal-material-native.json` and
`/tmp/normal-material-final-check.log` record focused actual-WGSL/lifecycle checks.
The CPU summary check is `node --import tsx spikes/webgpu-pathtracer/normal-material-check.ts`.
Earlier benchmark helpers explicitly select baked mode to preserve their meaning.

### Compact occupied-bin storage (2026-11-26)

**Normal map storage** compares three formats from the same lighting:

| Selection | Per occupied-bin payload | Meaning |
| --- | ---: | --- |
| Dense float · reference | 16 B per bin, including empty bins | Original RGB area-weighted sum and area |
| Occupied bins · float RGB | 20 B | Exact float RGB sum, area and normal-bin ID |
| Occupied bins · packed RGB8 | 8 B | Three colour bytes plus bin-ID byte, and exact f32 area |

Packed RGB8 is now the default **within the opt-in normal-map mode**. The default
path tracer remains unchanged. Sparse lists retain every positive-area bin,
including black bins, in ascending direction order. A 16 B cluster descriptor
stores entry offset/count, total side area and a brightness scale. Float records
use tightly packed u32 words rather than a padded vec4-containing structure.

Packing converts each bin's RGB sum F to mean radiance L = F/A. A shared cluster
scale S covers the largest mean channel. Colour bytes encode
`round(255 * sqrt(clamp(L/S, 0, 1)))`; lookup decodes `S * (byte/255)^2`, multiplies
by area, then applies the original directional weighted mean. All-black clusters
have zero scale and colour bytes while retaining their areas. Nonfinite or invalid
negative occupied radiance/area rejects conversion and preserves the old cache.
This preserves HDR range approximately, with measurable quantization error rather
than clamping high light values to ordinary RGB8. Sparse float retains source data;
GPU rounding can still depend on the shader's arithmetic form.

In baked mode the source bake and reduction remain f32. The completed dense prefix is read back
**once per source bake** into a CPU canonical snapshot. A storage-only change
re-encodes that snapshot and uploads one replacement GPU representation, without
rebaking or another data readback. Only one normal-map representation is retained
on the GPU. Material mode instead directly retains its CPU histogram as canonical data,
with no GPU readback. Baked mode trades extra host RAM and a one-time readback for fast comparisons;
it is not a reduction in all CPU memory. Data readback also happens with GPU
profiling disabled, independently of optional timestamp readbacks.

Stats additionally expose `storage`, `storageReused`, occupied/total/max bins,
`denseBytes`, `canonicalCpuBytes`, cumulative `dataReadbacks`, and
`representationCpuMs`/`representationWallMs`. Lighting reuse and format reuse are
separate. Transient conversion buffers and old/new overlap obey existing limits;
failed/cancelled warm conversions restore the ready/idle state and preserve the
last complete CPU/GPU cache. Peak checks use a conservative pre-bake bound and
check actual encoded-buffer sizes again before upload.

Native NVIDIA Pascal, full tendrils + planar mirrors, 256×192, 256 samples,
4 source-light samples, extent 0.4, angle 0.8. Each grid was baked once and all
formats used identical lighting, seed and camera samples. Results are medians of
six measured rounds with rotating format order. Raw RGB comparisons exclude the
spatial filter's output; denoising is enabled only to record indirect-light guides.

| Grid / storage | GPU cache | Transport GPU | Scattered lookups GPU | Coherent lookups GPU |
| --- | ---: | ---: | ---: | ---: |
| 4×4 dense | 7.22 MiB | 1,203 ms | 13.57 ms | 0.72 ms |
| 4×4 sparse float | 4.25 MiB | 1,206 ms | 6.52 ms | 0.59 ms |
| 4×4 packed RGB8 | 3.03 MiB | 1,202 ms | 2.88 ms | 0.59 ms |
| 8×8 dense | 22.70 MiB | 1,292 ms | 59.34 ms | 2.69 ms |
| 8×8 sparse float | 4.96 MiB | 1,271 ms | 8.82 ms | 0.79 ms |
| 8×8 packed RGB8 | 3.32 MiB | 1,274 ms | 3.77 ms | 0.72 ms |

Each isolated pass performs **524,288 varied accepted lookups**, with no ray/BVH
traversal. Coherent queries share a cluster/direction among groups of 32 neighboring
invocations; scattered queries use independent hashed clusters/directions. Output
is written and a checksum read back. These synthetic access patterns bracket
reuse behavior; their speedups are not whole-render speedups or measurements of
physical DRAM bandwidth. Profiling buffers/timestamps and compilation are outside
reported lookup intervals and normal-cache byte counts.

Average occupancy was **10.07/32 bins (31.5%)** at 4×4 and **13.59/128 (10.6%)** at
8×8. Packed 8×8 reduced total cache storage by about **85%**, and scattered isolated
lookup time by **15.7×**. Full transport improved only about **1.4%** at 8×8; 4×4
showed essentially no change. Traversal, unsupported hits and other transport
remain, so these results support compact storage primarily as a memory/lookup
improvement, not a broad renderer speedup.

Sparse-float images matched dense exactly on this adapter. Packed RGB8 raw indirect
relative RMSE was **9.74e-6 / 9.54e-6** for 4×4 / 8×8 (about **0.001%**), with mean
bias below **0.00004%** and maximum indirect RGB differences below **4.9e-6** on
stable diffuse pixels. This is compression error versus identical dense lighting,
not error against physical ground truth. It does not resolve the mirror-firefly
limitation documented below.

Dense source bakes still took **29–30 seconds**, with about 24 seconds GPU work.
Canonical host snapshots require an additional **7.22 / 22.69 MiB** at 4×4 / 8×8.
RGB8 repacking took roughly **20 / 42 ms CPU** in these runs, outside source-warm
transport timing. Source reconstruction remains the dominant preparation cost.

Reproduce on an otherwise idle native GPU with `benchmarkNormalStorage()` from
`normal-storage-benchmark.mjs`. `spike.profileNormalMaps('random' | 'coherent')`
provides the isolated diagnostic after preparing a nonempty cache, and requires
a timestamp-enabled device. Artifacts: `/tmp/normal-storage-benchmark.json`,
`/tmp/normal-storage-native.json` and `/tmp/normal-storage-final-check.log`.
The focused packing test is `node --import tsx spikes/webgpu-pathtracer/normal-storage-check.ts`.

### Initial native result (2026-11-26)

This first implementation **does not meaningfully reduce the planar-mirror
fireflies** in the tested scene. It slightly reduces diffuse-only error and shifts
mean brightness. The dense source bake is expensive, so this remains an optional
research mode rather than a recommended rendering setting.

NVIDIA Pascal, 128×96, eight surface interactions, exact shadow rays, default
0.4 cluster extent / 0.8 angle / four source-light samples. Values below average
two 64-sample realizations; error uses raw indirect RGB on stable primary diffuse
pixels against a noisy 1,024-sample one-bounce reference. Bright-tail counts mean
luminance above four times that scene reference's 99th percentile, not a universal
firefly detector. Readbacks, metrics and image generation are outside timed renders.

| Scene | One-bounce relative RMSE | 4×4 / 8×8 relative RMSE | 4×4 / 8×8 mean bias versus reference |
| --- | ---: | ---: | ---: |
| Diffuse tendrils | 0.1144 | 0.1122 / 0.1122 | −0.83% / −0.87% |
| Diffuse tendrils + planar mirrors | 2.0385 | 2.0383 / 2.0383 | +2.33% / +2.33% |
| Reflective tendrils + planar mirrors | 1.7059 | 1.7059 / 1.7059 | +1.00% / +1.00% |

For diffuse tendrils the error reduction is about 2%; the reference's residual
noise limits this comparison. With planar mirrors the two baseline bright-tail
counts were **50 and 58**, unchanged for both grids; mean image maxima barely
changed (1.1936 → 1.1921 at 8×8). More than 2,100 stable diffuse pixels per image
changed by the diagnostic threshold, so this was not an unused cache. Visual
inspection shows the same mirror-related bright specks. This is consistent with
the strongest outliers remaining on exact delta-event paths outside this cache's
scope; it is not a per-path attribution measurement.

In reflective tendrils all fine model triangles are mirrors and the large room
faces exceed this extent. There were **zero mapped clusters and zero changed
pixels** versus the matching one-bounce images. That case demonstrates exact
fallback, not successful averaging of curved mirrors.

The two diffuse-model scenes selected **10,565 clusters / 455,037 triangles**.
Each source bake took approximately **29–30 s wall / 24–25 s GPU**, plus roughly
0.5–1.8 s CPU construction and any first pipeline compilation. Persistent caches
were **7.22 MiB (4×4)** and **22.70 MiB (8×8)**; measured peak scratch was
47.37 / 93.80 MiB for new staged buffers, excluding the retained old cache and
existing tracing/denoise buffers. Packed old/new overlap peaked at 116.49 MiB
in the measured 8×8 rebake. Seeds and grid
changes rebake; camera/sample-count changes reuse these caches.

Source-warm 64-sample transport GPU times averaged about 102 / 192 / 105 ms for
one-bounce / 4×4 / 8×8 on diffuse tendrils, and 142 / 136 / 137 ms with planar
mirrors. Two runs show substantial timing variation and do not support a general
speedup claim. Bake cost dominates a single render and is not amortized by the
small measured transport differences. Finer normal maps also showed little
quality benefit at this cluster extent. Extent, angular limit and source-light
budget were not exhaustively tuned.

Artifacts: `/tmp/normal-benchmark.json` and its scene/grid `-total.png` and
`-indirect.png` files. `/tmp/normal-final.json` records native radiometry/lifecycle
checks; `/tmp/normal-map-final-check.log` records the final focused software-GPU
checks, including the original baseline hash. Current results suggest measuring
and treating the mirror-mediated contribution separately before spending more
work on normal-map resolution or a faster version of the same diffuse estimator.

## Per-hit hemisphere raster maps

**Batched hemisphere preparation (2026-11-25):** **Batch hemisphere
preparation** is enabled by default. It groups up to eight existing dispatches
in each submission, for both source lighting and receiver maps. Each phase starts
with one dispatch and adapts toward a 20 ms chunk using measured GPU time, or
elapsed wall time when profiling is off. Existing geometry/query budgets within
each dispatch are unchanged. This target cannot guarantee a deadline on every BVH.

Each dispatch has a separate aligned parameter slot. Projection/reduction pairs
reuse the atlas in order; ray mode still has no atlas. Only one chunk is in flight,
with cancellation and browser yields between chunks. Profiling resolves and reads
all individual intervals once per chunk; reported GPU time excludes gaps between
intervals. Profiling off performs no timing readbacks. The checkbox rebuilds the
view for A/B comparisons while retaining source lighting. Sample-count/isolate
changes still reuse the view. Stats distinguish logical dispatches (including
`completedBatches`) from queue `submissions` and timing `readbacks`, with separate
source counters. Final lighting and quadrature are unchanged.

Native checks compare all seven projection/size/visibility configurations with a
frozen pre-change renderer: cold-source radiance hashes match exactly. Paired
batched/unbatched checks cover profiling on/off, odd receiver dimensions, source
reuse, controls, cancellation and actual queue/readback counts. Both-loop raster
fixtures also cover cleanup when depth allocation fails after color allocation.
Helpers: `hemisphere-chunks-check.ts`, `hemisphere-chunks-client.mjs` and
`hemisphere-fixtures.ts`; artifacts `/tmp/chunks-{check,fixture,frozen,current,source}.json`.
Cold source profiling also confirms 25 logical dispatches use 25 → 9 submissions
and readbacks with identical pixels.

Native NVIDIA Pascal, full tendrils with planar mirrors, 256×192, pyramid,
original normals, coarse geometry, same 65,536-photon cache; three warm view rebakes
per case. Median view-preparation wall times exclude source, compilation and final rendering:

| Visibility / grid | Profiling off, single → grouped | Profiling on, single → grouped |
| --- | ---: | ---: |
| Raster 8×8 | 3.783 s → 2.746 s | 3.549 s → 2.435 s |
| Raster 16×16 | 4.925 s → 2.918 s | 3.722 s → 2.504 s |
| Rays 8×8 | 2.901 s → 0.592 s | 3.125 s → 0.691 s |
| Rays 16×16 | 2.997 s → 0.981 s | 3.788 s → 1.127 s |

Profiled ray work stayed approximately 0.314 → 0.312 s GPU at 8×8 and
0.781 → 0.776 s at 16×16; submissions/readbacks fell 768 → 97. Raster GPU time
increased about 18–19% in this run despite 31–33% lower wall time; grouping improves
host overhead without accelerating projection kernels. With profiling off,
Boxes source geometry (28 triangles) preparation fell roughly 2.6–2.7 s → 0.36–0.39 s.
Adapter, driver and host variance remain; these are preparation measurements on one GPU.
Artifacts: `/tmp/chunks-benchmark.json` (use `profile:false` rows only) and
`/tmp/chunks-benchmark-profile.json` (actual timestamp-enabled dense runs). The
initial session did not request timestamp support, so its `profile:true` rows are
discarded. The helper now rejects profiling cases without actual timing reads.
All paired radiance hashes match. No concurrent GPU verification ran.

**Ray-traced pyramid visibility (2026-11-25):** choose **Pyramid · weighted
hemisphere**, then **Pyramid visibility → Ray-traced samples · BVH**. Projected
triangles remains the default. Other projection choices restore raster visibility.
Ray mode uses the same8×8/16×16 directions/weights, selected geometry, cached source
lighting, original-normal sampling, photon budgets, isolate output and camera-prefix
sharing. It changes only visibility queries, without random diffuse continuation
or direct-emitter sampling. Analytic BALL remains tessellated in these visibility
queries, matching the selected hemisphere geometry rather than the camera backend.

Each cell performs a nearest-hit query against the existing patch BVH. Misses get
the same environment RGB; hits get the same cached side/material/photon-bank RGB.
One64lane workgroup handles each receiver with fixed parallel reduction. Optional
planar secondary uses the existing reflected-light policy, reusing the primary hit
when its origin agrees. Source lighting/BVH survives visibility switches; view
irradiance rebakes. Sample-count/isolate changes reuse the view. A4096B uniform
sample table is temporary; there is no color/depth atlas or stored RGB map. The
combined/map-only cache remains32B/pixel. Ray pipelines are lazy; old raster shader
strings remain unchanged. Ray mode works without clip-distances, and the UI selects
pyramid/rays automatically when hemisphere maps are enabled on such a device.

Ray queries use radial EPS near rejection and1e-6 barycentric tolerance. They avoid
pyramid clipping and raster seam expansion, while retaining finite-precision
ray/box/triangle limits, low angular resolution, per-triangle source-light values,
geometry approximation and shared-center-camera limitations. Tiny primitives may
still fall between the fixed directions. Source geometry can be expensive; rays
are not an automatic guarantee of faster total preparation.

The first4096query dispatch cap made16×16 use four times as many submissions and
excessive waits. Current caps are16384queries for<=20000patches,4096 for<=200000,
and512 above that, with<=64receivers per dispatch. Geometry above200000 is source
mode only. This limits interruption latency rather than proving a watchdog bound
for pathological BVHs. Ordinary8/16maps now use the same receiver batch size.


Native NVIDIA Pascal comparison,256×192/B8,16camera samples,isolate enabled,
original-surface lighting samples enabled,3source-warm rebakes/case. Boxes uses28
source triangles and path caustics; full tendrils+planar mirrors uses coarse patches
and the same65,536photon cache. No other verification ran concurrently.

| Scene / map | Projected GPU | Rays GPU | Projected wall | Rays wall |
| --- | ---: | ---: | ---: | ---: |
| Boxes8×8 | 0.222 s | 0.080 s | 3.024 s | 2.924 s |
| Boxes16×16 | 0.354 s | 0.214 s | 2.982 s | 2.846 s |
| Full tendrils8×8 | 2.263 s | 0.418 s | 4.160 s | 2.907 s |
| Full tendrils16×16 | 2.316 s | 0.965 s | 4.338 s | 3.188 s |

Times cover view-map preparation, not whole render/source preparation. GPU timings
include visibility and integration; wall also includes capture/allocation, waits and
profiling readbacks. Source/compile phases are recorded separately. Limited medians
on one adapter, not universal speedups. Default remains projected straight fisheye8.
Ray/projection isolated RGB relative differences were0.90%/0.28% on Boxes8/16 and
1.18%/0.60% on tendrils8/16, zero thresholded bright outliers. These compare the two
visibility algorithms, not accuracy against a path-traced reference. Inspection
shows very similar images with residual angular/contact/source-lighting artifacts.
Both use the same biased quadrature/coarse-light representation. The batching
change preserved all8captured PNGs byte-for-byte; the initial16×16 ray wall times
were11.56s Boxes/12.62s tendrils with3072submissions versus768now.
Evidence `/tmp/hemi-ray-benchmark.json` and matching `-<scene>-<visibility><size>.png`
files; initial baseline `/tmp/hemi-ray-benchmark-before-batching.json`.

Focused ray fixtures pass64cases in each shader loop mode on a device requested
without clip-distances: environment/miss,front/back,nearest depth,floor/near,sample-aligned shared edges/over-dispatch,
material/secondary,budget/photon/map-only and invalid receivers. Native lifecycle
checks cover source/view reuse,deterministic restoration,UI fallback/validation,
source28,no atlas or graphics compilation,8/16buffers and active cancellation.
Warm8×8 ray scratch is81920B lower than projection because the atlas is absent;
persistent32B/pixel output is unchanged. Ray/box/triangle precision is still finite.
Artifacts `/tmp/hemi-ray-{fixtures,lifecycle,noclip}.{json,log}`; GPU helpers are
`hemisphere-rays-fixtures.ts` and `hemisphere-rays-client.mjs`.

Final native closure `/tmp/hemi-ray-final.{json,log}` repeats both ray/raster loop
modes plus updated batching/cache/disposal checks. Existing raster tests retain
72radiometry/6raster/12conservative/14pyramid cases per loop, including documented
stress diagnostics. Actual cube/fisheye shader-module SHA-256 and pixel hashes
match the frozen pre-change renderer exactly; no new ray code compiles in raster
mode. Native legacy GPU medians varied in opposite directions (cube2.75→3.76s,
fisheye1.75→1.62s) despite module/pixel identity, so this is not a claim of identical
hardware timing or a causal speedup/regression. Artifacts
`/tmp/hemi-ray-legacy-{frozen,current}.{json,log}`; those passed in separate sequential
processes after a two-server navigation harness timed out. Focused typecheck/lint,
CPU grid/batching/source checks and spec lint pass; no full library suite.

**Source triangles geometry:** select under **Indirect geometry** to preserve source
triangle positions/winding/materials without clustering or subdivision. Cached
lighting still uses one value per triangle (or existing optional original-normal
samples), with averaged vertex colors. In Boxes this uses28triangles versus6784
Medium lighting triangles; source geometry can therefore have less spatial lighting
detail. The detail selector is disabled/ignored, and extent changes reuse the same
source/view caches. Projection choices and8/16map sizes remain independent.

Analytic BALL objects retain the existing224triangle fixed tessellation because
there is no source triangle mesh. Dense models can have far more geometry than
coarse proxies and render much slower. Source capacity follows device buffer limits
(240bytes/patch), rejects overflow without truncation, and caps receivers per draw
using a5millionvertex target (minimumone receiver). Other modes retain their cap,
batching, defaults and shaders. CPU preservation/color/normal/BALL/capacity/cancel
checks and native Boxes allfourprojections/cache/detail-control checks pass;
`/tmp/source-geometry.{json,log}`. Focused verification only.


**Pyramid · weighted hemisphere:** optional upper-octahedron projection. Four
hardware-clipped triangle sectors share one square8×8/16×16 map. Source triangles
use3vertices and4instances per receiver; hardware supplies coverage and reverse
depth. No conservative quad or per-cell triangle/scene intersection. A fixed22.5°
tangent rotation keeps common floor directions away from quadrature symmetry ties.
CPU-precomputed unit directions and cosine-solid-angle weights integrate all64/256
cells; weights sum toπ. The4096B uniform table is shared across receivers and
released after baking; the persistent pixel cache remains32B/pixel. Source lighting,
photons, isolate, optional planar secondary and four-camera sharing are retained.

New graphics/reduction modules compile lazily only for pyramid. Existing WGSL
module strings and pipelines are preserved; source lighting is reused on projection
changes. Straight fisheye8 remains default. Four sectors add vertex/clipping work,
so simpler projection does not guarantee a faster bake than straight fisheye.

Raster precision: sector planes overlap by0.001*w to cover hardware sample-center
seams. This is a small angular coverage approximation; native1e-4*w still left a
seam cell missing. z/near planes remain strict. Ordinary near/depth/two-color/floor
fixtures pass at8/16. Extreme raw planes remain inaccurate: extent1000 at floor
height.001 gives+4.9%/-12.6% floor-energy error at8/16; extent100 only1e-7 from the
receiver leaks some light through near clipping. These remain recorded diagnostics,
not passing visibility guarantees. Runtime diffuse proxies are subdivided, but this
experiment does not repair all float/raster precision, coarse geometry, source
lighting or camera-sharing errors. Weighting is midpoint quadrature, not an unbiased
estimator. CPU checks test analytic energy/moments; native tests retain old-mode
expectations and add pyramid radiometry, seams, depth, clipping and stress results.


Native NVIDIA Pascal,256×192/B8,16camera samples and1024sample finite path
reference, two source-warm rebakes per case, profiling enabled. Tendrils uses the
same65,536photon caustic cache in reference/maps; boxes uses path caustics.

| Scene | Projection | GPU map bake | Map wall | Relative RGB RMSE |
| --- | --- | ---: | ---: | ---: |
| Boxes | Straight fisheye8 | 0.847 s | 3.082 s | 4.894% |
| Boxes | Cube8 | 1.749 s | 3.792 s | 4.712% |
| Boxes | Conservative fisheye8 | 1.266 s | 3.230 s | 4.609% |
| Boxes | Pyramid8 | 1.295 s | 3.245 s | 4.706% |
| Boxes | Pyramid16 | 1.503 s | 3.444 s | 4.566% |
| Full tendrils + planar mirrors | Straight fisheye8 | 1.866 s | 4.288 s | 0.3874% |
| Full tendrils + planar mirrors | Cube8 | 3.192 s | 5.090 s | 0.3884% |
| Full tendrils + planar mirrors | Conservative fisheye8 | 3.174 s | 5.357 s | 0.3880% |
| Full tendrils + planar mirrors | Pyramid8 | 2.421 s | 5.068 s | 0.3873% |
| Full tendrils + planar mirrors | Pyramid16 | 2.339 s | 4.619 s | 0.3864% |

Pyramid8 costs more than straight fisheye8 on both scenes, while reducing the dense
scene's GPU cost versus cube/conservative coverage. Boxes pyramid8 is slightly
slower than conservative8. These are limited medians, not stable speedup guarantees;
GPU clocks/driver/host variance and per-batch waits affect results. Pyramid16 timing
below pyramid8 in the dense run does not establish a resolution advantage. No
other verification ran concurrently. Cold source/compile costs are recorded
separately in the artifact, not included in warm map timing. Overall RMSE includes
the bright emitter and may hide local differences. Zero thresholded bright outliers
in all cases. Boxes mean: reference.192927, fisheye8.187532, pyramid8.187866; tendrils:
reference.297163, fisheye8.290253, pyramid8.291975. Brightness deficit remains.

Inspected full/isolate images show box-base light returning relative to straight
fisheye, with broad angular patterns and fine contact artifacts still present.
Tendrils differences are subtle; the projection does not repair missing source
lighting/path classes. Keep straight fisheye8 as default. Evidence
`/tmp/pyramid-quality.{json,log}` and `-<scene>-<projection><size>[-isolated].png`;
GPU fixtures/stress `/tmp/pyramid-fixtures.{json,log}`. Use
`pyramid-grid-check.ts`, `pyramid-client.mjs`, and existing hemisphere fixtures for
focused verification; this experiment does not require the full library suite.

Pre-experiment regression A/B: actual legacy compute/raster module SHA-256 hashes
and rendered RGB hashes match exactly against the frozen pre-pyramid snapshot.
Only legacy graphics compiles when selected; pyramid code is absent from those
modules. GPU medians varied even with identical shaders (cube4.76→2.99s and
fisheye2.12→1.59s), so these runs are evidence against adding new legacy GPU work,
not a speedup attributed to this change. Artifact `/tmp/pyramid-regression.{json,log}`.

Native lifecycle/secondary verification also passes:48secondary cases through the
rotated basis, source/view reuse, photon/isolate/map-size changes, analytic BALL,
4096B added peak scratch, unchanged32B/pixel cache and disposal during an active
bake (`/tmp/pyramid-lifecycle.{json,log}`). CPU grid checks, focused typecheck,
Biome164files and spec lint pass. No full library suite was run.

**Coverage performance isolation (2026-11-24):** conservative coverage is now a
pipeline specialization in both graphics stages. Cube/straight fisheye compile
with `HEMI_COVERAGE=0`, so their shaders omit the bounding-quad and local triangle
intersection paths. The graphics cache is independent of photon/isolate compute
variants; it creates only the selected pipeline, and creates coverage lazily on
first selection. Previously both pipelines compiled on first use and the shared
shaders selected coverage with a runtime uniform branch. Separate fragment outputs
alone did not isolate all potential costs. Source lighting, view invalidation,
map sizes, material/path rules and default projection are unchanged.

`hemisphere-isolation-client.mjs` checks actual pipeline descriptors/counts, both
stage specializations, graphics reuse across projection/photon/isolate changes,
warm source/view invalidation and exact legacy image hashes. The native diagnostic
also compares frozen prior code and a coverage-stripped shader; those variants
exist only in `/tmp` and do not alter the working tree. Timing comparisons rebake
views, with source lighting warm; cached-view render times are not used.

Native NVIDIA Pascal, tendrils+planar mirrors256×192/B8/8×8,4camera samples:

| Existing projection | Prior GPU map bake | Isolated GPU map bake |
| --- | ---: | ---: |
| Cube | 2.90 s | 2.43 s |
| Straight fisheye | 1.91 s | 1.42 s |

Medians of two warm rebakes per projection with profiling enabled, fixed then
prior order. Separate profiling-off four-rebake medians were4.92→4.22s cube and
3.82→3.18s fisheye wall time. These are limited native measurements, not guaranteed
speedups; driver/host variance was substantial (the diagnostic stripped baseline
was slower in some wall runs). No other verification ran concurrently with these
benchmarks. Cold pipeline times also varied; the regression assertion is one
legacy graphics compile and zero coverage compiles until selected, not a fixed
startup duration. All radiance SHA-256 hashes match exactly across frozen prior,
coverage-stripped and isolated shaders, including profiled/unprofiled runs.
Both shader loop modes pass48reducer/6legacyraster/12coverage cases plus source,
normal, bounds, clipping and allocation tests; native cache/active-disposal checks
pass (`/tmp/modeler-isolation-verify.{json,log}`). Focused lint/type/spec checks pass;
no full library suite. Evidence `/tmp/hemi-isolation-{native,gpu}.{json,log}`.
New coverage's dense-scene
cost below remains a separate quality/performance tradeoff.

**Fisheye · conservative coverage:** optional projection for the same8×8/16×16
cosine disk. It draws a conservative rectangle for each proxy triangle, reconstructs
cell directions and tests only that triangle in the fragment shader, writing exact
radial intersection depth. No curved edges, adaptive subdivision, per-cell scene
traversal or random diffuse sampling. Triangle-enclosing spheres bound direction
cones; if the receiver is inside the sphere, the bound covers the full disk.
One-cell padding protects bounds; a 1e-6 barycentric tolerance prevents shared-edge
fragment cracks. Secondary/BVH triangle queries retain strict edges. A separate graphics entry point
keeps the old cube/straight modes' interpolated-depth behavior and early depth tests.
Straight fisheye8×8 stays default; cube remains a comparison.

This corrects the straight-footprint failure near a floor. Directed GPU tests at
heights0.001/0.05/0.5 above a large plane show exactly26of52 active8×8 cells (and
104of208at16×16) receive floor light. Tests cover horizon-crossing triangles,
behind/near rejection, nearest-depth ordering, and GPU sphere-cone bounds contain
sampled triangle directions. Other lighting errors remain: proxy visibility,
patch-cache shading, pixel-center sharing and omitted path classes are unchanged.

Native NVIDIA Pascal, Boxes256×192,16samples/B8,coarse patches, same camera and
source lighting; finite1024sample full-path reference:

| Projection | Map setup | Relative RGB RMSE | Mean luminance |
| --- | ---: | ---: | ---: |
| Cube8 | 5.81 s | 4.71% | 0.187693 |
| Straight fisheye8 | 4.49 s | 4.89% | 0.187532 |
| Conservative fisheye8 | 5.88 s | 4.61% | 0.187712 |
| Conservative fisheye16 | 5.56 s | 4.55% | 0.187709 |

Reference mean0.192927; zero thresholded bright outliers in all four modes. Timings
are single-run and variable (other verification was running on the host); use
these for coverage comparison, not a general speed claim. Camera transforms are
identical; full-path reference uses stochastic AA versus four fixed map-camera
positions and includes more bounce paths. Isolated images show the brighter base
band returning relative to straight fisheye, closer to cube. Fine contact-edge and
structured angular artifacts remain. Wider bounds add overdraw and per-fragment
intersection work; costs depend on scene/map size.

Evidence `/tmp/modeler-coverage-quality.json`, inspected
`/tmp/modeler-coverage-quality-{straight8,coverage8,cube8}-isolated.png`. Focused
`hemisphere-check.mjs` adds12floor/depth/clipping cases at8/16 plus conservative
GPU bounds witnesses in both loop modes; `secondary-check.mjs` retains48shared
intersection cases (final native48PASS, `/tmp/modeler-coverage-secondary.json`).
`coverage-client.mjs` checks dense-scene modes/cache/lifecycle.
Native dense tendrils+planar mirrors128×96/B8,455,052 source triangles reduced to
6,214 diffuse patches plus4mirror proxies: coverage map setup3.69s versus1.07s for
straight fisheye8 (single run). Wider quad overdraw/local intersections can be
substantially slower; this is a coverage experiment, not a dense-scene speedup.
Projection changes reused source lighting; sample changes reused view maps; invalid
projection rejection and disposal during an active coverage bake passed. Native
fixtures match exact half-disk/depth expectations; evidence
`/tmp/modeler-coverage-verify.{json,log}`.
No full suite; production spec remains Draft.


Hemisphere defaults are **Direct fisheye** and **8×8 total resolution**. Cube
projection and16×16 remain available as comparison settings.

**Isolate hemisphere map light:** enable this checkbox while using Hemisphere
maps to see only the integrated map illumination on the scene. It excludes direct
lighting, camera-visible background/emitter reflections and the receiver's separate
photon-caustic term. It includes light already baked into source patches (including
photon illumination there), and enabled planar secondary light. Camera-side mirror
tint, receiver albedo and depth/budget checks still apply; missing/incompatible
receivers are black. This is shaded contribution, not a view of the raw disk texture.

Switching isolate/full reuses source lighting and completed maps; only the display
pipeline changes. Two pixel banks retain combined and map-only irradiance, now
32 bytes/pixel total (768KiB at256×192). Receiver scratch remains48 bytes/pixel;
no additional storage binding. Full-view output is unchanged. The existing Mirror
caustics isolate modes remain separate from this checkbox.

Focused checks: `hemisphere-isolate-check.mjs` exercises known combined/map values,
prefix tint, black background/emitter/invalid/mismatched/budget paths. Existing
hemisphere GPU fixtures verify the map-only bank excludes receiver photons and is
cleared for missing/invalid paths. Native `hemisphere-isolate-client.mjs` checks
odd65×49 bank indexing, both projections, source/view cache reuse and exact full-view
restoration. Evidence `/tmp/hemi-isolate-gpu-final.log`,
`/tmp/hemi-isolate-regression-final.log`, `/tmp/modeler-isolate-verify.json`.


**Original-surface normals · four cached samples:** optional, default off. This
keeps the proxy shapes, projection and map resolution unchanged while computing
each diffuse patch's lighting at four original-surface samples. Collapsed clusters
use deterministic area-CDF triangle centroids; individual/subdivided triangles use
four interior positions and interpolated original shading normals. BALL samples
use analytic surface positions/radial normals. Each sample receives its own16light
strata, full-geometry shadow tests and photon lookup before RGB averaging. Patch
albedo remains the existing averaged color. Two-sided orientation is matched to
the proxy side, with original geometric normals for shadow offsets. This is a
sampled two-sided approximation, not exact angular/area-preserving transport.

This tests a cheaper alternative to shading a full normal map per receiver. GPU
sample data is temporary source-bake scratch reusing the existing receiver binding;
no new bindings or per-pixel normal maps. CPU source-sample tables persist with
the geometry cut. Toggling rebuilds source lighting and view; subsequent samples
and camera/map edits reuse source lighting. Old proxy lighting remains the default.

Native NVIDIA Pascal, diffuse tendrils+planar mirrors256×192,16samples/B8,
fisheye16/coarse,65kphotons/radius.2, planar-secondary option off:

| Source lighting | Mean luminance | Relative RGB RMSE | Bright outliers | Source setup |
| --- | ---: | ---: | ---: | ---: |
| Proxy normals/centroids | 0.290242 | 0.7318% | 0 | 0.80 s |
| Four original-surface samples | 0.289965 | 0.7405% | 0 | 2.47 s |

The separate1024sample reference mean is0.300296. This variant did not recover
brightness and gave a slightly worse global error, with subtle visual differences.
It therefore stays off by default; the result does not rule out better angular
aggregation or per-texel original-normal shading. Original samples with cube16
had mean0.291709/error0.7301%, but projection changed too. Timings are variable
single runs. Evidence `/tmp/modeler-original-quality.{json,log}` and inspected
`/tmp/modeler-original-quality-{proxy,original}.png`. CPU checks in
`original-normals-check.ts` verify unchanged proxies, deterministic provenance,
interpolated/zero/BALL normals and CDF cancellation. Actual GPU fixtures verify
flat/tilted/mixed-normal cosine response and opposite-side behavior; native
`original-normals-client.mjs` checks invalidation/reuse/off-mode/cancellation.


**Planar reflected diffuse light · experimental:** this optional checkbox adds
one deterministic planar reflection within the hemisphere map, gathering cached
outgoing diffuse patch light or environment after escape. It is off by default,
available in planar-panel scenes without reflective tendrils, and requires Mesh
photons. Native mirror BALL cells and second mirrors remain black in this pass.
Reflected emitter hits are excluded even where the photon estimate is zero;
receiver photons already supply that path class. Finite panel boundaries and tint
apply, and source photon depths respect the additional mirror interaction. This
uses simplified proxy visibility and finite directional cells, so coverage, normal,
patch and light-leak errors remain. It adds no stochastic diffuse continuation.

The toggle rebuilds only view maps. A packed proxy BVH shares existing patch
lighting in one extra buffer (eight storage bindings at most). Tree storage is
included in source bytes and also reported as `secondaryBytes`. Scene changes
reset the checkbox. Camera rays, direct lighting and sharp reflections retain
full scene geometry. Turning the checkbox off restores the original map output.

Native NVIDIA Pascal, diffuse tendrils + planar mirrors,256×192,16samples/B8,
fisheye16/coarse geometry,65kphotons/radius.2, independent1024sample reference:

| Secondary pass | Mean luminance | Relative RGB RMSE | Bright outliers | Map setup |
| --- | ---: | ---: | ---: | ---: |
| Off | 0.290242 | 0.7318% | 0 | 3.56 s |
| On | 0.290533 | 0.7295% | 0 | 9.46 s |

Reference mean0.300296. The pass recovers only about3% of the missing average
energy in this scene, so the visual difference is subtle and does not justify a
new default. Timings are single-run and variable. Cube16 with the pass gave mean
0.292316/error0.7327%, but changed projection as well, so it is not an isolated
secondary-pass comparison. No full-GI/unbiased-lighting or speed claim. Inspected
`/tmp/modeler-secondary-quality-{base,secondary}.png`; metrics in corresponding
`.json`. Analytic CPU/GPU checks: `secondary-data-check.ts`, `secondary-check.mjs`
(48 tint/budget/finite miss/escape/secondmirror/emitter-before-and-behind cases).
Native cache/off-mode restoration/disposal checks use `secondary-client.mjs`;
existing cube/fisheye fixtures continue to pass. Full library suite excluded.


**Scene support:** hemisphere maps now work with all built-in spike scenes,
including ordinary/full diffuse tendrils, planar mirrors and native BALL scenes.
Select the scene, then choose Hemisphere maps; scene changes restore reference
transport. Mirror scenes (including mirror BALLs) automatically use Mesh photons;
other scenes use directly lit source patches. Camera/shadow/photon geometry remains
exact. Only indirect raster geometry uses coarse8×16 BALL tessellation and
material-homogeneous diffuse/mirror BVH clusters. Diffuse clusters use area-weighted
average colors, coherent oriented patches or bounds fallback. These proxies may
blur color boundaries, fill gaps or change energy. Device/proxy-size limits and
projection/caustic/denoise compatibility guards still apply.


**Pixel-frequency maps:** both projections now prepare one map at the pixel-center
camera ray, shared by the four antialiasing camera rays. Camera geometry, direct
lighting and mirror reflections still use those separate rays. The cache stores
32 bytes/pixel total (combined and map-only RGB banks, with receiver depth+1),
with48 bytes/pixel receiver scratch.
No subpixel maps or neighbor-pixel interpolation are generated.
At128×96 the cache is now384KiB (192KiB before isolate storage) and map batches drop from768 to192. Native full-scene
map setup in the pixel-frequency run: cube8/16 about2.09/2.08s, fisheye8/16
about1.55/5.50s. GPU timings remain variable; the guaranteed reduction is receiver
count/storage, not a fixed runtime factor. All four cases had zero thresholded
bright outliers; fisheye16 mean0.32331 versus the previous four-map0.32516,
reflecting an additional pixel-frequency approximation. Current evidence:
`/tmp/modeler-pixel-map-{benchmark,browser,fixtures}.json`,
`/tmp/modeler-pixel-map-gpu-final.log`, and `pixel-map-check.ts`. A missing center
receiver or mismatched mirror-prefix depth supplies zero indirect illumination;
same-depth surface discontinuities can still share unrelated illumination and
leak/darken edges. These are accepted pixel-frequency approximation limits.


**Direct fisheye experiment:** choose **Hemisphere projection → Direct fisheye ·
straight triangles** to render one total **8×8 or 16×16** cosine-projected map per
receiver. **Five cube faces** remains available as a comparison. Fisheye clips each
triangle against local z ≥ 0.0001 before normalizing/projecting its vertices, then
rasterizes up to two straight triangles. There is no curved-edge correction or
adaptive subdivision. Radial reverse depth is interpolated approximately. Large
triangles can leave substantial coverage gaps, even near the disk center, and
change visibility/brightness. Source lighting and photons are shared; switching
projection rebuilds only the view. Both modes keep the same four camera positions.
Fisheye uses one atlas tile per receiver, one fifth the cube scratch texels.

Historical four-map measurements (before pixel-frequency sharing):
Native NVIDIA Pascal, full reflective tendrils at128×96,16samples/B8,seed0:

| Projection | Total map size | Map setup wall / GPU |
| --- | --- | --- |
| Five cube faces | 8×8 per face | 13.06 / 11.25 s |
| Five cube faces | 16×16 per face | 32.65 / 30.63 s |
| Direct fisheye | 8×8 total | 14.52 / 11.29 s |
| Direct fisheye | 16×16 total | 6.19 / 3.56 s |

These are single-run, variable timings, not a consistent speedup claim: the8×8
case did not improve. At16×16, mean luminance was0.32516 versus cube0.32837
(about1% lower), versus the finite1024sample reference0.34944. Relative RGB RMSE
was1.23% versus cube1.17%; both had zero thresholded bright outliers. A reused
64sample fisheye render took257ms. Source lighting reused across projection/size
changes. Evidence `/tmp/modeler-fisheye-{benchmark,fixtures}.json`,
`/tmp/modeler-fisheye-check-final.log`. Final software fixtures exercise both
projections'32 radiometry/bank cases plus fisheye behind/crossing/through-origin
GPU vertex witnesses, old raster controls and allocation cleanup; native scene
benchmark exercises actual fisheye rasterization. Native fixtures predate the
expanded32-case reducer loop (16 cases plus fisheye witnesses).


Choose **Reflective tendrils · full detail + planar mirrors**, then **Indirect
lighting → Hemisphere maps · per-hit raster experiment**. The UI selects Mesh
photons and shadow rays and turns off denoising. Start at **128×96**, **8×8 fisheye**,
**Oriented patches + bounds**, **Coarse · 0.4**, **8 surface interactions** and
**65,536 photons / radius 0.2**. Existing tracing modes remain available as controls.
API callers set `indirectMode: 'hemisphere-maps'`, `causticMode: 'mesh-photons'`,
`denoise: false`, `shadowMode: 'rays'`, `traversal: 'bvh'` explicitly. Use
`causticMode: 'paths'` for directly lit source patches without photon caustics.

This experiment replaces random diffuse continuation with temporary raster maps
at each first diffuse hit, including hits reached through camera-side mirrors.
Four fixed 2×2 camera rays still match the Mesh path reference; the indirect map
uses one center receiver per pixel. For each receiver,
five small cube faces are rasterized with depth testing, then reduced to an
8×8 or 16×16 cosine-projected disk. Irradiance is π times mean incident radiance;
receiver shading applies albedo/π. Only integrated RGB plus depth survives, in combined/map-only banks:32 bytes/pixel. Maps are prepared once, independently of diffuse
sample count, and scratch is reused in batches of at most 64 receivers.

Geometry/lighting approximations are deliberately separate from camera and shadow
geometry:

- **Opaque cluster bounds** replace small mirror-only BVH subtrees with boxes.
  This can darken indirect lighting by filling gaps.
- **Oriented patches + bounds** use projected cluster rectangles when area-weighted
  normal coherence is at least 0.9, otherwise boxes. Patches can also miss blockers.
- **Coarse 0.4 / Medium 0.2** bound the largest cluster AABB edge in normalized
  scene coordinates. Mixed materials never collapse together. This first cut
  simplifies homogeneous diffuse and reflective clusters; BALLs use coarse sphere triangles.
- Diffuse source surfaces subdivide to maximum edge 0.6/0.3 respectively. Each
  patch caches constant outgoing RGB at its centroid, using a flat geometric
  normal on each side, 16 fixed spherical-light strata, full-BVH shadows and
  optional photon illumination. Patch boundaries can remain visible.

Mirror proxy fragments are opaque black. Their reflected-emitter contribution
comes separately from receiver photons; diffuse source patches can themselves
include photon illumination. These are disjoint path classes. Reflection-depth
banks are filtered by each receiver's remaining interaction budget. Direct camera
lighting, sharp mirror images, shadow visibility and photon intersections retain
full geometry. There is no random diffuse fallback in this mode.

**This is an approximation with narrower path coverage than full tracing.** Maps
initially omit mirror reflections of diffuse geometry/environment and further
diffuse interreflections. Coarse geometry, fixed patch lighting, finite map
resolution and photon density each introduce different errors. Thin features
and sub-cell sources can alias; fewer outliers do not establish physical accuracy.

Historical four-map measurements: Native Chrome 157 / NVIDIA Pascal, full reflective tendrils, 128×96, 16 samples,
8 interactions, denoise off, independent-seed 1,024-sample finite path reference:

| Mode | Bright outliers, seeds 0 / 1 | Relative RGB RMSE, seeds 0 / 1 | Mean luminance, seeds 0 / 1 |
| --- | ---: | ---: | ---: |
| Mesh path reference | 108 / 130 | 6.12% / 6.92% | 0.34905 / 0.35334 |
| Mesh photons + stochastic diffuse | 59 / 58 | 3.79% / 3.49% | 0.34982 / 0.34869 |
| 16×16 maps, coarse oriented patches | 0 / 0 | 1.17% / 1.15% | 0.32837 / 0.32858 |

The reference mean is 0.34944; map output is about **6% darker**. This includes
omitted-path and approximation bias and is not explained solely by finite-reference
noise. Outlier means luminance >4× reference and excess >0.5; legitimate mirror
highlights remain. Coarse boxes produced nearly identical quality here. On seed0,
8×8 maps gave 1.20% error/mean 0.32789; medium geometry gave 1.16%/0.32883. These
small improvements do not recover the missing mean energy. The inspected image
is much quieter on diffuse walls/floor, with expected sharp/faceted mirror details.

Full geometry has 455,056 triangles. Coarse patches use 4,608 diffuse patches and
3,245 mirror proxy triangles; boxes use 3,485 mirror proxy triangles. Medium uses
18,432 diffuse patches and 9,336 mirror proxy triangles. Coarse source storage is
about 1.80 MiB, view storage 0.75 MiB at 128×96, and a conservative setup-allocation estimate
of about 6.36 MiB (including buffers that become the new caches). No directional maps persist per pixel. Receiver scratch is separately
bounded by device limits; unsupported resolutions reject before setup.

Final native coarse 16×16 setup/render took about 5.8–11.2 seconds across these
runs, including about 5.1–9.4 seconds map preparation; medium took 19.5 seconds.
A reused 64-sample render took 249 ms without rebuilding source lighting or maps.
Timings varied; this is a quality experiment, with no end-to-end speedup claim.
Geometry projection dominates map GPU time; 8×8 did not materially improve it.
Source lighting survives camera, image-size, interaction-budget and map-size edits;
view maps rebuild for those changes. Samples-only edits reuse both. Geometry,
lighting/shadows, seed, photon generation or simplification changes rebuild source
lighting. Reports update on render completion; `stats().hemispheres` includes
setup timing, triangle/memory counts, reuse and cancellation progress.

Requires WebGPU `clip-distances`, enabled by the spike when supported. Hardware
clips each tile frustum, with reverse-Z depth and explicit near/far clipping.
Isolated/other caustic modes and denoising remain excluded. The earlier BALL and
20,000-triangle non-reflective exclusions are superseded by scene support above. The previous shadow
atlas implementation is untouched. The software adapter showed numerical clipping
sensitivity with giant eye-plane-crossing triangles; native passed that stress
case, and bounded complete-plane fixtures pass on both adapters. No general
cross-adapter pixel-parity claim is made.

Focused checks:

```sh
node --import tsx spikes/webgpu-pathtracer/hemisphere-data-check.ts
node spikes/webgpu-pathtracer/hemisphere-check.mjs
```

CPU checks cover material isolation, real coherent/opposed cluster reduction,
proxy bounds, diffuse subdivision, determinism and initial/mid-subdivision
cancellation. GPU fixtures cover constant HDR radiometry, receiver/source photon
budgets, actual raster depth occlusion, source-lighting sides/power and rejected-
allocation cleanup. `hemisphere-client.mjs` supplies native browser controls,
cache/camera/budget invalidation, active cancellation/disposal and unchanged
reference pixels; `benchmarkHemispheres()` compares both seeds and geometry/map
choices. Evidence: `/tmp/modeler-hemi-native-{fixtures,checks,benchmark,disposal}.json`,
`/tmp/modeler-hemi-check-final.log` and inspected `/tmp/modeler-hemi-native.png`.
Full library suite remains excluded for spike iteration; production spec stays Draft.

## Mesh photons with up to four mirror reflections

Choose **Reflective tendrils · full detail + planar mirrors**, then **Mirror
caustics → Mesh · 1–4 reflection photon cache** and **Photon gathering → Cached ·
fixed 2×2 camera**. Start with **8 surface interactions**, **65,536 photons** and
radius **0.2**; radius 0.1 is a sharper comparison. The preview preset is quicker
to prepare. Ordinary path tracing remains the default on scene entry.

This mode targets all nondegenerate reflective mesh triangles and analytic mirror
balls, then follows up to four consecutive lighting-side mirror reflections
before depositing at the first diffuse surface. Camera rays still trace sharp
mirror images and gather illumination when reaching a diffuse wall, floor or
side panel through those reflections. The cached contribution replaces exactly
that class of stochastic light paths. Later diffuse bounces and chains longer
than four mirror reflections remain traced and may still produce fireflies.

**Mesh · 1–4 reflection path reference** and the two **Isolate · mesh** views use
the matching fixed 2×2 camera pattern and path class. Old sphere-only and **All
mirrors** single-reflection modes retain their 256-target limit; the mesh mode
supports up to 1,000,000 targets, subject to device buffer limits. It samples the
full geometry with a typed area/solid-angle-weighted CDF and binary search, with
correct probability weights and selected-first-hit visibility. No mesh proxy or
subset replaces the geometry. Full reflective tendrils has 455,048 targets.

Photons are stored in four reflection-depth banks in one world buffer. Gathering
includes only depths that fit the current camera path's remaining surface budget.
Changing that budget rebuilds the gathered view while reusing world photons;
samples, denoise and integrator changes reuse both. The target table is retained
for unchanged geometry/light position/emitter radius, so seed, photon-count and
gather-radius edits reuse it. CPU table construction yields between chunks; GPU
baking uses fenced 1,024-launch chunks with cancellation checks. The final view
still uses 64 bytes/pixel (3 MiB at 256×192) and no extra storage binding.

Native Chrome 157/NVIDIA Pascal, full scene 256×192, 16 samples/8 surfaces,
denoise off, against an independent-seed 1,024-sample fixed-camera reference:

| Seed | Path outliers | Mesh photon outliers (65k, radius 0.2) | Path relative RGB RMSE | Photon RMSE |
| --- | ---: | ---: | ---: | ---: |
| 0 | 411 | 228 | 5.72% | 3.48% |
| 1 | 457 | 226 | 6.16% | 3.37% |

Outlier means luminance > 4×reference and excess > 0.5. The reference is finite,
not ground truth. Isolated caustic mean was 0.011987/0.012168 at radius 0.2 versus
0.012355 in the 1,024-sample reference (about 1.5–3.0% lower); radius 0.1 yielded
0.012162/0.012347 (about 0.06–1.6% lower). This is closer in average energy than the earlier diffuse-
tendril experiment, but does not prove absence of local bias. Isolated spatial
RMSE remained 72–82%, reflecting finite-reference noise and kernel differences.
262,144 launches improved full-image error only slightly; longer paths still
leave bright speckles. Faceted perfect-mirror surfaces remain unchanged.

The typed target table occupies 6.94 MiB. Its initial CPU build took 2.42 seconds
in the final native run (about 1.8 seconds in the earlier run); subsequent
seed/budget/radius edits reused it in 0–0.1 ms. The four-bank world cache at 65k
was about 0.53–0.59 MiB, plus a 3 MiB gathered view. A 16-sample render including
world/view rebuilds took about 1.01–1.15 seconds with the target table retained;
the first target build and cold shader compilation cost extra. These setup costs
exceed the roughly 0.17–0.19-second noisy path reference at this sample budget.
Measurements and inspected snapshots:
`/tmp/modeler-mesh-photon-native-benchmark.json`,
`/tmp/modeler-mesh-photon-native-caustics.json`, and
`/tmp/modeler-mesh-photon-mesh-{paths,photons}.png`. No overall speedup/unbiased
lighting claim.

Focused checks: `mesh-photon-data-check.ts` (large/unequal distributions, actual
limit rejection, mid-build cancellation and depth banks), `mesh-photon-check.mjs`
(actual WGSL reflection energy, binary selection, budget/prefix/tint/class
substitution, later-diffuse/longer-chain preservation, cache/index controls,
invalidation and active bake cancellation/disposal). `--disposal-only` runs just
the active lifecycle checks. Native checks also preserve the legacy photon energy
and gather/lifecycle controls. Full library suite remains excluded for spike work.

## Reflective tendrils and planar mirrors

Choose **Reflective tendrils · full detail + planar mirrors**, or open
`?scene=tendrils-reflective&width=256`. The **preview** preset uses reduced geometry
for quicker iteration. Both the tendrils and existing floor/back panels are
silvery perfect mirrors. The surrounding studio stays diffuse, with two diffuse
side panels added to give the reflective branches clearer contrast. No sphere is
included. Existing tendrils presets retain their original materials and studio.

Scene entry selects **Path tracing**, **Shadow rays** and **8 surface interactions**.
Mouse orbit works as before. Reflection directions use the actual triangle face
normals, so the tube facets remain visible; this does not add smooth curved
mirrors or glossy materials. The private scene material assignment leaves DSL,
source geometry, normals, alpha, weights and bones unchanged.

**Planar · cached virtual light** is available for the two planar panels, including
receivers seen through the reflective tendrils. It does not treat every tendril
face as another supported virtual-light plane. **All mirrors · fixed camera path
reference** remains usable for stochastic comparisons. The new **Mesh · 1–4
reflection photon cache** supports the full reflective scene; the older photon
estimates remain disabled because their 256-target limit is exceeded. No subset
of the mesh is silently selected. Map/proxy/probe
experiments are also unavailable here; paths and one-bounce transport remain.

This is a demanding mirror/caustic reference scene, with potentially strong
fireflies. Multi-reflection lighting stays stochastic, and primary mirror pixels
are excluded from diffuse denoising. Increasing samples helps convergence but
does not change the triangle facets or the finite surface-interaction limit.

Focused verification covers packed model/panel/studio material ranges, original
studio preservation with side panels enabled, analytic-range rejection without
partial mutation, actual GPU silver mirror hits/denoise exclusion, per-hit/cached
panel equality, defaults, orbit and atomic mode guards/scene round trips. Native
NVIDIA full-detail inspection at256×192/64samples/8interactions confirms455,044
reflective model triangles,4mirror panel triangles and8diffuse studio triangles.
Artifacts: `/tmp/modeler-reflective-tendrils-full.png` and
`/tmp/modeler-reflective-tendrils-native-{checks,full,planar}.json`. No performance
or firefly-reduction claim for this scene preset; its mirror scattering is unchanged.

## Unified planar and spherical photons

Choose **Tendrils · full detail + planar & spherical mirrors**, or open
`?scene=tendrils-mixed&width=256`. A **preview** version is available. This scene
keeps the diffuse tendrils and native mirror BALL, and adds the existing finite
floor and back-wall mirror panels. Geometry additions retain their own material
tags and the BALL fallback is replaced by one analytic intersection slot.

Select **Mirror caustics → All mirrors · photon cache**, **Photon gathering →
Cached · fixed 2×2 camera**, and **8 surface interactions**. Begin with 65,536
total launches and radius 0.1 or 0.2. Planar triangles and balls share that launch
budget, world-space photon index, and gathered RGB view cache. Larger budgets do
not give every target the full number of photons. Paths remain the default.

The old **Photon cache · approximate** mode remains sphere-only. **Planar · cached
virtual light** remains available for planar illumination. Use the planar-only
**Tendrils · full detail + mirrors** scene to compare planar photon estimation
with virtual-light sampling without introducing a second mirror shape.

**All mirrors · fixed camera path reference** and the two **Isolate · all-mirror**
views use the matching first-diffuse → one planar-or-spherical mirror → emitter
path class. All unified modes use the same fixed 2×2 camera cycle, including the
per-hit options. At the first diffuse receiver, accumulated camera-reflection
tint and receiver albedo apply once; matching stochastic light hits are replaced,
including zero photon estimates. Direct light, sharp mirror images, later diffuse
bounces and longer lighting-side mirror chains remain traced. A sphere reflected
in a planar mirror is supported; illumination reflecting from both shapes in one
path remains stochastic and can still produce fireflies.

Finite mirror triangles use uniform-area barycentric targeting and the
area-to-solid-angle PDF conversion. Balls retain the cone sampler. Both retain
selected-first-hit visibility, mirror tint, finite-emitter/point-light conventions,
and immediate-diffuse deposition. Rejected launches remain in the energy
normalization. Degenerate triangles are omitted; emitter overlap is checked
against the finite triangle footprint. At most 256 targets are supported: each
triangle counts once (two per panel), each analytic ball counts once.

Switching target scope invalidates world photons and gathered values. Camera
movement only rebuilds the gathered view. Both shapes share the existing tiled
64×8×4 view preparation and 64 bytes/pixel storage (3 MiB at 256×192), with no extra
shader storage binding. Finite radius gathering can blur lighting, lose energy
on curved thin branches or leak across nearby disconnected surfaces. The planar
virtual-light solver avoids photon-radius blur and remains a useful comparison.

Focused checks: `unified-photon-data-check.ts`, `unified-photon-check.mjs`, and the
existing sphere gather/planar virtual-light checks. Actual GPU fixtures compare
panel energy with analytic solid angles, reversed/subdivided panels, finite
emitters, blockers and rejection of a second mirror. Directed transport tests
cover both lighting-side mirror types and camera prefixes, zero estimates,
budget limits and preserved longer paths. Browser checks cover mixed/planar-only
scenes, path-class decomposition, indexed/flat and fixed/cached agreement,
scope-switch invalidation, reuse, odd sizes, denoise and cancellation. Native
quality/cost comparisons are in `unified-photon-benchmark.mjs`.

Native Chrome157/NVIDIA Pascal,256×192,16samples,8surface interactions,denoise
off,65,536 shared launches/radius0.1, independent-seed1024sample fixed-camera
reference:

| Scene | Path outliers, seeds 0/1 | Photon outliers | Path relative RGB RMSE | Photon RMSE |
| --- | ---: | ---: | ---: | ---: |
| Tendrils + planar mirrors | 193 / 189 | 70 / 69 | 3.84% / 3.78% | 1.81% / 1.83% |
| Tendrils + planar + spherical mirrors | 199 / 189 | 87 / 82 | 3.85% / 3.71% | 2.08% / 2.01% |

Outlier=luminance>4×reference and excess>0.5; the reference is finite, not ground
truth. The planar virtual-light control reached71/69outliers and1.79/1.80%RMSE.
**The full-image metrics hide a significant caustic bias:** against a64-stratum
virtual-light isolated reference (mean0.005946), planar photons yielded mean
0.003864/0.003979 with radius0.1—about33–35% less reflected illumination. Radius0.2
lost about41–43%. Increasing to262,144 launches at radius0.1 still lost33–34%,
although isolated spatial RMSE improved from78–79% to67%. The persistent energy
deficit suggests finite-radius/surface-filtering bias, rather than simply too few
photons. Do not interpret firefly removal as equivalent physical accuracy. The
virtual-light mode remains the stronger planar reference; adaptive/surface-aware
gathering or a hybrid estimator would be separate experiments.

For the mixed scene, warm-shader65k/radius0.1 world setup took278–378mswall
(9.9–12.1msGPU), gathered view613–701mswall (26.3–33.2msGPU),96tiles and3MiB.
A reused64sample render took1.06s; both caches reused. Cold compilation costs
extra. This is a quality experiment with setup costs, not an overall speedup
claim. Inspection confirms the spherical and planar reflections coexist; later
paths still produce speckles. Raw metrics and snapshots are under
`/tmp/modeler-unified-photon-native-benchmark.json` and
`/tmp/modeler-unified-photon-tendrils-{mirrors,mixed}-unified-{paths,photons}.png`.
Only the active estimator's retained metrics represent that render's setup cost.

## Tendrils and a spherical mirror

Choose **Tendrils · full detail + spherical mirror**, or open
`?scene=tendrils-ball&width=256`. A smaller **Tendrils · preview + spherical
mirror** preset is available for quick checks. The tendrils, floor and wall are
diffuse; one smooth native BALL is reflective. The mirror is appended after studio
normalization so the tendrils retain their previous scale and camera target.

For the experiment select **Mirror caustics → Photon cache · approximate** and
**Photon gathering → Cached · fixed 2×2 camera**. Use **8 surface interactions**
to include caustic lighting seen through the mirror. Budget 3 supports directly
visible diffuse receivers. Begin with 65,536 launches and radius 0.1; compare
radius 0.2 and 262,144 launches to assess smoothing and photon density. Reference
path tracing remains the default, with isolated path/photon contribution views.
Use the same fixed camera pattern for comparisons and turn denoising off when
judging the caustic estimator itself.

Spherical photons now use the same first-diffuse receiver traversal as the planar
experiment, including ideal camera reflections. The cached irradiance excludes
camera tint; tracing applies all prefix reflection weights and receiver albedo
once. Only first-diffuse → one mirror BALL → emitter is replaced. Later diffuse
bounces and longer lighting-side mirror chains remain stochastic and may still
produce fireflies. The cache also deliberately returns zero where no photons
land rather than falling back to rare bright path hits.

View preparation uses fenced 64×8 pixel tiles and four camera strata. World
photons remain independent of camera movement; gathered values rebuild per view,
not per diffuse sample. Storage remains 64 bytes/pixel (3 MiB at 256×192).
Gathering uses the existing radius/normal/tangent-plane filters. It does not test
connectivity or visibility between receiver points: smoothing can lose fine
branch detail or leak between close surfaces. A smaller radius reduces smoothing
but needs more photons. The per-hit modes remain comparison controls; cached
mode is recommended for this dense scene. The gather-only profiler still measures
primary-surface queries; it does not include camera-mirror-prefix traversal.

Native Chrome 157/NVIDIA Pascal, final scene at 256×192, 16 samples, 8 surface
interactions, denoise off, against an independent-seed 1,024-sample fixed-camera
reference (65,536 photons, radius 0.1):

| Seed | Path bright outliers | Cached outliers | Path relative RGB RMSE | Cached RMSE |
| --- | ---: | ---: | ---: | ---: |
| 0 | 19 | 3 | 21.84% | 6.10% |
| 1 | 14 | 2 | 18.81% | 5.15% |

Outlier means luminance greater than 4× reference with excess >0.5. Reference
is finite, not ground truth. Isolated caustic mean was 0.000508/0.000505 versus
0.000511 in the reference, but its spatial relative RMSE remained about 97%:
this rare, low-energy reference contribution is still noisy, and average energy
agreement does not establish local accuracy or absence of bias/leakage. Inspected
images show fewer speckles while preserving tendrils in the curved reflection;
ordinary diffuse noise remains. Radius 0.2 and 262,144 launches changed these
metrics only slightly, so 65,536/radius 0.1 is a reasonable initial comparison.

With warm shaders, a new 65,536-photon world cache took 150–231 ms wall (12.6–14.8 ms
GPU); first gathered view took 473–521 ms wall (19.6–19.8 ms GPU), 96 tile
submissions and 3 MiB. Cold compilation adds cost. A reused 64-sample render took
783 ms with both caches reused. This demonstrates quality improvement with a
separate setup cost; it is not a net speed claim. Raw metrics and snapshots:
`/tmp/modeler-tendrils-ball-native-benchmark.json` and
`/tmp/modeler-tendrils-ball-{paths,photons}.png`.

Focused checks: `tendrils-ball-data-check.ts`, `tendrils-ball-check.mjs` (actual
WGSL prefix tint, analytic/planar camera prefixes, budget, zero estimate, emitter
termination, later diffuse/longer mirror preservation, class decomposition,
cached/per-hit sample prefixes, odd sizes and denoise). The existing photon gather
checks cover cache invalidation, cancellation, disposal and profiling isolation.
`tendrils-ball-benchmark.mjs` exports the native full-detail quality/budget sweep.

## Tendrils and planar reflected light

Choose **Tendrils · full detail + mirrors**, then **Mirror caustics → Planar ·
cached virtual light**. Start with **4 planar light strata** (default) and surface
budget 8 to include lighting of surfaces seen through camera-side mirrors. Budget 3
also supports directly visible diffuse receivers. The smaller **Tendrils · preview
+ mirrors** preset is useful for quick comparisons. Default path tracing is unchanged.

This sampler reflects the receiver through each finite mirror plane and samples
the real spherical light from that virtual point. It checks the finite footprint
and both visibility segments through the full BVH, including all tendril triangles.
No geometry simplification, photon-density radius or spatial interpolation is used.
Transport visibility remains active when the direct-shadow checkbox is off.
Point/tiny emitters can produce reflected illumination here; their stochastic
emitter-hit reference cannot discover that contribution.

The replaced class is first diffuse receiver → one planar mirror → emitter,
including receivers reached through ideal camera-side reflections. Mirror-prefix
tint remains in the traced throughput; the cache stores unattenuated irradiance.
Direct lighting, later diffuse and longer reflected-light chains retain ordinary
transport. Matching stochastic emitter contributions are suppressed exactly once,
including where the cache estimate is zero. Remaining path classes can still
produce noise/fireflies. A directed analytic BALL camera-prefix case passes;
the light-connection solver itself remains planar.

Use **Planar · fixed camera path reference** for a matching 2×2 camera pattern.
Per-hit virtual-light and isolated path/virtual/cached views allow comparisons.
Direct per-hit virtual modes are limited to 128×96 and <=16 light strata; higher
resolutions or 64 strata require cached mode. Choices/resize/configure are guarded
before state mutation. Isolated views disable denoise. The 4/16/64 light budget is
independent of diffuse sample count; more diffuse samples do not refine this term.

Shared ViewIrradianceCache stores four vec4 irradiances per pixel using binding7,
64 bytes/pixel (3 MiB at 256×192, 12 MiB at 512×384). It follows up to 8 camera-side
surfaces to the first diffuse receiver, even through mirrors. Captures use 64×8
pixel tiles ×4 camera positions with completion/revision checks between tiles;
only complete views publish. Camera/size/geometry/light/radius/seed/light-budget
invalidate it; samples/bounces/denoise/integrator reuse it. Budget 1 skips expensive
preparation. Fixed 4 camera positions limit antialiasing refinement, as in photon
cached mode. The same generic cache also serves spherical photons; another
curved-mirror solver can supply irradiance through this boundary.

Native Chrome 157/NVIDIA Pascal, full-detail tendrils, 256×192, 16 samples, 8 surface
interactions, denoise off, against independent-seed 1024-sample fixed-camera path
reference:

| Seed | Path outliers | Cached planar outliers | Path relative RGB RMSE | Cached RMSE |
| --- | ---: | ---: | ---: | ---: |
|0|193|71|3.84%|1.79%|
|1|189|69|3.78%|1.80%|

Outliers mean luminance >4× reference and excess>0.5; the finite reference is not
ground truth. Four/16/64 strata had the same outlier counts and nearly identical
image error here. In the warm seed1 comparison, preparation wall time was 0.60/
1.05/3.20 s respectively, including 96 tiled submissions and synchronization;
GPU time 0.18/0.67/2.73 s. Cold pipelines add substantial compilation time (first
4-stratum setup 3.65 s). Hence 4 is the initial budget. The cache is not a universal
speedup: sampling still traces other paths, and camera changes require preparation.
Sampling timestamps varied strongly between runs; no hardware FPS claim is made.
Per-hit/cached full tendrils images matched exactly at 128×96/4 strata. Inspected
images show fewer wall/branch/reflection speckles, with residual longer-path noise.

Shared planar mirror grouping and connection math are also used by surface
probes. All three vertices must agree with a group's plane; shallow bends remain
separate. Probe conventions/17 GPU fixtures and fingerprint 85750b45... are preserved.
Focused checks: planar-data-check.ts and planar-check.mjs test analytic energy,
finite footprint, both blockers, grazing/backface, prefix tint/BALL/emitter stop,
bounce limits, path-class decomposition, same-camera prefixes, denoise, odd tiles,
cache reuse/invalidation, atomic limits and active-tile cancellation/disposal.
Native benchmark entry: `benchmarkPlanar()` in planar-benchmark.mjs. Production
SPEC-0190 remains Draft; this is isolated spike code.

## Faster photon gathering

**Photon gathering** now offers:

- **Per hit · exact cell index** (default): contiguous cell groups reject hash
  collisions together; squared-distance and normal checks run before square roots.
  The photon estimator and random camera sampling are preserved.
- **Per hit · flat reference**: the original implementation for comparisons.
- **Cached · fixed 2×2 camera**: gather RGB irradiance once at four subpixel
  positions, then cycle one diffuse path per pixel/sample through those positions.
  No fourfold multiplication of path counts. Only irradiance is cached; direct
  lighting, primary mirrors and other paths still trace normally.
- **Per hit · fixed 2×2 control**: direct gathering with exactly the same camera
  positions as cached mode, for comparisons that isolate reuse from antialiasing.

With either fixed camera option, the path reference also uses that camera pattern.
Four samples cover the pattern once; nonmultiples use its prefix average. Increasing
samples continues refining lighting but adds no new camera locations, so thin
geometry/small highlights may alias. The random-camera options remain available.
No irradiance interpolation across surfaces is introduced. Denoising remains
optional and retains mixed-surface rejection.

The gathered view rebuilds on camera, dimensions or world-photon-cache revision;
samples, bounce budget, denoise and paths/one-bounce reuse it. Pixel cache uses
64 bytes/pixel (12 MiB at 512×384, 48 MiB at 1024×768), reusing storage binding7;
there are still at most 8 storage buffers including denoise. World photons remain
camera-independent. Partial captures never publish; cancellation/disposal frees
scratch. Accepted device buffer limits are checked explicitly.

Native Chrome 157/NVIDIA Pascal, 256×192, 65,536 launches, 16 diffuse samples,
profiling enabled; warm transport GPU milliseconds/sample:

| Scene | Flat/random | Indexed/random | Cached/fixed |
| --- | ---: | ---: | ---: |
|1 ball|3.28|2.43|0.72|
|8 balls|2.90|2.10|0.61|

The same-camera uncached controls took 2.16/1.95 ms/sample, so reuse itself gives
about 3× sampling improvement in these runs. Repeated alternating 64-ball warm
runs (64 samples) showed flat 1.89–2.31, indexed 1.61–2.16 and cached 0.76–1.13 ms/
sample. One earlier short 64-ball run was unstable; no universal speed claim.
Gather-only profiling confirms repeated lookup is a substantial part of per-hit
cost. Cached setup is separate and must be amortized over subsequent samples.

Flat/indexed images differed by <=1.2e-7 per channel; cached and fixed-control
images matched exactly in all three native scenes. Single-ball relative RGB RMSE
against the independent 1024-sample random-camera reference was 13.14% for both
random modes and 7.27% for both fixed modes at 16 samples. This includes camera
stratification differences and is not evidence of better asymptotic antialiasing.
Inspected mirror/highlight/silhouette images match the fixed control.

`window.spike.profilePhotonGather()` is a sequential diagnostic hook: await a
completed photon render, capture primary hits once, then timestamp 8 gather-only
passes without modifying accumulation. Camera capture is outside these timestamps;
wall time includes it. Profiling itself incurs work and is not part of normal
sampling. Gather-cache preparation GPU time/builds/bytes/reuse appear in the final
report; no measurement DOM writes are added inside sample loops.

Focused checks: `photon-gather-data-check.ts` (run with node --import tsx) and
`photon-gather-check.mjs` cover indexed collision/boundary fixtures, flat/indexed
agreement, exact same-camera cached/direct prefixes 1/2/3/5/8, one-path counts,
profiling isolation/timestamps, budget 1, denoise, odd 65×49 dimensions, view/world
invalidation and reuse, cancellation/disposal. `photon-gather-benchmark.mjs`
exports `benchmarkPhotonGather()` and `repeatGatherTiming()` for native measurements.

## Shared photon-caustics experiment

Select **BALL · analytic mirror sphere**, then **Mirror caustics → Photon cache ·
approximate**. Start at 65,536 launches and radius 0.2. **Isolate · path caustics**
and **Isolate · photon caustics** show only the replaced lighting contribution.
Isolated views require denoising off. **BALL · 8 mirror spheres** and **BALL · 64
mirror spheres** share the same cache/budget. Path tracing remains the default.

This experiment replaces camera → optional ideal mirror prefix → first diffuse
receiver → one reflective BALL → emitter paths. Direct light, ordinary sharp
reflections and all other paths retain the reference transport. The original
primary-only scope was extended for the spherical tendrils preset. The class
requires two interactions after the first diffuse receiver; budget 1 remains
unchanged. Shadow rays plus paths/one-bounce are supported. Other shadow/indirect
experiments remain separate. The direct-shadow checkbox retains its meaning;
actual photon transport still respects geometry blockers, like traced paths.

GPU batches launch at most 4,096 photons each, sampling the spherical emitter and
mirror-ball cones with probability-correct flux weights and mirror tint. A
selected BALL must be the first scene hit; overlapping target cones cannot
count energy twice. Radius<=0.0001 follows the point-emitter convention; photon
caustics can estimate point-light paths the reference cannot discover randomly.

Deposits at first diffuse receivers are read back once per batch, deterministically
sorted into a shared world-space hash grid, then uploaded. This deliberately
simple proof of concept measures readback/GPU-wait and CPU indexing separately.
Each photon uses 48 bytes; cell coordinates occupy padding so CPU/GPU cell-boundary
rounding cannot silently lose deposits. Gathering filters neighboring cells by
radius, normal and tangent-plane distance, with a normalized disk kernel.
Receiver albedo applies once, and matching stochastic caustics are suppressed
even where the cache estimate is zero. No rare-hit fallback reintroduces fireflies.

A larger gather radius smooths noise and blurs detail; finite cache density,
normal/plane rejection and untested visibility between nearby receivers can
cause bias or leakage. Camera movement/resolution/sample budget/bounces/denoise
reuse the cache. Geometry, lighting/light radius, seed, photon budget, gather
radius and shadow setting invalidate it. Cache publication is revision-safe;
cancelled builds and disposal free GPU scratch. At most 256 mirror targets and
262,144 launches are supported; programmatic budgets accept any integer 1..262144.
An emitter overlapping a target is rejected. Shader storage remains <=8 buffers
including denoise. Experimental code is not imported by the library or webapp.

Native Chrome 157/NVIDIA Pascal, 256×192, 16 samples,3 interactions, denoise off,
against an independent-seed 1,024-sample reference:

| Seed | Path fireflies | Photon fireflies | Path relative RGB RMSE | Photon RMSE |
| --- | ---: | ---: | ---: | ---: |
|0|142|2|15.78%|8.66%|
|1|132|0|15.05%|8.88%|

Firefly diagnostic: luminance >4× reference and excess >0.5. The finite reference
is not ground truth. Whole-image mean luminance was 0.20136 reference versus
0.20138/0.20147 cached. Isolated caustic mean was 0.004027 versus0.004032/0.004086.
The maximum whole-image positive error remains unchanged: primary reflections
and other unsampled effects still exist. Inspected images show wall/floor/box
speckles removed while ordinary shadow/diffuse grain remains.

This is a quality tradeoff. Transport GPU time grew from about 0.43 to 2.2 ms/sample
in this small scene; there is also a one-time bake/readback/index cost. At 65,536
launches the cache was about0.61 MiB plus 0.38 MiB GPU scratch (CPU launch slots
add 3 MiB plus indexing temporaries). Fixed 16,384-launch and constant 2,048-launches/
ball benchmarks cover1/8/64 spheres, with finite readback and bounded shared memory.
The 64-ball scaled case uses 131,072 launches and about 1.06 MiB cache. No equal-time
quality or universal speed claim is made.

Focused checks (no complete library suite for this spike):

```sh
node --import tsx spikes/webgpu-pathtracer/photon-data-check.ts
node spikes/webgpu-pathtracer/photon-check.mjs
node spikes/webgpu-pathtracer/ball-check.mjs
```

They cover weighted enclosure energy, point/finite/tiny emitters, blockers,
overlapping target cones, gather kernel/normal/plane/hash-collision/Float32-boundary
cases, path-class decomposition, budget 1, repeated-build determinism, cache reuse/
invalidation, replacement/disposal during baking, denoise, both traversal loops,
1/8/64-ball scenes and original triangle-only fingerprints. Native benchmark entry:
`benchmarkPhotons()` in photon-benchmark.mjs; includes fixed/shared and per-ball
budget rows and separates preparation from tracing measurements.

## Cached surface-probe illumination experiment

Select **Indirect lighting → Surface probes · cached one-bounce**. Start with
**Probe test · floor + mirrors**, then **Tendrils · full detail + mirrors**.
The initial budget is **64 probes**; 256/1024 and a **Simplify probe geometry**
checkbox allow comparisons. Path tracing remains the default. This experiment is
an approximate one-bounce indirect-light cache with one-bounce ray fallback where
no compatible probe exists. Compare against **One-bounce rays**, not longer full
paths. Direct illumination and primary mirror paths retain their existing logic.

Probes are deterministic, area-distributed world-space points on diffuse surfaces.
They store position, normal, geometric offset and RGB irradiance before receiver
albedo, with a bounded uniform-grid index. Receivers blend nearby probes only
within radius, normal and tangent-plane thresholds. Missing probes fall back to
exact one-bounce rays. Fixed probe density can blur indirect detail or leak light
between geometrically compatible but mutually occluded points; coverage boundaries
can change the approximation. Fine geometry and primary reflections may stay noisy.
No adaptive placement or interpolation-visibility validation is implemented yet.

Each probe renders a receiver-dependent BVH cut into five temporary 16×16 cube
faces, then reduces those into a **16×16 cosine-projected RGB hemisphere map** and
irradiance. Near/large/incoherent/mirror clusters stay detailed; eligible small
coherent clusters can use area-scaled/clamped representative triangles. The depth
test keeps nearest geometry. Fragments evaluate directly lit outgoing RGB with
four sphere-light samples and full-BVH shadows. Background is the environment.
Ordinary geometry is center-sampled, so silhouettes/thin bright features can alias.
The old atlas experiment and its scheduling/bitmask pipeline remain untouched.

Mirror cells receive explicitly sampled virtual spherical lights: reflect the
probe across each finite planar mirror, importance-sample its light cone with
64 deterministic strata, and check both physical visibility segments. Contributions
are deposited with cell-average energy normalization, including grazing boundary
cells. This prevents a tiny reflected source being discovered only by rare random
hemisphere rays. It is directed source quadrature, not exact analytic footprint
rasterization. Finite mirror boundaries always apply; Shadows controls occluders.
Point emitters preserve the existing non-intersectable reflection convention.
Cached mirrors represent direct emitter reflection only; reflected environment,
diffuse objects and multiple-mirror lighting are omitted. Primary mirror paths
remain exact one-bounce transport. Cached RGB replaces the corresponding indirect
path contribution, avoiding duplicate lighting. Optional denoising still works.

The cache survives camera, resolution, diffuse sample/bounce and denoise changes.
Geometry, world lighting/radius, seed, shadows/traversal, probe budget and cut choice
invalidate it. Scratch is reused serially and explicitly destroyed after bake or
cancellation; partial caches are never published. First shader compilation adds
latency. Preparation can be slower than an ordinary low-sample render, so this is
opt-in. No equal-time quality, traversal-speed or end-to-end performance win is established;
the same-sample quality benefit must be weighed against preparation cost.

Memory: logical RGB map scratch is 4 KiB (RGBA32F); five render faces plus depth
add 25 KiB. Float32 preserves HDR range. The cache uses 64 bytes/probe plus headers,
mirror records and a bounded grid. CPU-built proxy geometry and a bounded index
stream add separate temporary GPU scratch. On full mirror tendrils:

| Budget | Persistent GPU cache | Peak temporary GPU scratch |
| --- | --- | --- |
| 64 | 7.2 KiB | 4.27 MiB |
| 256 | 26.0 KiB | 4.27 MiB |

The simple scene uses 8.2 KiB cache and 30.4 KiB scratch at 64 probes. These exclude
existing scene/BVH, shadow-map and denoising allocations. Original CPU geometry/BVH
references are shared with the existing experiment, rather than copied. Retained
CPU proxy vertices/node lookup add about 3.6 MiB on full tendrils; summary construction
also has temporary CPU allocations. No directional maps persist per pixel/probe.

Completed reports and `spike.stats().surfaceProbes` expose cache reuse/builds,
CPU/compile/wall/GPU bake costs, cache bytes, scratch peak, proxy count and selected
triangle instances. The latter sums one cut per probe; each cut is rendered into
five faces. Profiling is optional; measurements update the DOM at completion.
`await spike.readSurfaceProbes()` reads packed records after completion for inspection.

Native Chrome 157 / NVIDIA Pascal, 256×192, 16 samples, 3 interactions, shadow rays,
seeds 0/1 versus a separate 512-sample one-bounce reference, denoising disabled:

| Scene | Bright outliers, rays → cache | Whole-image relative RGB RMSE, rays → cache |
| --- | --- | --- |
| Floor + mirrors | 225 → 3 / 193 → 0 | 6.74 → 5.50% / 6.61 → 5.53% |
| Tendrils full + mirrors | 103 → 43 / 89 → 35 | 6.70 → 6.27% / 6.55 → 6.16% |

An outlier here means linear luminance  >4× reference and excess >0.5. This is a
finite-reference diagnostic, not proof every flagged pixel is erroneous; global
error includes unfiltered primary mirrors/fallback. Maximum positive luminance
error did not fall. The inspected 16-sample pair shows floor/wall speckles strongly
reduced while fine/fallback/primary-reflection noise remains; some indirect detail
is approximated. These are preliminary two-seed measurements, not converged truth.

At 64 probes, full-tendrils bake took 0.91–1.39 s wall / 196–212 ms GPU, including
0.56–1.02 s CPU work; first optional trace/render pipeline compilation added ~0.9 s.
Warm 16-sample transport was 41–45 ms GPU for both rays/cache. A 64-sample cache-reuse
render took 193 ms wall / 163 ms transport GPU without rebaking. Budget 256 took 3.65 s
bake (673 ms GPU), with 6.29% RMSE and 45 outliers on seed 0, so 64 remains the initial
budget. A full-geometry 64-probe cut had effectively equal error (6.2727%) but
selected 27.0M triangle instances versus 5.5M simplified, taking 1.95 s wall / 289 ms GPU.
Preparation CPU selection/build costs are the main measured optimization target.

Focused checks:

```sh
node --import tsx spikes/webgpu-pathtracer/surface-probe-data-check.ts
node spikes/webgpu-pathtracer/surface-probe-check.mjs
```

CPU tests cover deterministic placement, bounded/empty grids, coherent near/far
BVH cuts and interleaved mirror materials. Actual GPU fixtures cover constant
irradiance, finite-sphere mirror energy, sub-cell grazing deposits, both shadow
segments, finite footprint, point parity, interpolation rejection and hardware
projection/shading. Browser checks cover unchanged default ray fingerprint,
cache reuse/invalidation, raw/denoise/circular integration, direct-only and actual
primary-mirror preservation, invalid settings, bounded-loop agreement and partial
bake cancellation/disposal. Shared one-bounce/proxy WGSL is byte-identical after
factoring its source extension. Full repository suite/atlas regression are excluded
per owner; spike type/lint/source/spec checks are used.

Repeat native comparisons with `benchmarkSurfaceProbes(256,64)` imported from
`surface-probe-benchmark.mjs`, with other GPU checks finished. Reference/readbacks
are outside timed rendering; bake/compile cost is retained separately and included
in end-to-end elapsed time. Evidence: `/tmp/pathtracer-surface-probe-{final,native,default}.log`,
`/tmp/modeler-surface-probe-native-result.json`,
`/tmp/modeler-surface-probe-default-result.json`, and
`/tmp/modeler-surface-probe-{one-bounce,surface-probes}.png`. Temporary artifacts
are not committed. Production specs stay Draft.

## Diffuse denoising experiment

Enable **Denoise diffuse · experimental** to smooth bounced lighting with a
geometry-guided 5×5 spatial filter. It works with full paths, one-bounce rays and
BVH proxies, including cached circular primary shadows. It is off by default.
Toggling restarts accumulation at the same settings/seed for comparison.

The optional tracer records indirect lighting separately; the filter removes
primary albedo before averaging and reapplies the center albedo afterward. Direct
lighting is retained. Primary mirrors, background and pixels whose samples cross
triangle/material/normal boundaries pass through unfiltered. Neighbor weights
reject normal and plane discontinuities. Fine tessellation and silhouettes may
therefore retain grain. Mirrors encountered deeper in a diffuse path keep exact
ray transport; their contribution can be spatially smoothed at the primary diffuse
surface. This is a biased spatial reconstruction and can soften indirect detail.
It has no temporal history and cannot ghost from reused previous-camera frames.

Filtering runs only at preview/completion cadence. Raw accumulation is preserved:
`await spike.readRadiance()` returns raw linear means, while
`await spike.readRadiance(true)` returns filtered linear means and rejects when
denoising is disabled. `await spike.readDenoiseGuides()` exposes the optional
64-byte/pixel records after completion for eligible-coverage inspection outside
measured rendering. Both readbacks reject stale/incomplete images.

Auxiliary records plus filtered output cost **80 bytes/pixel** (15 MiB at
512×384, 60 MiB at 1024×768), allocated lazily. Buffers are retained across mode
changes and replaced on the next enabled render after resize; disposal frees
them. Optional trace/filter pipelines compile on first use. Completed reports and
`spike.stats().denoising` separate filtering GPU time, preview dispatch count,
pipeline preparation and auxiliary memory from transport. No measurement DOM
updates run during tracing.

Focused verification:

```sh
node --import tsx spikes/webgpu-pathtracer/denoise-source-check.ts
node spikes/webgpu-pathtracer/denoise-check.mjs
```

The GPU fixtures exercise constant/direct preservation, flat-patch variance
reduction, albedo demodulation/black albedo, geometry/rejected boundaries and
actual record accumulation, mixed hits and camera weights. Browser checks retain
the original ray fingerprint, compare enabled/disabled raw transport across
lighting/shadow modes, and cover batching, direct-only bypass, actual primary
mirror triangles, invalid settings and camera/scene/resize replacement, identical original/bounded filtered output,
and timestamps-off cold cancellation/disposal. The
small 64×48 boxes probe had 2,382/3,072 eligible pixels at four samples; eligibility
is scene/resolution/sample dependent. Synthetic checkerboard cancellation is an
algorithm witness, not a measured real-scene improvement factor.

Native Chrome 157 measurements (384×288, 16 samples, three interactions, shadow
rays, warmed pipelines, seeds 0/1 in reversed order) compared with a separate
256-sample reference:

| Scene | Raw relative RGB RMSE | Filtered RMSE | Eligible pixels |
| --- | --- | --- | --- |
| Tendrils full | 5.61–5.63% | 3.46–3.47% | 90.3% |
| Tendrils full + mirrors | 5.61–7.26% | 5.15–6.93% | 39.3% |

These are whole-image errors against a finite-sample reference, not converged
truth or an indirect-only variance measurement. Full tendrils used five filter
refreshes totaling 9.0–10.0 ms GPU (roughly 1.8–2.0 ms/refresh); mirrors used
three/four totaling 2.1–2.95 ms. Warm end-to-end full-tendrils times were
267–275 ms raw versus 277–290 ms filtered; mirror timings varied more. Denoising
adds work and does not accelerate ray traversal. At this resolution its buffers
cost 8.44 MiB. First-use compilation is excluded from these warm comparisons;
first deferred-primary pipeline compilation took about 3.6 s in this run.

The mirror comparison explicitly verified 45,917/45,953 primary mirror pixels
unchanged. A separately inspected 16-sample circular-shadow pair showed softer
grain on diffuse surfaces, but bright fireflies broadened into visible patches;
primary reflections and fine/mixed geometry remain noisy. This first spatial
filter is optional and can soften indirect details. Temporal denoising and
firefly-specific treatment remain future experiments.

Focused checks passed, including spike type/lint/source/spec validation. The full
repository suite and atlas regression were not run, per the spike workflow.
Browser evidence: `/tmp/pathtracer-denoise-final.log`.

Native evidence: `/tmp/pathtracer-denoise-native.log`,
`/tmp/modeler-denoise-native-result.json`, and
`/tmp/modeler-denoise-{false,true}.png`. To repeat the comparison on a hardware-GPU
page with other checks finished, import `denoise-benchmark.mjs` and call
`benchmarkDenoise(384)`. Reference/readback/error calculations are outside timed
rendering. Temporary artifacts are not committed.

Implementation references: the local Three.js `RecurrentDenoiseNode.js` for
geometry-guided filtering, and the added GI project's `voxelProbeShared.wgsl.ts`
for plane/normal compatibility. This spike keeps its own small WGSL pass and adds
no dependencies. It does not introduce voxelization, probes or temporal reuse.

## BVH diffuse illumination experiment

**Indirect lighting** now offers three modes:

- **Path tracing · reference** is the unchanged default transport.
- **One-bounce rays · reference** shades up to two diffuse surfaces, retaining
  intervening exact mirror events within the selected interaction budget.
- **BVH diffuse proxies · approximate** uses the same one-bounce scope, replacing
  eligible small clusters reached after diffuse scattering with cached lighting.

Use 3 or 8 interactions and compare the two one-bounce modes at the same scene,
resolution, samples, shadows and seed. They work with shadow rays and cached
angular/circular primary lighting. They do not replace primary shadows. This is
an optional feasibility experiment: **no consistent speed or grain reduction
has been established**, and the normal path tracer remains the default.

Summaries are built lazily for coherent, mirror-free clusters of 8–64 triangles.
They contain representative position, area, normal/coherence, mean clamped
albedo and front/back outgoing direct-light RGB. Lighting uses exact shadow
queries at the representative and **Proxy light samples** (1/4/16, default 4),
independently of diffuse samples. Geometry, world lighting/radius, seed, Shadows,
shadow traversal or the proxy-light budget invalidate that lighting cache;
camera motion, diffuse samples, interaction budget and proxy angle retain it.

**Proxy angular size** (0.05/0.1/0.2/0.4, default 0.2) controls refinement. Smaller
values preserve more triangle detail. A qualifying node is represented by its
tangent plane inside its box, with partial coverage estimated from projected
surface area divided by projected box area. The nearest proxy or exact surface
wins; hierarchy levels are not added together. Near-field, incoherent, degenerate
and mirror-containing clusters refine to triangles. Primary and mirror-generated
rays always use exact traversal. Mirror directions/materials stay unchanged.

The terminal proxy returns coverage × cached light + uncovered × environment.
This avoids treating boxes as solid, but it does **not** reconstruct occluders
behind the uncovered region. Light leaks, lost detail, representative-shadow
errors and approximation bias are expected risks. This is not a multi-bounce
radiosity solution. One-bounce results are not equivalent to the full path mode
at larger interaction budgets.

Native Chrome 157 / NVIDIA Pascal, 384×288, 64 path samples, three interactions,
shadow rays, four cached light samples/side, seeds 0/1 with reversed order, warmed
pipelines and excluded full-resolution conditioning. Observed transport GPU
ranges for angle 0.2:

| Scene | One-bounce rays | BVH proxies | Whole-image relative RGB RMSE |
| --- | --- | --- | --- |
| Tendrils full | 339–379 ms | 332–345 ms | 0.62–0.63% |
| Tendrils full + mirrors | 334–489 ms | 340–408 ms | 0.21–0.24% |

Timing variation prevents a reliable speedup claim. Across angles 0.1–0.4, errors
were roughly 0.2–0.8%. These compare finite-sample whole images, dominated by
direct lighting, not converged indirect-only ground truth or a noise metric.
Visually inspected 128-sample mirror images were close without a clear grain
improvement. Geometry summaries add about 22.05 MiB GPU storage; retained CPU
packed geometry/BVH inputs are about 73.05 MiB on full tendrils, including when
path mode is selected. CPU summary build was 0.59–0.66 s once per geometry, and
lighting refresh cost 30–40 ms GPU in this run. Existing summaries remain allocated
across mode changes until geometry replacement/disposal. Cold shader compilation
adds setup latency. No proxy GPU buffer/pipeline is allocated by default paths.

Completed reports and `spike.stats().diffuseProxies` expose setup wall/GPU,
CPU build, pipeline lookup/compile, reuse and memory separately from transport.
There are no hot profiling counters or per-frame DOM measurements.

Focused checks (select the relevant one):

```sh
npx tsx spikes/webgpu-pathtracer/diffuse-summary-check.ts
node spikes/webgpu-pathtracer/diffuse-proxy-check.mjs
```

CPU tests cover area, coherence, representative choice, clamped albedo,
degenerates, mirrors, determinism and validation. Actual-WGSL fixtures verify
partial coverage with zero triangle tests, angle-zero/near-field refinement,
front/back RGB, nearer/equal-depth exact hits and primary/mirror guards. A real
lighting pass checks analytic front/back radiance. Browser tests cover cache
invalidation/reuse, deterministic batching, deferred primary maps, scene changes,
atomic settings and cold replacement/disposal without timestamps. Native probes
agree exactly between original/bounded loops. Shared mirror regression preserves
old ray/circular fingerprints. Spike tsc/Biome/source/spec checks pass; the full
repository suite and atlas regression were not run. Production specs stay Draft.

For native comparisons, import `diffuse-proxy-benchmark.mjs` and call
`benchmarkDiffuseProxies(384)` in a fresh hardware-GPU page, with verification
jobs finished. Readbacks and error calculations occur after measured renders.
Evidence is temporary: `/tmp/pathtracer-diffuse-proxy-{complete,native-final,mirror-regression}.log`,
`/tmp/modeler-diffuse-proxy-native-result.json` and
`/tmp/modeler-diffuse-{one-bounce,bvh-proxies}.png`.

## Perfect mirrors

For the full tendrils model, select **Tendrils · full detail + mirrors**, or open
`/spikes/webgpu-pathtracer/?scene=tendrils-mirrors`. It adds floor and rear wall
mirror panels to the normalized studio, for 455,052 triangles total. The preset
camera is shifted about 14 degrees sideways and 8 degrees upward. Reset view
returns to this composition; resizing preserves your current orbit. The source
model and original tendrils presets are unchanged.

Select **Mirrors · colored boxes**, or open
`/spikes/webgpu-pathtracer/?scene=mirrors`. Floor and wall panels reflect the
colored boxes, each other, the environment and the spherical light. Select
**3** surface interactions for ordinary reflections or **8** for longer paths.
At one interaction mirrors appear black because no reflected continuation is
traced. More samples reduce noise from indirect paths involving mirrors.

This first milestone is an opaque, two-sided, perfectly smooth mirror with
linear RGB reflectance 0.95. Reflection uses flat geometric normals. Glossiness,
specularity controls, metallicity, Fresnel, refraction and material DSL authoring
remain future work. The scene adapter appends four mirror triangles to the
existing boxes fixture; the original source and other scenes stay diffuse.
The scene information and `spike.stats().mirrorTriangles` identify the panels.

Mirror and diffuse events share one transport loop, BVH, origin-offset logic
and accumulation. A mirror samples one reflected continuation and contributes
no Lambertian direct light. Its material tag occupies private packed normal.w
padding, and cached camera hits carry it in private albedo.w padding; source
normals, alpha and generic weights keep their meanings. Angular/circular maps
skip mirror receivers while mirror geometry still blocks other surfaces.

The spherical emitter is intersectable after a mirror event, with the same
radiance used by light sampling. Nearer geometry occludes it; its outward-only
surface is dark from inside. To preserve existing diffuse rendering, direct
camera and diffuse paths retain their original explicit light sampling.
Radii at or below the ray epsilon (0.0001 world units) have no intersectable
emitter surface, following the point-light convention while retaining direct
light sampling. Disabling Shadows skips diffuse-light visibility queries;
geometry still occludes reflected paths.

Focused checks:

```sh
npx tsx spikes/webgpu-pathtracer/mirror-geometry-check.ts
node spikes/webgpu-pathtracer/mirror-check.mjs
```

For a change limited to the tendrils mirror preset, use the focused
`node spikes/webgpu-pathtracer/tendrils-mirrors-check.mjs` instead of the transport
matrix. It checks full-detail selection, finite output, camera reset/resize
reproducibility, geometry retention and the original boxes mirror fingerprint.
The preset was also visually checked in native Chrome/NVIDIA at 384×288 with
128 samples. Evidence: `/tmp/pathtracer-tendrils-mirrors-first.log`,
`/tmp/pathtracer-tendrils-mirrors-native.log` and
`/tmp/modeler-tendrils-mirrors-native.png` (temporary files).

The CPU check covers panel winding, deterministic packing/tags and preservation
of source attributes. The browser check pins pre-change diffuse image hashes,
compares BVH/brute and original/bounded images, verifies mirror cache guards and
reuse, and checks replacement/disposal. Directed WGSL probes cover oblique and
back-face reflection, two-mirror throughput, environment, diffuse targets,
emitter occlusion/interior/tiny-radius handling and interaction cutoff. Query
counters exist only in the test shader. Production material/tracer specs remain
Draft; all code is confined to the spike.

Verified on Chromium/SwiftShader and native Windows Chrome 157 / NVIDIA Pascal:
20 directed transport cases per loop mode (original and bounded), with exact
native loop agreement. SwiftShader additionally passes the scene/control/cache
checks and unchanged ray/circular diffuse fingerprints. Native checks include
replacement/disposal and a visually inspected 384×288, 256-sample demo. Spike
type/lint/source checks and spec lint pass; no repository-wide suite was run.
Evidence: `/tmp/pathtracer-mirror-final.log`,
`/tmp/pathtracer-mirror-native-final.log`, `/tmp/modeler-mirror-native-result.json`
and `/tmp/modeler-mirror-native.png`. These artifacts are temporary.

## Current circular compute defaults

The spike now uses a **16-bin SAH BVH** and **32 triangles per cooperative team**.
The scene mesh, circular sampling pattern, 8×8 default grid and lighting estimator
are unchanged. The overall shadow default is still Shadow rays, and loop mode
is still `original`. Atlas is parked.

Use **Triangles per team** to compare 8 (reference), 16, 32 and 64. The setting
applies to circular triangle teams and the optional 2×2 packet schedule, while
independent-hit and other shadow modes ignore it. It specializes workgroup size,
shared arrays and gather length together. The largest packet is 4×64 = 256
threads. A larger batch can prepare up to team size minus one extra triangles
before a full-mask exit, while preserving the exact mask and RGB.

Append `bvh=median` to the page query for the original builder, or `bvh=sah` for
the new default. This is a page-startup choice shown in scene info and
`spike.stats().bvhStrategy`. Both builders preserve original triangle IDs,
padded f32 bounds, <=4-triangle leaves and the same preorder escape ABI. SAH
stably partitions 16 bins by area-weighted triangle count, with fixed tie order
and deterministic median fallback for degenerate splits or at depth 32. The
low-level `buildBvh` and directed-fixture defaults remain median as a reference.

Native Windows Chrome 157 / NVIDIA Pascal, full tendrils (455,048 triangles),
512×384, four camera samples, one shadow pass, 8×8, original loops. Three matched
seeds, varied order, warmed pipelines and excluded full-resolution conditioning,
no concurrent verification. Medians of the final paired run:

| Builder and team | Map setup wall | Map projection GPU | Cached diffuse GPU | Candidates processed |
| --- | --- | --- | --- | --- |
| Median, 8 | 8.158 s | 6.784 s | 1.182 s | 346.52 M |
| Median, 32 | 6.086 s | 5.006 s | 1.181 s | 346.84 M |
| SAH, 32 | 5.616 s | 4.614 s | 0.596 s | 334.53 M |

Diffuse is a separate eight-sample, three-interaction render that reuses the
four-camera direct-light maps. Candidate columns are means of last-pass totals.
SAH+32 reduces setup wall by 29–37% per seed, projection by 30–39%, and cached
diffuse GPU time by 42–56%. Complete primary and diffuse image hashes and the
four inspected camera masks match exactly across all variants and seeds. The
persistent hit/map cache stays 72 MiB. Geometry is not simplified.

SAH has 288,983 nodes versus 262,143, about 0.82 MiB more GPU node storage. Its
cold full-tree build took 7.49 s versus 1.80 s for median in the final run;
earlier warmed observations were about 1.76 s for both. This is a one-time,
variable startup cost, so `bvh=median` remains useful when build latency matters.
32-team screens on median trees also improved boxes and preview GPU time by
about 23% at 256×192, with matching images.

Discarded attempts: AABB axial depth, six-plane box frustum and hybrid cone tests
passed focused correctness checks but increased full-scene GPU time. Seed 0:
reference 5.84 s / 346.59 M candidates, depth 6.51 s / 346.55 M, frustum 9.83 s /
433.59 M, hybrid 9.10 s / 343.08 M. Reverse-order measurements also lost. Those
runtime paths and controls were removed. Generic team widths remain cheap lazy
specializations, with 64 slower than 32 on this adapter.

Optional `await spike.readMapWork()` reads completed map results once and returns
`candidates` and `validMaps`, summed across camera layers for the **last shadow
pass**, not all passes. It does no hot shader atomics or per-frame DOM profiling.
The benchmark performs this readback, image readback and hashing after timing.

Focused checks, choose the one relevant to an edit rather than running them all:

- `node spikes/webgpu-pathtracer/circular-smoke.mjs`: fast default/reference UI,
  image, geometry-retention and candidate-readback check.
- `npx tsx spikes/webgpu-pathtracer/bvh-check.ts --sah` (omit the flag for median):
  deterministic structure, exact median fingerprint, unique IDs, parent/leaf
  containment, 1,000 brute-force ray comparisons, ties and depth fallback.
- `node spikes/webgpu-pathtracer/team-check.mjs`: 84 width/reference ray cases,
  42 maximum-width packet cases, exact images and control/cache/odd-size checks.
- `node spikes/webgpu-pathtracer/circular-final-check.mjs`: 112 retained-width
  4×4/6×6 cases across both builders, cancellation and no-timestamp/cold disposal.

The GPU oracle/lifecycle checks pass on SwiftShader and native NVIDIA, together
with SAH 8×8 ray oracles and exact boxes/preview images. The post-default UI smoke
also passes on SwiftShader. Spike tsc/Biome, source-loop check and spec
lint pass. No repository-wide suite or atlas regression was run for this work.
Independent spec/conformance reviews approve. Earlier benchmark sections below
are historical: reproduce their median/eight-team baseline with `bvh=median`
and `spike.render({rasterTeam:8})` before invoking the older benchmark helper.

Evidence is ephemeral under `/tmp`: `modeler-culling-native-result.json`,
`modeler-sah-native-result.json`, `modeler-team-native-result.json`,
`modeler-circular-final-native-result.json`, and corresponding
`pathtracer-{culling,sah,team,circular-final}-*.log` files. Reusable browser helpers
are `sah-benchmark.mjs` and `team-benchmark.mjs`; warm both strategies and relevant
widths, then condition at full size with a different seed before measuring fresh
matched seeds. Keep the measured page foreground and verification jobs finished.
The separate strict SwiftShader hardware-clip boundary issue remains open.

## Spike iteration checks

Owner instruction (2026-11-21): spike-only updates use focused checks instead
of automatically running the full repository suite. Use the spike TypeScript
and Biome checks, plus the smallest relevant CPU/GPU check for the changed path.
Experimental-spec note edits need spec lint. Run broader spike matrices when
shared shader behavior changes or a focused result leaves an unresolved concern.
Reserve the full repository suite for production/shared-library changes or
promotion out of this spike. Documentation-only edits need no GPU run.

For a quick loop-experiment check, use `node spikes/webgpu-pathtracer/loop-check.mjs --quick`.
This compares original/bounded images for BVH rays and circular triangle
teams, plus query validation. Omitting `--quick` retains the exhaustive matrix
and lifecycle checks; no existing oracle or test expectation is relaxed.

## Compiler-friendly traversal loops experiment

Append `&loops=bounded` to a spike URL with query parameters, or open
`/spikes/webgpu-pathtracer/?width=128&loops=bounded`. The initial default is
`loops=original`. This is a page-startup compiler choice; reload to switch.
The scene information and `spike.stats().loopMode` identify the compiled mode.
Unknown values reject before requesting a device.

The bounded variant replaces nine loops across `trace.wgsl`,
`occlusion-map.wgsl` and `raster-map.wgsl` with constant-bounded `for` loops.
The original BVH-node while condition becomes the first body guard, preserving
it after every continue. All breaks, returns, barriers, traversal order, sample
indices and floating-point expressions stay the same. The literal bound is
0xffffffff iterations: admitted binary trees have fewer than 2^30 nodes,
candidate streams fewer than 2^29 triangles, and packet frontiers at most 64
roots. No valid work reaches that limit. Existing shader files remain the
reference; one source transform selects the alternative at compilation.

This tests a compiler issue described in the local
`third-party/pathtracer/packages/raytracer/src/trace/modules.ts` and its
`docs/internal/design/bvh-walk-loops-issue.md`: the browser compiler may insert
64-bit loop counters when termination cannot be established, and loop shape
can affect generated code. A speed change here does not establish the exact
machine-code cause. No browser robustness flags are changed. Materials, BVH,
sampling and work scheduling are outside this experiment.

From `modeler-v2/`:

```sh
npx tsx spikes/webgpu-pathtracer/loop-source-check.ts
node spikes/webgpu-pathtracer/loop-check.mjs --quick
```

The CPU check asserts byte-identical original source, all nine literal-bound
loops, unique counter names, idempotence and unchanged exits/barriers. The exhaustive
browser check compares ten seeded whole-image hashes and per-camera masks,
528 bounded map cases against original independent ray oracles, packet subtree/
overflow witnesses, directed ray visibility, and lifecycle/odd-size/no-timestamp
behavior. Its harness uses SwiftShader, so its durations are not hardware GPU
performance measurements. The separate hardware-clipping boundary finding
remains open; these atlas tests use the compute-clipping reference.

For native timing, use a fresh original page and bounded page. Import
`loop-benchmark.mjs` and call `prepareLoopBenchmark(512)` on each to warm the
pipelines and load full tendrils. Run `measureLoopBenchmark(12345)` once on each
page as excluded full-resolution conditioning. Alternate `measureLoopBenchmark(seed)` for
seeds 0/1/2, reversing order in the middle pair. Keep the measured page in front
and finish other verification jobs first. Returned records separate four-camera
circular setup (one shadow pass/8×8), eight-sample cached diffuse refinement
(three interactions), and eight-sample ray-only transport (one camera path,
three interactions). Readbacks and hashes run after timing; compilation and
scene building are warm-up. Paired hashes/masks must match exactly.

2026-11-21 result: no repeatable overall speedup on native Chrome 157/NVIDIA
Pascal. Full tendrils (455,048 triangles), 512×384, seeds 0/1/2, reversed order in
the middle pair, foreground pages with matching 1440×1100 viewports and excluded
full-resolution conditioning. Medians across the three paired runs:

| Phase | Original | Bounded |
| --- | --- | --- |
| Circular setup wall, four camera samples/one pass/8×8 |7.199s|6.995s|
| Circular projection GPU |6.175s|6.089s|
| Cached diffuse GPU, eight samples/three interactions/four cameras |1.050s|1.148s|
| Ray-only GPU, eight samples/three interactions/one camera path |0.353s|0.318s|

Projection GPU changes per matched seed:−18.5%,+1.9%,+1.1%; diffuse:+8.0%,+2.9%,
+14.8%; ray-only:−9.9%,+4.5%,−8.0%. Negative means less time. The median projection
change is small and inconsistent, diffuse regresses, and ray-only gains vary.
Keep `original` as default; `bounded` remains an experiment. No generated driver
code was inspected, so these timings do not establish the machine-code cause.

The initial session warmed at 128×96 before resizing and had different UI
viewports (both image buffers were 512×384). Its results were also mixed; bounded
seed 1 recorded 8.568s projection, 2.366s diffuse and 1.117s ray GPU against original
6.767/1.458/0.384s. The later repeat adds matching UI viewports and a full-resolution
conditioning pass. Both sets of evidence are retained; the first outlier is not
removed from the record.

All image hashes and four inspected camera masks match in both sessions. Scene
geometry/BVH were retained and the 72 MiB map cache was reused for diffuse samples.
SwiftShader/native NVIDIA pass ten original/bounded image cases, 528 directed
map cases, 42 packet cases, ray visibility and lifecycle/no-timestamp/odd-size
checks. Source checks and spike strict tsc/Biome pass. The initial full repository
check passed 733 tests/189 files (three explicit browser skips) and builds; future
spike-only changes use the focused workflow above. Independent reviews approve.

Ephemeral evidence: `/tmp/modeler-loops-native-{client,result,conditioned-result}.json`,
`/tmp/pathtracer-loops-{browser,native-client,native-benchmark,native-conditioned,check,quick}.log`.
The portable full driver remains `node spikes/webgpu-pathtracer/loop-check.mjs`;
`--quick` is the fast two-image smoke path. Neither path relaxes an oracle.

## Circular raster: shared BVH frontier experiment

Select **Shadow mode → Circular raster maps**, then **Raster batching →
2×2 shared BVH frontier · experimental**. The API equivalent is
`spike.render({ shadowMode: 'raster-map', rasterBatch: 'packets' })`.
Independent surface hits and triangle teams remain selectable. The current
default uses 32 triangles per hit, while the historical frontier benchmark below
used eight. The overall shadow default remains rays.

A workgroup handles four neighboring image pixels with the selected team width
per hit, currently 128 threads at the 32-triangle default. It walks the upper BVH once for the union of their light cones and
stores up to 64 disjoint subtree roots, with a membership mask for each root.
Each hit then traverses its own relevant subtrees and independently projects
triangles into its circular coverage mask. Neither visibility nor lighting is
copied between neighbors. The frontier is temporary workgroup memory, rebuilt
per block/shadow pass; completed maps remain cached across diffuse samples.
No extra persistent hit/map storage is allocated.

The primary-hit cache now preserves the original triangle ID in a u32 metadata
lane at byte44, retaining its 64-byte stride and front-facing value. Nearby hits
on different triangles may share; a large same-triangle floor patch need not.
Spread from the mean epsilon-offset origin must fit within one light radius for
same-triangle hits, or half a radius for distinct triangles. Fewer than two
valid hits, excessive spread, frontier overflow or brute-force fixture traversal
use independent traversal. These gates only affect performance. The depth-eight
frontier preserves preorder and subtree escape limits, including odd image edges.

Run `node spikes/webgpu-pathtracer/packet-check.mjs` for independent flat-cutoff
ray references at 4×4/6×6/8×8, directed shared/non-leaf/membership/fallback cases,
integer receiver IDs, controls, image equivalence, cache and lifecycle checks.
Test-only shader instrumentation witnesses frontier creation and fallback;
normal rendering adds no per-triangle diagnostic atomics. For native GPU timing,
import `packet-benchmark.mjs` in a browser and call `comparePacketTraversal(512)`.
It warms both pipelines, alternates full-detail tendrils schedules, compares the
entire linear image exactly, and checks map reuse for diffuse rendering. Stop
other benchmark/verification work before recording performance.

2026-11-21 measurements: native Windows Chrome 157/NVIDIA Pascal, full tendrils
(455,048 triangles), 512×384, four camera samples, one shadow pass, 8×8 disk,
seed 0, direct-only. Both pipelines were warmed at 128×96, then alternated with no
concurrent verification workload. GPU columns measure projection only; setup
wall includes capture, projection, submissions/readbacks and yields.

| Schedule | Setup wall (two runs) | Projection GPU (two runs) |
| --- | --- | --- |
| Eight-triangle teams | 5.61 / 6.27 s | 4.65 / 5.35 s |
| 2×2 shared frontier | 7.99 / 8.77 s | 6.95 / 7.81 s |

Images matched exactly, as did all four inspected camera masks. Geometry/BVH
were retained, persistent caches stayed 72 MiB, and eight-sample/three-interaction
diffuse refinement reused maps. The prototype is about 40% slower in wall time;
keep it optional. It still evaluates each member cone, eagerly builds a cutset
before early exits, and synchronizes all four hits until the slowest completes.
These are plausible sources of the added GPU cost, not separately measured
stage timings. This result does not rule out other forms of traversal reuse.

Verification: SwiftShader and native NVIDIA pass 84 independent flat-cutoff ray
cases and 42 directed cases, including a successful deep frontier with seven
non-leaf roots/six partial memberships, forced/natural overflow and adjacent
integer receiver IDs above 2^24. Actual 65×49 host scheduling, per-camera/pass
images, cache reuse, resize/scene/cancel/dispose and no-timestamp checks pass.
Existing 168 circular/192 fan-atlas cases pass; full repository check passes 733
tests/189 files, three explicit browser-suite skips and builds. Independent
spec/conformance review has no remaining blockers. Results/logs are ephemeral:
`/tmp/modeler-packets-native-result.json`, `/tmp/modeler-packets-native-client.json`,
`/tmp/modeler-packets-native.png`, `/tmp/pathtracer-packets-{final,directed-final,odd-cold,raster-regression,atlas-regression,check}.log`.
The separate strict SwiftShader hardware-clip oracle issue remains open.

## Rendering resolution

Resolution selects actual pixel dimensions, independently of the canvas's CSS
size and display DPR: 128x96, 256x192, 512x384 (default), 768x576 or 1024x768. Changing
it pauses refinement until the current GPU work batch finishes, replaces only the
accumulation buffer/presentation binding and starts a fresh sample sequence.
The camera, scene, triangle upload and BVH are retained. The status reports the
actual pixel dimensions alongside final sample counts and elapsed time.

Scene and resolution requests share one replacement path: quick changes keep
the newest desired scene and size without freeing in-flight GPU resources.
`?width=128` still sets the initial size; integer widths 64..1024 are accepted,
with height rounded to 3/4 of width. A custom query size appears in the selector.
Higher resolution increases per-pixel work: 512x384 has four times the pixels of
the previous 256x192 default. Choose a lower size for quick experiments.

## Adaptive work and preview updates

**Batch samples** is enabled by default. The first sample is submitted and
presented alone. Later submissions contain 1..8 consecutive sample dispatches,
targeting approximately 50 ms of GPU work with at most twofold growth per batch.
GPU whole-sample timestamps guide the estimate when available; completion wall time is
the conservative fallback. Unknown/slow costs use one sample. Work batches also
stop at the next 32-sample timestamp boundary or the exact final sample budget.
This budget is a target: one slow dispatch cannot be interrupted.

Each work batch has one queue-completion wait and one yield before the next
batch, keeping camera interaction bounded without building a deep GPU queue.
Intermediate previews refresh approximately every 50 ms based on elapsed time
plus predicted batch cost; the first and final previews always refresh. CPU
progress/timing text is written only when rendering completes. A camera/settings
restart resets the estimate/counters, and obsolete completions cannot count
toward the new image.

During refinement the page shows a static "Rendering…" message and clears stale
measurement text once. Intermediate previews/readbacks do not write measurement
DOM or sort statistical summaries. The batch estimator computes its mean
directly; the final report computes min/max/p95 after elapsed time is recorded.
Explicit calls to `window.spike.stats()` can still summarize current observations.

The trace shader writes only linear accumulation. The presentation fragment
shader reads it directly and applies exposure/sRGB conversion on refresh;
there is no per-sample intermediate display texture. Uniforms use separate
aligned slots for queued dispatches, and bindings are reused until geometry or
resolution changes. Sample indices/order and final radiance are unchanged.

Uncheck **Batch samples** for the one-sample/one-refresh reference path. This
still uses the new display shader, so comparing the toggle isolates scheduling
and refresh cadence, not the old display conversion implementation. Stats expose
`completedBatches`, `maxBatchSamples`, `presentations`, `presentedSamples` and
`firstPresentedSamples`; the final two prove first/final preview sample counts.

## GPU and host timings

GPU profiling starts enabled when the device supports `timestamp-query`.
The **GPU profiling** checkbox restarts the same view with timing on/off, keeping
the geometry/BVH. Unsupported devices still render and report CPU/wall timings.
`?timing=off` omits the optional device feature entirely (combine with `&width=128`
for a small diagnostic render). Timestamp precision is browser-dependent; a
reported zero can mean work shorter than the timer's precision.

The timing panel reports totals and mean/min/p95/max with explicit units:
GPU trace and cached-light combination per path sample, presentation per refresh,
and GPU span/CPU encoding/
completion wait per work batch. Yield/readback totals are shown separately;
their programmatic summaries are per yield/readback batch respectively.

| Measurement | Includes |
| --- | --- |
| GPU trace | One sample compute pass: ray traversal, shading and accumulation. |
| GPU occlusion map (setup) | Sum of chunk GPU intervals for cone/BVH traversal, projection and 64-cell integration, per shadow pass. Reported separately from path work. |
| GPU map combine | Adds primary direct lighting to accumulation. |
| GPU presentation | Fullscreen draw with exposure/sRGB conversion, excluding browser compositing/display. |
| GPU span | First trace start through the last trace/presentation end in a work batch, including gaps. |
| CPU encode/submit | Camera/uniform preparation, bindings, command encoding and queue submission. |
| Submit → completion | Host wall time waiting for submitted work; overlaps the GPU measurements and includes callback latency. |
| Scheduler yield | Host wall time yielded between samples, including timer throttling or other work. |
| Timing readback | Host mapping/copying time for timestamp batches after queue completion. |

GPU pass times are nested inside GPU span and overlap submit-to-completion wait;
do not add these columns to estimate wall time. Compile/CPU BVH construction,
initial uploads, queue write transfers, timestamp resolution/copy commands and
browser display work are outside the measured GPU passes. The existing elapsed
time covers refinement, including profiling overhead, but excludes scene setup.
CPU BVH build time remains in the scene information.

Eight query slots are reserved per path sample: trace, reserved projection, optional
cached-light combination and presentation pairs. Unused projection/presentation slots are ignored
when reading results. A fixed query set and two 2 KiB buffers
are reused; results are resolved/read once per 32 samples or at the final partial
batch, after the work-batch GPU completion wait. Mapping adds a bounded pause per
readback batch. The panel updates once on render completion. Every image
revision resets all measurements, and obsolete completion data is discarded.
Invalid nonmonotonic timestamp groups are counted/excluded; valid quantized zero
intervals are retained. Min/max/p95 describe individual samples in this revision,
not confidence intervals or a hardware benchmark. `window.spike.stats().timings`
exposes the same measurements as independent snapshots, with `null` for metrics
without observations and explicit measured/invalid sample counts.
`mapCombine` exposes the cached-light combination summary. Projection now runs
in a separate preparation phase; its timings are in `mapPreparation`, not diffuse
sample statistics. Adaptive scheduling uses trace-through-combine sample cost,
excluding setup. Setup reuses the bounded timestamp resources serially and reads
up to 32 chunk pairs at a time.
`measuredBatches`/`measuredPresentations` report the corresponding GPU metric
observation counts; `cpuSamples` and `cpuBatches` distinguish completed work
from host timing observations. GPU timing observations can lag refinement until
the next readback boundary.

For comparisons, keep scene, camera, dimensions, samples, bounces, light and
adapter fixed; warm up and repeat runs in a visible foreground tab. Compare GPU
profiling on/off to assess instrumentation overhead. A large scheduler/queue
gap suggests tuning batch budgets or preview/completion cadence;
dominant GPU trace time suggests investigating traversal and shader work. Pass
timestamps cannot isolate BVH traversal from shading inside this single kernel.

## Scenes and BVH

The Scene selector offers Boxes (28 triangles), Tendrils · preview (18,388
triangles including the studio) and Tendrils · full detail (455,048 triangles).
Tendrils uses the existing webapp sample source unchanged in full-detail mode.
Preview appends the existing DSL minsize override 0.3; the coarser cutoff can
change seeded branch selection, so it is not an exact subset of the full mesh.
The shared registry in scenes.ts supplies both the sources and selector labels.

For tendrils, the experiment normalizes the mesh uniformly so its longest extent
is 4 world units, places its lowest point just above a floor, and adds a back
wall. The authored camera undergoes the same transform. A fixed studio light
replaces that sample's distant headlight for this experiment. Normals and original
triangle order are preserved, with four studio triangles appended. No webapp
sample or engine source is edited, and model rules are not duplicated here.

BVH is the default traversal mode. The CPU builds a deterministic SAH tree by
default, with median splitting selectable as a reference. Both builders keep at
most four triangles per leaf. GPU nodes use 32-byte records and
preorder escape links for stackless traversal. Leaves reference original triangle
IDs through an index buffer, so equal-distance hit selection can stay consistent
with brute force. Conservative bounds and parallel-ray slab handling avoid
dropping edge hits. See the current defaults above for the measured SAH tradeoffs.

Brute force remains selectable up to 20,000 triangles for correctness comparison;
the full-detail model disables it. Neither changing traversal mode nor orbiting
rebuilds/uploads geometry. Scene switching waits for pending GPU work before
replacing buffers, resets the camera and sampling, and ignores superseded scene
requests. The scene information shows triangle/node counts and CPU BVH-build
time. Full-detail compilation/build can pause the main thread for a few seconds.

## Early-exit shadow baseline

**Shadow traversal** defaults to **Any hit**. Direct-light visibility returns
immediately on the first accepted blocker before the sampled point/sphere light.
Primary and diffuse rays still find the nearest surface. Select **Closest hit ·
reference** to compare the original shadow query with identical sampling,
geometry and shading. Changing the selector restarts accumulation and retains
the geometry/BVH. The programmatic setting is `shadowTraversal: 'any-hit' |
'closest-hit'` in `window.spike.render()` and its returned stats.

Both modes share `intersectScene`, the existing triangle predicate and box
tests, in both BVH and brute-force traversal. Any-hit exits inside the leaf's
triangle loop or the brute-force loop, rather than waiting for the full leaf.
The same ray offset and strict `distance > EPSILON` / `distance < limit`
conditions apply: geometry at/beyond the light, self hits within epsilon,
degenerate triangles and geometry behind the ray origin do not block light.
Triangles remain opaque and two-sided. Disabled shadows bypass this query.

`shadow-check.ts` is browser-test-only and is never imported by the renderer.
It injects a private triangle counter into the actual WGSL and tests directed
segments through a degenerate triangle and 32 layers, including finite
endpoints, both triangle sides, parallel/edge rays and epsilon offsets. The
counter witnesses establish early return; they are absent from the renderer
shader and do not contribute to its GPU timings. The regular browser checks
also compare seeded any-hit/reference images for boxes and both tendrils presets.

`sampleDiffuse` is a deliberately small scattering boundary returning direction,
path weight, probability density and event type. Surface records retain original
geometric normal and front-facing classification separately from the oriented
shading normal. These preserve useful extension points for reflection/refraction;
neither effect is implemented here.

The experiment uses raw DSL RGB as diffuse albedo and the first authored light,
plus an explicit fixed dim environment. The radius is an experiment setting,
not new LIGHT syntax. It does not
apply the raster hue/Phong profile or implement the proposed MATERIAL syntax.
It is a lighting experiment, not an image-parity test.

## Hardware raster-atlas experiment

Select **Shadow mode → Hardware raster atlas · approximate**. This uses actual
WebGPU vertex/fragment stages and the fixed-function triangle rasterizer. Shadow
rays remains the overall default; all existing map modes remain selectable.
The same 4×4/6×6/8×8 circular footprints and lighting approximations described
below apply. Start at a small image resolution and one shadow pass.

A compute pass resumes BVH traversal for up to **4096 surface hits** and gathers
**16 or 64 candidate triangles per hit per window**. Another compute pass clips
those triangles to the depth slab and tile side planes, then appends triangle
fans to a GPU vertex buffer. One indirect draw rasterizes the fans into a shared
atlas; its fragment shader writes opaque coverage only inside each tile's circle.
A reduction pass counts clear active cells and writes the existing cached result.
There are no per-cell geometry/ray intersection tests in this new coverage path.

**Atlas candidate window** selects 16 or **64 (default)**. This is a streaming
window, not a limit on total blockers or a light-sample count. Unfinished hits
retain traversal cursors and accumulated atlas coverage across windows; full
maps stop early. Per-window GPU status snapshots are read back once per bounded batch to
determine whether more windows are needed. CPU candidate lists, per-hit render passes and CPU draw counts are
avoided. Overflow is an explicit error rather than silently missing geometry.
The atlas is cleared between chunks/shadow passes, and direct RGB is averaged
once per completed map. Diffuse refinement reuses completed maps.

Tiles have one guard texel on each side. At 8×8, the shared atlas is 640×640 RGBA8.
No depth, blending or MSAA is required for opaque union. Workspace is allocated
lazily on first use: approximately **87 MiB**, including an 84 MiB worst-case
vertex buffer, separate from the existing 96 bytes/pixel/camera cache. Workspace
is shared across sequential camera layers and retained until renderer disposal,
even after selecting another mode. Only core default WebGPU limits are used.
First-use shader compilation contributes to cold setup time.

Hardware edge ownership and subpixel precision differ from inclusive software
cell-center coverage. Small differences near triangle edges are expected; this
is an approximation, not conservative fractional coverage. Atlas quotas produce
identical images in the directed checks and native comparisons. The clipping,
flat front-light cutoff and center-direction lighting have the same limitations
as the software circular raster experiment below.

**Batch shadow preparation** also applies to atlas mode. Enabled by default,
it groups up to 16 windows into one submission/readback, targeting 20 ms with
at most twofold growth and a first batch of one window per chunk. The shared
map scheduler uses GPU stage costs, or completion wall time without profiling.
Uncheck it for the original one-window reference. Only one batch stays in flight;
cancellation is checked between batches/chunks. Extra windows after completion
emit no geometry and never repeat direct-light averaging. Every window keeps its
own status snapshot and timestamp slots, so later resets cannot hide an earlier
overflow or stalled stream. The budget is a target, not a hard GPU deadline.

**Compact atlas work** (off by default) selects GPU lists of unfinished hit/tile IDs and indirect
compute dispatches. Each hit retains its tile and traversal cursor; completed
hits disappear from subsequent dispatches. The first window uses the entire
chunk, then GPU list compaction limits candidate, emission and reduction work.
After all hits finish, candidate/emission/reduction dispatches contain zero groups. The lists/arguments
add about 32 KiB of scratch and a 36-byte indirect buffer, retaining default GPU
limits and the existing vertex capacity. Uncheck for the static-slot reference.
Projection batch and Raster batching remain compute-map-specific controls. Final statistics expose
candidate generation/clipping, hardware raster and reduction GPU totals,
window/readback-batch/scheduled-hit/candidate/fan counts, workspace bytes and status wait/readback time through
`mapPreparation.atlas`. The projection GPU total sums those three GPU stages.
Status wait includes GPU execution and overlaps those stage totals; do not add
it to them. `mapDispatches` counts hardware windows in this mode, while preparation
`chunks` counts logical surface-hit chunks. Window counts include harmless
completion-tail windows, while candidate/fan totals reflect actual work. Maximum
batch wait includes GPU/driver/callback latency and helps assess responsiveness.
Cached reuse reports no new atlas work.

Run `node spikes/webgpu-pathtracer/atlas-check.mjs` for 192 independent coverage
cases plus control/cache/lifecycle checks. Cases include streaming beyond the
candidate window, adjacent-tile isolation, clipping, union, reversed geometry,
all grid sizes and both quotas. Existing software/angular references remain in
place. `atlas-benchmark.mjs` exports `compareAtlasModes(scene,width=512,cameras=4)`
for manually loaded native diagnostics. It warms variants, compares software
raster, atlas windows and angular maps, checks cache reuse and finite diffuse
paths, and records a separate 256-sample ray workload. Full detail omits the
already much slower 16-candidate run. These workloads do not establish equal
image quality or a general hardware speedup.

Initial atlas baseline, Windows Chrome 157 / NVIDIA Pascal (2026-11-21),
before window batching/active-hit compaction: warmed at 128×96, then 512×384 with
four camera samples, one shadow pass, 8×8 maps and direct-only lighting:

| Scene | Compute raster GPU / setup wall | Atlas 64 GPU / setup wall | Hardware raster portion |
| --- | ---: | ---: | ---: |
| Boxes | 186 / 501 ms | 251 / 844–879 ms | 1.1–1.3 ms |
| Tendrils preview | 631 / 923 ms | 1500–1508 / 5142–5160 ms | 53 ms |
| Tendrils full | 4.30 / 5.05 s | 15.03–18.39 / 91.92–149.30 s | 0.64–0.76 s |

The initial hardware atlas was **slower overall** in that diagnostic. Full detail used
21,718 windows; candidate generation/clipping consumed 13.59–16.59 GPU seconds,
reduction 0.81–1.03 seconds, and status waits (including GPU work) 86.57–136.67
seconds. Many windows and long candidate-list tails dominate. The next useful
experiments are candidate pruning/compaction and fewer host round trips. The
16-candidate preview took 17.90–18.26 seconds wall time, reinforcing 64 as the
initial setting. Raising atlas capacity from an initial 1024 tiles to 4096 reduced
round trips; it did not solve this bottleneck.

Atlas-vs-compute linear RGBA RMSE was approximately 0.0000105/0.0000153/0.0000194
for boxes/preview/full, with maximum channel differences 0.00142/0.00130/0.00153.
Both quotas and rebuilds agree exactly. All 192 directed native cases pass, and
subsequent eight-sample/three-interaction diffuse renders reuse caches and remain
finite. Small aggregate errors do not rule out local shadow artifacts.

Separate 256-sample ray runs used different progressive camera sampling and are
not equal-quality comparisons. Timings above are diagnostics, not controlled
benchmarks: portable/reference tests ran during early scene observations and CPU
repository checks overlapped part of the full-detail run. The large full-scene
wall-time variation should not be generalized to other adapters.

Results: `/tmp/modeler-atlas-batched-native-result.json`; native log
`/tmp/pathtracer-atlas-batched-native.log`; inspected screenshot
`/tmp/modeler-atlas-batched-native.png` shows full tendrils, diffuse lighting and
the circular inspector. Initial 1024-tile boxes/preview data is in
`/tmp/modeler-atlas-1024-native-partial.json`; its full-detail run was deliberately
stopped and is not a completed result. Temporary artifacts are ephemeral.

Final verification passes: full `npm run check` (733 tests/189 files, three
explicit browser skips and all builds), dedicated spike strict tsc/Biome/spec
lint, 192 atlas cases/six lifecycle groups, existing 168 compute-raster cases/six
groups and 84 angular cases/nine groups. Independent conformance review found no
blocking defects; explicit clipped-fan and diagnostic-snapshot isolation checks
pass. Startup timeouts and existing reference expectations were retained. Logs:
`/tmp/pathtracer-atlas-check-final.log`, `/tmp/pathtracer-atlas-reviewed-browser.log`,
`/tmp/pathtracer-atlas-raster-regression.log`,
`/tmp/pathtracer-atlas-angular-regression.log`.

### Full-detail performance follow-up

Full tendrils remains the target: 512×384, four camera hits, one shadow pass,
8×8, 64 candidates/window, seed 0, direct-only lighting. The same native adapter
runs alternating warmed variants with full-image, per-camera map and candidate/
fan-count equality checks. No portable browser or full repository check runs
concurrently with these timing comparisons.

The first scheduling-only comparison measured **97.53–98.67 s** setup with
21,718 single-window readbacks versus **24.39–26.86 s** with 2,423–2,473 batched
readbacks. GPU work was 15.64–15.85 s and 15.03–16.08 s respectively: the primary
benefit was fewer synchronization round trips. Batches reached 16 windows; max
observed batch waits were 32–33 ms. Images and all 347,279,672 candidate /
335,333,146 emitted-fan counts matched exactly. Batched encoded-window totals
were 22,540–22,542 because some completion-tail windows were harmlessly padded.

The subsequent paired compaction comparison, with batching enabled throughout:

| Full tendrils strategy | Setup wall | GPU stage sum | Scheduled hit slots |
| --- | ---: | ---: | ---: |
| Static dispatch (default) | 24.63–25.92 s | 15.99–16.86 s | 92,332,032 |
| Compact indirect dispatch | 33.24–34.41 s | 16.80–16.97 s | 6,060,293 |
| Compute raster reference | 5.07 s | 4.30 s | Different kernel |

Compaction removes about 93.4% of scheduled hit slots but **does not improve this
full-detail workload**. Actual candidate/fan work is unchanged. Reduction drops
from 0.90–1.02 GPU seconds to 0.46–0.47 seconds, while generation/argument/emission
work remains dominant (14.37–15.09 versus 15.64–15.82 seconds). The extra indirect
and pass machinery increases overall wait time; these timings do not isolate
which driver/pass gaps account for the difference. Status waits (including GPU)
were 23.89–24.85 s static and 32.02–33.08 s compact. The 20 ms batch target remains
soft: maximum observed waits were 40–53 ms in this comparison.

**Keep Batch shadow preparation on and Compact atlas work off.** The overall
Shadow rays default is unchanged. This gives about a fourfold atlas setup
improvement over the original one-window scheduler on the tested full scene,
while compute raster maps remain considerably faster. Future work should reduce
actual candidate/clipping/vertex traffic, or measure pass gaps, rather than assume
that fewer dispatched threads alone imply a speedup. Other adapters/workloads
may have different tradeoffs; the compact path remains optional for experiments.

All paired full images, per-camera inspected masks/RGB and candidate/fan totals
match exactly. Both variants reuse maps for eight-sample/three-interaction diffuse
refinement and stay finite. No portable/browser/full-check job ran concurrently
with native timing measurements. Result
`/tmp/modeler-atlas-compact-native-result.json`; log
`/tmp/pathtracer-atlas-compact-native.log`; inspected screenshot
`/tmp/modeler-atlas-compact-native.png` shows full tendrils and the circular
inspector with compact mode explicitly selected during the diagnostic.

Results `/tmp/modeler-atlas-windows-native-result.json`; log
`/tmp/pathtracer-atlas-windows-native.log`. Native injected early-window overflow/
stall checks pass even after later headers reset, and a deterministic completion
fixture produces three encoded windows in two readbacks for two useful windows.
These are local diagnostic observations, not guarantees for other scenes/adapters.

Run `node spikes/webgpu-pathtracer/atlas-scheduling-check.mjs` for independent
coverage and exact-work/image comparisons across single/static, batched/static
and batched/compact modes. `atlas-batch-fixtures.ts` injects a clock and private
shader faults only in browser tests; normal shaders contain no fault hooks.
`compareAtlasScheduling(512,4)` compares scheduling alone;
`compareAtlasScheduling(512,4,true)` compares static and compact work with batching
on. Both are exported by `atlas-benchmark.mjs` and loaded manually in an isolated
native spike page; diffuse cache reuse is checked after the comparisons.

Performance-iteration verification: full `npm run check` passes 733 tests in
189 files (three explicit browser skips) and all builds; spike strict tsc/Biome
pass. Expanded independent coverage passes **576 cases** across single/static,
batched/static and batched/compact, all sizes/quotas/traversals, plus exact image/
work checks and deterministic early-error/completion-tail tests. The compact tail
schedules four hit slots versus six static slots, explicitly witnessing zero
indirect work in the final window. Existing angular resolution/control/lifecycle
regression passes 84 cases/nine groups. Separate 192-case atlas lifecycle checks
cover cancellation and first-use disposal. Logs:
`/tmp/pathtracer-atlas-performance-check.log`,
`/tmp/pathtracer-atlas-compact-scheduling.log`,
`/tmp/pathtracer-atlas-compact-browser.log`,
`/tmp/pathtracer-atlas-performance-angular.log`.
The final default/checkbox/lifecycle run is recorded in
`/tmp/pathtracer-atlas-performance-final-browser.log`.

### Hardware clip-plane experiment

Select **Hardware raster atlas → Atlas clipping → Hardware clip planes** to try
`atlasClipping: 'hardware'`. **Compute polygon fans** (`'compute'`) remains the
atlas default. Keep batching on and compaction off for the measured comparison.
All other shadow modes remain available; the overall default is Shadow rays.

This variant packs 8-byte `(triangle ID, tile ID)` records on the GPU. Its vertex
shader fetches original geometry and the shared per-hit RasterFrame, projects with
homogeneous `w = light-space z`, and supplies six near/front-light/tile clipping
planes. Canonical depth also uses `zClip = z - EPSILON` to exclude the apex.
The graphics pipeline clips primitives; the compute polygon/fan emitter is never
used in this path. The circle/tile fragment shader, reduction, lighting, candidate
iterator, hit/layer caches, bounded scheduling and disposal stay shared. Existing
fan arithmetic was moved verbatim to atlas-emit.wgsl; shader ABI declarations are
reused rather than copied into the new vertex shader.

The optional [clip-distances feature](https://gpuweb.github.io/gpuweb/#primitive-clipping)
is requested only when advertised by the adapter. Unsupported selections disable
and API requests reject atomically. `?clip=off` omits the feature to test this path;
other render modes still work. Changing strategy retains geometry/BVH and rebuilds
maps. Each strategy compiles/allocates lazily and retains its workspace for reuse.

| Atlas storage | Compute fans | Hardware clip planes |
| --- | ---: | ---: |
| Intermediate output capacity | 84 MiB | 2 MiB |
| Active workspace at 8×8 | ~87.03 MiB | ~5.03 MiB |

A fresh hardware-only session does not allocate the fan buffer. After both
strategies have been selected, resident workspace is their sum (~92.07 MiB),
released on renderer disposal. Geometry and per-camera hit/map caches are
separate. Stats distinguish resident `atlasScratchBytes`, active
`atlasActiveScratchBytes` and `mapPreparation.atlas.outputBytes`. The draw count
is **input triangles before hardware clipping** for this variant and emitted fan
triangles for the reference; these primitive counts are not interchangeable.

Windows Chrome 157/NVIDIA Pascal diagnostic (2026-11-21), full tendrils,
512×384/four camera hits/one shadow pass/8×8/quota64/static dispatch/batching on,
after 128×96 warmup. Fan/hardware/fan/hardware alternated without concurrent test
jobs. Both hardware observations were stable; the first fan observation was
unusually slow and is included explicitly:

| Strategy | Setup wall | GPU stage sum |
| --- | ---: | ---: |
| Circular compute raster reference | 5.55 s | 4.83 s |
| Fan atlas, first observation | 48.06 s | 37.97 s |
| Fan atlas, second observation | 25.67 s | 15.39 s |
| Hardware clip planes, two observations | 20.54–21.86 s | 10.29–10.39 s |

The first fan run's variation is unexplained; these are local diagnostics, not a
controlled general speedup claim. Compared with the steadier fan observation,
generation/packing falls from 13.80 GPU seconds to 6.71–6.77 seconds, while graphics
work rises from 0.70 to 2.71–2.79 seconds. Hardware reduction costs 0.83–0.86 s.
About 2,425–2,427 readbacks remain. Both paths process 347,279,672 candidates;
the hardware path submits that many input triangles versus 335,333,146 fan
triangles. Diffuse refinement reuses completed maps and remains finite.

Hardware rebuilds are exact within the strategy. Across hardware/fan, full-image
linear RGBA RMSE is ~0.00000211, max channel difference ~0.000745; hardware versus
circular compute RMSE is ~0.0000194, max ~0.001530. These small differences are
recorded, not described as bit-identical cross-strategy output.

**Result: useful workspace reduction and a modest timing improvement, but this
still misses the ~5-second circular-raster target. Park further 8×8 atlas tuning
for now; use circular raster maps when their performance is the goal.** Hardware
clip planes stays optional and off by default.

Native strict verification passes all 192 directed coverage cases plus the shared
browser client: batching/compaction/rebuild parity, camera/pass averaging, active/
resident memory, real selector changes, validation, geometry/cache retention,
partial chunks/resize, scene changes, cancellation, no-feature rejection,
no-timestamp operation and first-use disposal. A quota16 tendrils-preview witness
compares static and compacted pair emission: exact images, per-camera masks and
1,274,976 input triangles; scheduled hit slots drop 2,260,992 → 95,992.
Injected early-window errors and zero-work completion padding pass too.

**Known portability failure:** the strict SwiftShader hardware test fails the
4×4 near-apex fixture at hit 1/cell 7: actual mask `28528,0`, oracle `28656,0`.
This one boundary-cell miss persists across equivalent projection forms and
canonical near-plane clipping. Native NVIDIA passes the unchanged oracle. The
exact cause remains unresolved; clipping/raster precision is a plausible cause,
not a proven diagnosis. The portable failure remains visible: no tolerance,
expected mask, runtime fallback or existing reference was weakened. This path
is not generally verified or ready for production promotion.

`node spikes/webgpu-pathtracer/atlas-clipping-check.mjs` runs source guards and the
shared browser checks; on the tested SwiftShader it currently reports
the strict failure above. For a native supporting browser, open a fresh
`?width=64` spike page and import `atlas-clip-client.mjs`, then run
`checkAtlasHardwareClient()`; it disposes the renderer when finished. Fresh
`?width=64&clip=off` / `?width=64&timing=off` pages run
`checkAtlasClipUnavailable()` / `checkAtlasClipCold()` respectively. The same
assertions are used by the portable driver and native CDP runner.
`compareAtlasClipping(512,4)` from atlas-benchmark.mjs reproduces the full-scene
comparison in a fresh isolated native page.

Full `npm run check` passes 733 tests/189 files, three explicit browser skips and
all builds; spike strict tsc/Biome and existing fan-atlas 192/angular-map 84
regressions pass. Native results: `/tmp/modeler-atlas-clip-native-client.json` and
`/tmp/modeler-atlas-clip-native-result.json`; inspected screenshot
`/tmp/modeler-atlas-clip-native.png`. Logs:
`/tmp/pathtracer-atlas-clip-native-client.log`,
`/tmp/pathtracer-atlas-clip-native.log`,
`/tmp/pathtracer-atlas-clip-check-final.log`,
`/tmp/pathtracer-atlas-clip-fan-regression.log`,
`/tmp/pathtracer-atlas-clip-angular-regression.log`,
`/tmp/pathtracer-atlas-clip-portable-final.log` (FAIL, documented above).
Temporary results/helpers are ephemeral. Production specs remain Draft.

## Circular raster-map experiment

Select **Shadow mode → Circular raster maps · approximate** for a separate
geometry-driven experiment. **Shadow rays** remains the overall default; the
existing **Occlusion maps** angular sampler remains available.

Triangles are projected and scanline-rasterized into a tiny Cartesian bitmask.
Only cell centers inside a circle count: **8×8 has 52 active cells**, 6×6 has 32,
and 4×4 has 12. Outside cells are gray in the inspector and excluded from the
visibility denominator. For each triangle, the kernel computes affected rows,
finds the horizontal coverage span, forms bitmasks and ORs them into the hit's
coverage. Visibility is clearActive/activeCells. There are **no per-cell ray–
triangle or ray–plane intersection tests**, including numerical fallback, in
these raster kernels. Primary camera hits and secondary diffuse paths still
use the existing tracer.

**Raster batching** compares:

- **Independent surface hits:** 64 threads per workgroup, each independently
  traversing the cone/BVH and rasterizing its own map into private mask words.
- **8-triangle teams (default):** 8 threads per surface hit, sharing traversal and preparing
  up to 8 complete triangle masks together, then OR-reducing them. Teams can
  prepare up to 7 extra triangles when the current batch fully occludes a map.

The old **Projection batch** control applies to angular maps and is disabled
here. Image resolution, camera samples, shadow passes and diffuse samples keep
separate meanings. Shadow passes deterministically rotate the Cartesian raster
around the light axis, then average direct RGB; the inspector displays the last
pass. Completed maps are cached across diffuse/sample/bounce/profiling changes.
Mode/scheduling changes rebuild maps but retain geometry/BVH. Existing bounded
submission batching, cancellation and completion-only statistics are reused.
Persistent storage stays 96 bytes/pixel/camera, or 72 MiB at 512×384/four cameras.

Raster pipelines compile lazily for the selected grid and schedule, then are
shared by camera layers. Shadow-ray/angular startup does not compile raster
pipelines. First-use compilation contributes to cold setup wall time; the native
comparison below warms all selected variants before measurement. Disposal during
first-use pipeline compilation is checked separately.

This is a **compute-based rasterizer**; it does not create a graphics render pass
per surface point. Each candidate is clipped in 3D before projection against a
near plane and a flat cutoff at lightDistance−lightRadius. That cutoff deliberately
approximates the sphere's nearest face and can miss occluders just beyond it.
Cell-center coverage is binary with 1e-5 raster-coordinate edge tolerance; it is
not conservative whole-cell or fractional-area coverage. Overlap is a union.
Near-apex crossings are clipped; empty/degenerate polygons are discarded.

The experiment also approximates lighting: count clear cells, then multiply by
center-direction Lambertian lighting with inverse-square attenuation. A regular
perspective disk has unequal solid-angle weights, and the receiver cosine varies
across it; this first variant ignores those variations and can lose light near
the receiver's horizon. It is intentionally not expected to match the angular
or curved-emitter reference bit-for-bit. Blocker-normal refinement stays postponed.

Run `node spikes/webgpu-pathtracer/raster-check.mjs` for circular masks, independent
test-only ray references to the specified flat cutoff, clipping/union/order checks,
strategy equality and lifecycle checks. The runtime raster source is checked to
contain no ray-intersection calls. `raster-benchmark.mjs` exports
`compareRasterModes(scene,width=512,cameras=4)` for isolated native diagnostics.
It warms variants at 128×96 and alternates angular/hits/teams/angular/teams/hits
at the requested resolution. Image RMSE is against the finite angular reference;
strategy images must match exactly. A separate ray run uses 64×cameras progressive
samples; this has different camera sampling and does not establish equal quality.

Native Windows Chrome 157/NVIDIA Pascal diagnostic (2026-11-21), 512×384,
four camera samples, one shadow pass, 8×8 maps and direct-only lighting. Two
alternating observations per map variant after 128×96 warmup:

| Scene | Angular projection GPU | Raster independent hits GPU | Raster teams GPU | Rays:256-sample trace GPU |
| --- | ---: | ---: | ---: | ---: |
| Boxes | 145–166 ms | 71–74 ms | 159–160 ms | 185 ms |
| Tendrils preview | 0.732 s | 2.133–2.135 s | 0.602 s | 0.822 s |
| Tendrils full | 6.77–7.83 s | 22.84–24.73 s | 5.55–5.73 s | 2.18 s |

Teams are the **raster-mode default**, based on mesh behavior; independent hits
remain available and are faster on boxes. Overall default stays Shadow rays.
Full-detail team preparation wall time is 6.90–7.39 s versus angular 7.89–9.23 s.
This experiment improves dense-scene map preparation but does **not establish a
win over shadow rays**. The ray column excludes map setup because it has none;
ray mode uses 256 progressively jittered camera paths versus four fixed camera
hits with 52 light cells each for raster maps. These are explicit workload
comparisons, not equal-quality benchmarks. Some portable GPU tests ran concurrently
with the final native diagnostic; GPU timings and wall ranges are observational.

A clip fast path accepts triangles entirely within the depth slab and rejects
wholly outside triangles before invoking the polygon clipper. Remaining clipping,
coverage and weighting are unchanged. Before that fast path, full-detail teams
measured 6.39–6.52 s, versus independent hits 26.81–28.94 s; these separate runs are
not a controlled estimate of the fast path's isolated speedup.

Both schedules produce bit-identical images and deterministic rebuilds. Linear
RGBA readback RMSE against angular maps is approximately 0.00030/0.00036/0.00044
for boxes/preview/full, with maximum local channel differences 0.016/0.015/0.020.
Low aggregate error does not exclude missed thin shadows or near-light/horizon
artifacts. All 168 directed native coverage cases pass; clear/full/partial masks,
near-plane clipping, reversed geometry order, circle exclusions, degenerate/self/
behind-light cases, inside/on-light hits, pass averaging and the curved-emitter
approximation are exercised. Subsequent eight-sample/three-interaction diffuse
renders reuse maps and remain finite. Screenshot `/tmp/modeler-raster-fast-native.png`
inspected: full tendrils with teams, 52 active cells and gray excluded corners.

Results: `/tmp/modeler-raster-fast-native-result.json`; log
`/tmp/pathtracer-raster-fast-native.log`. Earlier baseline:
`/tmp/modeler-raster-baseline-native-result.json`. Portable coverage/lifecycle
log before the default decision: `/tmp/pathtracer-raster-fast-browser.log`.
Temporary files are ephemeral; the committed benchmark helper reproduces the
comparison without being loaded by the regular spike.

Final verification: full `npm run check` passes (733 tests/189 files, three
explicit browser-suite skips, all builds), plus dedicated spike strict tsc,
Biome and spec lint. Final lazy-pipeline raster suite passes 168 directed cases,
analytical cell-fraction lighting and six browser groups, including disposal
while a new grid pipeline compiles. Angular projection/batching passed 252 cases/seven groups before the lazy
startup change; the final resolution suite passes 84 cases/nine groups with its
30-second startup check retained. An eager-compilation startup timeout was fixed
in the implementation; test limits were not relaxed.

Final native smoke after lazy compilation passes 56 default-grid directed cases,
both schedules on all three scenes, cache reuse and full-detail 512×384 rendering.
Result `/tmp/modeler-raster-lazy-native-result.json`; screenshot
`/tmp/modeler-raster-lazy-native.png`. Logs `/tmp/pathtracer-raster-check-final.log`,
`/tmp/pathtracer-raster-lazy-browser.log`, `/tmp/pathtracer-raster-angular.log`,
`/tmp/pathtracer-raster-lazy-sizes.log`, `/tmp/pathtracer-raster-lighting.log`,
`/tmp/pathtracer-raster-lazy-native.log`.

## Experimental projected shadow maps

Select **Shadow mode → Occlusion maps** to try the optional alternative.
Start at **128×96 or 256×192, one Shadow pass**. **Shadow rays** remains the
default, with both Any hit and Closest hit reference traversal available.

**Map resolution** selects **4×4 (16 directions)**, **6×6 (36 directions)** or
**8×8 (64 directions, default)** per camera hit and shadow pass. This is independent
of image resolution.
4×4 reduces angular sampling and active shader threads, with the same shared
cone/BVH projection algorithm and per-cell energy normalization. Thin blockers
and narrow penumbras may be missed more often. More shadow passes refine the
estimate, but four 4×4 passes repeat candidate traversal four times; they are
not automatically equivalent in cost/quality to one 8×8 pass.

Changing map size rebuilds cached direct lighting and retains geometry/BVH.
Camera, shadow-pass and diffuse budgets remain independent. Ray/fallback modes
ignore map size and disable the control. The 8×8 sampler sequence is preserved.
Fixed per-hit result/hit buffers remain the same size, so choosing 4×4 does not
reduce cache memory. All sizes use one shared angular projection shader.

**Camera samples** (1/4/9/16, default 4) controls silhouette and surface-boundary
antialiasing independently of lighting. The initial pattern is a regular 1×1,
2×2, 3×3 or 4×4 grid, sampled at each stratum center. A 1×1 grid uses the pixel
center; it replaces the previous fixed seeded jitter in map mode. The rendering
pattern lives in `cameraSampleOffset` in trace.wgsl; camera-sampling.ts supplies
budget/flag packing and the matching inspector coordinates. Later patterns can
replace this boundary without redesigning caches or lighting integration.

**Shadow passes** (1/2/4/8/16, default 1) controls map refinement independently of
**Diffuse / path samples**. One shadow pass evaluates 16, 36 or 64 stratified light
directions per camera hit, according to map resolution. Multiple passes average their direct-light RGB;
diffuse sampling subsequently reuses that fixed mean without projecting geometry
again. For example, one shadow pass and 512 diffuse samples builds one map per
camera hit, not 512. One interaction isolates direct light; three add diffuse paths.

Every camera sample has its own primary hit, normals/albedo, cached shadow
result and diffuse paths. Camera samples hitting a box, floor or environment are
kept separate, then their fully shaded contributions are averaged equally in
linear RGB. With four camera samples and one shadow pass, each output pixel builds
four maps and reuses them during diffuse refinement; 128 diffuse samples gives
512 camera paths per pixel without additional map projections. Increasing
**Camera samples** now improves antialiasing; increasing diffuse samples alone
still does not. Regular grids can retain aliasing on fine/repeating features.
Ray/fallback modes retain progressive jitter and ignore/disable this camera
control, preserving the original ray-rendering behavior.

Completed maps survive changes to diffuse samples, bounces, profiling, batching,
shadow-ray traversal and explicit restart. Camera, scene/geometry, size, light,
radius, seed, camera count, map size or shadow-pass budget changes rebuild before use. A
matching cache can also survive ray/fallback mode switches. Maps replace primary direct lighting
for the existing single spherical light; secondary hits still use shadow rays.
Radius zero and disabled shadows use the original ray pipeline exactly;
`mapActive` exposes this distinction. Map mode requires BVH; the UI selects it,
and incompatible API settings reject atomically.

One 16-, 36- or 64-thread workgroup cooperates on each hit: one lane walks conservative
cone/BVH bounds, projects candidate triangles once, and broadcasts them to cells.
Cells evaluate projected coverage and ray-plane depth before the sphere's nearest
surface. Near-apex/edge cases use the shared per-triangle predicate, rather than
separate scene/BVH traversals per cell. Overlapping blockers form a union; a fully
blocked map permits early exit. Every diffuse pass adds cached direct RGB once
to accumulation while keeping its sample count correct.

**Projection batch** selects **1 triangle · reference**, **4 triangles** or
**8 triangles (default)** per cooperative projection round. This keeps the selected map
resolution and light directions intact. Batches gather candidates in the same
BVH order, prepare projections using several threads and test multiple triangles
between synchronization rounds. The scalar reference retains its one-triangle
loop. This setting is independent of **Batch shadow preparation**, which groups
GPU dispatches into submissions, and **Batch samples**, which groups diffuse work.

Changing projection batch rebuilds maps for a fresh comparison, retaining the
geometry/BVH and fixed per-hit cache storage. Diffuse-budget changes still reuse
completed maps. Ray/fallback modes ignore the setting and disable its control.
Statistics and the completion report show `mapTriangleBatch`. The inspector's
candidate count includes prepared triangles: a batch may prepare up to batchSize−1
extra triangles before noticing full-map occlusion, while masks/RGB remain equal.
Temporary workgroup scratch grows with the batch, so larger is not guaranteed to
be faster on every GPU. Normal-guided refinement remains postponed.

The logical 4×4, 6×6 or 8×8 grid uses radial-cosine and azimuth coordinates over
the light's solid angle, rather than uniformly spaced perspective pixels. Equal-solid-angle
weights include surface cosine, albedo/pi and sphere Le/PDF. Seeded stratified
offsets in dimensions 6/7 depend on pixel and **shadow-pass index**, independently
of diffuse samples. Cells share an epsilon-offset origin toward the light center.
This finite estimate can miss small blockers between cells; increasing diffuse
samples alone will not refine that estimate.

**Batch shadow preparation** defaults on, independently of **Batch samples**.
Every projection dispatch still contains at most 1024 hit-point workgroups.
Consecutive dispatches share a submission, targeting 20 ms, capped at 16 chunks
and at most twofold growth. Each camera/shadow pass starts with one chunk; batches
stop at the next 32-chunk timestamp boundary or exact final partial chunk.
GPU chunk intervals guide adaptation when usable, with submit-to-completion wall
time per chunk as fallback. Unknown/slow costs stay at one chunk. One submission
stays in flight; completion wait, yield and cancellation checks occur between
batches. Uniforms remain unchanged throughout each camera/shadow pass.

Uncheck **Batch shadow preparation** for the original one-chunk/one-wait/one-yield
reference. Changing this setting (`mapBatching`) deliberately rebuilds maps so
the next report measures fresh preparation in that mode. It does not change
camera/light samples, traversal order or output floats/masks. Diffuse settings
still reuse matching caches. This bounds scheduling growth, not the execution
time of a pathological dispatch; GPU timeouts are still possible.
Scratch allocates lazily: 64 bytes of hit data plus 32 bytes of results per pixel
**per camera sample**, plus small chunk/preparation uniforms. Each camera layer
uses separate storage buffers and shared pipelines/geometry, keeping individual
bindings below device limits. Four camera samples use 72 MiB at 512×384 or
288 MiB at 1024×768; sixteen at 1024×768 use 1152 MiB. Higher grids increase
both preparation/path work and memory. Shader/geometry/BVH resources are shared.
Interrupted builds are never accepted as complete caches.

After completion, **Inspect center pixel's cached map** or **Shift-click the
scene** to inspect the last shadow pass. Choose its camera sample in the inspector
selector. White means visible, dark blocked, blue inactive/no primary hit. Inspector
labels pixel, map size/cell count, camera index/subpixel offset, shadow pass, cache generation,
image revision and candidate count; RGB contains the mean of all shadow passes,
while mask/candidate count describes the last pass. API:

```js
await window.spike.render({shadowMode: 'occlusion-map', mapSize: 4, cameraSamples: 4, shadowSamples: 1, samples: 128});
await window.spike.readOcclusionMap(64, 48, 2); // backing pixel, zero-based camera index (default 0)
```

Invalid, inactive or stale inspection requests reject. Inspection is on demand;
measurement text updates only on completion. `stats().mapBuilds`, `mapPasses`
and `mapDispatches` are cumulative build/pass/actual projection-submission
witnesses. `mapSize`/`mapCells` report the angular grid and direction count.
`cameraPaths` counts completed paths per output pixel; `mapCacheBytes`
reports currently allocated hit/result scratch, including retained inactive caches.
`mapPreparation` reports work performed by the current render:
`reused`, `passes`, `submissions`, `chunks`, `batches`, `firstBatchChunks`,
`maxBatchChunks`, `wallMs`, `captureMs`, `projection` (GPU summary
per camera/shadow pass) and `invalidChunks`. A reused cache reports zero new setup work,
not its historical cost. `chunks` counts projection dispatches; `batches` counts
projection submissions, while `submissions` also includes camera capture.
Capture/projection timings are separate from diffuse
trace/combine timings. Projection GPU time sums individual chunk intervals,
excluding host waits/yields; diffuse batch adaptation excludes preparation.

## Spherical light sampling

For nonzero radius, sample directions uniformly within the sphere's visible
solid angle and trace a visibility segment ending at the nearest sphere surface.
Each surface interaction takes one new light sample per progressive pass;
sample dimensions 4/5 are independent of pixel jitter and diffuse scattering.
Partial visibility converges into a soft penumbra, without filtering the image.

The sphere emits uniformly outward with fixed total power. Existing RGB light
intensity I corresponds to point power 4*pi*I; for radius r the emitter radiance
is I/(pi*r*r). Solid-angle sampling weights each contribution by Le/pdf. The
implementation evaluates the combined weight as 2*I/(d*d*(1+cosThetaMax)), which
avoids dividing by tiny radii and approaches I/(d*d) as r approaches zero.
Larger radius changes the lighting distribution, not total emitted power.
The emitter is not visible geometry. Points on/inside the outward-only emitter
receive no direct light from it. Primary/secondary hits still concern scene
triangles only; radius changes do not regenerate/upload geometry.

## Verification

With existing library and wrapper dependencies installed:

```sh
npx tsc -p spikes/webgpu-pathtracer/tsconfig.json
node --import tsx spikes/webgpu-pathtracer/bvh-check.ts
node --import tsx spikes/webgpu-pathtracer/timing-check.ts
node --import tsx spikes/webgpu-pathtracer/scheduling-check.ts
node spikes/webgpu-pathtracer/check.mjs
node spikes/webgpu-pathtracer/map-check.mjs
node spikes/webgpu-pathtracer/camera-check.mjs
node spikes/webgpu-pathtracer/preparation-check.mjs
node spikes/webgpu-pathtracer/map-size-check.mjs
```

The browser check reuses the wrapper's installed Playwright and library Vite;
no new dependency is added. It requires a real WebGPU implementation, fails if
initialization is unavailable and exercises actual compute/render/readback.
It defaults to native NVIDIA Chrome; `MODELER_BROWSER=swiftshader` selects
software correctness coverage and `CHROME_PATH` overrides that software browser.
Screenshot output: `/tmp/modeler-pathtracer-spike.png`.

Triangle-projection batching experiment (2026-11-21): shared traversal,
projection and coverage helpers serve the scalar reference and batches 4/8.
Four/eight projection-preparation threads replace scalar preparation, and each
batch uses three synchronization points instead of two per candidate. All three
map resolutions retain their exact light sample sequence and lighting reduction.
Pipelines specialize both grid and triangle batch, compile once and are shared
across camera layers; no subgroup feature or higher GPU limits are requested.

Run the correctness/lifecycle check with:

```sh
node spikes/webgpu-pathtracer/projection-batch-check.mjs
```

It compares 14 fixtures × BVH/brute force × 3 map sizes × 3 triangle batches =
252 directed cases against independent any-hit rays. The extra fixtures exercise
partial final batches and bounded full-map early exit, with prepared-candidate
counts 2/4/8 proving that each path actually ran. Complete images and sampled
per-camera masks agree exactly; additional checks cover independent budgets,
validation atomicity, cache invalidation/reuse, seed determinism, profiling and
submission-batching modes, fallback, resize/scene replacement and cancellation/
disposal. No-timestamp devices are exercised separately.

Native timing comparison is reproducible in an isolated idle browser session:

```js
const { compareProjectionBatches } = await import('./projection-benchmark.mjs');
await compareProjectionBatches('tendrils', 512);
```

The helper warms each variant at 128×96, then alternates 1/4/8/1/8/4 at 512×384,
8×8 maps, four camera samples, one shadow pass and direct-only output. It verifies
bit-exact complete radiance and sampled masks, records GPU projection/setup-wall
times and checks subsequent diffuse changes reuse maps. Readbacks are outside
measured preparation. Timing is diagnostic, not a cross-hardware speed promise.

Native Windows Chrome 157/NVIDIA Pascal comparison (2026-11-21) passes all
252 directed references and exact full-image/mask comparisons on all three scenes.
Measured GPU projection time across two alternating runs per variant:

| Scene | 1 triangle reference | 4 triangles | 8 triangles |
| --- | ---: | ---: | ---: |
| Boxes | 175–258 ms | 151–152 ms | 140–141 ms |
| Tendrils preview | 1.03–1.24 s | 0.93–1.07 s | 0.90–1.00 s |
| Tendrils full detail | 12.42–15.39 s | 8.19–9.23 s | 8.03–8.32 s |

Full-detail preparation wall time changes from 13.28–16.29 s to 8.90–9.13 s
with batch8; complete images are bit-identical (max radiance delta0). Four camera
samples/one shadow pass still use 72 MiB of cache, and subsequent eight-sample,
three-interaction diffuse renders reuse maps and produce finite output. Based on
these results, **8 triangles is now the default projection batch**. Map resolution
stays **8×8 (64 directions)**. The two controls have separate meanings.
First large-image runs may include cold-cache/clock effects; these headless
ranges justify the local default but are not controlled cross-device benchmarks.
The scalar/4-triangle options remain available for other adapters.
Evidence: `/tmp/pathtracer-triangle-browser.log`, `/tmp/pathtracer-triangle-native.log`,
`/tmp/modeler-triangle-native-result.json`. Screenshot
`/tmp/modeler-triangle-native.png` inspected (last measured variant was batch4).

Final-default validation: full `npm run check` passes (733 tests/189 files;
three explicit browser-suite skips, all builds), plus dedicated strict spike
TypeScript/Biome/spec lint. The final projection suite passes all 252 references
and seven browser groups; existing map-size suite passes 84 references/nine groups;
existing map suite passes 28 references/16 groups with the new default. Logs:
`/tmp/pathtracer-triangle-check.log`, `/tmp/pathtracer-triangle-browser-final.log`,
`/tmp/pathtracer-triangle-size.log`, `/tmp/pathtracer-triangle-maps.log`.

6×6 extension (2026-11-21): Map resolution also offers 6×6 with 36 actual
invocations/directions through the same shared shader. It uses 1/36 weighting,
all 32 bits of the first mask word and the low four bits of the second; the upper
28 bits stay clear. Inspector backing size/readback track the 6×6 grid. The
8×8 default and independent camera/shadow/diffuse budgets are retained, and cache
memory stays fixed. Normal-guided fractional coverage/refinement is postponed.

All three sizes pass the independent visibility/lighting fixtures (12 shapes ×
BVH/brute force × three sizes = 72 cases). Full-mask packing explicitly checks
all 36 bits. The browser check exercises 6×6 selection, two-word readback, cache
invalidation/reuse, multi-camera/shadow budgets, batch/profiling equivalence,
resize/scene replacement, fallback, no-timestamp rendering and cancellation.
Full `npm run check`, dedicated strict spike typecheck and Biome pass.
Native Windows Chrome 157/NVIDIA Pascal also passes all 72 reference cases,
6×6 boxes/preview/full scenes and cached-map reuse after diffuse-budget changes.
Full-detail tendrils renders finite output at 512×384 with four camera samples,
one shadow pass, eight diffuse samples and three surface interactions; inspected screenshot
`/tmp/modeler-six-native.png`. Cache memory remains 72 MiB at these settings.
This is correctness evidence, not a controlled speed comparison between sizes.
Logs: `/tmp/pathtracer-map-six-browser.log`, `/tmp/pathtracer-map-six-check.log`,
`/tmp/pathtracer-map-six-native.log`; native result `/tmp/modeler-six-native-result.json`.

Initial 4×4/8×8 map-resolution extension (2026-11-21): 4×4 and 8×8 share one
projection shader, specialized to actual workgroups of 16 and 64 invocations.
Cell coordinates, remaining-cell count, reduction and radiance normalization use the selected
size. The 32-byte output ABI keeps two mask words; 4×4 clears the unused upper
48 bits. Inspector backing dimensions/labels and readback cell count follow size.

Both sizes pass independent any-hit references for 12 directed fixtures in BVH
and brute force (48 cases total), including multi-pass lighting means, endpoint
clipping, full/partial occlusion and unused-bit clearing. A fixed thin strip is
hit by the 8×8 sampling pattern and missed by 4×4, demonstrating the tradeoff.
Focused browser checks cover selector/inspection, invalid sizes, cache reuse and
8×8 round trips, camera/shadow budgets, profiling/batching/fallback, resize/scene
replacement and interruption/disposal. Evidence:
`/tmp/pathtracer-map-size-browser.log`, `/tmp/pathtracer-map-size-maps.log`,
`/tmp/pathtracer-map-size-camera.log`, `/tmp/pathtracer-map-size-check.log`.

Native map-size diagnostic (2026-11-21): Windows Chrome 157/NVIDIA Pascal passes
all 48 directed cases. A thin strip blocks one 8×8 cell and zero 4×4 cells.
All three scenes render finite at both sizes, with bit-exact repeated-size
round trips. At 512×384/four cameras/one shadow pass/direct-only, two alternating
8/4/8/4 runs after warmup measured:

| Scene | 8×8 projection GPU | 4×4 projection GPU | 8×8 setup wall | 4×4 setup wall |
| --- | ---: | ---: | ---: | ---: |
| Boxes | 180–191 ms | 105–106 ms | 419–423 ms | 353–360 ms |
| Tendrils preview | 1.26–1.46 s | 0.80–0.97 s | 1.52–1.77 s | 1.05–1.33 s |
| Tendrils full detail | 12.90–17.17 s | 8.18–8.41 s | 13.96–18.41 s | 9.21–9.47 s |

These are headless diagnostic ranges, not a controlled benchmark or fourfold
speedup claim. Whole-image RGB RMSE against the finite 8×8 reference was roughly
0.00060/0.00080/0.00100 for boxes/preview/full. Low aggregate differences do not
rule out locally missed thin shadows; 8×8 is not a ground-truth solution either.
Scratch remained 72 MiB at both sizes. The inspector showed 16 cells at 4×4.
Owned browser/profile/server closed. Result/screenshot:
`/tmp/modeler-host-chrome-map-size-result.json`, `/tmp/modeler-map-size-native.png`.

Full npm run check passes (733 tests, three explicit browser-suite skips), as do
spike strict TypeScript/Biome/spec lint. The nine new size-browser groups, updated
24-case default-size map fixture/16 map-browser groups and eight camera fixtures/
nine camera-browser groups pass. The sampling-pattern change is confined to
selecting 4×4; 8×8 retains the previous cell sequence and round-trip radiance.

Adaptive preparation extension (2026-11-21): CPU policy tests cover growth,
20 ms budget, 16-chunk cap, first/unknown/slow estimates, query boundaries and
exact partial batches. Real WebGPU checks cover lit-scene bit-exact radiance and
per-camera masks, fresh UI reference comparisons, cache reuse, input validation,
interruption and disposal. A cheap missed-surface GPU fixture exercises 48-chunk
full/partial query windows, with and without timestamp support. SwiftShader's
minimum dispatch costs ~45–50 ms here, so retaining one chunk is correct;
native hardware verification separately requires observed multi-chunk batches
and fewer submissions. Do not increase the renderer budget to force a software
adapter to batch. Evidence: `/tmp/pathtracer-prep-browser.log`,
`/tmp/pathtracer-prep-check.log`, `/tmp/pathtracer-prep-maps.log`.

Native preparation diagnostic (2026-11-21): Windows Chrome 157/NVIDIA Pascal
passes the required real multi-chunk witness with and without GPU timestamps:
97 reference submissions become 21 adaptive, with 16 chunks at the maximum.
For all three scenes at 512×384/four cameras/one shadow pass/one direct-only path
sample, two alternating reference/adaptive comparisons after warmup produce
bit-exact radiance (max delta 0) and zero invalid chunk timings. All 768 projection
dispatches remain; only grouping changes:

| Scene | Reference submissions | Adaptive submissions | Reference setup wall | Adaptive setup wall |
| --- | ---: | ---: | ---: | ---: |
| Boxes | 772 | 92 | 2.61–2.63 s | 0.40–0.46 s |
| Tendrils preview | 772 | 124–127 | 2.76–3.07 s | 1.24–1.38 s |
| Tendrils full detail | 772 | 390–391 | 14.57–22.47 s | 12.64–14.52 s |

These are headless diagnostics, not a controlled foreground benchmark. Full-detail
GPU projection varied from 12.22–20.26 s reference to 11.47–12.88 s adaptive, so
its wall-time range does not establish a reliable speedup. Boxes/preview show
reduced scheduling overhead; full detail remains dominated by projection work.
Owned browser/profile/server closed. Screenshot inspected:
`/tmp/modeler-prep-native.png`; result:
`/tmp/modeler-host-chrome-prep-result.json`.

Verification: full npm run check passes (733 tests, three explicit browser-suite
skips), dedicated spike tsc/Biome and CPU timing/scheduling checks pass. Six new
preparation-browser groups, 22 map fixtures/16 map-browser groups and eight camera
coverage fixtures/nine camera-browser groups pass. The old exact submission
witnesses explicitly select the one-chunk reference. New checks separately cover
the adaptive path; no assertion budget was relaxed to force batching.

Camera supersampling extension (2026-11-20): eight actual-GPU fixtures exercise
all four grids, surface/environment coverage and front/background surface
ownership. They verify analytical covered-sample counts (0/1/2/4 in grids with
1/4/9/16 samples), independent per-hit shadows, linear RGB resolve and exactly
one accumulation count per diffuse round. Browser checks cover camera selection,
per-camera inspection, independent budgets, cache invalidation/reuse, indirect
refinement, profiling/batching equivalence, resize, fallback and interruption/
disposal while changing layer count (nine groups). All 22 directed map fixtures,
16 map-browser groups, 30 original ray-browser regression groups and full npm run
check pass (733 tests, three explicit browser-suite skips). Dedicated spike
TypeScript/Biome and CPU timing checks pass. Logs:
`/tmp/pathtracer-camera-browser.log`, `/tmp/pathtracer-camera-maps.log`,
`/tmp/pathtracer-camera-regression.log`, `/tmp/pathtracer-camera-check.log`.

Native Windows Chrome 157/NVIDIA Pascal passes all eight coverage fixtures,
boxes at 512×384 with one/four camera hits, per-camera inspection and diffuse
cache reuse. Full-detail tendrils at 512×384, four camera samples, one shadow pass
and eight diffuse samples completes with finite radiance, no invalid timestamps
and no device loss. Its cache used 772 preparation submissions, ~13.50 s host
setup / 8.82 s summed GPU projection in this single headless diagnostic under
concurrent software/CPU tests. These are not controlled speed comparisons or
GPU-timeout guarantees. The native screenshot was inspected:
`/tmp/modeler-camera-native.png`; result:
`/tmp/modeler-host-chrome-camera-result.json`. Owned browser/profile/server closed
after probing.

Independent shadow refinement/cache verification, before camera grids (2026-11-20): 22 directed
GPU fixtures pass, now also comparing two-pass averaged direct RGB to independent
reference values and checking that inspection retains the last pass's mask.
All 16 focused browser groups pass: sample-count/dispatch independence, direct-
only invariance, evolving indirect paths, cache invalidation and deterministic
rebuild, profiling/fallback behavior, inspection, geometry reuse and interruption
of preparation between chunks. A feature-disabled page verifies maps without
GPU timestamps. All 30 existing browser regression groups and full npm run check
(733 tests, three explicit browser-suite skips) also pass, as do dedicated spike
TypeScript/Biome and CPU timing checks. Logs: `/tmp/pathtracer-shadow-cache-browser.log`,
`/tmp/pathtracer-shadow-cache-regression.log`, `/tmp/pathtracer-shadow-cache-check.log`.

Native Windows Chrome 157/NVIDIA Pascal passes the fixtures and cache checks on
all three scenes. Raising direct-only path samples from 1 to 32 caused zero new
map dispatches and maximum RGB deltas below 4e-7; changing to three interactions
also reused the cache. Full-detail tendrils at 512×384, one shadow pass, three
interactions and 32 path samples completed without device loss in this run.
Preparation used 193 submissions (capture + 192 map chunks), taking ~5.73 s host
wall time / 4.98 s projection GPU time, followed by ~0.85 s GPU trace work across
32 paths. This is a single headless diagnostic under concurrent CPU testing,
not a controlled speed comparison or a guarantee against future GPU hangs.
Owned browser/profile/server closed. Native screenshot inspected:
`/tmp/modeler-shadow-cache-native.png`; result:
`/tmp/modeler-host-chrome-shadow-cache-result.json`.

Original per-sample projected-map verification, before caching (2026-11-20): 22 directed GPU cases (11 fixtures in
BVH and brute-force reference modes) match 64 independent any-hit visibility
queries and their lighting contributions. Cases cover clear/full/partial masks,
overlap, blockers behind/inside the light, curved sphere endpoints, degenerate
triangles, near-apex projections, self hits and seeded mixed geometry. Two hit
points produce distinct maps concurrently. A full blocker uses two shared
candidate triangles versus 96 independent reference triangle tests; counters are
test-only. These counts demonstrate sharing, not a rendering speedup.

All 12 focused browser groups and the existing 30 regression groups pass on
Chromium/SwiftShader. Checks include deterministic finite images, reference
energy, exact point-light/shadows-off fallback, secondary interactions, inspector
button/Shift-click, stale inspection rejection, profiling independence, camera/
geometry reuse, resizing, scene replacement and disposal. Full npm run check
passes (733 tests, three explicit browser-suite skips), as do dedicated spike
TypeScript/Biome and CPU timing checks. Logs: `/tmp/pathtracer-maps-browser.log`,
`/tmp/pathtracer-maps-regression.log`, `/tmp/pathtracer-maps-check.log`.
Screenshot: `/tmp/modeler-occlusion-map.png`.

Native Windows Chrome/NVIDIA Pascal also passes the 22 directed cases and finite
map renders of all three scenes. A small diagnostic at 128×96, one interaction,
radius 0.8 compared 64 ray samples against one map sample (64 light cells):

| Scene | 64 ray samples: GPU trace | One map sample: projection only |
| --- | ---: | ---: |
| Boxes | 5.05 ms | 3.47 ms |
| Tendrils preview | 46.20 ms | 37.03 ms |
| Tendrils full detail | 60.23 ms | 377.82 ms |

This is not an equal-quality or controlled benchmark: rays get 64 camera samples,
while a map gets one, and the map column excludes trace/combine costs. It shows
that dense-scene projection is currently costly; no general performance benefit
is established. Projection dominated a 256×192 preview too (~107 ms/sample).
Cone candidate quality, per-candidate synchronization and primary antialiasing
versus light sampling deserve separate measurement before wider adoption.
Owned browser/profile/server were closed; native evidence/screenshot:
`/tmp/modeler-host-chrome-map-result.json`, `/tmp/modeler-map-native.png`.

Sidebar layout (2026-11-20): focused Chromium/WebGPU smoke checks pass at
1440x1100, 768x1024 and 390x844, covering relative control/canvas placement,
overflow, resolution/shadow controls, radius slider, mouse orbit/reset and
unchanged backing size across CSS viewport changes. Desktop/mobile screenshots
were inspected: `/tmp/modeler-spike-sidebar-desktop.png` and
`/tmp/modeler-spike-sidebar-mobile.png`. Full npm run check passes (733 tests,
three explicit browser-suite skips). Logs: `/tmp/modeler-sidebar-smoke.log`,
`/tmp/pathtracer-sidebar-check.log`. This HTML/CSS-only change adds no runtime
or shader behavior; the earlier 30-group traversal evidence follows below.

Early-exit verification (2026-11-20): all 30 Chromium/SwiftShader browser groups
pass, including directed visibility and early-return witnesses, seeded
any-hit/reference comparisons for point/sphere lights, diffuse paths and all
three scenes, selector-driven resets, geometry/BVH reuse and invalid-mode
rejection preserving state. Full npm run check passes (733 tests, three explicit
browser-suite skips), along with spike tsc/Biome. Logs:
`/tmp/pathtracer-any-hit-browser.log`, `/tmp/pathtracer-any-hit-check.log`.

Early-exit native diagnostic (2026-11-20): Windows Chrome 157 with the forced
high-performance flag selected NVIDIA Pascal (GTX 1050 Ti Max-Q). All 13 directed
segments passed in BVH and brute-force modes. The layered-ray witnesses counted
two triangle tests for any-hit versus four for BVH closest-hit and 33 for brute
force. Seeded any-hit/reference radiance matched exactly (max delta 0) for boxes
and both tendrils presets, with no invalid GPU timing groups.

At 512x384, 128 samples, three interactions and light radius 0.5, short warmups
preceded closest/any/any/closest runs. Measured GPU trace totals were:

| Scene | Closest-hit range | Any-hit range |
| --- | ---: | ---: |
| Boxes | 349.70–370.21 ms | 332.40–332.66 ms |
| Tendrils preview | 2267.09–3180.46 ms | 2106.46–2251.62 ms |
| Tendrils full detail | 8277.46–17272.08 ms | 7888.70–9382.92 ms |

These are headless diagnostic observations, not a controlled foreground
benchmark. The boxes results are encouraging; tendrils variation is too large
to establish a reliable speedup, and averaging those runs would be misleading.
The triangle-test counter is test-only and absent from these renderer timings.
Owned browser/profile/server were closed. Ephemeral evidence:
`/tmp/modeler-host-chrome-any-hit-result.json`.

Completion-only reporting (2026-11-20): all 27 browser groups pass. A
MutationObserver verifies no measurement output mutations during a 35-sample
render and exactly one final write per output after stale reports are cleared.
The full repository check passes (733 tests, three explicit browser-suite skips),
as do spike typecheck/Biome and CPU timing checks. The cadence comparison now
explicitly brings its renderer to the foreground and warms it before measuring;
its submission/refresh reduction assertions are unchanged. An initial run hit
that timing-sensitive assertion, while isolated foreground runs used 8–10
batches for 35 samples. Logs: `/tmp/pathtracer-final-report-browser.log`,
`/tmp/pathtracer-final-report-check.log`. No new hardware speedup claim is made.

Adaptive preview extension (2026-11-20): all 26 browser groups pass, including
native-resolution compositor pixels against the CPU exposure/sRGB mapping,
adaptive/reference radiance and display equivalence, exact partial budgets,
fewer submissions/refreshes on a cheap scene, camera replacement during active
batching, scene/resize reuse and explicit rejection when disposing an active
render. The cheap 35-sample software fixture completed in eight work batches
and four previews; its replacement revision completed exactly 17 samples.
CPU scheduling/timing checks, dedicated spike tsc/Biome and full npm run check
pass (733 tests, three explicit browser-suite skips). The direct WebGPU-to-2D
canvas copy in this Chromium returned empty pixels despite a correct screenshot;
display tests therefore read actual compositor screenshots at backing resolution.

Native NVIDIA comparison: Windows Chrome 157, forced high-performance flag,
512x384, 128 samples, three interactions, radius 0.5, GPU profiling enabled.
After short warmups, modes ran in the order reference/adaptive/adaptive/reference.
All three scenes had exactly matching reference/adaptive radiance (max delta 0)
and no invalid GPU timing groups. Counts for the two adaptive runs were:

| Scene | Reference submissions/previews | Adaptive submissions/previews | Largest adaptive work batch |
| --- | ---: | ---: | ---: |
| Boxes | 128 / 128 | 22 / 7 | 8 |
| Tendrils preview | 128 / 128 | 65 / 33 | 2 |
| Tendrils full detail | 128 / 128 | 128 / 128 | 1 |

Boxes elapsed times were 678–764 ms reference versus 396–398 ms adaptive.
Preview/full-detail GPU trace times varied substantially between runs, so these
results do not establish a reliable speedup for either tendrils scene. The full
scene's adaptive sample cost exceeded the 50 ms work/refresh target, correctly
retaining one sample per submission/preview. This is a headless diagnostic,
not a controlled foreground benchmark. Owned browser/server were closed.
Ephemeral evidence: `/tmp/modeler-host-chrome-batching-result.json`,
`/tmp/pathtracer-batching-browser.log`, `/tmp/pathtracer-batching-check.log`.

Initial timing extension, before adaptive batching (2026-11-20): all 23 browser
groups passed on Chromium/SwiftShader,
including GPU timestamps, a 35-sample full/partial batch sequence, profiling
on/off pixel equivalence, revision reset, resize retention, feature-disabled
rendering and disposal during refinement. The CPU timing check covers percentile
math, bigint timestamp subtraction, valid zero intervals and rejected
nonmonotonic groups. Dedicated spike tsc/Biome and the full library check pass
(733 tests; three explicit browser-suite skips). Software-adapter timings are
correctness evidence only.

Native Windows Chrome 157 with `--force-high-performance-gpu` selected
nvidia/pascal (GTX 1050 Ti Max-Q) and measured all samples with no invalid groups.
Before adaptive batching/display separation, at 512x384, 128 samples, three
surface interactions and radius 0.5:

| Scene | GPU trace total | GPU presentation total | Refinement elapsed |
| --- | ---: | ---: | ---: |
| Tendrils preview | 2346.98 ms | 1.64 ms | 2743.90 ms |
| Tendrils full detail | 5082.64 ms | 1.38 ms | 5833.60 ms |

This single headless diagnostic sequence was not an isolated, repeated benchmark;
the software correctness suite was also running. It suggests investigating the
tracing kernel before the presentation draw. It does not distinguish traversal
from shading or establish a speedup. Four timing readbacks took 1.7/2.9 ms total
host wall time respectively, excluding other instrumentation costs. Ephemeral
evidence: `/tmp/modeler-host-chrome-timing-result.json` and
`/tmp/pathtracer-timing-browser.log`.

2026-11-19 initial evidence: strict spike typecheck and all nine browser check groups
pass on Chromium/SwiftShader, including actual compute output and GPU readback.
The full library check also passes (733 tests, three explicit browser-suite
skips). With the fixed 16-sample, seed 7 fixture, summed linear RGB was 6053.37 for
direct shadowed lighting, 6189.72 without shadows and 7186.17 with three surface
interactions. These are experiment diagnostics, not approved image oracles or
cross-device numeric promises. Orbit/reset and sampling changes retain one
geometry upload. The screenshot was inspected for scene visibility and layout.

Soft-shadow extension: all 13 browser groups pass, adding actual penumbra width,
sphere-light repeatability, tiny-radius convergence, validation and the native
radius slider. In the fixed 128x96 fixture, lower-half pixels with 10–90% direct
visibility increased from 62 for the point light to 271 for radius 0.8. These counts
are diagnostic evidence for this scene, not general shadow-width promises.
The updated screenshot was inspected for the broader shadow and working slider.

BVH/scene extension: the CPU reference check compares 1,000 rays through 2,000
triangles, including degenerate triangles, parallel directions and finite shadow
segments; it also verifies deterministic construction, coverage and forward
escape links. All 17 WebGPU browser groups pass, including matched BVH/brute-force
pixels on boxes and the preview tendrils, full-detail rendering, rapid scene
replacement, reproducible resets and BVH reuse. Full tendrils plus studio uses
262,143 nodes. Chromium/SwiftShader is correctness evidence only; build/render
wall times do not establish physical-GPU speedups. The full-detail screenshot
was inspected: `/tmp/modeler-pathtracer-tendrils.png`.

Resolution extension adds browser checks for higher sizes through 1024x768,
native selection, finite readback at the chosen dimensions, camera-preserving
round trips, unchanged upload/BVH counts, invalid-size rejection and rapid
scene/resolution replacement. The default page is checked at 512x384 separately
from the low-resolution numerical fixtures.

## Host Windows smoke test

Host Windows hardware smoke test (2026-11-20): Windows Chrome 157.0.8103.79
successfully rendered/read back eight samples of the 128x96 boxes fixture on
the Intel gen-9 adapter, with isFallbackAdapter=false. Chrome system information
identified Intel UHD Graphics 630 and also listed NVIDIA GTX 1050 Ti Max-Q; the
default WebGPU adapter for this run was Intel. This is a native hardware smoke
test, not a full run of the 20-group browser suite or a comparative benchmark.

The probe used the host chrome.exe through Windows PowerShell/CDP with a unique
temporary user-data directory, no SwiftShader flags, and a temporary WSL Vite
server. The owned browser/server were closed afterward. Windows Node was not
found on PATH; direct Linux Playwright launch of chrome.exe was not established.
The existing check.mjs still forces SwiftShader, even with CHROME_PATH set;
host hardware testing needs the native launch/CDP path rather than only changing
the executable. The ephemeral result was /tmp/modeler-host-chrome-result.json.

A second isolated native probe requested powerPreference='high-performance'
before the spike acquired its adapter. It still selected Intel gen-9 with
isFallbackAdapter=false and produced the same finite smoke-test radiance.
The preference is a hint, not selection by GPU model. Windows Graphics Settings
can assign a high-performance GPU to chrome.exe; no Windows/NVIDIA preferences
were changed by either probe. The second ephemeral result was
/tmp/modeler-host-chrome-high-performance-result.json. Which policy/driver choice
prevented NVIDIA selection was not established.

A third native probe explicitly launched Chrome with
`--force-high-performance-gpu`, matching the owner's enabled chrome://flags
option in the isolated temporary profile. WebGPU selected nvidia/pascal with
isFallbackAdapter=false; SystemInfo identified NVIDIA GeForce GTX 1050 Ti with
Max-Q Design. The same eight-sample 128x96 boxes render completed with finite
nonzero radiance. This verifies hardware selection with the flag, without
inspecting the owner's personal browser session or changing OS preferences.
The owned browser/server were closed; ephemeral evidence is
/tmp/modeler-host-chrome-forced-result.json. No comparative benchmark was run.

## Limits and questions to measure next

- BVH construction is CPU-only and synchronous. No SAH, GPU construction,
  near-first traversal, persistent scene cache or BVH refit is implemented.
- No retained-bone animation/refit, dynamic topology, material system, glass,
  mesh-emitter sampling, denoising, production capture or recovery.
- Only bone-zero static geometry and the first authored light are used;
  render dimensions follow the explicit selector rather than automatic DOM resizing.
- The asynchronous readback hook is for sequential experiment checks, not the
  concurrent snapshot-safe capture required by SPEC-0130.
- Elapsed times include scheduling and submission/fences. Optional GPU pass
  timestamps measure a narrower interval and do not establish interactive FPS.
- The single-kernel transport loop is a starting experiment, not a decision
  against staged/wavefront processing. Compare alternatives after BVH work.

Do not promote this code into src/. Record findings, settle the production
specification decisions, and implement through the approved tagged-test workflow.


Startup diagnostics (2026-11-25): HTML dynamically imports and awaits exported
start(), so entry/dependency import failures reach the existing visible error
field. Initialization status distinguishes adapter/device/shader/scene stages.
No retries or arbitrary GPU timeout. If an existing dev tab stays at Preparing
WebGPU after an update, hard refresh first; a fresh browser session on the live
5175 server completed512×384/32samples on NVIDIA Pascal with no error. Stale modules
are a possibility, not a confirmed cause of the reported stall. startup-check.mjs
passes abort-entry/dependency cases; native evidence /tmp/hemi-live-fixed.{json,log}.


### Specular connections experiment (2026-11-28)

Under **BVH normal-guided mirrors**, choose **Specular connections · planes +
BALL** as the mirror lighting strategy. Try the **BALL · analytic mirror sphere**
scene with one or two mirror candidates. The default Additive strategy and the
planar Replacement control remain available. Existing targeted/ordinary diagnostic
views work with this strategy.

Planes reuse the existing virtual-light sampler. Native mirror BALLs connect each
diffuse receiver to a sampled emitter-surface point through an exterior specular
point, with curvature-aware area-to-solid-angle weights and exact segment
visibility. Uniform target selection and averaging include failed proposals;
matching ordinary single-mirror emitter paths are replaced independently of
success. Up to eight plane/BALL targets are selected; unsupported targets retain
ordinary sampling. Point emitters and spheres touching/overlapping the emitter
also retain ordinary sampling. This does not solve curved triangle meshes or
mirror chains. See [the design and weighting](docs/specular-connections.md).

Focused checks: `node --import tsx
spikes/webgpu-pathtracer/mirror-replacement-data-check.ts`,
`CHROME_PATH=/usr/bin/chromium-browser node
spikes/webgpu-pathtracer/specular-connection-regression.mjs` and
`CHROME_PATH=/usr/bin/chromium-browser node
spikes/webgpu-pathtracer/specular-connection-check.mjs`. Browser checks require a
WebGPU-capable Chrome; the shared harness defaults to NVIDIA. No full test suite is needed
for this isolated spike.


The optional **Suppress untargeted single-mirror light** checkbox discards ordinary
single-mirror emitter hits outside the replacement table as well. This reduces
outliers from the other 56 spheres in the 64-BALL scene by losing their reflected
light; it does not increase target coverage. Targeted lighting is preserved.
Combine with **Suppress chained mirror light** for longer mirror paths. Both
controls default off, remain effective at budget zero and are ignored by Additive
and other indirect modes. Focused check:
`CHROME_PATH=/usr/bin/chromium-browser node spikes/webgpu-pathtracer/mirror-suppression-check.mjs`.

## Automated browser rendering

Browser tests and rendering assessments default to isolated Windows Chrome with
native NVIDIA hardware, controlled from WSL through Playwright/CDP. The launcher
uses `--force-high-performance-gpu`, verifies the default WebGPU adapter is NVIDIA
and nonfallback, and logs the browser version and adapter. Missing prerequisites
fail with an actionable error; hardware tests never silently switch to software.

Windows Chrome and WSL PowerShell interop are required. Override the Windows
executable with `WINDOWS_CHROME_PATH` and the WSL PowerShell executable with
`MODELER_POWERSHELL_PATH` if needed. Test profiles, processes and Windows download
files are isolated and removed on teardown; personal Chrome profiles are unused.

Use `MODELER_BROWSER=swiftshader` explicitly for the previous Linux software
profile. `CHROME_PATH` only overrides that profile's browser executable. The
wrapper suite, library browser CLI fixtures, production pathtracer GPU suites and
sphere assessment share this configuration. This changes automation defaults;
the application retains its renderer selection controls.
