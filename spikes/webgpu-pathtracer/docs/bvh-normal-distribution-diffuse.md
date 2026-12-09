# BVH normal-distribution maps for indirect diffuse light

Design proposal · 2026-11-26 · owner confirmed the interpretation and authorized
the isolated experiment on 2026-11-26. Production specifications remain Draft.

## Owner clarification and current direction

The owner clarified that the intended initial design stores **material colour and
area**, not precomputed outgoing radiance. The current default normal-map lighting
mode therefore computes stochastic illumination at the actual indirect hit at
render time. The image sample budget remains adjustable and controls diffuse and
area-light convergence. The historical baked-radiance prototype is retained as a
comparison; its roughly 30-second source-light bake is not part of material mode.

For each bin store A=sum(area) and C=sum(area*materialColour). At a sampled diffuse
hit y, choose a spherical-light sample and use its direction l, RGB/PDF factor E
and visibility V at y. For v pointing toward the receiver, evaluate:

```text
q_b = max(dot(n_b, v), 0)
c_b = max(dot(n_b, l), 0)
L = (E * V / pi) * sum(C_b * q_b * c_b) / sum(A_b * q_b)
```

The source albedo is already included in C. Existing path throughput is applied
once by the terminal transport hook. Every image sample gets fresh stochastic
lighting; no secondary shadow or radiance value is frozen in this mode. It shares
y's lighting/visibility across the normal distribution, retaining the explicitly
biased cluster approximation. GPU normal-lighting bake dispatches and data
readbacks are absent. Material summaries survive lighting/seed/shadow edits;
geometry, material, grid and cluster changes rebuild them. The four fixed CPU
colour quadrature locations contain no radiance computations.

The remaining sections record the evolution and the earlier baked prototype;
current controls and measurements appear in the [spike README](../README.md).

## Proposed mirror extension with reflectivity-weighted normal bins

Recorded 2026-11-27 at the owner's request. This is a proposed follow-up, not an
implemented feature or authorization to change the renderer. The current diffuse
normal-map mode still excludes mirrors and retains exact mirror paths. The later
[normal-guided specular experiment](bvh-normal-guided-specular-proposals.md) builds
separate mirror-only summaries to propose rays; it does not implement the filtered
mirror-radiance estimator described in this section.

### Material quantities to accumulate

Augment each normal bin with an area-weighted reflectivity sum:

```text
A_b = sum_i area_i
R_b = sum_i area_i * r_i
D_b = sum_i area_i * (1 - r_i) * diffuseColour_i
M_b = sum_i area_i * r_i * mirrorTint_i
```

Here r is a material mixture weight in [0,1]. A fully reflective triangle has
r=1 and contributes the same amount to R as to A, as proposed. R/A describes the
reflective area fraction. D and M are RGB sums for the diffuse and specular parts;
white mirrors can initially use scalar R in place of M. A perfect reflector has
unit tint; a fully specular tinted/absorbing material can have r=1 with tint below
one. Separating mixture weight from tint avoids counting reflectivity twice.

Use the same oriented-side convention as the diffuse summaries. Do not include
full diffuse colour as well as full mirror reflectance for the same surface:
D includes the diffuse fraction (1-r). Neither quantity contains precomputed
lighting, and changing lights does not require rebuilding it. This initial
material model postpones angle-dependent Fresnel and more general roughness.

The current DSL spike distinguishes diffuse and mirror materials rather than
exposing continuous r. Initially these map to 0 and 1. The general notation records
a possible future extension; it does not introduce new DSL syntax.

### Directional mirror evaluation

The diffuse cosine formula cannot be applied to R as though it were another
albedo channel. For a source hit y and direction v toward the previous receiver,
a normal n reflects the viewing ray into:

```text
w(n,v) = reflect(-v, n)
```

