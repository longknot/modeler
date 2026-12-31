# A queryable compiled model

Headless experiment · modeler.js 0.6.0 · 2026-12-31

**A host can query the ground even when the visible world is empty.**
The prototype binds the MDG program once. Either JavaScript or an MDG
placement can be first to request a static surface. Both use the same
isolated mesh and spatial index. The experiment leaves the published API,
MDG grammar and `captureProjectionTargets` unchanged.

The [follow-up experiment](phase-two/README.md) adds track queries and
two independently controlled WebGL2 views. Its demo uses a single
compiled model to drive both canvases.

## Try it

Run from the library root with dependencies installed. No browser is needed.

```sh
node --import tsx spikes/queryable-model/check.mjs
npm run build
node --import tsx spikes/queryable-model/games.mjs
node --import tsx spikes/queryable-model/bench.mjs
```

The game checks and measurements reuse the [Dustline MDG experiment](../vehicle-motion/mdg/README.md),
which imports the built library. Add `--lumen` to either of the last two
commands in the parent workspace to also load the trusted local
`../third-party/chatgpt/games/Lumen/Orbit.mdg` and run its `relief.js`
height generator. The benchmark launches fresh Node workers with
`--expose-gc`. Neither game needs changes to its MDG files.

Save the following as a module in the library root and run it with
`node --import tsx`. The uninvoked ground is available without adding
a dummy placement or changing the start rule.

```js
import { compileModel } from './spikes/queryable-model/model.mjs'

const source = `startshape WORLD
rule WORLD {}
rule LAND { VERTEX {x -2 z -2} VERTEX {z 2} VERTEX {x 2 z -2} }`

const compiled = compileModel(source)
if (!compiled.ok) throw Error(JSON.stringify(compiled.diagnostics))
const { model } = compiled
try {
  const result = model.surface('LAND')
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics))
  const ground = result.value
  const scene = model.sample({ time: 0 })
  if (!scene.ok) throw Error(JSON.stringify(scene.diagnostics))
  console.log(scene.geometry.positions.length) // 0
  console.log(ground.raycast({ origin: [0,5,0], direction: [0,-1,0] }).position) // [0,0,0]
  console.log(model.stats()) // { meshes: 1, indices: 1 }
} finally {
  model.dispose()
}
```

## What counts as the same surface?

The key is the qualified definition name within one compiled model.
`model.surface('Kit.LAND')` starts at the identity frame and time zero
with live defaults, fresh selector state and the same bound inputs as
`project(Kit.LAND)`. A transformed `LAND {y 2}` call belongs to the scene.
It can yield a different hit and remains independent. A definition lookup
forces evaluation, so a missing name yields a diagnostic. In contrast,
[the capture option](../../spec/1430-static-scene-startup.md) reports only
targets the scene actually reached.

