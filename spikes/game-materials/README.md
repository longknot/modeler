# Foundry material submission

## Production comparison

Run from the library root with the Foundry arena available as described below.

```sh
PRODUCTION=1 node spikes/game-materials/benchmark.mjs
PRODUCTION=1 VERIFY_ONLY=1 MODELER_BROWSER=swiftshader node spikes/game-materials/benchmark.mjs
node scripts/palette-browser.mjs
```

PRODUCTION=1 compares the automatic library path with the ordinary studio
shader. An empty image table selects the ordinary path for controls and
historical prototypes. VERIFY_ONLY=1 skips timing. The standalone
palette-browser check needs no game assets.

On 2026-12-29 Chrome 159 on GTX 1050 Ti Max-Q at 1280 × 720 sustained
59.9–60 fps for both paths. Over two rounds of 120 measured frames each,
median submission fell from 2.2 to 1.4 ms without reflections and from
2.9 to 1.4 ms with reflections. Median draws over the six reference poses
fell from 763.5 to 36 and from 1,477.5 to 80.5 respectively. All 12 RGBA
and ordered triangle comparisons passed on both NVIDIA and SwiftShader.
See [method](palette.md) for pose generation and timing limitations.

## Historical experiments

See the [vertex layout comparison](layouts.md) for the packed index pair
and interleaved trials.

See the [dedicated material index experiment](palette.md) for the follow-up
with sustained frame timings and fallback checks.

Run `MODELER_BROWSER=swiftshader node spikes/game-materials/run.mjs` from the
library root with the sibling games archive available, or append the path
to Foundry-Game/arena.mdg. The default browser mode uses the project's
native harness. No game code or assets are copied into the package.

The spike intercepts WebGL2 uploads for the arena's 13 untextured materials.
Sort stably groups triangles by material, permuting all streams. The two
palette variants preserve triangle order, collapse material runs before
frustum culling and index a small uniform array per fragment or per vertex.
They borrow the unused U coordinate of this specific fixture. A general
solution would need a separate material index and a fallback for textures,
large tables and custom shaders. The experiment is isolated from shipping
code and changes no public data layout.

The coalesce variant uses the same vertex palette but keeps the original
visibility hierarchy. It merges adjacent surviving ranges only after culling,
including in the reflected pass.

## Software results

Chromium 148 SwiftShader, 512 × 288 with antialiasing. Six camera poses,
one warm-up circuit then two measured circuits. Each frame changes live
parameters and synchronously reads back the framebuffer. Times below are
median milliseconds from the patch to submission and to completed readback.
Changed pixels are the largest RGB difference count against the same
reference pose. Draw counts include the reflection pass when enabled.

| Reflection | Method | Draws | Triangles | Submit | Readback | Changed pixels |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Off | Original | 763.5 | 25,400 | 1.75 | 167.25 | 0 |
| Off | Sort | 20 | 33,304 | 0.90 | 168.60 | 32 |
| Off | Fragment palette | 8 | 28,856 | 1.00 | 229.90 | 0 |
| Off | Vertex palette | 8 | 28,856 | 0.90 | 183.15 | 0 |
| On | Original | 1,477.5 | 49,758 | 3.50 | 352.30 | 0 |
| On | Sort | 39.5 | 65,072 | 1.80 | 392.75 | 194 |
| On | Fragment palette | 16.5 | 57,200 | 2.00 | 505.90 | 0 |
| On | Vertex palette | 16.5 | 57,200 | 1.50 | 396.45 | 0 |

Sorting changed RGB channels by as much as 51 of 255 and violates the
existing draw order contract. Both palette variants preserved sampled
pixels. Longer runs also changed culling granularity, submitting about
15% more triangles with reflections. SwiftShader took longer to complete
the frame despite the lower CPU submission time. Synchronous readback
is a diagnostic and includes software rendering and synchronization.
The software run preceded the coalesce variant.

## NVIDIA results

Chrome 159 on NVIDIA Pascal under the project's native harness. Same
poses, scene and framebuffer dimensions. Results include both main and
reflected draws when enabled. The first run overlapped the library checks.
The repeat below ran after they ended.

| Reflection | Method | Draws | Triangles | Submit | Readback | Changed pixels |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Off | Original | 763.5 | 25,400 | 2.65 | 4.50 | 0 |
| Off | Sort | 20 | 33,304 | 0.90 | 2.85 | 60 |
| Off | Fragment palette | 8 | 28,856 | 1.25 | 4.45 | 0 |
| Off | Vertex palette | 8 | 28,856 | 0.85 | 3.60 | 0 |
| Off | Coalesce | 36 | 25,400 | 1.40 | 8.90 | 0 |
| On | Original | 1,477.5 | 49,758 | 3.60 | 12.30 | 0 |
| On | Sort | 39.5 | 65,072 | 1.15 | 9.35 | 394 |
| On | Fragment palette | 16.5 | 57,200 | 0.95 | 3.30 | 0 |
| On | Vertex palette | 16.5 | 57,200 | 0.90 | 3.45 | 0 |
| On | Coalesce | 80.5 | 49,758 | 1.40 | 3.80 | 0 |

Counts and pixel differences repeated exactly. Timings varied considerably.
In the first run with reflections the original and coalesced variants took
7.05 and 2.35 ms to submit, 15.95 and 15.65 ms through readback. Without
reflections they took 8.70 and 2.15 ms to submit, 12.35 and 10.45 ms
through readback. The modes run in fixed order. Do not infer frame rate
from these short, synchronized measurements.

## Initial recommendation

Keep the existing renderer for now. Coalescing after culling removes
about 95% of draws without increasing the number of submitted triangles.
The vertex palette alone reduces draw count further. Before adopting
either path, use a dedicated material attribute, measure unsynchronized
interactive frames at game resolution on both classes of device, and
test textured, legacy and mixed materials. Preserve original draw order.
