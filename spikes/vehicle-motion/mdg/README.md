# Dustline MDG edition

Open [dustline-mdg.html](../../../../outputs/dustline-mdg.html) in a WebGL2
browser. Hold W or ↑ to take the jump. The [reference controls](../README.md)
also work here. Both editions run offline and share the driving simulation,
cameras, custom renderer and controls.

## Edit the game

The HTML contains two readable text blocks. Search for `id="scenery-mdg"`
or `id="vehicle-mdg"`, edit the rules, save and reload. Rebuilding the HTML
replaces these blocks from the files below.

- [scenery.mdg](scenery.mdg) starts with CIRCUIT. Try changing the sample
  count in WILD, the weights on GROVE or the layers of TOWER. A weighted
  rule change can affect later choices in the same seeded sequence.
- [vehicle.mdg](vehicle.mdg) stands alone. BODY assembles the chassis,
  trim and lights. Four invocations of WHEEL use separate live suspension
  offsets. The driving loop supplies the quaternion, position, wheel spin
  and steering. The nose anchor tracks a point two metres ahead of the car origin.

The scenery file needs the course supplied by [landscape.mjs](landscape.mjs).
JavaScript generates the terrain height map and road samples. It supplies
the LAND displacement rule, the closed ROAD, every fourth sample for posts,
and the checkpoint and finish poses. MDG places the flags and posts,
resamples the road for scatter, and chooses the shape, size and placement
of plants, stones and rock formations. For example, each pair of verge
frames is projected independently onto the terrain.

```mdg
rule VERGES * POST_SAMPLES {
  KEY {x -6.46} KEY {x 6.46}
}
rule KEY { FRAME {} }
rule POSTS * VERGES : project(LAND,0,-1,0) { POST["post"] {} }
```

`compileModel` binds the course once. `model.sample()` supplies the scenery
and gate anchors. `model.surface('LAND')` reuses the displaced mesh shared by
the projections, or builds it on demand if the course has no projections.
The tile builder takes the detached positions from `getGeometry()`. The
game disposes of the course model before packing the tiles. Driving uses
the existing live car view and a separate index of solid scenery faces.

## Keep gameplay in sync

The flag and checkpoint anchors drive race progression, recovery and the
HUD. Keep all five roles per gate. The custom renderer interprets MDG
weights on the first corner of each scenery triangle as follows.

| Weight | Meaning |
| --- | --- |
| `u 1` | Apply faceted lighting to the rock face. |
| `v 1` | Include the rendered triangle in the collision index. |
| `v 2` | Identify a projected contact or cast shadow for clearance checks. |

Cactus trunks, boulders and nearby formations are solid. Grass, pebbles,
flags, posts, cactus arms and the distant skyline are passable. Scattering
does not automatically reject overlaps. Run the clearance checks after
changing placements or scale.

## Reproduce from the library root

```sh
npm run build
node spikes/vehicle-motion/build.mjs --mdg
node spikes/vehicle-motion/mdg/check.mjs
MODELER_BROWSER=native node spikes/vehicle-motion/browser.mjs --mdg
```

The browser command uses the native Chrome harness on WSL. For local
Playwright Chromium on Linux, use `MODELER_BROWSER=swiftshader`.
[Acceptance checks](SPEC.md) cover the reference car at two poses,
determinism, grounding, road clearance, collisions and driving controls.
