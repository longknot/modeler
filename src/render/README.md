# render

WebGL2 backend: context, programs, buffers, bones, sizing, disposal.

Spec: `spec/0060-renderer-webgl2.md`. Skill: `webgl2-renderer`.

Swappable behind `RenderBackend`; explicit `dispose()`; context-loss safe.


`RenderBackend.uploadParts?(parts: readonly GeometryBuffers[]): void` is an
optional capability for ordered mixed rigid/dynamic geometry (SPEC0820).
WebGL2 and WebGPU raster implement it. The outer buffer object identifies an
immutable part: reuse its identity to keep GPU resources; pass a new object for
changed contents. Accepted snapshots protect against later caller mutation,
but reused identities are not rescanned. Reordering and duplicate entries reuse
resources while retaining draw order and shared depth. Preparation validates all
new parts before adopting the set; removed parts release resources. Captures use
the same ordered parts. WebGL context recovery reuses accepted snapshots.

Single-part scenes keep using `upload()`, including its mutation/snapshot
semantics. Custom backends can omit `uploadParts`; mixed scenes then fail at
compile with `ANIM-E006`, including initially empty dynamic constructions.
Path tracing currently omits this capability.
