# Timed spline implementation

Use test/conformance/animation/spline.test.ts for all four library-owned requirements before implementation.

- ANIM-R051 — parse contextual header and timed transform-only keys, check AST spans and failures.
- ANIM-R052 — lower and validate aligned time arrays, check JSON round trips and malformed IR.
- ANIM-R053 — sample cubic position and aligned quaternion keys into bounded tracks, test uneven intervals, endpoints, rates and diagnostics.
- ANIM-R054 — integrate in track collection. Exercise nested camera, star geometry and retained colon seek against reference.