[model.mjs](model.mjs) supplies the evaluator with a model-owned
`resolve(name, evaluateTarget)` method. On first access from MDG it invokes
the supplied evaluator. On first access from JavaScript it mirrors the
[isolated target settings](../../src/evaluator/index.ts#L224-L242).
The cache publishes a mesh only after a successful build. Calling
`getGeometry()` copies that mesh. The first projection, raycast or
closest-point query builds the index. Subsequent reads share it.
`stats()` counts successful isolated builds only, excluding ordinary
scene meshes and Dustline's obstacle index.

Each scene sample starts a fresh evaluation. The model keeps its compiled
inputs and all successful targets until disposal. Surface handles borrow
by name, so disposing the model invalidates the handles and releases the
cache even when a handle is still reachable. Already returned geometry,
hits and anchors belong to the caller.

## What matched

- **Lumen.** Both call orders matched the capture path for all 56,288
  scene triangles, 304 anchors and 15,360 captured globe triangles.
  Both direct beams were blocked. All four relay spans at the suggested
  midpoints were clear and both sites cleared the bases. Replacing the
  start rule body with an empty body in memory produced zero scene
  triangles and zero anchors. Asking for the globe still returned the
  identical terrain. Reusing the original lighthouse coordinates gave
  the same beam decisions.
- **Dustline.** The 89,888 terrain triangles matched the captured positions.
  The two paths fed the same [packing function](../vehicle-motion/mdg/landscape.mjs)
  and produced identical tile bounds, 17,597,184 bytes of packed vertices,
  3,072 anchors and 14 gate poses.
- **Isolation.** [The focused checks](check.mjs) cover module resolution,
  input and snapshot mutation, selectors, failed reads, a moving anchor,
  live defaults, time-zero targets, query order and disposal. A geometry-only
  request built zero indices. An extra definition read preserved the
  sequential guide's X = 2 and the seeded scene geometry across out-of-order
  samples.

## Measurements

Medians of five fresh processes per case on Linux x64, Node 22.22.0.
The final run includes a second memory reading after releasing terrain access.

| Game and path | Scene ready (ms) | With terrain queries (ms) | µs/ray | Held (MiB) | After release (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Lumen, capture | 647 | 700 | 10.23 | 16.02 | 12.19 |
| Lumen, model | 641 | 641 | 10.23 | 16.50 | 12.15 |
| Dustline, capture | 2,376 | 2,552 | 5.34 | 27.46 | 20.96 |
| Dustline, model | 2,320 | 2,320 | 5.87 | 44.46 | 20.92 |

[bench.mjs](bench.mjs) alternates order and excludes process startup,
module loading, file reads and height generation. Both paths use the
same source checkout. Scene readiness includes compilation and sampling.
For Dustline it also includes tile packing and the obstacle index.
For Lumen it stops at the scene buffers, before game-specific vertex
conversion. No browser, GPU or frame-rate measurements are involved.

The next column includes a host terrain index. The model already has
one from projection. Lumen requires it for gameplay. Dustline normally
uses a height grid, so the extra terrain index and road rays are a
synthetic comparison. After 1,024 warm-up rays the timed loop repeats
the same rays ten times. Sums of hit distances agreed across both paths
and all five processes for each game.

Held memory estimates the increase in Node heap used plus ArrayBuffer
bytes after two forced collections. Lumen keeps its returned scene,
including the captured globe on the baseline path. Dustline keeps packed
tiles, gates and obstacles. Both keep terrain queries available. The final
reading retains the game output while dropping the baseline index and
captured buffers or disposing the model with the expired handle still
reachable. These are estimates of retained data, not peak memory or RSS.

### Decision

**Keep definition resources until model disposal for now.** The most
useful result is that queries work with no placement at all. Lumen also avoids rebuilding its index. Median time to
query readiness fell by 59 ms here and 41 ms in an earlier five-process
run. Ray throughput showed no consistent improvement. The prototype
also bypasses retained-plan preparation, so the timing difference cannot
be attributed entirely to index reuse.

Dustline retained about **17 MiB** of additional CPU memory while
the terrain remained queryable. The prototype keeps full terrain
attributes for future geometry copies. Capture can discard them after
packing. Disposal brought both paths back to about 21 MiB. This cost is
acceptable for the experiment. Defer finer-grained release helpers until
a host needs them. Preserve the existing one-shot API and its reached-target
semantics.

## Scope of the first experiment

This is a spike-local JavaScript adapter to internal TypeScript modules.
It accepts parameters, a module resolver and height maps. It evaluates
world-space geometry for each sample without a retained animation plan
or backend checks. Sample times are explicit nonnegative seconds. This
experiment rejects negative times and bypasses view timeline clamping.
It has no attached views, asynchronous kernel loading, cache eviction,
normal alignment, occurrence selection or track query handles.

A production design should share the engine's isolated evaluation helper
and use a typed resolver interface. Keep track collection separate while
[selector state belongs to the geometry pass](../../adr/0010-pass-local-evaluation-state.md).
The [spike plan](SPEC.md) records the six checks and exclusions.
