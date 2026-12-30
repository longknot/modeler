# WebGPU material layout experiment

Verified · 2026-12-30. Spike-local IDs only. Compare the SPEC-0650
48-byte material stream used by the studio shader with three alternatives.
Keep the production renderer, MDG, public buffers and shaders unchanged.
Measure studio rasterization without textures. HDR, shadows, surface hooks,
multipart resource lifetimes and fallback integration remain production gates.

## Requirements and test plan

- WGM-S001. Given valid non-indexed triangles, each layout MUST reproduce
  the existing twelve Float32 material fields, including legacy defaults,
  and preserve vertex order and all Uint16 bone values. In check.mjs compare
  to mappedMaterialVertices, including absent, mixed and sparse IDs. Packed
  layouts reserve slot zero for legacy and MUST report overflow beyond
  65,535 referenced explicit IDs. Triangle lookup MUST preserve Uint32 IDs.
- WGM-S002. Given the same frame and ordered ranges, benchmark.mjs MUST
  compare the stock studio WGSL against packed vertex, per-triangle vertex
  and packed fragment lookup on real WebGPU. Compare all resolved RGBA bytes
  against stock per pose and report changed pixels and maximum channel delta
  even if nonzero. Reject empty reference images, failed shader substitutions,
  WebGPU errors or missing adapters. Exercise nonzero firstVertex ranges,
  animated Foundry geometry and terrain from Dustline heights. Test both
  NVIDIA and SwiftShader. Differences are findings, not permission to change
  production output.
- WGM-S003. For each workload and layout the benchmark MUST report logical
  geometry buffer bytes including lookup tables, CPU packing time, upload
  submission and completion time, and sustained frame submission and queue
  completion per frame. Use warm-up, equal work per layout, rotated order,
  multiple rounds and medians. Keep readback outside timing. Document
  dimensions, sample count, adapter, raw observations and limitations.
  Use the local Foundry fixture read-only and fail clearly if unavailable.

## Decisions

2026-12-30 — Proposed to bound the experiment to the built-in studio path,
using the production shader and packing function as controls. These results
inform a later decision about amending the renderer specifications.

2026-12-30 — Approved under ADR-0009 after independent and self-review.
Check both sides of the packed slot limit. Measure buffer creation and
writes together and label queue completion as elapsed wall time.

2026-12-30 — Implemented WGM-S001–003. Independent conformance review
passed. Packed and per-triangle vertex lookups preserved the sampled RGBA
bytes. Fragment lookup changed up to twelve pixels per pose by one channel
level. Keep the experiment isolated pending production design.

2026-12-30 — Verified both CPU tests, two native NVIDIA runs, one
SwiftShader run and npm run check. README.md reports the measurements
and limits of the studio comparison. See results.json for individual rounds.
