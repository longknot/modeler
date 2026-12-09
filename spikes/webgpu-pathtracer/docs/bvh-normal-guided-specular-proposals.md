# BVH normal-guided proposals for indirect specular light

Design proposal · 2026-11-27 · owner-approved isolated spike experiment.

This records the owner's idea of using a stochastic indirect hit to discover a
BVH cluster, then using its normal bins to propose more promising reflected-light
paths. The owner authorized the bounded implementation on 2026-11-27.
Production specifications remain unchanged; code stays inside the spike.
The current guide uses area-weighted normals inside bins; the final amendment
below supersedes the initial fixed-bin-normal choice.
It follows the [normal-distribution design](bvh-normal-distribution-diffuse.md)
and its proposed reflectivity extension. The diffuse normal-map mode continues
to summarize diffuse surfaces only; separate mirror summaries serve this experiment.

## First-version decisions

Owner feedback recorded 2026-11-27 selects a deliberately biased proof of concept.
Potential energy overestimation is accepted for this experiment; deriving an
unbiased estimator is not a prerequisite. Brightness and cost still need to be
reported so that smoother images are not mistaken for accurate transport.

- Construct all candidate planes through the original hit \(y_s\).
- Use the bin normals already represented in the pyramid maps, without extra
  normal moments, coherence data or exact-plane reconstruction.
- Postpone curved-surface refinements and dedicated curved-surface evaluation.
- Prefer a bounded, inexpensive candidate process and minimal mode integration.
  Reuse existing traversal and material evaluation where practical; do not create
  a cross-product of new rendering modes or expensive automatic comparisons.

These decisions set the first implementation scope described below.

### Selected implementation and acceptance checks

Use a separate opt-in indirect mode, **BVH normal-guided mirrors · biased**.
Candidate budgets are 0, 1, 2, 4 and 8 (extended 2026-11-28), default 1. Budget 0 reproduces one-bounce rays;
ordinary path tracing remains the application's default. Reuse normal-map size,
extent and packed storage; no lighting bake or extra persistent spatial data.
Build mirror-only triangle summaries with existing antipodal bins. The source BVH
node may also contain diffuse triangles, which are excluded from this summary.
Use the extent-selected frontier where possible and fall back to leaves regardless
of extent (including a single mirror triangle). Otherwise the existing large
two-triangle panels would be excluded at every available extent. This is summary
filtering on the existing BVH, not a new traversal structure or geometry split.
Do not apply the diffuse cache's distant-cluster angle rejection: here the actual
hit selects the cluster, and area/proximity checks decide candidate eligibility.

For each eligible diffuse → mirror seed, rank eligible bins using the balance
amendment below (superseding the initial fixed-order selection). Use one sampled
position on the virtual spherical emitter per bin, with stable seeded dimensions.
Construct this by reflecting the receiver across the candidate plane, reusing
the existing spherical-light solid-angle sampler, then reflecting its sampled
direction back. Require same-side centre geometry, a positive receiver cosine,
and displacement no greater than sqrt(A/pi), i.e. kappa=1. Positive-facing bins
only avoid proposing both antipodal copies. Increment the budget before the
first extra traversal, including failures. At most K candidates receive up to
two traversals each; do not retry until K successes. No proposal when the radius
is at/below the tracer's emitter tolerance, or when no continuation bounce exists.

Record the receiver and throughput before its diffuse scatter. A valid candidate
contributes receiverThroughput * receiverAlbedo/pi * receiverCosine *
actualMirrorTint * virtualLightRadianceOverPdf. The second segment must reach the
actual emitter using the actual mirror's geometric normal, matching current mirror
transport. Always check both geometric segments, even when direct shadows are
disabled. Sum valid contributions, divide by the number actually attempted (including failures),
and add once per seed; return zero when none are attempted. Unused budget slots
do not dim the estimate. This deliberately omits the seed-cluster and bin-selection
corrections; it can overestimate energy and depends on the proximity/budget rule.
Ordinary mirror paths remain, so overlap with that path family is accepted bias.
No extra normal-bin area or mirror-tint factor is applied to validated radiance.

Initially support the existing single spherical emitter, BVH traversal, shadow
rays and reference caustic/photon modes only. Do not combine with cached-shadow,
planar-light or photon estimators. Reuse denoising only if it requires no new pass.
Camera-visible mirrors and unselected paths retain exact existing transport.
Tests cover real WGSL on both loop implementations, geometry/material eligibility,
all storage forms, actual blocking and normal mismatch, no light bake, bounded
failed attempts, seeded repeatability, budget-zero equivalence and settings/cache
lifecycle. Benchmark only focused planar scenes at low resolution initially.

