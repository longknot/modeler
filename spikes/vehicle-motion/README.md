# Dustline · Red Mesa Circuit

Open [dustline.html](../../../outputs/dustline.html) directly in a WebGL2
browser. The single file includes the local quaternion-capable Modeler build,
vehicle, course generator and shaders. No server, npm installation or internet
connection is needed to play.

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

Use the local checkout that supports SPEC-1060 quaternion inputs. After
installing dependencies, run the following commands.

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

## How it works

- `physics.mjs` generates a displaced grid from a closed road spline and
  analytic relief. The wheels query the same two triangles per cell as
  the renderer. Four spring and damper contacts generate load, bounded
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
- `world.mjs` generates deterministic scenery. `render.mjs` is a host
  WebGL2 backend. It applies the Modeler bone palette to the uploaded car
  and draws the visible terrain tiles, sky, contact shadows and dust.
  `app.mjs` owns the camera, timing, input and HUD.
- The simulation runs at 120 Hz, with at most 12 steps per animation
  frame. Slow devices may run below real time. Entering a 7.8 m horizontal
  radius around the next gate counts even when airborne. F before the
  first checkpoint returns to the start.

This is an arcade handling experiment. Wheel travel, grip and angular
damping are approximations. The rocks, flags and plants are passable
scenery. Terrain and the course boundary provide collision response.
The app generates the height field independently of Modeler materials.
