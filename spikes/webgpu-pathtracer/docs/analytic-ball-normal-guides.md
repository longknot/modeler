# Analytic BALL normal-guide experiment

2026-11-28 · owner-requested isolated spike extension.

Enable BVH normal-guided mirrors on native BALL scenes using the Additive strategy.
Keep exact quadratic intersections, radial normals, materials and the original
one-slot-per-ball BVH layout. Do not trace the fallback mesh or the bounds proxy.
Planar replacement cannot connect specular paths on a sphere and is explicitly
unsupported when native BALLs are present in this first version. Ordinary/budget0
paths and camera-visible reflections remain exact. The experiment retains the
additive guide's known weighting bias; enabling the mode does not establish a
correct spherical-mirror estimator or guarantee firefly reduction.

Each reflective native BALL (tag3) receives one dedicated normal-summary cluster
with bounds centre±radius and source-slot lookup. Diffuse balls (tag2) remain
unmapped. Existing mirror-triangle clusters coexist. Reject native geometry as
before in the diffuse normal-map modes; only the specular builder gains support.

Approximate the sphere's outward normal distribution with 4096 deterministic,
antipodally paired equal-area directions. Each contributes 4*pi*r*r/4096 and its
area-weighted normal moment to its original 4×4 or8×8 pyramid bin. Do not duplicate
patches for the inward side: a sphere already covers the full outward normal
space. Keep the same float/compact-oct normal storage and actual-hit validation.
The planes remain hit-centred as in the current additive experiment; curvature
and bin approximation can still reject useful proposals. No light bake or new
GPU buffer. Preparation must respect the existing memory budget.

CPU checks: total area, radius-squared scaling, normal moments/antipodes, exact
bounds/source lookup, coexistence, diffuse-ball exclusion, formats and memory
limits. GPU/app checks: exact budget0/one-bounce equivalence, finite images and
nonzero targeting, deterministic seed, selection/UI restrictions, storage/size
changes, light/sample cache reuse, plus existing analytic-intersection regressions.
Production DSL/API and specifications are unchanged.

## Initial evidence

`normal-ball-check.mjs` passes the analytic mirror-sphere app lifecycle at64×48,
64samples/B3/radius0.5/seed17: budget0 exactly matches one-bounce hash92f7ffd9...,
budget8 produces a nonzero deterministic guide contribution (hash66675f82...).
Sphere summary/config uses3248 bytes. All three representations produce finite
images; map-size edits, light/sample cache reuse, strategy rejection and UI state
pass. Existing analytic intersection/shadow/reflection probes pass30 cases per
loop variant, including BVH/brute-force traversal. CPU tests cover radius scaling,
antipodal moments and mixed source IDs, not just a mode-selector unlock.

```sh
node --import tsx spikes/webgpu-pathtracer/normal-ball-data-check.ts
CHROME_PATH=/usr/bin/chromium-browser node spikes/webgpu-pathtracer/normal-ball-check.mjs
```

No native-GPU performance or firefly-reduction claim follows from these checks.
