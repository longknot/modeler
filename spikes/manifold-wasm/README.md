# Manifold WASM as a Modeler solid backend

At Modeler commit `ff4a64a`, Manifold 3.4.0 reduced warm compilation
time by **23–44×** on three static solid scenes. This is the npm
version referenced by the local Babylon.js CSG2 checkout. The spike
calls Manifold directly. It changes no production code, package
dependencies or public API.

## Library follow-up with checked placement

The [opt-in library API](../../README.md#load-manifold-when-a-solid-is-used)
uses Manifold 3.4.1. The original 3.4.0 benchmark below describes the
prototype. The library validates native inputs, exports a checked local
boundary and runs the normal placed Float32 conversion. Compare the
following timings when planning an application.

| Fixture | Native ms | Manifold ms | Ratio | Native / Manifold triangles |
| --- | ---: | ---: | ---: | ---: |
| Flange | 1,430 | 269 | 5.3× | 2,414 / 984 |
| Pipe manifold | 472 | 110 | 4.3× | 884 / 468 |
| Sculpture | 85 | 21 | 4.0× | 186 / 80 |

Local Node 24.24.0 with tsx. Each fixture ran four alternating pairs
starting with Manifold. Discard the first pair and take the median of
the remaining three per kernel. These small samples illustrate the cost
of the integrated path. Validation, version and attribute handling changed
together. An additional audit found matching shell depth and genus and
absolute volume differences below 2e-7 across the three fixtures.

Run from the library root with development dependencies installed.

```sh
node --import tsx --input-type=module <<'JS'
import { readFileSync } from 'node:fs';
import { compileGeometry, compileGeometryAsync } from './src/index.ts';
const options = {
  solidKernel: 'manifold',
  loadManifold: async () => (await import('manifold-3d')).default(),
};
for (const name of ['flange', 'manifold', 'shadows']) {
  const source = readFileSync(`test/fixtures/models/solid-${name}.mdg`, 'utf8');
  for (let pair = 0; pair < 4; pair++) {
    for (const kernel of ['manifold', 'native']) {
      const start = performance.now();
      const result = kernel === 'native'
        ? compileGeometry(source)
        : await compileGeometryAsync(source, options);
      if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
      console.log(name, pair, kernel, performance.now() - start, result.geometry.positions.length / 12);
    }
  }
}
JS
```

## What was measured

[The runner](run.mjs) redirects only the solid imports in the geometry
builder. Both paths run the same `compileGeometry` call on the same MDG
text, including parsing, evaluation, input generation and final Modeler
buffer emission. Native uses SPEC-1250. The WASM path adapts Modeler
meshes before and after each solid chain. It checks Manifold status and
requests the triangle count after every operation to force evaluation,
then releases all Manifold objects before the timer stops.

Linux x64, Intel Core i7-8750H, Node 24.24.0, local files. Two fresh
processes used opposite starting orders. Each warmed both engines once
per fixture, then ran two symmetric cycles. Medians use eight samples
per engine and fixture. The tests exclude file reads, initial module
loading, independent result checks, rendering and export. Times are ms.

| Scene | Operations | Native median (range) | WASM median (range) | Ratio | Native / WASM triangles |
| --- | --- | ---: | ---: | ---: | ---: |
| [Flange](../../test/fixtures/models/solid-flange.mdg) | Two differences | 1,473.0 (1,443–1,618) | 33.49 (28.4–39.5) | 44.0× | 2,414 / 984 |
| [Pipe manifold](../../test/fixtures/models/solid-manifold.mdg) | Two unions and a difference | 487.6 (479–506) | 14.12 (12.4–15.6) | 34.5× | 884 / 388 |
| [Sculpture](../../test/fixtures/models/solid-shadows.mdg) | Intersection | 88.2 (86.6–90.0) | 3.90 (3.7–4.2) | 22.6× | 186 / 80 |

| Scene | Engine | Prepare operands | Boolean operations | Convert output |
| --- | --- | ---: | ---: | ---: |
| Flange | Native | 103.36 | 1,061.45 | 284.49 |
| | WASM | 3.50 | 10.67 | 1.90 |
| Pipe manifold | Native | 34.75 | 349.35 | 93.77 |
| | WASM | 1.41 | 4.03 | 0.28 |
| Sculpture | Native | 9.07 | 60.23 | 16.12 |
| | WASM | 0.46 | 0.79 | 0.10 |

Phase medians are independent. The remaining time includes the common
MDG and geometry pipeline, and cleanup. The WASM path does less work
on validation and emits fewer triangles. The measurement combines
algorithm, precision, runtime and output differences. It cannot isolate
a speedup attributable to WebAssembly alone.

### Startup and distribution

Nine fresh processes took a median **51.7 ms** (48.7–58.4 ms) to import
the local JS module, instantiate WASM and call setup. The first flange
compile in the WASM-first process took another 94.7 ms, for about
146 ms including initialization in that run. See the [on-demand browser experiment](demand.md) for Chromium loading
and simulated network limits. Mobile performance remains unmeasured.

| Optional file | Bytes | Gzip bytes |
| --- | ---: | ---: |
| manifold.js | 107,625 | 21,842 |
| manifold.wasm | 455,910 | 183,737 |

This is about 201 KiB compressed for both files, excluding the adapter.
Gzip sizes use separate level-9 compression. Only the two runtime
files were loaded from the package. No third-party binaries are stored
in the repository.

## Accuracy and scope

The [adapter](adapter.mjs) handles these fixtures only. Eight of nine
raw indexed inputs failed direct Manifold construction. The adapter
reconciles adjacent triangle winding and orients each disconnected
input shell by signed volume. The fixtures have non-nested input shells,
one material per source, identity output placement and nonempty results.
It passes Float32 positions, normals, colors and weights, links property
vertices using the original indices, and maps Manifold run IDs back to
materials. A geometric normal replaces a missing or inward normal.
No generic repair of arbitrary meshes is attempted.

Native retains exact intermediate positions and audits the Float32
conversion. The WASM adapter does not provide those guarantees.
[An independent check](audit.mjs) welded each final Float32 stream by
position and applied Modeler's boundary validator without orientation
repair outside the timed paths. Both versions passed on every scene.
The resulting bounds, shell counts, depths and genera matched.
Repeated builds with the same backend in one process returned identical
buffers. Different triangulations preclude byte equality across backends.

| Scene | Genus | Native volume | WASM volume | Relative difference |
| --- | ---: | ---: | ---: | ---: |
| Flange | 7 | 2.7518897803 | 2.7518897919 | 4.2 × 10⁻⁹ |
| Pipe manifold | 2 | 1.9521906404 | 1.9521907866 | 7.5 × 10⁻⁸ |
| Sculpture | 0 | 3.1415802534 | 3.1415802779 | 7.8 × 10⁻⁹ |

Volumes above come from exact sums on the emitted meshes, rounded for
display. Total area differed by less than 4 × 10⁻⁹ relatively. Area
per material, identified by distinct base colors, differed by less
than 3.2 × 10⁻⁸ relatively. These checks do not prove equal surfaces or
shading. On the pipe, 108 native corner normals had slightly negative
alignment with the triangle after Float32 conversion (normalized dot
products down to about −1.03 × 10⁻⁸). The WASM path had none after its
fallback. No visual comparison was performed.

The independent audit of the WASM flange took 72–86 ms in the two
processes, including exact volume evaluation. Requiring that audit
on every preview would materially change the warm timings.

### Float32 input control

A second pair of processes rounded the native input coordinates to
the same Float32 values and disabled exact profile recovery. Native
still uses exact arithmetic on those values. This diagnostic is outside
normal native behavior. Each row gives the entire chain of Boolean
operations before buffer conversion.

| Scene | Native ms | WASM ms | Ratio |
| --- | ---: | ---: | ---: |
| Flange | 580.04 | 10.61 | 54.7× |
| Pipe manifold | 196.40 | 3.87 | 50.8× |
| Sculpture | 30.43 | 0.81 | 37.4× |

The native pipe operation completed, but its final conversion consistently
rejected a collapsed or reversed Float32 triangle (GEO-E011). Standard
native compilation of the original MDG passed. Avoid routing every
backend through an early Float32 conversion.

## Implications for Modeler

1. Keep exact native solids as the default. Start with an optional,
   explicitly initialized Manifold preview adapter. Resolve one backend
   for the whole operation chain and keep its intermediate objects local
   to one build. Expose which backend was actually used.
2. Keep loading asynchronous at the application boundary and the
   initialized compile path synchronous. Test self-hosted versioned
   assets in the playground, offline and embedded clients. The current
   UMD can stay self-contained if the optional adapter lives separately.
3. A build excluding native CSG would also need a replaceable import
   boundary or separate entry point. Merely loading WASM on demand
   leaves statically imported native code in the bundle. Defer that
   packaging decision until measuring actual bundle savings.
4. The [placement sweep](placements.md) found topology differences.
   Before production, test nested input shells,
   coplanar contacts, mixed materials, placements, empty results,
   diagnostics, lifecycle and browser loading. Keep connected-region
   classification as an independent native optimization experiment.

## Reproduction

Run from the library root with Node 24 and existing dev dependencies.
The npm download goes to temporary storage and uses no lifecycle scripts.
The package tarball has the npm SHA-1 identifier
`855ee36b3e3109fdecdf0330b1ef3fc41a92df2a`.

```sh
out=$(mktemp -d)
(cd "$out" && npm pack --ignore-scripts manifold-3d@3.4.0 && tar xzf manifold-3d-3.4.0.tgz)
benchmark_manifold() {
  node --import tsx spikes/manifold-wasm/run.mjs "$out/package" "$@"
}
for i in 1 2 3 4 5 6 7 8 9; do benchmark_manifold --startup; done > "$out/startup"
benchmark_manifold > "$out/normal"
benchmark_manifold --reverse > "$out/reverse"
benchmark_manifold --float32 > "$out/float32"
benchmark_manifold --float32 --reverse > "$out/float32-reverse"
node spikes/manifold-wasm/summary.mjs "$out"
```
