# Foundry vertex layout comparison

On the GTX 1050 Ti, all three layouts sustained 59.9–60 fps.
**The packed pair saves an attribute and a buffer at little packing cost.**
There is no clear GPU performance advantage from making the complete vertex
stride 64 bytes.

## Reproduce

Run from the library root with the [palette benchmark prerequisites](palette.md).

```sh
LAYOUTS=1 node spikes/game-materials/benchmark.mjs
LAYOUTS=1 MODELER_BROWSER=swiftshader node spikes/game-materials/benchmark.mjs
node spikes/game-materials/check.mjs
```

All trials use the same arena, camera sequence, 16-slot table, visibility
tree and post-cull merging. The ordinary renderer supplies the reference
images and ordered triangle offsets and is released before timing. Each
layout runs in each order position once. The last row for each condition
reports pooled medians and 95th percentiles and the FPS for each round.
The default benchmark without LAYOUTS=1 still compares palette capacities.

| Layout | Bytes/vertex | Active buffers | Attributes | Index format |
| --- | ---: | ---: | ---: | --- |
| Separate byte | 63 | 6 | 6 | Independent Uint16 bone and Uint8 material |
| Packed pair | 64 | 5 | 5 | One uvec2 from two consecutive Uint16 values |
| Interleaved | 64 | 1 | 6 | Two Uint16 attributes at byte offsets 60 and 62 |

The pair only replaces the bone stream. The interleaved layout packs position,
color, weight and normal at offsets 0, 16, 32 and 48. Only the interleaved
layout has a 64-byte stride. Both larger formats add 119,592 bytes over
the separate byte for this arena. Empty buffer handles created by the
original backend are unused in the interleaved trial.

## NVIDIA GTX 1050 Ti Max-Q

Chrome 159, ANGLE D3D11, 1280 × 720, antialiasing on. Three rounds of
120 frames after 15 warm-up frames each. Each cell gives median / p95
milliseconds. GPU elapsed queries bracket the complete live update,
including both passes when enabled. All 360 queries per condition
returned valid samples. These measure the submitted workload as a whole,
so small differences do not isolate vertex fetch cost.

| Layout | CPU | GPU | CPU with reflection | GPU with reflection |
| --- | ---: | ---: | ---: | ---: |
| Separate byte | 1.3 / 2.1 | 3.47 / 4.10 | 1.8 / 2.5 | 5.62 / 6.76 |
| Packed pair | 1.1 / 1.6 | 3.48 / 4.17 | 1.6 / 2.5 | 5.54 / 6.40 |
| Interleaved | 1.3 / 2.0 | 3.44 / 5.64 | 1.8 / 2.3 | 5.68 / 6.41 |

CPU packing took **0.7 / 1.0 ms** for the separate byte, **0.9 / 1.3 ms**
for the pair and **6.4 / 8.4 ms** for interleaving. This measures allocation,
slot mapping and writing the packed stream for 119,592 vertices. It excludes
geometry validation and GL upload. Each layout was warmed six times and
measured 30 times in rotating order. Retained animation pays no packing
cost per frame.

## SwiftShader

Chromium 148, Vulkan SwiftShader, 832 × 468. Three rounds of 18 frames
after three warm-up frames each. All 54 elapsed queries per condition
returned samples. This measures a software renderer running on the CPU.

| Layout | Pack ms | Elapsed ms | FPS by round | Elapsed ms with reflection | FPS by round with reflection |
| --- | ---: | ---: | --- | ---: | --- |
| Separate byte | 0.8 / 1.1 | 347.71 / 440.07 | 2.9, 2.8, 2.8 | 573.27 / 709.54 | 1.7, 1.7, 1.8 |
| Packed pair | 1.1 / 1.5 | 357.89 / 454.35 | 2.7, 2.8, 2.8 | 577.06 / 718.33 | 1.7, 1.7, 1.7 |
| Interleaved | 7.6 / 8.3 | 348.31 / 426.73 | 2.9, 2.8, 2.9 | 582.52 / 703.28 | 1.7, 1.8, 1.7 |

## Decision

All three variants matched the original RGBA bytes and ordered triangle
offsets at six poses with reflections both off and on, on both renderers.
Draw counts were identical across layouts, with medians of 36 and 80.5.
There is no consistent winner on frame time. Prefer the pair if saving
one attribute location matters, or the separate byte to minimize staging
work and memory. Full interleaving adds substantial CPU packing work
without a consistent benefit here.

This is one retained scene on one discrete GPU and one software renderer.
The packed trials only handle eligible single-part palette geometry. They
skip the ordinary stream uploads and require a palette. The existing
fallback checks exercise the separate byte path. The packing checks
also verify field offsets and full-width indices for both packed formats.
No library layout or public geometry format changes.
