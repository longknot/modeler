# SPEC-0620 implementation plan

1. Approve SPEC-0620 after independent spec review and checklist self-review;
   amend companion public API/manifest/path-tracer scope documentation first.
2. API-R030: failing tagged HDR fixture tests, then bounded flat/old/new RLE
   decoder and shared EnvironmentImage/EnvironmentMap types/validation.
3. API-R031: failing manifest tests, then explicit selected environment preparation
   with preset precedence, snapshots and existing loader diagnostics.
4. RND-R125: failing tracer-option tests, then copy/validate map options before
   adapter acquisition and export types through ./render and ./scene.
5. RND-R126: GPU direction/filter probes and background/diffuse/mirror/glass
   captures, then immutable rgba32uint float-bit texture and WGSL bilinear ray lookup
   without optional float filtering features.
6. RND-R127: GPU deterministic capture/lifecycle assertions, then resource cleanup
   for initialization failure, device loss, disposal and shared capture use.
7. Run focused tests, real-device browser script and npm run check; resolve
   independent conformance review, update spec status/evidence and durable handover.

Each requirement maps to tagged tests named in SPEC-0620. No raster or wrapper UI
changes are planned. Preserve the existing working tree and read-only legacy.
