# Dustline · Red Mesa Circuit

Open [dustline.html](../../../outputs/dustline.html) directly in a WebGL2
browser. The single file includes the local quaternion-capable Modeler build,
vehicle, course generator and shaders. No server, npm installation or internet
connection is needed to play.

The [MDG edition](mdg/README.md) runs the same game with an editable
vehicle and a single scenery grammar. Use `--mdg` for its build and
browser test. The commands below reproduce the reference edition.

Hold W or ↑ straight through the first gate to jump the ridge. After landing,
brake and steer right. Pass the yellow markers in order and return to the
checkered flags. The timer starts on the first throttle or reverse input.

| Input | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake, then reverse |
| A / D or ← / → | Steer |
| Space | Brake with reduced rear grip |
| C | Cycle chase, high and offset cameras |
| M | Toggle synthesized motor sound |
| Esc / P | Pause |
| F | Return to the last checkpoint, keeping elapsed time |
| R | Restart the lap |

Touch controls allow steering and throttle together. The short pedal brakes
and reverses. The pause menu includes recovery and restart.

## Reproduce from the library root

Use a local build with headless anchors (SPEC-0920 and SPEC-1320), live quaternions (SPEC-1060),
camera poses (SPEC-1360), projection controls (SPEC-1370), displacement (SPEC-1390)
and surface queries (SPEC-1410). After installing dependencies, run the
following commands.

```sh
npm run build
node spikes/vehicle-motion/build.mjs
node spikes/vehicle-motion/check.mjs
node spikes/vehicle-motion/browser.mjs
```

The browser test uses the repository's native Chrome harness on WSL. It
serves the generated HTML from memory at an intercepted test origin. For
Playwright Chromium on Linux, set `MODELER_BROWSER=swiftshader` to exercise
the file URL. Software rasterization can be very slow during motion.

## Experiment with gate anchors

The road supplies 14 placements in lap order. In [course.mjs](course.mjs),
each `GATE["checkpoint"]` call labels its own entry pose. Detection, the
minimap and the distance readout use that center. Four child anchors
specify the other locations in the gate's local frame.

```mdg
rule GATE {
  ANCHOR["left"] { x -5.85 }
  ANCHOR["right"] { x 5.85 }
  ANCHOR["waypoint"] { y 5.5 }
  ANCHOR["recovery"] {}
}
```

Try `ANCHOR["waypoint"] { x 4 y 5.5 }` and rebuild the HTML. The arrow
moves right while the car still starts 32 m from the first checkpoint.
With `ANCHOR["recovery"] { z 3 }` the car starts 3 m farther back and
the distance reads 35 m. Forward is local −Z. Yaw uses radians. The
flags and car sample the ground at their own XZ locations. Only the
waypoint uses the full XYZ position. Keep the gate frames upright at
unit scale.

The layout emits no triangles. At startup `compileGeometry(courseSource)`
returns all 70 poses in `result.anchors`. Depth-first traversal groups
each checkpoint with its four roles.
Missing or duplicate roles stop startup. The detached poses remain
available across restarts without adding work to the car's pose updates.

## How it works

- `physics.mjs` generates a signed 213 × 213 Float32 height map from a
  closed road spline and analytic relief. `terrain.mjs` supplies it as
  `Course` to a separate headless MDG compile at startup. The 53 × 53
  patches each cover 8 m per side. Two displacement subdivisions give
  2 m spacing and 89,888 triangles. The packing step preserves the tile
  order, road distances and lighting used by the custom shaders.
- The wheels use direct cell lookup on the same grid and diagonal. The
  suspension estimates slope over a 1.3 m footprint for smooth transitions
  between faces. Four spring and damper contacts generate load, bounded
  tire forces and torque about the center of mass. With no contact the
  body follows gravity and carries angular velocity through the jump.
- `car.mjs` builds an editable MDG hierarchy using extruded profiles and
  custom panels. The body gets an XYZW live quaternion. Wheel roots add
  travel, front steering and spin. A single patch updates the retained
  model each draw. One MDG unit is one metre throughout the simulation,
  anchors and WebGL2 renderer. Build the library with ANIM-R092 support
  before running this example. The car uses the default `rigidchecks relaxed`.
  Opting into strict face checks rejects some of the thin trim pieces at
  the declared travel range.
- `camera.mjs` calculates the three follow poses. One `view.batch()`
  combines `setCamera()` with the live vehicle patch. On resize the same
  batch updates the CSS viewport and calls `setProjection()` to widen the
  vertical field of view on narrow screens. The HUD uses `view.project()`
  for checkpoint coordinates and forward distance in metres to decide
  when to show a direction arrow.
- `scenery.mjs` compiles nine reusable MDG models once per landscape.
  The cactus sweeps a hexagonal profile along each stalk and marks the
  trunk with V = 1 for collision. Stones and mesas sweep a vertical
  profile around Y. U identifies the sector, and V = 1 marks the lid.
  Keep the rock profile heights distinct and increasing. The adapter
  joins vertices by sector and height so the rim and lid stay together
  when the seeded variation changes each sector. It restores layer order
  and draws one shade per pair of side triangles to preserve the random
  sequence for the rest of the course.
- The post and both flag models use integer millimetres locally.
  `flatModel` converts them to metres before placement, keeping the
  shaft and reflector flush at 0.56 m. The flags share a pole and
  cloth outline. The finish flag marks its 4 × 12 check pattern with
  V = 1 so the adapter can fit it to the tapered cloth. Mirroring
  only the lateral axis keeps the markings facing the driver.
- The grass model repeats an eight-blade tuft across the course.
  Each blade consumes four seeded draws for angle, reach, height and
  tint. The short shadow and the longer segmented cactus shadow sample
  the terrain at each corner, with 27 mm and 41 mm clearance respectively.
- `world.mjs` places the templates, packs static tiles and collects
  the rendered faces of rocks with a width parameter of at least 0.5 m and
  the main cactus stalks into one static `createSurfaceIndex`. Visibility
  and camera changes never alter this index. The distant horizon, small
  stones, grass, shadows, cactus arms, posts and gate flags are passable.
- Each step checks for nearby obstacles with one bounded `closestPoint`.
  Near an obstacle, 15 body probes and two roof probes follow the chassis
  pose. A bounded `raycast` detects a probe center crossing a triangle.
  Otherwise `closestPoint` tests overlap at the new center. The solver
  separates the body and applies normal impulses at the contact offsets
  so a glancing blow can turn the car while leaving it free to slide.
- The custom WebGL2 backend in `render.mjs` applies Modeler's bone
  palette to the car. It uses the
  frame's view-projection matrix to cull terrain tiles, construct sky
  rays and draw surfaces and dust. `app.mjs` owns timing, input and HUD.
- The simulation runs at 120 Hz, with at most 12 steps per animation
  frame. Slow devices may run below real time. Entering a 7.8 m horizontal
  radius around the next gate counts even when airborne. F before the
  first checkpoint returns to the start.

This is an arcade handling experiment. Wheel travel, grip and angular
damping are approximations. Center rays and endpoint overlaps can miss
a fast grazing impact or a feature between probes. Deeply embedded
vehicles may need recovery with F. The application uses no sphere casts
or external physics engine.
