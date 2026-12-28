# Loading Manifold on the first solid

**Recommendation.** Target Manifold as the default for interactive solid
previews once the adapter covers Modeler's inputs and placement rules.
Keep existing synchronous calls deterministic and available offline.
Offer native explicitly and report the active solid backend separately
from WebGPU or WebGL. Changing a renderer should never change the solid.

The [browser experiment](browser.mjs) exercises the real MDG compiler
through a private [async entry](demand.mjs). No public API, package,
playground or UMD behavior changes. Manifold 3.4.0 is the default in
this experiment. Native remains statically linked.

## Browser measurements

The host serves gzip-compressed, same-origin files with caching disabled.
Playwright uses Chromium 148 on Linux. Times begin after loading the
compiler and exclude rendering. The first compilation includes finding
the solid, fetching and initializing the backend, compilation and
cleanup. Local medians use five new browser contexts. Network simulations
use three per setting with Chromium throttling applied after page load.
These are fresh pages in one browser process, not cold machine starts.

| Flange, first use | Load and setup (ms) | Total (ms) |
| --- | ---: | ---: |
| Loopback | 21.8 | 111.7 |
| 10 Mbps, 80 ms latency | 281.8 | 402.1 |
| 1.5 Mbps, 150 ms latency | 1,293.9 | 1,417.8 |

With the backend resident, median compilation took 36.3 ms for the
flange, 14.9 ms for the pipe manifold and 4.9 ms for the sculpture.
One native first flange build took 1,912.7 ms in a separate context.
This single control is indicative. See the [repeated Node
comparison](README.md) for paired steady-state measurements.

The additional transfer is **208,099 bytes gzipped** (566,473 raw) for
the fixture adapter, JS glue and WASM combined. This excludes HTTP headers.
The bridge is a minimal fixture implementation. The compiler build is
a private ESM bundle, so its size is not a production UMD measurement.
Small solids can take longer to download than to compute natively.

## Loading and failure behavior

- Ordinary geometry and an unused solid declaration trigger zero optional
  requests. The signal comes from actual operand preparation, independent
  of source text. Explicit native compilation also triggers zero requests.
- A single promise starts the adapter, JS glue and binary in parallel.
  Passing the buffered binary to the module avoids waiting for JS before
  starting its download, at the cost of streaming compilation. The binary
  fetch has a 15 second timeout. The JS imports have no explicit timeout.
- Two concurrent solid requests share one load. An ordinary compile can
  finish while it is pending. Each synchronous build owns a separate
  adapter session and disposes Manifold objects in a finally block.
  Computation still runs on the main thread.
- An HTTP 503 for the binary rejects the pending request. A later compile
  can fetch it again. Chromium remembered a failed JS import even after
  restoring the server. The loader retries only the failed module with
  one alternate query URL on the next request. Repeated failures at both
  URLs may require reloading the page.
- A page with CSP `script-src 'self'` blocked WASM compilation. Native
  still worked when explicitly selected. A host should distinguish
  unavailability from a rejected solid and offer a visible native option.
  Never silently switch kernels after a geometry error.

## Path to a default

1. Introduce a per-build solid provider and an async preparation step
   after evaluation exposes demanded solid sources. Keep the synchronous
   build for already initialized providers. This spike interrupts the
   first pass at operand preparation and replays the source once. Avoid
   replaying user resolvers or applying transient diagnostics to a view
   in production. Preserve the last frame during loading and discard
   stale completions if the user edits or disposes the view.
2. Keep assets in a versioned directory with a configurable base for ESM,
   UMD and self-hosted clients. Test the actual embedded client, offline
   hosting and cross-origin policies. This test covers same-origin ESM.
3. Before enabling the default, handle unnamed and mixed materials, empty
   results, nested inputs, transformed placements and diagnostics. Verify
   bounds, normals and geometry budgets. The current bridge assumes one
   named material per input, non-nested shells and identity placement.
   SPEC-1250 and SPEC-1260 require exact intermediates. Specify the
   approximate mode explicitly, with tests for the [13 topology
   differences](placements.md). Keep preview and export choices visible
   so users can reproduce a model.

## Reproduce

Use the [temporary package setup](README.md#reproduction), the local
Playwright Chromium installation and Node 24. Run from the library root.

```sh
node spikes/manifold-wasm/browser.mjs "$out/package"
```

The runner builds in memory, binds to loopback, prints asset sizes and
timings, checks request counts, fixture triangle counts, concurrent loads
and recovery, then closes the browser and server.
