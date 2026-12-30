# WebGPU material layout experiment

This spike measures the built-in WebGPU studio shading path. It leaves
the library and the playable Dustline demo unchanged.

## Results on 2026-12-30

**Try triangle lookup first in the production studio path.** On the terrain
it removed 12.00 MiB of the 12.34 MiB used by the expanded material stream.
It preserved the scalar bone input and 32-bit material IDs. It had the
lowest median CPU preparation cost on both devices. Both vertex-stage
lookups reproduced every sampled RGBA byte across all nine poses on each
run. The flat fragment trial changed a few pixels by one step per channel
on both devices. No consistent frame-time advantage justified that change.

The tables report medians in milliseconds and geometry size in MiB.
Changed and Δ are the largest changed-pixel count per pose and largest
absolute channel difference in 8-bit values. The [measurements](results.json)
contain all rounds and per-pose observations in run order, rounded to six
decimals and grouped by metric. Frame times are per submitted frame.

### NVIDIA Pascal, Chrome 159, 1280 × 720

Two independent runs, eight rounds pooled per row. Each layout rendered
480 timed arena frames and 240 timed terrain frames.

| Workload | Mode | MiB | Pack | Upload submit | Upload done | Frame submit | Frame done | Changed | Δ |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Foundry | stock | 12.774 | 22.850 | 4.950 | 12.400 | 0.012 | 2.568 | 0 | 0 |
| Foundry | vertex | 7.300 | 1.100 | 4.850 | 9.100 | 0.013 | 2.492 | 0 | 0 |
| Foundry | triangle | 7.452 | 0.300 | 5.150 | 10.150 | 0.014 | 2.393 | 0 | 0 |
| Foundry | fragment | 7.300 | 1.250 | 5.000 | 9.650 | 0.013 | 2.374 | 12 | 1 |
| Dustline grid | stock | 28.803 | 47.650 | 5.200 | 21.500 | 0.010 | 0.793 | 0 | 0 |
| Dustline grid | vertex | 16.459 | 2.700 | 3.850 | 14.250 | 0.010 | 0.755 | 0 | 0 |
| Dustline grid | triangle | 16.802 | 0.550 | 4.100 | 13.900 | 0.012 | 0.773 | 0 | 0 |
| Dustline grid | fragment | 16.459 | 2.550 | 3.550 | 13.050 | 0.010 | 0.733 | 4 | 1 |

The main benefit is geometry preparation and memory. Retained animation
already avoids repeating that work. In the first run the terrain took
0.682 ms per frame with stock and 0.708 ms with triangle lookup. On repeat
it took 0.820 and 0.822 ms. The pooled difference is smaller than the
variation between runs. Treat the frame results as a check for major
regressions. They do not predict game FPS.

### SwiftShader, Chromium 148, 512 × 288

One run, four rounds per row. Each layout rendered 48 timed arena frames
and 24 timed terrain frames. Individual stock Foundry round averages
ranged from 268 to 746 ms per frame, making timing rankings unreliable.

| Workload | Mode | MiB | Pack | Upload submit | Upload done | Frame submit | Frame done | Changed | Δ |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Foundry | stock | 12.774 | 70.700 | 10.900 | 20.300 | 0.046 | 434.617 | 0 | 0 |
| Foundry | vertex | 7.300 | 2.600 | 1.450 | 4.350 | 0.058 | 335.600 | 0 | 0 |
| Foundry | triangle | 7.452 | 0.250 | 1.650 | 3.850 | 0.038 | 400.483 | 0 | 0 |
| Foundry | fragment | 7.300 | 3.750 | 5.200 | 7.800 | 0.038 | 451.842 | 4 | 1 |
| Dustline grid | stock | 28.803 | 101.650 | 31.300 | 66.150 | 0.050 | 157.775 | 0 | 0 |
| Dustline grid | vertex | 16.459 | 6.500 | 18.400 | 40.150 | 0.033 | 164.425 | 0 | 0 |
| Dustline grid | triangle | 16.802 | 1.200 | 17.900 | 35.450 | 0.042 | 161.092 | 0 | 0 |
| Dustline grid | fragment | 16.459 | 6.350 | 18.550 | 35.700 | 0.042 | 167.117 | 2 | 1 |

## Production considerations

The per-triangle option costs one extra 32-bit ID per triangle and a
second vertex-stage storage lookup. It avoids slot remapping and changes
to the shadow caster’s bone input. The packed option uses fewer bindings
and helps sparse tables, but must handle overflow and shadow passes.
Before choosing the triangle path, check the device's storage limits and
that the extra ID and palette buffers together cost less than the current
48 bytes per vertex. A tiny mesh with a large unused table could lose.
Keep the existing path available for unsupported parts.