## Motivation

A stochastic diffuse ray may hit a mirror but its exact reflected direction
usually misses a small, intense emitter. Rare successful paths can produce
fireflies. Reflectivity weights alone do not change that probability. In a planar
cluster, the normal distribution also has no angular variation to average.

The spike already explored virtual-light sampling successfully for planar
mirrors. This proposal uses a related geometric construction as a local guide
for arbitrary triangle clusters, without assuming their actual geometry is planar.
The goal is to discover useful directions, then validate them on real geometry.
Reduced variance at a reasonable cost is a hypothesis, not an established result.

## Notation

All positions and normals use the same world coordinate system.

| Symbol | Meaning |
| --- | --- |
| \(x\) | Initial camera-ray surface hit; diffuse receiver for this experiment |
| \(s\) | Stochastic indirect-sample index |
| \(y_s\) | First geometry hit by the original stochastic ray leaving \(x\) |
| \(C_s=C(y_s)\) | BVH cluster associated with that hit |
| \(b\) | Normal-bin index across the two opposite pyramid hemisphere maps |
| \(n_{s,b}\) | Unit representative normal of bin \(b\) in \(C_s\) |
| \(\Pi_{s,b}\) | Constructed plane through \(y_s\) with normal \(n_{s,b}\) |
| \(c_{s,b}\) | Area-weighted mean linear RGB material colour |
| \(A_{s,b}\) | Total represented surface area in the bin |
| \(\rho_{s,b}\) | Area-weighted mean mirror fraction, between zero and one |
| \(\ell_j, R_j\) | Centre and positive radius of spherical emitter \(j\) |
| \(z_j\) | A sampled position on emitter \(j\), distinct from its centre |
| \(p_{s,b,j}\) | Predicted specular point on the constructed plane |

Reflective area is \(A_{s,b}\rho_{s,b}\). Mirror tint is separate from
the mirror fraction; material colour alone is not a definition of specular
reflectance. Initially summarize mirror triangles only, where \(\rho=1\),
and require a mirror seed hit. Other materials in the source BVH node contribute
no bin area; continuous mixed-material weights are deferred.

## Construct a candidate reflection point

Suppress \(s,b\) temporarily and write \(y=y_s\), \(n=n_{s,b}\).
The constructed plane is

\[
\Pi=\{p:(p-y)\cdot n=0\}.
\]

For the emitter centre, define signed plane distances and its reflected image:

\[
d_x=(x-y)\cdot n,\qquad d_j=(\ell_j-y)\cdot n,
\qquad \ell'_j=\ell_j-2d_jn.
\]

