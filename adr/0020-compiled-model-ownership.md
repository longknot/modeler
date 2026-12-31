# 0020 — Ownership of compiled models, definitions and views

- **Status:** Accepted
- **Date:** 2026-12-31
- **Deciders:** core
- **Related specs:** [SPEC-1440](../spec/1440-compiled-model.md), [SPEC-1420](../spec/1420-surface-projection.md), [SPEC-1430](../spec/1430-static-scene-startup.md)
- **Related ADRs:** [0010](0010-pass-local-evaluation-state.md), [0015](0015-retained-animation-plans.md)

## Context

A planet can be useful to a game even when no placement projects onto
it. A route can guide a camera even when the visible scene never visits
the route. Capture observes which definitions the scene used. A host
needs a way to request a definition in its own right.

There are two constraints on reuse. A sequential selector can produce
a different key in a scene that has already consumed an earlier key.
Two rendering backends can admit different scenes because their bone
limits differ. Sharing either the selector or the admission decision
would make a result depend on which consumer ran first.

## Decision

Introduce a source-bound, headless CompiledModel. Bind once per input
snapshot. Make demand explicit through separate surface, track, sample
and attachment operations. Leave existing APIs available. The ownership
boundary follows the lifetime of the data.

| Owner | Owns | Lifetime |
| --- | --- | --- |
| Model | Validated program, qualified binding metadata, resource snapshots, successful isolated definitions | Until explicit disposal |
| Evaluation pass | Traversal, selectors, random generator, invocation clocks and tracks collected in context | One evaluation |
| Sample | World geometry, anchors and requested reached target copies | Detached and caller-owned |
| Attached view | Backend, admission decision, retained plan, live overrides, camera, playback and uploads | Until that view closes |

One isolated mesh and lazy index can serve host reads and MDG projection
because SPEC-1420 already gives both the same inputs. Record reachability
per sample, even on a cache hit. Ordinary visible invocations still run
in context. A cached track answers only an isolated host lookup. Collect
scene tracks with the existing pass-local evaluator. Preserve qualified
expression operands beside the lowered document before aliases disappear.
Keep scene serialization unchanged.

Use one result shape for fallible lookup and attachment. Borrow handles
from the model, return detached values from their methods, and close
views before the model. A failed early disposal leaves the model usable.
Use synchronous binding even for async hosts. Kernel initialization
belongs to the operation demanding geometry. Backend selection belongs
to the operation requesting a view.

## Example for a host

This example uses the planned API. The host can remove all projected
placements from the start rule without losing access to LAND or ROUTE.

```ts
import { compileModel } from '@longknot/modeler'

function inspect(source: string, time: number) {
  const result = compileModel(source)
  if (!result.ok) return result.diagnostics
  const { model } = result
  try {
    const land = model.surface('LAND')
    if (!land.ok) return land.diagnostics
    const route = model.track('ROUTE')
    if (!route.ok) return route.diagnostics
    const pose = route.value.sampleTime(time)
    if (!pose) return null
    return land.value.raycast({ origin: pose.position, direction: [0, -1, 0] })
  } finally {
    model.dispose()
  }
}
```

The example assumes the route and ground definitions use the same
coordinate system. For a route on a moving platform, use an anchor on
the placed vehicle to get its world position. A live host would keep
the model and handles between reads and dispose the model at shutdown.

## Alternatives considered

- **Extend capture with an index.** Economical for callers that only query
  reached terrain. It leaves access dependent on placement and gives no
  way to look up an unused route.
- **Name all placements with anchors.** Anchors already answer questions
  about transformed invocations. They cannot represent an absent invocation
  or describe a continuous constraint between keys.
- **Reuse one mutable view or a global track cache.** This couples cameras,
  playback or traversal history across reads. The selector regression in
  the second experiment demonstrates a result that would change.
- **Build a queryable occurrence tree.** A tree could support ancestry and
  instance selection. It would require traversal and occurrence identity
  even for clients interested only in a definition. Keep this independent
  of the definition API.

## Consequences

The [surface experiment](../spikes/queryable-model/README.md) reproduced
the Lumen and Dustline results. Keeping Dustline's full mesh available
cost about 17 MiB of additional retained CPU memory in that comparison.
Accept this trade-off for now. One-shot clients retain their existing
shorter lifetime. No additional cache controls are planned.

The [view experiment](../spikes/queryable-model/phase-two/README.md)
showed how to preserve a unit rod between keys and render two independent
views. Each view pays its own preparation and upload costs. The production
design also requires cold kernel handling, async renderer admission and
headless seek parity. Those paths still need production tests.

## Follow-ups

Replace the experimental source substitutions with typed internal
interfaces. Keep adapters and generated demo artifacts in spikes. Use
the [implementation plan](../plans/1440-compiled-model.md) for staging.
Revisit occurrence queries only when an application needs information
that placed anchors cannot provide.