The spike uses bindings 2 and 3 inside its isolated pipeline. HDR already
uses those slots, and shadows use 4–6. Production needs a compatible layout
and per-part ownership with rollback and disposal. Validate textures,
HDR, shadows, surface hooks, reflections, multipart capture and resource
failure separately. Keep the existing five-buffer legacy path and raw shader
contract. No change to public geometry or CPU displacement data is required.

## Reproduce

Run from the library root with dependencies installed. The CPU checks are
self-contained. The browser test reads the local Foundry arena from
`../third-party/chatgpt/games/Foundry-Game/arena.mdg`. Pass its path as the
first argument if the archive lives elsewhere. No game code is executed.

```sh
node --import tsx spikes/webgpu-materials/check.mjs
RESULTS=/tmp/native.json node spikes/webgpu-materials/benchmark.mjs
MODELER_BROWSER=swiftshader RESULTS=/tmp/software.json node spikes/webgpu-materials/benchmark.mjs
```

The native harness uses Windows Chrome from WSL and checks for NVIDIA.
The software path uses Playwright Chromium with SwiftShader. Run them
separately on an idle machine. RESULTS is optional and overwrites the
named file. All tests are local to the spike.

## Layouts

| Mode | Bytes per vertex | Additional geometry storage | Material lookup |
| --- | ---: | --- | --- |
| stock | 112 | None | Three extra Float32 vec4 vertex attributes |
| vertex | 64 | 48 B per palette slot | Uint16 bone and slot, fetched in the vertex shader |
| triangle | 64 | 4 B per triangle and 48 B per table row | Original Uint32 bone and per-triangle ID, fetched in the vertex shader |
| fragment | 64 | 48 B per palette slot | Uint16 bone and slot, flat slot passed to the fragment shader |

All four use the same positions, normals, colors and weights. Stock uses
`mappedMaterialVertices` and the unmodified studio shader. The spike
changes the inputs of that WGSL in memory for the three trials. The two
vertex-stage trials retain the original interpolated material fields.
The fragment trial reconstructs those fields from the palette after
rasterization, which can change floating-point rounding.

Both packed modes assign slots to referenced materials in first-use order.
Slot zero holds legacy defaults. The triangle variant uses the original
table including unused materials, prefixed with the same legacy row.
Unsigned addition maps the 0xffffffff sentinel to zero. The lookup uses
the absolute vertex index divided by three, including the draw's first
vertex. The test uses non-indexed, triangle-aligned ranges throughout.

## Measurement

- Foundry has 39,864 triangles, 13 materials, 10 bone matrices and six
  animated camera poses. The terrain fixture uses Dustline's 213 × 213
  heights and original diagonal split for 89,888 triangles. It replaces
  Dustline's custom WebGL2 shading with three studio materials and some
  legacy triangles. Three views exercise near and distant terrain.
- Freeze uniform data, bones and production frustum-culling ranges per pose.
  Submit exactly those ranges in order. The offscreen target uses 4× MSAA,
  depth24plus and an RGBA8 resolve. Before timing, read back every pose for
  every layout and count pixels differing in any channel from stock.
  A nonzero difference is a measured result, recorded even on a passing run.
- Each of four rounds rotates the starting layout, repacks and uploads
  geometry, warms up one full pose cycle, drains the queue, then submits
  consecutive cycles without waiting between frames. NVIDIA runs 10 cycles
  per round at 1280 × 720. SwiftShader runs two at 512 × 288. Compare
  layouts within each device. Display cadence and resolutions differ.
- Geometry memory sums actual requested vertex and lookup buffer sizes.
  It excludes frame uniforms, bone matrices, attachments, staging memory,
  allocation granularity and CPU copies. The packing timer covers conversion
  of the bone and material streams. The upload timer starts afterward and
  includes buffer creation, all geometry writes and an empty submit to
  flush the queue. Frame timing includes uniform and bone writes, pass
  encoding, draws and submission. It excludes compilation, simulation,
  culling, readback and presentation.
- Submit measures elapsed CPU time through submission. Done measures elapsed
  wall time from the same start through queue completion. These overlap.
  Frame times divide the batch by frame count. They describe batch throughput.
  Individual frame latency and GPU-only execution were not measured. Browser clock
  resolution, scheduling and memory reclamation affect small differences.
