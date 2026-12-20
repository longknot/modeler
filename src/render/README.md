# render

WebGL2 backend: context, programs, buffers, bones, sizing, disposal.

See SPEC-0060 and the `webgl2-renderer` skill. Supplying `images` enables
SPEC-0930 Phong base-color shading. The backend owns the image snapshots and
mip chains shared by its parts. Unit 0 holds bone poses and unit 1 holds the
current material image. SPEC-0940 provides local spherical UVs for textured
BALL geometry on both raster backends.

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