Intersect the line from \(x\) toward \(\ell'_j\) with the plane:

\[
t=\frac{d_x}{d_x+d_j},\qquad
p_{s,b,j}=x+t(\ell'_j-x).
\]

For a non-degenerate reflection, require \(d_xd_j>0\): receiver and emitter
are on the same side of the plane. Enforce the reflective side for one-sided
materials. Reject near-zero denominators, points on the plane, non-finite values,
and grazing configurations using scene-scale-aware tolerances.

For finite-emitter sampling, replace \(\ell_j\) by \(z_j\) throughout this
construction. The centre can cheaply rank candidates, but cannot stand in for an
emitter integral. A centre failure is not proof that the entire emitter fails.
Sampling the virtual image of the spherical emitter in solid angle is another
possible parameterization, with its corresponding probability density.

## Use bin area to assess plausibility

Define a characteristic bin radius and normalized displacement:

\[
r_{s,b}=\sqrt{A_{s,b}/\pi},\qquad
\delta_{s,b,j}=\frac{\lVert p_{s,b,j}-y_s\rVert}{r_{s,b}}.
\]

The owner's proposed criterion is that the predicted point is close enough to
the original hit and the represented reflective area is large enough to make a
targeted ray worthwhile. For example, a bounded experiment could prefer bins with
\(\delta\leq\kappa\), positive reflective area, and sufficient light strength.
The threshold \(\kappa\), candidate count, and scoring rule remain experimental.
Skip zero-area and zero-reflectivity bins before any division.

This radius is an area-derived heuristic, not an actual geometric footprint or a
guaranteed support boundary. Area may be distributed over disconnected triangles
or a long strip, and may be far from \(y_s\). With partial reflectivity, total
area can set the spatial scale while reflective area influences selection; neither
reveals where the reflective subset is located. A per-bin centroid or spatial
extent could improve the guide later, at additional storage cost.

No proxy disc needs to be intersected or shaded. Unlike replacing a cluster by
discs, this proposal uses the plane and area only to generate candidate directions.

## Trace and validate actual geometry

For an accepted candidate, propose

\[
\omega_p=\frac{p_{s,b,j}-x}{\lVert p_{s,b,j}-x\rVert}.
\]

Trace from the offset receiver through the full scene BVH. Let the actual first
hit be \(\hat y\), with actual specular normal \(\hat n\). The proposal point
need not lie on real geometry, and the first hit may belong to another cluster.
For a mirror hit, trace the actual reflected direction

\[
\omega_r=\omega_p-2(\omega_p\cdot\hat n)\hat n.
\]

Only the actual path determines emitter visibility, material response and energy.
Do not move \(\hat y\) to the predicted point or force its normal to the bin
normal. Use the existing geometric-normal offset and material-normal conventions.
Full-scene traversal is necessary: cluster-only tests cannot detect external
blockers. A valid approximate plane construction does not establish visibility
of either path segment.

Use the existing pyramid-bin representative normals even for planar clusters.
Their quantization can make the proposal miss the emitter after actual-geometry
validation; record that limitation rather than adding exact-plane normals in the
first version. Curved-surface handling is deferred. Always retain the actual
surface normal for the validated reflection; bin normals guide proposals only.

## Sampling and energy accounting: accepted first-version bias

The geometry above defines a guide, not yet a complete rendering estimator.
Adding successful targeted paths to ordinary stochastic results can overestimate
energy. The owner accepts this possibility in the first proof of concept.
The original hit selected a cluster with a receiver-dependent probability, and
multiple seed hits, bins or lights may propose the same outgoing direction.

A future correctly weighted estimator would need to account for:

- The original seed-ray distribution and cluster selection induced by it.
- Normal-bin and emitter selection probabilities, including thresholds or ranking.
- The mapping from an emitter sample to a direction at \(x\), including its
  area-to-solid-angle transformation or an explicitly directional construction.
- Overlapping proposals and the mixture with ordinary diffuse sampling.
- Receiver BSDF, visibility, actual mirror response and emitter radiance exactly
  once; retaining old throughput after changing direction is not generally valid.

Merely dividing by a bin score is insufficient. In particular, a distribution
conditional on \(y_s\) is not automatically the marginal directional density.
One possible route is an auxiliary-variable or properly weighted resampling
estimator, but neither is derived or selected by this note. Simply applying MIS
without evaluable densities does not resolve this issue.

For the first version, retain ordinary transport and expose the targeted result
as an explicitly biased experiment. Record the exact accumulation rule and its
candidate-count dependence when implementing it; a simple fixed-budget average
does not make the estimator unbiased. Reuse receiver/material evaluation where
possible rather than accidentally applying the old ray's throughput to a changed
direction. Avoid concurrently enabling overlapping planar-light or photon
caustic estimators by default. An optional isolated targeted-contribution view is
useful only if inexpensive in the existing output path.

## When bin ranking is useful

Ranking is not required to construct planes, apply the area/proximity checks or
validate a candidate. It becomes useful after cheap eligibility checks when
there are more candidates than the allowed ray budget: it chooses which ones
receive expensive full-scene traversals.

The initial prototype started without ranking. It visited bins in a fixed
order, apply the cheap checks, and trace at most a small fixed number of eligible
bin/light candidates per seed. Stop after reaching the budget; the bin scan itself
is bounded by the map resolution. This introduces order-dependent omissions, an
accepted limitation of this biased version. If measurements show that useful
candidates are repeatedly skipped, consider rotating the scan start or a small
streaming best-candidate selection before implementing a general ranking scheme.

## Bounded experiment plan

1. **Bounded candidate generation.** Reuse the seed hit and cluster, use existing
   bin normals and hit-centred planes, apply cheap eligibility checks, and cap
   extra rays. Collect minimal acceptance counters if inexpensive; a separate
   diagnostic renderer or exhaustive search is unnecessary.
2. **Biased rendering prototype.** Document the chosen accumulation/normalization
   rule and keep its budget fixed for initial comparisons. A full PDF derivation
   is deferred. Report potential overlap with ordinary mirror paths explicitly.
3. **Focused rendering comparison.** Start with diffuse receiver → one mirror
   → finite spherical emitter. Keep camera-visible mirrors exact and leave
   environment, diffuse continuations and longer mirror chains outside the new
   estimator. Preserve those paths through an explicitly defined fallback or
   isolate this path family for comparison.

Start with a simple planar mirror and one existing planar-mirror scene. Postpone
curved mirrors, dedicated reflective-tendril tests and mixed planar/curved
comparisons. Analytic BALL requires its own cluster normal/area support and is
outside this first version.
Keep image samples, candidates per seed, and cluster/bin resolutions independent.
Use seeded sampling and bounded GPU work batches.

Use a few focused runs rather than an exhaustive scene/mode sweep. Measure at
equal rendering time as well as equal sample count where practical:

- Proposal cost, extra BVH traversals, memory traffic and surviving candidates.
- Improvements over ordinary samples in finding visible emitter paths.
- Mean and integrated indirect energy, variance, bright tails and convergence
  across multiple seeds against a sufficiently converged reference.
- Emitter radius, cluster extent, bin resolution and proximity-threshold sweeps.
- Plane orientation, bin-boundary stability, clipping, occlusion and mirror-edge
  behaviour, including disconnected geometry with similar normal histograms.

Fewer fireflies caused by missing illumination is not success. Candidate-hit
improvements alone also do not establish a faster or correctly weighted renderer.

## Remaining implementation choices

- Small candidate-ray budget, proximity threshold and finite-emitter sample rule.
- Explicit biased accumulation rule and minimal energy/acceptance diagnostics.
- Cheapest integration point in existing transport; add compatibility only when
  it requires little branching or additional work. Prefer one opt-in experiment
  over broad combinations with existing lighting modes.

The first implementation selects the budget, threshold and accumulation rule in
the first-version section above. Further tuning should follow measured acceptance
and cost rather than expanding the initial rendering matrix.

Correct density evaluation, spatial moments, exact-plane normals, curved-surface
refinement and broad mode integration are deferred, not first-version blockers.

## Initial implementation evidence

The isolated mode is implemented in the spike. `normal-guided-data.ts` reuses the
existing summary builder with mirror-only filtering; `normal-guided.wgsl` contains
the bounded proposal/validation kernel. `normal-map-source.ts` captures the
receiver before diffuse scattering and invokes the guide only for its immediate
mirror seed. Existing normal-map ownership, packing, pipelines and UI are reused.

Focused Chromium/SwiftShader checks pass 72 GPU cases per loop implementation,
plus app lifecycle and small planar-mirror/tendrils scene renders. Tests cover
all storage representations, geometry blockers on both segments, actual-normal
mismatch, budget limits including failures, receiver/light weighting, zero-radius
and bounce fallbacks. Budget 0 matches the one-bounce reference exactly. Budget 2
matches budget 1 when only one candidate qualifies, after attempted-count averaging.
The existing normal-map regression also passes 66 cases per loop and its baked/
material lifecycle tests; its original path-tracing fingerprint is preserved.

The small tendrils smoke test uses 18,392 triangles at 64×48 and 8 samples. It
maps four mirror triangles in two clusters, uses a 75,792-byte GPU summary/config,
and produces a nonzero but small additional contribution. This is functionality
evidence, not a quality or native-performance result. No full-detail sweep or
native-GPU benchmark was run. The normal-mode default and exact one-bounce
contribution remain unchanged; their existing fireflies are not removed by this
additive experiment.

## Changelog

- 2026-11-27: Implemented the owner-approved bounded spike and recorded focused
  software-GPU/CPU regression evidence; no production spec or DSL changes.
- 2026-11-27: Focused planar checks found that dividing by unused budget slots
  artificially dimmed one-candidate clusters at budget 2. Before revising code,
  selected averaging over actual attempts, retaining failures in the denominator.

- 2026-11-27: Owner authorized implementation with budgets 0/1/2, default 1;
  recorded concrete accumulation, integration scope and focused acceptance checks
  before code changes. Self-review: bounded work, explicit bias and failure cases;
  no production specification approval or unbiased-estimator claim.
- 2026-11-27: Recorded owner acceptance of bias and possible energy overestimation;
  selected hit-centred planes, existing pyramid-bin normals, deferred curved
  surfaces, and a simple bounded candidate process without initial ranking.
- 2026-11-27: Recorded the owner's hit-centred plane and bin-area-guided ray
  proposal; separated candidate diagnostics from unresolved estimator weighting.

## Area–proximity balance amendment (2026-11-27)

Owner requested an adjustable balance. Replace fixed-order selection with a
streaming best-two selection after eligibility, before any validation ray.
No sort, extra traversal or retry is introduced. Default balance alpha=0.5;
0 favours proximity and 1 favours area. For maximum occupied-bin area M in the
cluster, use L=sqrt(M/pi), proximity P=1/(1+distance/L), area Q=A/M and
score=(1-alpha)*P+alpha*Q. M is shared across candidates, so proximity ranking
compares absolute displacement; the existing per-bin area/proximity eligibility
cutoff remains. Only reflective area is summarized in this experiment.

Stable ties retain bin order. Budgets 1/2 take the best one/two eligible candidates,
including failed validation. Balance is a runtime uniform, not a geometry-cache
key or pipeline specialization; changes reuse the summary and compiled pipeline.
Checks cover score extremes, stable top-two ordering, finite range validation,
settings/UI/cache reuse, unchanged ray caps and all existing GPU fixtures.
The additive energy bias and original stochastic noise remain unchanged.

Verification: the balance uniform at 0/0.5/1, stable top-two selection and existing
ray caps pass 72 focused GPU cases on each loop implementation. CPU range checks,
app controls/cache reuse, scene smoke checks, spike typecheck and focused lint pass.
Full-suite and native-GPU benchmarking were not run for this amendment.

## Default-light failure diagnosis (2026-11-27)

The owner reported little difference from budget zero in Mirrors · colored boxes.
A diagnostic-only browser interception of the WGSL (no renderer changes) counted
stages at 64×48, 32 samples, three interactions, radius 0.5 and budget 1:

- 10,835 indirect mirror seed hits invoked the guide.
- 4,884 bin proposals reached the distance gate; 548 were rejected there (11.2%).
- 2,947 candidates received validation rays; 2,713 hit actual mirrors.
- None of those actual reflected rays intersected the emitter. Occlusion was
  therefore not the final rejection mechanism.

The standard 8×8 representative normals for the axis-aligned floor/wall are
8.13 degrees from the actual normals (18.43 degrees with 4×4). Proposals aim at
an emitter reflected through this approximate plane, but validation reflects
through the actual geometric plane. These are different paths. Candidate ranking
cannot correct this angular mismatch, and relaxing the proximity gate alone does
not address it. In this reproduction the additional illumination is zero.

Each planar cluster also has only one receiver-facing occupied normal bin, so
budget 2 and the area/proximity balance need not change its chosen candidate.
Earlier tests with a larger emitter established a nonzero contribution, not a
useful estimator at the default emitter size. This is an effectiveness gap rather
than a reason to relax actual geometry/visibility validation.

Diagnostic script/results: /tmp/diagnose-normal-guided.mjs and
/tmp/normal-guided-diagnosis.jsonl. These are software-GPU path counts, not native
performance measurements. Actual surface-normal preservation within each occupied
bin is a possible follow-up; any such change would amend the first-version choice
of fixed pyramid-bin directions.

A matched planar control changed only the guide normal to the actual seed-plane
normal (with antipodal orientation preserved). With the same geometry, seed,
light, proximity cutoff and ray budget, 3,581 candidates were traced and 3,317
reached the visible emitter. See /tmp/normal-guided-exact-control.jsonl. This
confirms the normal mismatch as a dominant failure for this planar scene; it does
not establish a general curved-surface solution or correct the estimator's bias.

## Area-weighted normal experiment (2026-11-27)

Owner authorized replacing guide bin-centre normals with the normalized moment
sum(area_i * geometricUnitNormal_i) for each oriented bin. Binning still uses the
original pyramid map; opposite-side moments have opposite signs. This supersedes
the original fixed-bin-direction choice only in the mirror-guide mode. Planes
remain hit-centred; area/proximity scoring, ray caps and actual validation remain.

Reuse the guide's unused colour-area channels as sum(area*(normal+1)/2). Diffuse
normal summaries retain their original colour/radiance semantics. Dense and sparse
float records preserve the moment; packed guide records encode its normalized
direction as signed 12-bit octahedral coordinates in the existing 24-bit payload,
with bin index in the high byte and f32 area unchanged. Signed coordinates use
range -2047..2047, making coordinate-axis normals exact. GPU decoding returns the
same normal-payload convention; normalize before constructing a plane. Degenerate
moments fall back to the original bin direction; retain area and deterministic
ordering. Zero-normal packed code uses that same fallback.

Before declaring success, check unequal-area averaging, antipodes, planar axes,
octahedral precision/seams, no tint dependence, all storage formats and both WGSL
loops, blocker/normal-mismatch guards and existing ray caps. Repeat the measured
default-light scene and compare emitter acceptance against the prior zero-hit
result. Test storage approximation with explicit tolerances for oblique normals;
axis-aligned planar scene results should agree across representations. No lighting
bake, new public API/DSL or full renderer-mode sweep is introduced.


Area-weighted implementation evidence: the same default-light diagnostic now
reports 10,835 mirror seeds, 3,581 attempted candidates and 3,317 visible emitter
hits, matching the exact-plane control (old bin centres: 2,947 attempts, zero
visible hits). The ray cap and proximity cutoff were unchanged. At 64×48 and 32
samples in colored boxes, budget 1 adds a total RGB sum of 10.92444 over budget 0;
axis-aligned results agree exactly across dense, sparse float and compact formats.
This proves useful emitter discovery, not correct energy or firefly elimination.
The smaller tendrils/planar smoke test also produces nonzero light at radius 0.5.

Focused software-GPU tests pass 81 cases per loop, including new axis-plane
coverage, altered-moment validation failures and existing caps/blockers. CPU tests
cover 1:3 unequal-area normals, antipodes, tint independence, original bins and
compact direction error (worst 0.05463° over 1,000 deterministic directions).
The eight-byte packed record and measured scene cache sizes are unchanged.
Results: /tmp/normal-guided-moments-check.log and
/tmp/normal-guided-moments-acceptance.jsonl. No native timing or full-detail quality
claim follows from these checks.

## Larger candidate budgets (2026-11-28)

Owner requested budgets 4 and 8 in addition to 0/1/2. Keep default 1. Extend the
streaming ranked candidate buffer to eight slots, with at most the requested
number of validation attempts (failures included), hence at most 8 or 16 extra
traversals for budgets 4 or 8. Retain the same per-bin proposal, area/proximity
score, normal moments, visibility and attempted-count average. No retries or
additional draws from a bin are implied: a planar cluster with one eligible bin
still produces one candidate. No summary rebuild is needed when editing budgets.
Focused checks cover validation/UI, ranked top eight and failed-attempt caps for
both new budgets, all storage forms and both shader loop implementations.

Verification: focused browser checks pass 135 cases per loop over all budgets,
plus UI/cache lifecycle and scene smoke. Final stable insertion passes another
54 cases per loop at budgets 1/8, including top-eight retention and tie order
after insertion of a higher score. CPU validation, spike typecheck and lint pass.
No full suite or native performance benchmark was run for this selector change.

## Reflected-light pixel diagnostics (2026-11-28)

Owner authorized per-pixel diagnostics for diffuse → one mirror → emitter paths.
Add guide-only views: Render (default), Hit frequency, Hit overlay, Isolated light;
source filter Both (default), Ordinary rays, Targeted candidates. Camera → mirror
→ emitter without a preceding diffuse scatter and longer post-diffuse mirror
chains are excluded. Camera prefixes before the diffuse receiver are permitted.

For each image sample, record two boolean hit events and two RGB contributions.
Ordinary detection uses the existing unoccluded reflectedEmitter result after
exactly one mirror since the first diffuse scatter. Targeted detection uses the
existing guide.visible>0 and guide.radiance (already averaged over attempts).
A hit requires positive emitter radiance, but not positive path throughput.
A targeted sample is counted once even if several candidates succeed. Summing
booleans and dividing by image samples gives per-pixel frequencies in [0,1].
Both-source frequency is RGB(ordinary,targeted,0): red ordinary, green targeted,
yellow overlap across accumulated samples, not necessarily the same sample.
Selecting one source zeros the other channel. Frequency bypasses radiance tone
mapping, retaining normal linear-to-sRGB display conversion. Overlay accumulates
0.25*fullRadiance+0.75*frequencyColour; it is deliberately a dimmed-scene overlay,
with normal display tone mapping. Isolated light returns selected RGB contribution
only, without reweighting or changing paths. It is an accounting view, not a claim
that the guide's biased contribution is correct transport.

Reuse the existing accumulation buffer and preview schedule; changing view/source
restarts deterministic sampling. No extra rays, buffer, atomics, measurement
readbacks or per-sample DOM updates. Specialization constants remove bookkeeping
from the default render view; geometry summaries are reused across view changes.
Diagnostics only apply in normal-guided mode; settings are retained but ignored
when another indirect mode is selected. Disable/reject denoising during diagnostics
and keep the existing shadow-ray/reference-caustic restrictions.

Focused checks: channel/source selection, per-sample frequency cap with multiple
successes, energy additivity between isolated sources and render budget deltas,
ordinary-only results independent of candidate budget, zero-budget/no-diffuse
fallback, exclusion of camera-only and multi-mirror emitter paths, default image
preservation, cache/UI/validation lifecycle and both shader loops. No full suite
or broad rendering benchmark is required for this isolated spike feature.


Diagnostic implementation evidence: `mirror-diagnostic-check.mjs` passes 84 GPU
cases on each loop, plus offscreen display checks. Controlled camera-only,
one-post-diffuse-mirror and two-post-diffuse-mirror paths validate classification
against exact reflected-emitter energy. All four views and three source filters
are exercised; multiple-target-hit input still produces frequency one. Offscreen
frequency red displays 255 versus beauty-tone-mapped 208 for the same input one.
App lifecycle checks isolated-source additivity, targeted isolated energy equal
to Render(budget1)-Render(budget0), ordinary-source budget independence, normalized
frequency, no-diffuse fallback, return-to-render hash, UI/denoise/cache reuse and
ignored settings in other modes. At 64×48/32 samples/radius1/seed17 the event view
records 113 ordinary-hit image samples and 3,202 targeted-hit image samples; GPU
summary/config stays 2,352 bytes. No new persistent pixel buffer is allocated.

Existing diffuse normal-map regressions pass 66 cases per loop with default views,
including allocation cleanup and committed-cache preservation. Logs:
/tmp/mirror-diagnostic-check.log and /tmp/mirror-diagnostic-regression.log.
CPU enum validation, spike typecheck, focused Biome and whitespace checks pass.
No full suite or native performance benchmark was run for this diagnostic feature.


## Colored-boxes diagnostic analysis (2026-11-28)

At the owner's request, compared matched diagnostic and Render views at128×96,
128samples, B3, default radius0.5, map8×8/extent.4, balance.5, no denoise. Seed17
collected ordinary/targeted frequency, isolated ordinary/targeted and Render
budgets0/1. Seed18 repeated both isolated sources. Seed17 targeted budget8 was
also captured. Camera and lighting stayed fixed. No renderer behaviour changed.

- Ordinary572 vs targeted52,229 successful image samples; ordinary507 positive
  pixels vs targeted2,668, with506 shared. Nearly all observed ordinary-hit pixel
  locations are represented by targeted illumination, although this is not proof
  of complete path coverage.
- Summed linear Rec.709 luminance: ordinary66.2642 vs targeted11.9840 (18.09%).
  Seed18:69.5994 vs11.8588; two-seed energy ratio17.55%. The underweight/incomplete
  guide hypothesis is more plausible than discarding most visible pixel regions,
  but these observations do not identify a unique normalization or clipping fix.
- Added light is0.584% of full-render baseline energy, or2.602% within the2,669
  pixels with any detected reflected light. Original firefly terms remain.
  At pixel(119,59), two ordinary events contribute luminance.4111 while30 targeted
  events contribute only.0120; full luminance changes.5086→.5206. Adding the guide
  does not suppress that bright sample.
- Relative per-pixel change between two seeds (RMS difference / RMS pair mean)
  is1.688 ordinary vs.201 targeted. This is a small two-seed stability diagnostic,
  not a reference-error or convergence proof. Isolated image exposures are equal.
- Budget8 target is bit-identical to budget1: each planar cluster offers one
  eligible receiver-facing normal bin. The numerical Render(1)-Render(0) agrees
  with targeted isolation within3.13e-7 maximum component error.

Recommendation: address the conditional seed/bin probability and overlapping path
estimates, using the established planar virtual-light mode as a controlled
reference. A direct switch to targeted-only would lose much reflected energy;
a global brightness multiplier would not establish spatially correct weighting.
No implementation of that recommendation was made in this analysis.

[Labelled comparison](analysis/mirrors-diagnostics-2026-11-28.png) and
[settings/statistics/hashes](analysis/mirrors-diagnostics-2026-11-28.json) are saved
with this note. Raw arrays and analysis scripts are ephemeral in
/tmp/mirror-scene-analysis and /tmp/analyze-colored-mirrors.mjs. Software-GPU
readbacks measure rendering behaviour; native GPU speed was not measured.

## Planar replacement estimator (2026-11-28)

Owner authorized an opt-in replacement experiment after the energy analysis.
Keep Additive as the existing default. Replacement handles diffuse → one coherent
planar mirror group → emitter, using the existing planarMirrors grouping and
shared planarLightSample connection/visibility code. For the initial bounded
implementation, discover groups only in scenes with <=64 mirror triangles and
handle up to8 groups; larger scenes or remaining groups retain ordinary paths.
This is explicitly a planar control, not a solution for arbitrary curved normals.

At every diffuse receiver with enough remaining interactions, draw K proposals
(K=the candidate budget), each selecting a supported group uniformly with known
probability 1/M. Sample its virtual spherical light; contribution is the shared
finite-mirror visibility result * receiverThroughput * receiverAlbedo/pi * M/K.
Failures remain zero in the K-sample average. Proposals do not depend on a random
seed ray discovering the cluster, so the unaccounted cluster-discovery probability
is removed. Balance/proximity/bin ranking do not apply to this strategy. Repeated
samples within a group are allowed. At most2K extra visibility traversals.

Suppress an ordinary emitter term only after exactly one post-diffuse mirror and
only if that primitive belongs to a supported group. This partition is fixed by
geometry/strategy/budget, independent of candidate success. Environment, intervening
diffuse geometry, unsupported mirrors and longer mirror chains stay ordinary.
Budget0/zero-radius/no-supported-groups keep ordinary sampling. Targeting remains
limited by the scene's interaction budget; camera-only reflections remain ordinary.
Diagnostics ordinary frequency/energy count retained paths, excluding suppressed
emitter terms; targeted views record the replacement samples. Denoising restrictions
and reference caustic/shadow-ray integration stay unchanged.

Store up to8 plane records (p/first and n/last) in unused .w lanes of the existing
128 direction vectors; .xyz normals are untouched, final lane stores count. No
new GPU buffer or ABI size. CPU grouping/plane table shared across samples and
lights. Strategy switches rebuild the mode-specific summary key; budget edits
reuse geometry. Test known-probability weights, unsupported/failure fallback,
energy vs existing planar reference, zero retained covered ordinary term, unchanged
budget0/additive outputs, diagnostics/cache/UI and original normal-map regressions.


Replacement evidence: /tmp/mirror-replacement-check.log reports supported groups2,
zero covered ordinary term, budget0 exact reference, budget4 new/reused sampling,
frequency bounds, UI and point-radius fallback. At64×48/N128/B3/radius.5/seed17,
existing all-groups planar reference summedRGB56.1382; replacement K1=56.4098,
K4=56.6273 (K4/reference1.00871). Shared connection geometry is reused; group
selection and normalization are tested against the all-groups stratified reference.

/tmp/mirror-replacement-partition.log passes12 controlled GPU cases for each of
replacement/forced-failure/unsupported variants on each loop (72 total). Checks
subtract isolated target energy from full render to verify camera-only and longer
mirror-chain retention; the one-mirror diagnostic intentionally excludes those
families. Forced failure still suppresses the covered ordinary term. Unsupported
coverage preserves it. /tmp/mirror-replacement-regression.log passes baseline84
cases per loop plus original diagnostics lifecycle/denoise/source identities and
the unchanged default hash. CPU table/range/normal/strategy checks and spike
TypeScript/Biome/whitespace checks pass. No full suite/native performance claim.

At128×96/N128, matched full renders show substantially fewer mirror-light speckles,
with replacement/ordinary full luminance ratio1.000041. This global ratio is not a
convergence proof; isolated-energy agreement is the more useful validation.
[Before/after comparison](analysis/mirror-replacement-2026-11-28.png). Raw arrays
and metadata remain under /tmp/mirror-replacement-analysis. Additive stays default;
this control does not resolve arbitrary curved-cluster selection densities.

## Longer-interaction tendrils follow-up (2026-11-28)

Owner reported residual speckles in mirror-reflected tendrils at8 interactions.
A diagnostic-only browser interception changed ordinary event classification to
post-diffuse mirrorDepth>1, preserving the production depth==1 suppression rule.
Preview18,392 triangles,64×48/N64/radius.5/seed17, replacement K1, two supported
planes: B3 records0 events; B8 records3 events in3 pixels. Isolated luminance sum
1.9291, peaks.6782/.6412/.6097 at(37,33),(26,34),(28,32). Rare retained multi-mirror
emitter paths therefore reproduce bright outliers despite single-mirror replacement.

A camera-mirror prefix by itself is not excluded: camera→mirror→diffuse→mirror→light
is covered when the interaction budget permits. The unhandled family has two or
more mirrors after the diffuse receiver, e.g. camera→mirror→diffuse→mirror→mirror→light.
Current public diagnostics intentionally classify only one post-diffuse mirror,
so those retained paths require this temporary broader instrumentation.

No renderer changes made for the diagnosis. /tmp/tendrils-long-mirrors.json and
/tmp/diagnose-tendrils-long-mirrors.mjs retain the evidence. A bounded follow-up
could sample ordered mirror pairs with known pair-selection probabilities and
validate all three segments, replacing exactly that additional family while
retaining longer unsupported chains. Simply suppressing all retained mirror light
would discard energy. This diagnosis does not approve a pair-estimator implementation.
