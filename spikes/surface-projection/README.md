# Projecting MDG placements onto triangle surfaces

This experiment predates [SPEC-1420](../../spec/1420-surface-projection.md).
The library now supports both forms directly. The original measurements
below use the isolated experimental compiler.
The commands below generate the interactive example locally.

```mdg
rule PLACEMENT * CANDIDATES
  : project(TERRAIN, 0, -1, 0) {
  CACTUS["cactus"] {}
}
```

The candidate track controls distribution. The target rule supplies the
surface. The body sees the candidate pose with only its origin replaced.
This keeps a cactus upright on a slope and allows labels, local transforms,
color and weights to work as usual. A miss skips the body for that candidate.

- `project(TARGET, dx, dy, dz)` casts a two-sided ray in a fixed world
  direction after the full parent and candidate transforms. It accepts
  hits at distance zero. Direction magnitude does not set a maximum range.
- `project(TARGET)` finds the unsigned nearest point, including from
  inside a closed mesh. It can move a candidate sideways to an edge.
- `connect(GUIDE)` continues to operate on an ordered track. A triangle
  surface has no unique path order or interpolated guide pose.

## Try it

From the library root with dependencies installed, run

```sh
npm run build
node spikes/surface-projection/check.mjs
node spikes/surface-projection/build.mjs
MODELER_BROWSER=swiftshader node spikes/surface-projection/browser.mjs
```

Open `../outputs/surface-projection.html` in a WebGL2 browser. The file
contains baked triangles and guides, so it works offline. Use
`MODELER_BROWSER=native` with the repository's Windows Chrome setup.
Edit [layered.mdg](layered.mdg) and rebuild to change the fixture.
Eleven candidates between two levels give seven downward hits, six
upward hits and eleven closest points. Rotate to inspect the underside.
The guide overlay shows endpoints even when a surface occludes them.

The CPU checks also cover a transformed OBJ panel, a tilted triangle,
ties, misses, degenerate geometry, an empty surface, and a closed BALL.
For a custom fixture, import `experiment` from [bundle.mjs](bundle.mjs),
then use `const { project } = await experiment()` and
`project(source, options)`. The return value includes scene geometry
and anchors, a map of target snapshots, timings and individual hits.

## Dustline

[dustline.mjs](dustline.mjs) takes 30 horizontal poses plus a closing key
from the course and reuses the actual displaced LAND rule, height map and
cactus grammar. MDG resamples the road, skips some sites, chooses the
verge, offsets each plant and selects one of three scales. No candidate
reads a terrain height. The game itself is unchanged.

At Y = 30 m all 202 downward rays hit the 89,888-triangle terrain.
The largest difference from Dustline's independent piecewise linear
ground sampler at the base anchors was under 1e-10 m. The closest base
was 7.76 m from a sampled road center point. This measures base placement,
not mesh clearance or collisions. Repeating the run reproduced the
anchors and emitted positions.

| Same 202 origins | Down | Nearest |
| --- | ---: | ---: |
| Median horizontal movement | 0 m | 7.46 m |
| Largest horizontal movement | 0 m | 17.71 m |

Keep the explicit downward ray for roadside distribution. Nearest points
favor high ground when candidates start far above the surface. The two
forms serve different purposes even for a single height field.

### Indicative costs

Three runs of check.mjs on Node 24.24.0, two fresh downward compilations
per process. The table gives medians and ranges over those six samples.

| Stage | Median | Range |
| --- | ---: | ---: |
| Compile isolated terrain | 752 ms | 610–1,405 ms |
| Copy triangles and build surface index | 343 ms | 299–682 ms |
| Query all 202 sites | 6.0 ms | 4.0–12.0 ms |

The query measurement sums timed CPU calls. These figures exclude
bundling, compiling the placement scene, drawing and the comparison run.
They are local observations, with considerable variation in setup time.
Rebuilding a target for every candidate or animation tick would dominate
the cost. The next experiment should measure reuse of a prepared surface
for rendering, placement and gameplay queries.

## Implementation and boundaries

[bundle.mjs](bundle.mjs) instruments the indexed evaluator loop in memory.
[runtime.mjs](runtime.mjs) recognizes the two narrow header forms and sends
ordinary rules through the existing compiler. Each distinct target runs
once as an isolated identity root and gets one SPEC-1410 index per run.
The preview draws that same snapshot. A separate scene call that emits
the target normally would compile its geometry again.

A target names a rule definition, never a particular invocation. Put the
world transform inside the target rule. A separate `TERRAIN { y 5 }` in
the scene does not move the query target. Target selection that depends
on random draws elsewhere in the scene can likewise diverge. Only use
independent static targets. Measurements follow tessellated CPU triangles,
including displacement, with no shader-only deformation or analytic
sphere intersection. The hit includes the face normal for inspection.
Normal alignment is a separate design choice.

The original recommendation was to specify target dependencies and cycles, coordinate space,
seed isolation, snapshot lifetime and invalidation on input changes first.
Then add a typed iterator operation and pass a prepared surface resolver
into evaluation. Keep the compiler out of the per-site loop. The synchronous
hook, header matching and in-memory source instrumentation stay in this spike.
