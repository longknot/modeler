# A dedicated material index for The Last Foundry

The original experiment borrowed the U coordinate. This one uses a
separate unsigned byte per vertex. A triangle's three vertices get the
same slot. The vertex shader fetches three vec4s from a uniform array and
passes them to the fragment shader with flat interpolation. The original
UV, hue and lightness values remain available.

The table only needs slots for referenced material IDs. The 13 surfaces
in this arena fit in a 16-slot table (768 bytes, 48 vertex uniform
vectors). A 64-slot table takes 3,072 bytes and 192 vectors. Neither size
changes the byte stream. The arena has 39,864 triangles, so the extra
vertex data takes 119,592 bytes. Geometry upload supplies both the table and
the stream. The six checked live updates issued no bufferData calls or
palette uploads.

The ordinary upload still validates geometry, checks material binding
limits and constructs exactly the same visibility tree. Each camera
pass joins adjacent ranges **after** culling. A gap of even one triangle
ends the draw. This preserves the order of overlapping surfaces and
does not draw through gaps introduced by culling.

## Reproduce

From the library root with the usual browser prerequisites, run

```sh
node spikes/game-materials/check.mjs
node spikes/game-materials/benchmark.mjs
MODELER_BROWSER=swiftshader node spikes/game-materials/check.mjs
MODELER_BROWSER=swiftshader node spikes/game-materials/benchmark.mjs
```

The check is self-contained. The benchmark reads
`../third-party/chatgpt/games/Foundry-Game/arena.mdg` by default.
Pass the location of that file as the first argument to override it.
Run one browser at a time, keeping its window visible. The script prints
the actual WebGL renderer, limits, backing resolution, per-pose counts
and cumulative results after each round. Capacity zero is the control.

## Method

The benchmark uses a 62° field of view, antialiasing and the game's
half-resolution planar reflection settings. It supplies all 28 live
parameters in one update per frame. The camera travels between six poses,
the five bots move and turn, and the locks change. The game loop, HUD,
AI and dynamic resolution adjustments are excluded.

Before timing, record actual draw commands and expand each into ordered
triangle offsets per pass. Compare each variant with its local control at
six poses with reflections off and again with reflections on. Check all
RGBA bytes in the final framebuffer. These checks do not compare devices
to each other. Remove the instrumentation before timing.

Use requestAnimationFrame with up to two submissions in flight. Poll WebGL
fences without blocking, waiting another callback when necessary. Include
the final drain in throughput. There are no pixel reads during timing.
CPU measures elapsed time inside setLiveParams, including any driver
waits. Interval measures time between starts of consecutive submissions.
Neither measures GPU execution time directly. Rotate variant order each
round, warming each one before measurement.

## NVIDIA results

Chrome 159, ANGLE D3D11, GeForce GTX 1050 Ti Max-Q, 1280 × 720.
Three rounds of 120 frames per condition, with 15 warm-up frames per
round. Draws are medians over the six checked poses. CPU and interval
are pooled median / 95th percentile in milliseconds. FPS is the range
of per-round throughput.

| Reflection | Slots | Draws | CPU (ms) | Interval (ms) | FPS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Off | Control | 763.5 | 2.1 / 3.5 | 16.7 / 17.1 | 59.9–60.0 |
| Off | 16 | 36 | 1.4 / 2.7 | 16.7 / 17.1 | 59.9–60.0 |
| Off | 64 | 36 | 1.3 / 2.1 | 16.7 / 17.1 | 59.9–60.0 |
| On | Control | 1,477.5 | 3.5 / 6.1 | 16.7 / 17.1 | 59.9–60.0 |
| On | 16 | 80.5 | 1.6 / 2.8 | 16.7 / 17.2 | 59.9–60.0 |
| On | 64 | 80.5 | 1.5 / 2.4 | 16.7 / 17.1 | 59.9–60.0 |

Both sizes matched every checked RGBA byte and triangle sequence.
The median triangle counts were 25,400 and 49,758 respectively.
No fence required an additional callback. The control already kept
up with the display. The benefit here is the time available for other
work on the main thread, about 1.9 ms per reflected frame at 16 slots.
The small difference between table sizes needs more runs to interpret.

## Software results

Chromium 148, ANGLE Vulkan SwiftShader, 832 × 468. This reduced backing
resolution simulates the game's resolution scaling. Two rounds per
condition, each with three warm-up frames and 18 measured frames. The
control ran first in round one and last in round two. All 12 comparisons
matched for final RGBA and triangle order. The draw counts matched the
hardware run.

| Reflection | Slots | CPU (ms) | Interval (ms) | FPS by round |
| --- | ---: | ---: | ---: | ---: |
| Off | Control | 10.7 / 29.8 | 800.4 / 1,817.8 | 1.7, 0.7 |
| Off | 16 | 6.5 / 29.2 | 898.2 / 2,777.5 | 0.7, 1.0 |
| On | Control | 17.4 / 42.8 | 1,306.2 / 2,582.6 | 0.6, 0.7 |
| On | 16 | 7.8 / 26.9 | 818.7 / 2,251.0 | 0.7, 1.3 |

Median submission time fell in both cases. Frame throughput varied widely
even between control rounds. The direction of the difference with
reflections off reversed between rounds. All four conditions spent most
of their time waiting for rendering. There is no reliable general frame
rate improvement here.

## Compatibility and adoption

The separate capture checks passed on both renderers. They exercise
sparse and repeated IDs, all 16 slots, overflow at 17, single-material
draws, legacy geometry, mixed legacy and explicit materials, then a
return to the palette. A rejected material ID kept the previous image.
Image and custom surface shader profiles bypass the modified program.
The check compares captured pixels with the control for both. It also
checks untouched weights and gaps between draws and passes.

For this scene I would start with **16 slots**. The larger table consumed
four times as many uniforms for negligible additional measured benefit.
There is evidence for reducing main-thread load in games with many short
material runs. A scene with a few long runs has much less to gain from
the extra index stream, vertex work and three flat varyings.

Keep this as a spike. It intercepts private shader and draw operations for
a single geometry upload path. It does not implement multipart rendering,
resource recovery after context loss or rollback on GPU allocation failure.
Fallback on a geometry change uses the ordinary draw loop but still runs
the modified vertex shader. Raw shaders, shadows, HDR and postprocessing
are excluded from the experiment. No production files or game assets change.

Before making this automatic, test an integrated or mobile GPU and a
low-draw control scene. A production spec should define when enough
draws can be saved to justify the extra work, preserve the original
program for ineligible scenes, and cover upload, retention, recovery,
capture and disposal across geometry parts.