An ideal mirror returns incoming radiance along that direction, modulated by its
reflectance. This is the directional specular case described in
[PBRT's Specular Reflection and Transmission](https://pbr-book.org/4ed/Reflection_Models/Specular_Reflection_and_Transmission).
For the first experiment, evaluate only the spherical emitter reached after one
lighting-side mirror reflection. Its emitted radiance and obstruction along w
supply the mirror term. Do not reuse diffuse `radianceOverPdf * cosine / pi`:
that estimator has different sampling and units from evaluating an ideal mirror's
reflected emitter radiance.

Retaining the existing projected-area approximation, a conceptual cluster mean is:

```text
q_b(v) = max(dot(n_b, v), 0)
P(v)   = sum_b A_b * q_b(v)
L_m(v) ≈ sum_b q_b(v) * M_b * H_b(y,v) / P(v)
```

H is RGB incident radiance, including visibility, averaged over the represented
mirror-normal distribution within that bin. Products involving M and H are
componentwise. This formula uses bin-center q; an implementation must explicitly
derive any refinement that also varies projected area within the bin, rather
than adding the same cosine factor twice. The existing receiver path throughput
is applied once outside this estimate.

### Fractional light coverage is the important experiment

Testing only each bin's center normal would be fragile. A small spherical light
may lie between represented reflection directions, giving zero for an entire bin;
a slight direction change may then turn its whole contribution on. Reflectivity
weights alone do not solve that problem.

Instead, estimate the fraction of the bin's normal distribution whose reflected
rays reach the emitter. With constant emitter radiance and no obstruction, H is
that fractional coverage multiplied by emitter radiance. With obstruction, it
also includes visibility over the covered directions. This can replace rare,
intense contributions by a smoother angular average, but firefly reduction remains
a hypothesis to test against energy loss and excessive blur.

Normal-bin masses do not describe their internal normal distribution. Uniform
coverage within a cell is an additional approximation, not information already
present in the histogram. A prototype may use bounded deterministic quadrature
or an approximate overlap calculation. Uniform square-map samples are not uniform
in solid angle; use the appropriate mapping weights if integrating in that domain.
Normalize the chosen filter so enlarging its support does not create energy.

For **coherent planar mirror clusters**, retain the exact plane normal rather
than spreading a concentrated normal over its coarse bin. Otherwise binning would
make a perfectly flat mirror artificially rough. Mixed/curved clusters can use
an explicitly filtered distribution, accepting angular blur. First normal moments
or a coherence measure are possible extra data if needed to distinguish these
cases. Increasing image samples reduces stochastic error, not this filtering bias.
Preserving an exact planar normal also means this change alone may not smooth
planar-mirror fireflies. Integrating a receiver/ray footprint would be a separate
filtering decision, rather than inventing normal variation on a flat surface.

Require a positive spherical-light radius for the first filtered experiment. A
point source and ideal mirror need a separately defined limiting estimator;
do not make radius zero appear supported by substituting an arbitrary finite
emitter radiance or filter width.

### Visibility, path accounting and first scope

Continue using the actual mirror hit y for light geometry and ray offsets. A
single shadow decision cannot generally describe obstruction for every reflected
direction in a broad normal cell. Start with a bounded number of visibility tests
per overlapping bin, or explicitly label one representative covered-direction
test as an approximation. A representative must belong to the emitter-covered
region; a bin-center ray that misses the light cannot supply its visibility.
Spatial differences among surfaces inside the cluster remain unrepresented.

Begin with homogeneous **mirror-only clusters**, ordinary triangle geometry and
one lighting-side mirror interaction. Reflectivity is then implicit (R=A), while
RGB mirror tint can reuse the material-colour role. Mixed diffuse/mirror clusters
and partial reflectivity need the additional weights above and consistent
conditional-hit accounting; they are a later step. Native analytic BALL support
also needs a separate normal/area construction or a documented mesh fallback.

Keep camera-visible mirror intersections and reflection directions exact. Apply
the filtered estimate only to indirect paths of the form diffuse → mirror → light.
An accepted estimate replaces that emitter contribution; it must not also be
added through the existing exact reflected-emitter branch. Preserve exact
reflected environment, intervening diffuse geometry and longer mirror chains,
or begin in an explicitly isolated one-mirror-emitter comparison. Terminating an
entire mirror continuation after adding emitter-only lighting would silently drop
those other paths. The eventual implementation needs a precise path-partition
rule, including a reset after the single handled emitter segment.

Preprocessing remains geometry/material-only. Render-time stochastic diffuse
samples remain adjustable, with any normal-coverage/visibility integration budget
exposed separately. Adding R or separate diffuse/specular RGB sums changes storage
needs; the existing eight-byte record does not have spare bytes for an arbitrary
new scalar and a second RGB value. A homogeneous-cluster material flag may avoid
extra per-bin storage initially. Packing and precision remain open decisions.

Evaluate an isolated planar mirror, a curved mirror or reflective tendrils, and
mixed scenes against matching exact-path references. Check emitter size and
view-direction sweeps, bin boundaries, shadow discontinuities, total/mean indirect
energy, bright-tail statistics, angular blur, sample convergence, memory and GPU
cost. A sharp reduction in bright samples accompanied by missing illumination
would not establish success. This follow-up is intended to address the mirror
contribution left unchanged by the current diffuse-material experiment.

## Idea

Keep the stochastic diffuse ray, but replace some of the detailed lighting at its
hit with a spatially averaged estimate for a small BVH cluster containing that hit.
The cluster records how much surface area faces each normal direction. Lighting
is evaluated over that distribution rather than using one triangle's normal and
one potentially extreme lighting sample.

For example, a cluster may contain many differently oriented tendril triangles.
A small subset faces a strong light. Its area should influence the cluster's
average brightness, without a rare hit on that subset determining the whole
sample's brightness. The goal is a controlled exchange of spatial/angular detail
for lower variance, particularly in indirect diffuse lighting.

This is a plausible experiment. It is a **biased lighting cache**, unless we also
derive a correction estimator. It is not automatically an unbiased conditional
expectation of the existing sampler: area and normals alone do not describe which
surfaces a receiver can actually see.

## Interpretation of the two maps

This proposal interprets the pair as **two opposite hemispheres of normal space**:
one for positive Z normals, one for negative Z normals. Together they cover all
normal directions. The owner confirmed this interpretation on 2026-11-26; the
pair does not mean "area" and "brightness" respectively.

Each map is an N×N square using the spike's pyramid parameterization. A texel
represents a small range of **surface normals**. It does not represent a camera
pixel, a ray through the bounding box, or a position on a triangle.

The basic scalar in each cell is accumulated surface area. Precomputed light
contributions can use the same indexing, but retaining both area and light needs
additional channels or additional map pairs. Two scalar hemispheres alone cannot
retain arbitrary RGB lighting, material variation and independent light sources.

| Item | Existing per-receiver hemisphere maps | Proposed per-cluster normal maps |
| --- | --- | --- |
| Map coordinates | Directions leaving a receiver | Normals of surfaces in a cluster |
| Contents | Visible incoming radiance | Area distribution, optionally lighting sums |
| Geometry visibility | Ray/depth query per direction | Not encoded by the normal distribution |
| Lifetime | Depends on receiver/view | Geometry distribution survives camera/light edits |
| Sharing | Camera samples at a receiver | Many indirect rays hitting the same cluster |

## Geometry and map construction

Use a selected BVH node's **descendant primitives**, not every triangle whose
bounding box overlaps the node's AABB. The current BVH partitions primitive IDs;
node boxes can overlap. A geometric-overlap gather would duplicate unrelated
geometry and make the result depend on how loosely bounds are fitted.

Begin with homogeneous opaque diffuse clusters. Retain separate clusters, or use
the ordinary path, for mirrors and incompatible materials. Store maps for a
bounded selection of nodes, not necessarily every BVH node.

Use a common world-space frame initially so child distributions can be summed
without resampling. For a unit normal n, let:

```text
h = sign of the first nonzero component in (n.z, n.x, n.y)
d = abs(n.x) + abs(n.y) + abs(n.z)
u = n.x / d
v = n.y / d
s = u + v
t = u - v
```

The hemisphere index is h and square coordinates s,t lie in [-1,1]. The equator
tie-break makes h(-n) = -h(n); paired opposite sides should also use antipodal cell
assignments, avoiding a preference for one hemisphere on axis-aligned surfaces.
Decode a cell center with the existing pyramid construction, then apply h to its
Z component.
This is a full square on each hemisphere; no outside-circle cells are discarded.
It reuses the geometry of [pyramidDirection](../hemisphere-projection.ts), not the
existing receiver-space cosine integration weights.

For each triangle t, with world-space area A_t and normal n_t, accumulate:

```text
A[b] = sum over triangles t of A_t * w[t,b]
```

Here w assigns the normal to a cell, or distributes it over neighboring cells;
its weights sum to one for each contributing surface side. Thus A[b] has units
of area. Cell deposits are integrated masses, not samples of an angular density:
**do not multiply them by texel solid angle or the hemisphere grid's cosine
weights again**. If a future representation stores area per steradian instead,
that representation must explicitly include cell solid angles when integrated.

A hard assignment is a useful baseline. Seam-aware interpolation/splatting can
reduce bin transitions, but must conserve area across hemisphere and square-edge
seams. Parent maps are sums of child masses, not unweighted averages. Coarse maps
can be formed by summing corresponding fine cells when their boundaries align.

Use source geometry for the distribution; the AABB only identifies its spatial
support. Actual triangle area, not AABB volume or surface area, determines weight.
Degenerate triangles contribute zero. Coplanar subdivision should not alter it.

### Normal and sidedness policy

Start with oriented geometric triangle normals for an interpretable baseline.
The spike also interpolates source shading normals. A later comparison can
deposit several area-weighted source-normal samples per triangle, preserving that
variation without substituting a cluster's single average normal. Visibility and
ray offsets should continue using geometric normals.

The current tracer face-forwards opaque diffuse surfaces. To approximate this
two-sided behavior, treat a triangle as two oriented sides, depositing A_t at
n_t and A_t at -n_t, with the corresponding side's lighting. The total stored
side area is then twice the geometric mesh area. At query time only sides facing
the receiver contribute. A one-sided material deposits only its active side.
The two maps denote hemispheres, not front/back material channels.

This convention prevents opposite normals from cancelling, as they can in a
single average normal. It does not make hidden/internal surfaces visible in a
physically correct way; that remains a limitation of the approximation.

## From normal distribution to light contribution

Let x be the diffuse receiver and let its sampled ray hit y. Choose a cluster B
containing that primitive. Let v be the direction back along the ray toward x,
and n_b the normal represented by cell b. Define:

```text
q[b,v] = max(dot(n_b, v), 0)
P_B(v) = sum_b A[b] * q[b,v]
```

P is the sum of projected surface-side areas. It is a useful averaging weight;
it is **not** the exact visible footprint or a probability of box coverage.
Overlapping/hidden surfaces can make it exceed the visible projected area.

For a simple first model, let ell_l point toward light l from the cluster center,
and let E_l be RGB irradiance on a surface perpendicular to that direction. For
a point source E includes inverse-square falloff to the light. With uniform
diffuse albedo rho_B and no spatially varying shadowing:

```text
T_B,l(v) = sum_b A[b] * q[b,v] * max(dot(n_b, ell_l), 0) / P_B(v)

Lbar_B(v) = (rho_B / pi) * sum_l E_l * T_B,l(v)
```

This gives an RGB **mean outgoing radiance**, not total reflected power. More
area at a normal gives it greater influence; dividing by P keeps the result from
becoming brighter simply because the same surface was tessellated or duplicated
in the summary. If P is zero or numerically unreliable, use the detailed hit.

For Lambertian reflection, the source's outgoing radiance does not have a sharp
reflection-angle lobe. Its normal changes how much light it receives; projected
area changes how strongly that orientation enters the cluster average. A mirror
has a different angular relationship and is outside this first model. The
Lambertian foundation is described in [PBRT's Diffuse Reflection chapter](https://pbr-book.org/4ed/Reflection_Models/Diffuse_Reflection).

### Precomputing actual lighting rather than only geometry

The center-light model is the smallest scalar-map experiment. It assumes nearly
constant light direction, falloff and visibility across B. Its geometry maps do
not by themselves predict shadows, material colours, or a reflected emitter.

A richer preprocessing pass can take deterministic, area-weighted surface
samples and evaluate the existing direct-light estimator, including shadows:

```text
F[b] = sum_t A_t * w[t,b] * Lo_direct(t)       // RGB radiance times area
Lbar_B(v) = sum_b F[b] * q[b,v] / P_B(v)
```

Lo_direct includes the source surface's albedo and Lambertian factor once. A
spherical emitter uses several bounded light samples; a single center direction
will not reproduce soft visibility changes. Keeping source sampling independent
of the image sample index avoids reintroducing bright per-sample fluctuations.
Sparse baking can still miss small bright regions or bake an outlier into a
stable artifact; preprocessing quality is part of the experiment.

For a light with spatially constant RGB chromaticity and uniform source albedo,
F can instead be a scalar transfer sum per light, with colour applied separately.
Keep a shared area pair for the denominator. Multiple independently controllable
lights then need a transfer pair per light, or a rebake after lighting edits.
General coloured materials need RGB sums per bin; a single cluster-average colour
loses the correlation between colour, normal direction and illumination.

Geometry-only area maps survive light edits. Baked F changes when lighting,
source albedo, source geometry or any shadow-casting geometry changes. Camera
movement alone need not invalidate either. Summing all lights into F makes lookup
cheap, but loses per-light editing without rebaking.

Thus there are two concrete readings of the original idea: **exactly two scalar
maps** can store the geometry distribution used to evaluate lighting, while
**prebaked light contribution per normal** generally calls for that shared area
pair plus a scalar pair per light, or one RGB pair for the combined lighting.

## How the stochastic sampler would use it

1. Keep the existing cosine-weighted diffuse direction at x and trace it to the
   exact nearest primitive y. Preserve exact misses, primary visibility and mirror
   intersections for this first experiment.
2. If y is an eligible diffuse surface, choose one mapped ancestor B. Reject a
   cluster containing x, crossing incompatible materials, or too large/close to
   treat as a local average. Use a size/distance threshold as a tuning parameter,
   not as a proven error bound. Split or fall back near contacts and boundaries.
3. Return Lbar_B(v) instead of evaluating the detailed direct lighting at y.
   Multiply by the path throughput already accumulated at x, then terminate this
   experimental indirect continuation. Do not also add the replaced lighting or
   continue the same path as though the cached radiance were a scattering weight.
4. Keep ordinary direct lighting at x. At unsupported hits, use the existing
   one-bounce path. Select the mode for a run so different terminal estimators
   are not silently added together.

The recommended starting scope is **one diffuse interreflection**, not a drop-in
replacement for every term in the full multi-bounce tracer. It can be compared
with the existing one-bounce mode before optional photon/mirror estimators are
introduced. Mirrors may still appear in exact camera paths, but mirror-mediated
indirect energy needs a separately defined path policy.

The current sampler's Lambertian BRDF/cosine/PDF ratio already reduces to albedo
in [sampleDiffuse](../trace.wgsl). Leave that sampling PDF and throughput unchanged.
Do not multiply by receiver cosine, cluster area, receiver-to-cluster inverse
square falloff, or a box-coverage fraction again. The ray has already selected a
direction and established an actual hit. Inverse-square falloff to a point light
belongs inside the source-light calculation, not on this sampled radiance segment.

This distinction matters: **after an exact hit we want conditional mean
radiance**, whereas a proxy intersected instead of geometry would need coverage,
depth and background handling as well. Skipping triangle intersections is a
possible later optimization with a different estimator; it is not assumed here.

The old [BVH proxy experiment](../diffuse-proxy.wgsl) replaces small coherent
clusters during traversal and mixes proxy light with environment using coverage.
This proposal initially retains exact traversal and replaces only source lighting.
Its normal distribution can represent multiple orientations, unlike the old
[single-normal summary](../diffuse-summary.ts), but does not solve its spatial
visibility uncertainty simply by having more directions.

## Are 2×(4×4) and 2×(8×8) practical?

Yes. They represent 32 or 128 normal bins per mapped volume, respectively. The
current hemisphere helper accepts 8/16, so 4×4 would be a new normal-map choice,
not a claim that the existing receiver-map setting already supports it.

Packed f32 payloads, before metadata, allocation alignment and temporary buffers:

| Contents per mapped volume | 2×(4×4) | 2×(8×8) |
| --- | ---: | ---: |
| Scalar area A only | 128 B | 512 B |
| A + one scalar lighting/transfer sum | 256 B | 1 KiB |
| A + RGB lighting sum F | 512 B | 2 KiB |

With M mapped nodes and L separately stored scalar light-transfer pairs, the
scalar payload is 4 × 2N² × M × (1 + L) bytes. If all lights share one baked RGB
sum, storage is 16 × 2N² × M bytes regardless of light count, with rebake costs
after edits. An additional directional lookup table would be extra storage.

| Mapped volumes | Area only, 4×4 / 8×8 | A + RGB F, 4×4 / 8×8 |
| --- | ---: | ---: |
| 10,000 | 1.22 / 4.88 MiB | 4.88 / 19.53 MiB |
| 100,000 | 12.21 / 48.83 MiB | 48.83 / 195.31 MiB |

These are modest per volume, but expensive if allocated at every level of a large
BVH. Start with a budgeted, non-overlapping frontier of diffuse clusters and a
primitive-to-cluster lookup. Add multiple levels only if adaptive cluster size
justifies the duplicated storage. A query uses one node, never both a parent and
its descendants for the same contribution. Analytic BALLs need an explicit area/
normal-distribution construction; do not interpret their packed triangle slot as
a real triangle. They can fall back in the initial experiment.

These totals are not guarantees of a valid single WebGPU storage binding. Check
the actual device's buffer/binding limits and total available memory alongside
the existing tracing caches. Limit the mapped-node budget, or explicitly design
buffer partitioning, rather than assuming that the 195 MiB example will fit.

4×4 is worth testing for broad distributions. It will poorly resolve grazing
orientation changes or a small bright subset of normals. 8×8 retains more angular
structure at four times the storage and reduction work. Higher angular resolution
does not restore positions or visibility lost by clustering. Spatially splitting
a mixed cluster may help more than enlarging its normal map.

## Performance approach

Build geometry histograms once per relevant geometry change. Use deterministic
leaf reductions and child summation for selected levels. Area-weighted lighting
sums can be reduced similarly once source samples have been shaded. No per-pixel
map allocation, map rasterization, or rebuild per image sample is needed.

A direct query sums 32 or 128 bins. This can still be expensive at every diffuse
hit and can cost more than the lighting it replaces in an unoccluded scene.
The first experiment should measure it rather than assume a speedup. With F baked,
the query no longer loops over lights or casts a new light-shadow ray at y; exact
nearest-hit traversal and cache bandwidth remain.

If bin reduction dominates, precompute a separate pair of **outgoing-direction**
tables by evaluating Lbar_B for many v directions. Runtime then uses a small
interpolated lookup. Those tables are derived from the normal maps; their axes
mean something different, they introduce more angular approximation, and RGB
tables need additional memory. This is a later tradeoff, not free scalar storage.

Record preprocessing time, cache bytes, exact traversal time, lookup/reduction
time and total render time separately. Compare at equal time as well as equal
sample count. Normal-map reuse should follow geometry/material/light versions,
not camera sample count. Bounded preprocessing submissions can reuse the spike's
recent command-chunk scheduling approach if this proceeds to implementation.

## Expected benefits and important limits

- Area-weighted averaging can spread the energy of a tiny, strongly lit diffuse
  patch over a cluster, reducing isolated bright samples. It can also blur real
  bright features; lower variance is not proof of correct mean brightness.
- A histogram retains several opposing or curved surface orientations instead
  of cancelling them into one normal. It discards the correlation of orientation
  with position, occlusion and material unless more data is stored.
- An identical histogram could describe a lit sheet in front of a dark sheet or
  the reverse ordering. Their visible radiance differs. Normal maps alone cannot
  tell these cases apart; exact hit testing only establishes the first surface,
  not which other surfaces are appropriate to include in its average.
- AABB size is not occupancy. Dividing triangle area by box volume, or clamping
  projected-area sums into a coverage probability, does not recover visibility.
- If light direction or distance changes substantially across a node, split it
  or use the richer spatially sampled bake. Shadowed and lit surfaces with the
  same normal need more spatial separation than an orientation histogram offers.
- Diffuse reflection and ideal specular reflection require different treatment.
  Normal histograms alone do not encode a planar/curved mirror's reflected image,
  emitter visibility, or caustic concentration. This experiment may reduce diffuse
  source-light noise while leaving mirror-path fireflies untouched. It must not
  average mirror material using the Lambertian formula.
- Replacing a noisy hit by this summary converges to the summary's approximation,
  not the original transport solution. More image samples do not remove that bias.

Keeping the original cosine sampler makes this cached evaluation, not ray guiding.
A later guiding proposal would need its own normalized PDF with support wherever
the original integrand contributes. An optional residual/control-variate estimator
could restore an unbiased target only if the corresponding integral and sampling
correction are derived consistently; a simple exact/cache blend does not do so.
These estimator distinctions follow the Monte Carlo framework in
[PBRT's Improving Efficiency chapter](https://pbr-book.org/4ed/Monte_Carlo_Integration/Improving_Efficiency);
the particular cache proposed here remains an unvalidated design.

## Suggested first experiment and evaluation

Begin with selected homogeneous diffuse clusters, a 4×4/8×8 toggle, exact ray
hits, one diffuse interreflection and independent deterministic preprocessing.
Compare the minimal area-only/uniform-material model with A + RGB F if the former
cannot represent the scene's lighting. Keep the current stochastic mode available
and do not alter production renderer/DSL contracts.

Directed checks before judging a complex tendrils render:

| Scene/check | What it should reveal |
| --- | --- |
| One flat patch with a normal at a bin center, aligned light/view | Expected Lambertian radiance; no extra receiver cosine or area factor |
| Split that patch into many coplanar triangles | Same area totals and lighting, independent of tessellation |
| Opposing patches / opposite light directions | No normal cancellation, correct hemisphere and sidedness policy |
| Two-sided isolated triangle | Twice stored side area, one outgoing side selected for a direction |
| Constant radiance assigned to all sides | Query returns that constant for every valid denominator |
| Uniformly sampled closed sphere, one-sided | Projected-area sum approaches one quarter of total sphere area |
| Bright tiny patch beside dark large patch | Lower variance versus loss/redistribution of local energy |
| Same normals, different light/shadow positions | Exposes position/visibility loss and value of smaller nodes |
| Coloured patches and differently coloured lights | Exposes scalar/average-colour limitations |
| Boxes touching a floor | Contact darkening/leaks; compare 4×4 vs 8×8 and cluster sizes |
| Diffuse tendrils plus planar mirrors | Indirect mean, bright-outlier count, and mirror paths left unsupported |
| Camera, light, material and occluder edits | Correct reuse versus invalidation; no stale illumination |

Report linear indirect RGB means, reference error where available, high-percentile
and maximum sample values, spatial loss near contacts, bake cost, memory and
end-to-end rendering time. Use a fixed high-sample one-bounce reference for this
first scope. Test mirrors separately against a matching transport target; otherwise
missing path classes could be mistaken for successful noise reduction.

The next design decisions are the acceptable cluster extent/error heuristic,
whether the minimal scalar lighting assumptions fit the chosen scene, and whether
4×4 saves enough memory/work relative to its angular artifacts. The owner has authorized the initial isolated implementation described below;
this does not approve a production renderer change.


## Initial spike implementation choices

The **BVH normal maps · averaged diffuse** mode uses the richer A + RGB F model:
its two pyramid maps have four f32 channels each, rather than discarding colour.
Integrated side area is stored beside area-weighted direct radiance. Geometric
normals select hard bins; source lighting uses four fixed barycentric positions
and the existing interpolated source shading normals, albedo, spherical light and
full-scene shadow queries. Light samples per source position are independently
selectable as 1, 4 or 16 (default 4).

The top-down frontier chooses the highest homogeneous diffuse node containing
2–64 nondegenerate triangles within the selected longest-edge extent. Extent
choices are 0.2, 0.4 (default), 0.8 and 1.6 world units. The larger option is useful
for the sparse Boxes mesh: its unsplit box faces span 0.9–1.4 units, so the default
correctly produces no mapped clusters there. The angular limit is selectable as
0.2, 0.4 or 0.8 (default), using bounds diagonal divided by distance to their center.
These thresholds tune approximation quality; they are not proven error bounds.

Every continuation still performs the exact nearest-hit query. The cached terminal
estimate applies only to diffuse hits immediately following a diffuse event.
Unsupported hits and delta-event chains keep the original one-bounce path. The
initial mode supports denoising and cached primary shadows, but rejects native
BALL geometry and combined photon/planar caustic estimators. It remains opt-in.

Persistent storage includes 512 B (4×4) or 2 KiB (8×8) per mapped cluster for the
RGBA maps, 32 B of bounds per cluster, a packed 4 B lookup per source primitive,
and a shared 2,096 B configuration/direction table. Side-entry records, per-side
lighting and bin ranges are temporary. A bake shades at most 64 side entries per
dispatch, then reduces bins without float atomics. Bounded serial command chunks
reuse the existing scheduler. A compact complete cache replaces the previous one
only after GPU completion; cancellation/failure releases staged buffers.

Peak packed GPU data (old complete cache + new scratch-inclusive buffer + new
compact buffer) is capped at 256 MiB, with individual device binding/buffer limits
also checked. Uniforms are accounted separately. UI/API stats expose mapped
clusters/triangles, cache and peak scratch bytes, source/reduce dispatches, total
submissions (including compact-copy commit), readbacks and bake timings. A zero
cluster count means exact fallback, not successful averaging. Evaluation evidence
and invocation details are recorded in the [spike README](../README.md).


## First evaluation

The initial native comparison found only a small diffuse-only improvement and no
meaningful reduction of the tested planar-mirror bright outliers. Both grids
retained the baseline's 50/58 outliers across two realizations, despite changing
more than 2,100 stable diffuse pixels per image. Reflective tendrils had no eligible
clusters at the default extent and were unchanged. Dense preprocessing took
roughly 30 seconds. The [README results](../README.md#initial-native-result-2026-11-26)
record the reference, bias, memory and timing limitations. These results support
keeping this as a controlled experiment, not claiming a firefly fix.


## Compact-storage follow-up

The owner authorized occupied-bin compaction and three-byte RGB encoding after the
initial evaluation. The current storage selector retains dense float, sparse float
and packed RGB8 references. RGB8 is the default within this optional mode. It packs
a normal-bin ID with three colour bytes into one word and retains f32 area in the
second word. A per-cluster scale and nonlinear mean-radiance encoding preserve HDR
range with bounded quantization error. Dark occupied bins remain in normalization.

Source baking and reduction still use f32. One completed dense readback provides a
canonical CPU snapshot, so switching formats reuses exactly the same lighting.
Only the selected GPU representation persists. This introduces host RAM and upload/
packing costs rather than eliminating memory everywhere. Conversion failures and
cancellation preserve the previous complete representation and canonical snapshot.

On the tested NVIDIA Pascal adapter, packed 8×8 reduced GPU cache22.70→3.32MiB and
scattered isolated lookup59.34→3.77ms for524,288calls. Whole transport improved only
about1.4%; raw indirect error versus identical dense lighting was about0.001%.
Source baking remained about30seconds. These are storage/lookup improvements,
not a new solution to the mirror-path fireflies. The [README compact-storage
results](../README.md#compact-occupied-bin-storage-2026-11-26) describe methodology,
occupancy, coherent access results, CPU tradeoffs and reproduction.
