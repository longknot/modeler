# modeler.js

**Procedural 3D models, written as text.**

modeler.js is a JavaScript and TypeScript library for generating, animating, and
rendering 3D scenes from a compact modeling language. Describe a shape once,
repeat and transform it into a structure, then explore variations through
parameters, animation, and seeded randomness.

Use it to build generative art, geometric patterns, procedural objects,
animated mechanisms, typography, and interactive model configurators in the browser.

[Try the playground](https://playground.modelerjs.org/) ·
[Read the documentation](https://docs.modelerjs.org/)

## What's new in 0.7.0

- [Compile once and query the model](#compile-once-and-query-the-model).
  Use `compileModel()` to query named surfaces and tracks, sample the
  scene at different times and attach independent views to one model.
- [Align placements to a surface](#projecting-placements-onto-geometry).
  Use `project(surface(LAND))` to tilt local +Y onto the hit triangle's
  normal. Existing `project(LAND)` placements keep their orientation.

## Small descriptions, expressive models

A model is a set of named rules. Rules can place shapes, draw geometry, call other
rules, repeat patterns, and branch recursively. Local transforms let the same
part become a petal, a branch, or a component in a larger assembly.

This complete model arranges twelve spheres around a circle:

```mdg
param float radius = .18 [.05, .4]
startshape FLOWER

rule FLOWER {
  R .95 G .55 B .2
  12*{rz 30} BALL { x 1 s $radius }
}
```

Change `radius` to explore the design without rewriting its structure. Larger
models use the same building blocks: reusable rules, local coordinates, and
compositions of simple operations.

## What you can create

- **Patterns and organic structures.** Combine repetition, recursion, weighted
  rule choices, and seeded randomness to generate families of related forms.
- **Custom shapes and surfaces.** Build triangle geometry, sweep cross-sections
  along paths, blend segments, and create smooth isosurface forms.
- **Hollow profiles and lettering.** Use contours with holes or disconnected
  islands, cap extrusions, add bevels, and turn local TTF/OTF glyph outlines into
  profile geometry.
- **Procedural and imported assemblies.** Place OBJ and ASCII or binary STL
  meshes alongside generated geometry, using the same transforms and materials.
- **Animated scenes.** Give parts, lights, and cameras keyframe tracks. Compose
  nested motion for articulated assemblies, or regenerate changing geometry.

### Draw a cubic Bézier profile

The first curve below runs from the base to the tip of a petal. The second
returns to the base. `CLOSE` joins the seam once and `CAP` fills both ends
of the extrusion.

```mdg
startshape SCENE
lightrule LIGHTS

rule LIGHTS {
  LIGHT { x -3 y 4 z 6 R 1 G .95 B .84 }
  LIGHT { x 5 y 1 z 2 R .55 G .62 B .85 }
}

rule SCENE {
  rz -24 ry -30 s 1.8
  R .94 G .29 B .16
  MOVETO { y -1.5 }
  LINETO(PETAL) { z .25 }
}

rule PETAL {
  VERTEX {}
  BEZIERTO(-1, .5, -.8, 2, 0, 3)
  BEZIERTO(.8, 2, 1, .5, 0, 0)
  CLOSE CAP
}
```

`BEZIERTO(x1, y1, x2, y2, x3, y3)` starts at the last profile point.
The first two pairs are control points and the third is the endpoint.
All three use the current rule's local XY coordinates. The command leaves
the rule's frame in place, so consecutive curves share a coordinate system.

Each curve uses 16 straight segments by default. Append a seventh argument
from 1 to 256 to change the count. Coordinates and counts accept numeric
parameters such as `$Height` and `$Steps`. A profile can generate up to
8,192 curve samples. For compound shapes, begin each `CONTOUR` with its own
`VERTEX` and wind outer paths counterclockwise and holes clockwise for
outward side normals. Use `BEZIERTO` inside a profile consumed by a sweep.
For camera paths, use a timed spline.

### Named sweep profiles

Use `rule SECTION = profile(TUBE)` to give a cross section a reusable name.
This pipe narrows in the middle. Both contours follow the taper, and
`CAP` closes the wall at each end while leaving the bore open.

```mdg
startshape DISPLAY
camerarule CAMERA
lightrule LIGHTS
rule CAMERA { FRAME {z 6 ry 180} }
rule LIGHTS {
  LIGHT {x -3 y 4 z 5 R 1 G .95 B .86}
  LIGHT {x 4 y -2 z 1 R .48 G .67 B 1}
}

rule SECTION = profile(TUBE)
rule DISPLAY {
  rx -25 ry 35 R .2 G .65 B .8
  MOVETO {z -1.2}
  LINETO(SECTION) {z .6}
  LINETO(SECTION) {z .6 s .75}
  LINETO(SECTION) {z 1.6}
}
rule TUBE {
  CONTOUR {32*{rz 11.25} VERTEX {x 1 ry 90} CLOSE}
  CONTOUR {32*{rz -11.25} VERTEX {x .72 ry -90} CLOSE}
  CAP
}
```

You can also use `ALINETO(SECTION)`, set `linerule SECTION` as the default,
or write `LINETO(profile(TUBE))` inline. Open profiles stay open. The
original name and all its aliases share one profile evaluation per sample.
Switching between those names along a path adds no intermediate caps.

A source can come from another module, as in `profile(Parts.TUBE)`.
A bare alias such as `rule OTHER = SECTION` inherits the profile kind.
Writing `rule OTHER = TUBE` directly against a procedural rule creates
a track. Using a track as a profile or vice versa produces `LANG-E016`.

### Combine filled profiles

Cut a bore and six bolt holes from a disk in one `difference` call.
The hole pattern is an ordinary MDG rule. Repetition places each hole in
its own contour.

```mdg
startshape DISPLAY
camerarule CAMERA
lightrule LIGHTS
background .024 .036 .059 1
rule CAMERA { FRAME {z 6.4 ry 180} }
rule LIGHTS {
  LIGHT {x -3 y 4 z 5 R 1 G .95 B .86}
  LIGHT {x 4 y -2 z 1 R .48 G .67 B 1}
}

rule RIM = profile(DISK)
rule FLANGE = difference(RIM, profile(BORE), profile(BOLT_PATTERN))
rule DISK {96*{rz 3.75} VERTEX {x 1.6} CLOSE CAP}
rule BORE {64*{rz 5.625} VERTEX {x .68} CLOSE}
rule BOLT_PATTERN {6*{rz 60} HOLE {x 1.18}}
rule HOLE {CONTOUR {24*{rz 15} VERTEX {x .14} CLOSE}}

rule DISPLAY {
  rx -25 ry 26 R .23 G .63 B .76
  MOVETO {z -.14}
  LINETO(FLANGE) {z .28}
}
```

All four operations take two or more profiles on one line. Use a binding
name such as `RIM` or wrap a procedural rule in `profile(...)`.

| Expression | Area kept |
| --- | --- |
| `union(A, B, C)` | Inside any operand |
| `intersect(A, B, C)` | Inside every operand |
| `difference(A, B, C)` | Inside A and outside both B and C |
| `xor(A, B, C)` | Inside an odd number of operands |

Nest calls or reuse a result by name, as in
`rule HALF = intersect(FLANGE, profile(MASK))`. The same named operation
is computed once per sample. A path using a time-varying result requires
a `dynamic` consumer. Up to 64 operations can lie on one dependency path.

Each source must contain simple closed contours in local XY. Within one
source, contours may nest but must never touch or cross. Each source uses
nonzero winding independently. Different operands may cross, touch or
coincide. A point or edge alone has no filled area, so two disks touching
at one point yield an empty intersection. Empty results sweep no geometry.

Use `CAP` on any operand to cap the result. An empty result drops this
request. Generated boundaries get outward normals, zero additive colour
and weight, and no bevel. Apply colour and material to the sweep.
Each operation rounds its intersections to JavaScript numbers. Small
gaps can survive, so use identical coordinates where edges should meet.
Each source and result is limited to 8,192 points. Each operation allows
up to 250,000 interior edge splits, counting a crossing of two edges
twice. Exceeding either limit or collapsing an edge during rounding
reports `GEO-E005`.

### Cut a solid in 3D

A cutting tool can stop partway through a part. This example cuts a
shallow recess into the top of a disk. Change the tool's starting
`z` to `-.4` and its length to `.8` to drill all the way through.

```mdg
startshape PART
rule PART = difference(solid(BLANK), solid(TOOL))
rule BLANK { MOVETO {z -.22} LINETO(DISK) {z .44} }
rule TOOL { MOVETO {z .09} LINETO(RIM) {z .32} }
rule DISK {24*{rz 15} VERTEX {x 1} CLOSE CAP}
rule RIM {16*{rz 22.5} VERTEX {x .47} CLOSE CAP}
```

Wrap a static, closed 3D rule in `solid(...)`. Use `union`, `intersect`
or `difference` with two solid operands. Reuse a result by name in
another cut or place it directly with a transform such as `PART {ry 45}`.
The default native kernel keeps intermediate cuts exact until a result is drawn.

Each source and result can have up to 4,096 triangles. Open or unsupported
boundaries report `GEO-E010`. A result that cannot safely be drawn with
Float32 coordinates reports `GEO-E011`. For a constant cross-section,
combining profiles before sweeping is usually faster.

Try the [counterbored flange](test/fixtures/models/solid-flange.mdg),
[hollow pipe manifold](test/fixtures/models/solid-manifold.mdg) or
[heart and spade shadow sculpture](test/fixtures/models/solid-shadows.mdg).

### Load Manifold when a solid is used

For interactive solid previews, select `solidKernel: 'manifold'` and
provide a loader. The renderer remains an independent choice. In Node,
install `manifold-3d@3.4.1` in your application and use the following
with the MDG text above as `source`.

```js
import { compileGeometryAsync } from '@longknot/modeler';

const loadManifold = async () => {
  const { default: Module } = await import('manifold-3d');
  return Module();
};
const options = { solidKernel: 'manifold', loadManifold };
const result = await compileGeometryAsync(source, options);
if (!result.ok) console.error(result.diagnostics);
```

For a browser, host `manifold.js` and `manifold.wasm` from that package
together, serving the WASM file as `application/wasm`. Use the hosted
module URL in the loader, for example `await import('/vendor/manifold.js')`.
The host controls asset location and must permit WASM execution.

```js
import { createModelerAsync } from '@longknot/modeler';

const view = await createModelerAsync({ element: canvas, ...options });
const compiled = await view.compileAsync(source);
if (compiled.ok) console.log(view.solidKernel, view.technology);
```

Reuse the same loader function across calls. Modeler calls `setup()`
and shares initialization only when a scene actually uses a solid.
After initialization, synchronous `view.compile()` and `compileGeometry()`
can use the same loader. A cold synchronous request or a failed load
returns `API-E008`. A superseded pending request returns `API-E009`.
Both preserve the current view. An async compile waits for loading,
then does the geometry work on the calling thread.

Manifold uses Float32 inputs. Thin features may disappear or merge.
Check the model with the native kernel when exact cuts matter.
The library never switches kernels automatically.

## One design, many variations

Typed parameters expose numbers, switches, and choices to your application.
Parameter metadata supplies defaults, ranges, and enum values so a host can
build controls around a model. Named presets collect useful combinations;
modules let you share definitions between models.

Seeded generation makes variation repeatable. Seeking to the same animation time
reproduces the same evaluated scene, making it practical to compare designs,
capture specific poses, and export reproducible results.

### Move joints without rebuilding the scene

Use a bounded `param live float` or `param live int` for direct rotations
(`rx`, `ry`, `rz`) or translations (`x`, `y`, `z`). Place the wrist under the
elbow so it follows both joints. The base stays fixed.

```ts
const result = view.compile(`
  param live float Shoulder = 30 [-90, 90]
  param live float Elbow = 15 [-120, 120]
  startshape ARM
  rule ARM { BALL { s .14 } UPPER { rz $Shoulder } }
  rule UPPER { BALL { y .5 s .10 } LOWER { y .5 rz $Elbow } }
  rule LOWER { BALL { y .4 s .07 } }
`);
if (result.ok) view.setLiveParams({ Shoulder: 35, Elbow: 60 });
```

`getParams()` marks these controls with `live: true`. Each patch updates the
pose at the current playback time, including shadows and subsequent exports.
Unspecified joints keep their poses. An invalid patch throws `API-E004` and
leaves the pose unchanged. Live scenes must be fully rigid and fit the backend
bone limit. Use ordinary parameters and `setParams()` followed by `compile()`
for shape, scale, profiles, repeat increments, track definitions or dynamic scenes.

### Drive a rigid body from a simulation

Declare `param live quaternion` without an initializer or range. The default
rotation is identity, `[0, 0, 0, 1]`. Place `q $Orientation` after translation
to rotate the body around its own origin.

```ts
const result = view.compile(`
  startshape VEHICLE
  param live float X = 0 [-5, 5]
  param live quaternion Orientation
  rule VEHICLE { BODY { x $X q $Orientation } }
  rule BODY { BALL { x .6 s .25 } BALL { x -.6 s .25 } }
`);
if (result.ok) {
  // Translate by two units and turn 90 degrees about local Y.
  view.setLiveParams({ X: 2, Orientation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] });
}
```

Pass a four-number array in **X, Y, Z, W** order. The library copies and
normalizes the rotation. Nonfinite components and norms at or below
`1e-12` reject the whole live patch. Child rotations compose relative to
the parent. The playground omits quaternion sliders.

TypeScript exports `Quaternion` and `LiveValue`. Use `typeof value === 'number'`
before doing arithmetic on a value from `view.getLiveParams()`.

### Walk through a scene

Use an untargeted camera with one frame. This camera starts at eye height
and looks down the negative Z axis. Focus the canvas, then use the arrows
or WASD to walk and turn, Q/E to strafe, Shift to sprint and drag to look.

```ts
import { attachFirstPersonControls, createModeler } from '@longknot/modeler';

const view = createModeler({ element: canvas });
const result = view.compile(`
  startshape S
  fov 70
  param live float X = 0 [-10,10]
  param live float Z = 3 [-10,10]
  param live float Heading = 180 [-180,180]
  param live float Pitch = 0 [-80,80]
  camerarule PLAYER
  rule PLAYER { FRAME { x $X y 1.6 z $Z ry $Heading rx $Pitch } }
  rule S { BALL { y 1.6 s .6 } }
`);
if (!result.ok) throw Error(result.diagnostics[0]?.message);
const detach = attachFirstPersonControls(view, canvas, {
  speed: 2.5,
  turnSpeed: 90,
  mouseLook: true,
  resolveMove: (from, to) => Math.hypot(to[0], to[2]) < .9 ? from : to,
});
// Call detach() before disposing the view or replacing the scene.
```

The optional `resolveMove` callback accepts and returns world positions in
authored units. A live `Y` enables vertical movement through this callback.
Use `bindings` to map parameter names and `onMove` to update a HUD. Set
`pointerLock: true` to request pointer lock on a primary gesture.
`view.getLiveParams()` returns a snapshot, including active defaults.

### Set the field of view and clipping planes

After compiling a scene, call `setProjection()` to set the vertical field of
view and the visible depth range. Both distances are in world units along
the camera's forward axis. Moving the near plane farther from the eye can
improve depth precision, provided it still includes close objects.

```ts
view.setProjection({ fov: 55, near: 0.1, far: 600 });
view.setProjection({ far: 900 }); // Keep the near plane and field of view.
view.setFov(70);                  // Equivalent to setProjection({ fov: 70 }).
```

All fields are optional. A clipping-only update keeps an authored or live
MDG `fov` active. Defaults are 40 vertical degrees, near 0.01 and far 20,000.
Use finite values with `0 < near < far` and `fov` from 1 to 179 degrees.
The view rejects invalid updates with `API-E004` and keeps the previous
settings, including when Float32 rounding would lose the far plane.

`getCamera()` reports the effective `near` and `far` in world units and `fov`
in radians. `clearCamera()` keeps these overrides. `resetCamera()` or a
successful compile restores the default clipping planes and the current
scene's field of view. Use `batch()` to update the pose and lens in one draw.
TypeScript consumers can import `ProjectionOptions` from the package root.

### Control the camera from JavaScript

Both `createModeler()` and `createModelerAsync()` views accept a world-space
camera through `setCamera()`. No MDG camera declaration is required. This
example follows a vehicle along a straight road heading toward −Z. It
updates the vehicle and camera together in a single draw.

```ts
view.batch(() => {
  view.setLiveParams(vehiclePose);
  view.setCamera({
    position: [x, y + 3, z + 8],
    target: [x, y + 1, z - 5],
  });
});
```

The optional `up` hint defaults to +Y. When looking straight up or down,
the default switches to +Z. For a banked view, provide a nonparallel
`up` vector or use a world-space XYZW quaternion instead of a target.

```ts
// Local +Z points forward and +Y points up. This rotation faces world −Z.
view.setCamera({ position: [0, 2, 8], orientation: [0, 1, 0, 0] });
const saved = view.getCameraPose();
view.clearCamera();  // Resume the current scene camera and saved controls.
view.setCamera(saved);
```

`getCameraPose()` returns a copy of the effective position and unit
orientation, including authored motion and any active interaction.
`getCamera()` still reports orbit controls and the lens. The package exports
`CameraInput` and `CameraPose` for TypeScript consumers.

The override persists across compilation, playback and resizing. Orbit, pan
and zoom are ignored while it is active. The scene keeps advancing underneath.
`clearCamera()` preserves the field of view and prior controls. `resetCamera()`
also resets the controls and lens. Projection, picking and PNG capture all
use the active camera. Invalid inputs such as a coincident eye and target
or a zero quaternion raise `API-E004` and leave the previous pose in place.

### Attach game data to a placement

Put a quoted label after an invocation to expose its world pose. A label
on a rule captures its entry frame, after the call's transforms and before
the rule's own contents or iterators. Use `ANCHOR["name"]` for a point
with no geometry. This example marks the foot of a door, two windows
and a spawn point. The door panel extends upward from its marked origin.

```mdg
startshape HOUSE
rule HOUSE {
  DOOR["entrance"] { z 2 }
  WINDOW["window"] { x -1 y 1.5 z 2 }
  WINDOW["window"] { x  1 y 1.5 z 2 }
  ANCHOR["spawn"] { z 3 }
}
rule DOOR {
  VERTEX { x -.4 } VERTEX { x .4 } VERTEX { x .4 y 2 }
  VERTEX { x -.4 } VERTEX { x .4 y 2 } VERTEX { x -.4 y 2 }
}
rule WINDOW { BALL { s .3 } }
```

```ts
const entrance = view.getAnchor("entrance");
if (entrance) console.log(entrance.position); // [0, 0, 2]

const windows = view.getAnchors("window");
const right = view.getAnchor("window", 1);
if (right) console.log(view.project(right.position));
```

`getAnchors()` returns all occurrences in evaluation order. Names are
case-sensitive and remain literal across import aliases. The zero-based
index counts occurrences of the same name in this evaluation. Structural
edits or a different traversal can change the order. A missing occurrence
returns `null` from `getAnchor` or an empty list from a filtered `getAnchors`.

Each detached `Anchor` snapshot contains `name`, `index`, `position`, XYZW
quaternion `rotation`, signed scalar `scale` and a column-major 4×4
`Float32Array` named `matrix`. Query again after animation or live updates
to follow a moving attachment. Queries inside a batch see pending poses.
Place labels in geometry rules. Auxiliary passes such as camera, light,
track and profile construction do not publish anchors. For commands with
arguments, put the label after the arguments, as in `MESH("Tree")["oak"] {}`
or `LINETO(RIM)["tip"] { z 1 }`.

For a single pose without a renderer, `compileGeometry` and
`compileGeometryAsync` return the same ordered anchors alongside the
geometry. Both snapshots use the requested time. A layout can consist
entirely of anchors.

```js
import { compileGeometry } from '@longknot/modeler';

const result = compileGeometry(`startshape COURSE
rule COURSE {
  GATE["checkpoint"] { z -32 }
  GATE["checkpoint"] { z -64 }
}
rule GATE { ANCHOR["waypoint"] { y 5.5 } }`);

if (result.ok) {
  const targets = result.anchors.filter(a => a.name === 'waypoint');
  console.log(targets[1].position); // [0, 5.5, -64]
}
```

An unlabelled model returns an empty anchor array. On failure,
`geometry` and `anchors` are both `null`. Check `result.diagnostics`
for the cause.

### Place a label or aim at a plane

After compilation, use the same camera as the renderer for HUD labels
and pointer input. Coordinates start at the canvas's top left in local
CSS pixels. With an injected backend, call `resize` first and use its
logical dimensions before DPR.

```ts
const point = view.project([0, 1, 0]);
label.hidden = !point?.visible;
if (point?.visible) {
  label.style.transform = `translate(${point.x}px, ${point.y}px)`;
}

canvas.addEventListener("pointerdown", event => {
  const x = event.offsetX;
  const y = event.offsetY;
  const ray = view.screenRay(x, y);
  const target = view.unprojectToPlane(x, y, { normal: [0, 1, 0], offset: 0 });
  if (target) console.log("Water surface", target, ray.direction);
});
```

`project` returns null for points on or behind the eye plane. Otherwise
`visible` tests the camera frustum only and `depth` spans 0 at the near
plane to 1 at the far plane. Screen rays start at the eye. Plane hits
satisfy `dot(normal, point) + offset = 0`. Parallel or backward hits return
null. Camera queries include pending live poses without drawing.

### Compile once and query the model

Use `compileModel` when several consumers need the same MDG program.
Compilation binds parameters, resolves imports and snapshots resources.
You can query a definition even if the start rule never calls it.

```js
import { compileModel } from '@longknot/modeler';

const source = `startshape WORLD
duration 2
rule LAND { VERTEX {x -2 z -2} VERTEX {z 2} VERTEX {x 2 z -2} }
rule ROUTE fps 1 { FRAME {y 1} FRAME {x 1} }
rule RIDER : ROUTE { BALL["rider"] {s .15} }
rule WORLD { RIDER {} }`;

const result = compileModel(source);
if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
const { model } = result;

try {
  const land = model.surface('LAND');
  const route = model.track('ROUTE');
  if (!land.ok || !route.ok) throw Error('Missing ground or route');

  const pose = route.value.sampleTime(0.5);
  if (pose) {
    const hit = land.value.raycast({ origin: pose.position, direction: [0, -1, 0] });
    console.log(hit?.position); // [0.5, 0, 0]
  }
  const scene = model.sample({ time: 0.5 });
  if (scene.ok) console.log(scene.anchors[0].position); // [0.5, 1, 0]
} finally {
  model.dispose();
}
```

A definition starts at the origin with fresh selector state. Use qualified
names such as `Kit.LAND` for aliased imports. For a particular placement,
read the sample's anchors or a view's `getAnchor()`. A visible invocation
can have a different transform or selection history from its definition.

- `surface(name)` prepares the isolated time-zero mesh. `getGeometry()`
  returns a copy. The first spatial query or MDG projection builds an
  index shared by that model's consumers. `captureProjectionTargets`
  on a sample still reports only requested targets reached by that sample.
- `track(name)` accepts procedural rules and named track expressions.
  `sampleTime(seconds)` uses the track clock and solves connections at
  that instant. `keys()`, `closestPoint(center)` and
  `firstIntersection(center, radius)` use the full ordered key polyline.
  A valid search miss returns `null`. A required connection that cannot
  be solved throws `ModelerError` with code `ANIM-E008`.
- `sample({ time })` follows the same seek and snapshot rules as
  `compileGeometry`. Geometry errors can arise here or during lookup or
  attachment even after successful binding. Check each result's `ok`.

To display a model on two canvases, use the following helper before
calling `model.dispose()` in the example above. The caller owns the
canvases. Each view manages its own backend, camera, playback, live
parameters and uploads.

```js
function show(model, canvas) {
  const result = model.attach({ element: canvas });
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.value;
}

function compare(model, canvasA, canvasB) {
  const views = [];
  try {
    views.push(show(model, canvasA));
    views.push(show(model, canvasB));
    const [front, side] = views;
    front.seek(0.5);
    side.seek(1);
    side.setCamera({ position: [4, 1, 0], target: [0, 1, 0] });
    return [front.getAnchor('rider'), side.getAnchor('rider')];
  } finally {
    for (const view of views) view.dispose();
  }
}
```

Use `attachAsync` for built-in automatic WebGPU selection or an explicit
raster backend. `surfaceAsync`, `sampleAsync` and `attachAsync` can
initialize a requested Manifold kernel on demand. The synchronous calls
return `API-E008` for a cold kernel.

Close attached views before disposing their model. An early disposal
throws `API-E004` and leaves the model usable. The model retains cached
definitions until disposal. Borrowed handles then throw `API-E001`,
while copied frames, hits, geometry and anchors remain usable. Create a
new model to change source, resource snapshots or compile-time parameters.
For a single scene snapshot, `compileGeometry` still manages the temporary
lifetime for you.

### Pick a surface or measure clearance

Build a CPU index once for a fixed pose. Use a camera ray for picking,
a world ray for a directional probe, or `closestPoint` to search in all
directions. All three examples return `null` on a miss.

```ts
import { createSurfaceIndex } from '@longknot/modeler';

const surface = createSurfaceIndex(view.getGeometry());
const pick = surface.raycast(view.screenRay(x, y));
const floor = surface.raycast(
  { origin: [0, 3, 0], direction: [0, -1, 0] },
  { minDistance: 0, maxDistance: 5 },
);
const nearby = surface.closestPoint([0, 3, 0], { maxDistance: 0.5 });
if (floor) console.log(floor.position, floor.geometricNormal);
```

For headless use, pass `result.geometry` from a successful
`compileGeometry` or `compileGeometryAsync`. The index copies the posed
triangle positions, including CPU displacement. Camera changes need no
rebuild. Recreate it to query a different pose. A separate index for
the course lets a moving vehicle probe the ground without hitting itself.

Distances are unsigned world units. The inclusive limits default to zero
and infinity. Rays accept any finite nonzero direction and hit both sides.
A positive minimum can exclude the starting surface. Each hit contains
`position`, `distance`, `geometricNormal` (unit winding normal),
`triangleIndex` (zero-based snapshot order) and `barycentric` (three
corner weights). Ray hits also include `frontFacing`. Degenerate triangles
are skipped. The lower triangle index wins exact ties. Invalid input
throws `ModelerError` with code `API-E004`.

Queries use triangle surfaces, including tessellated balls. Shader effects,
visibility and anchor labels do not affect the results. A point inside a
closed mesh measures distance to its boundary.

### Update a view once per frame

When the camera and animation change together, group their updates. Both
`createModeler` and `createModelerAsync` views support this pattern.

```ts
view.batch(() => {
  view.setLiveParams(pose);
  view.seek(elapsed);
});
```

For manual scopes call `view.beginUpdate()` before the changes and
`view.endUpdate()` in a `finally` block. Scopes nest. The outermost close
draws once if needed. Consecutive live edits share a sample with the next
seek. Each seek still validates its own time and pose. A geometry read
inside the batch can trigger an intermediate sample. Explicit PNG capture
still renders its own frame.

`batch` returns the callback result and closes synchronously, even if the
callback throws or returns a promise. Accepted changes survive exceptions.
Keep asynchronous work outside the callback.

## Choose how the scene looks

Use `await createModelerAsync({ element: canvas })` for an interactive preview.
It tries WebGPU raster first and falls back to WebGL2 if preparation fails or
takes more than ten seconds. Read `view.technology` to see which one started.
Both preview textured and untextured materials with studio lighting or an HDR panorama.

| Renderer | Main capabilities |
| --- | --- |
| WebGL2 | Real-time geometry preview, vertex colors, lights, animation, HDR lighting, optional soft shadows, textured studio materials, Phong image mapping or custom GLSL shaders. |
| WebGPU raster | Real-time material preview, custom WGSL shaders, optional soft shadows, an HDR environment material profile, and image textures on geometry with UVs. |
| WebGPU path tracer | Progressive rendering, soft shadows, indirect lighting, glossy and metallic reflections, smooth clear glass, HDR environments, and optional mirror-caustic photon mapping. |

Author surface materials with base color, glossiness, reflectivity, metallicity,
transmission, index of refraction, and emission. For example:

```mdg
startshape SCENE
material METAL { metallicity 1 reflectivity 1 }
material GOLD : METAL { basecolor .95 .59 .18 glossiness .65 }

rule SCENE {
  BALL { x -1.2 material GOLD }
  BALL { x  1.2 material GOLD { glossiness .25 } }
}
```

The second ball inherits the same gold and overrides only its glossiness.
Use `material GOLD` on its own inside a rule to apply it to subsequent
draws in that scope. As with `MATERIAL { ... }`, unspecified properties
keep their current values. Later assignments win. A declaration can inherit
from one parent, which may itself inherit from another. Names are case-sensitive
and can be declared later in the file or in imported modules. Parameters
and image texture bindings work in named and anonymous blocks alike.
Names are resolved before rendering and do not become shader identifiers.

Material support depends on the renderer. Both raster backends approximate reflections and glass from the panorama. Path tracing can reflect
scene geometry and trace refraction through smooth glass in air. The path tracer
currently uses opaque shadow rays and supports neither image textures nor nested media.

Without a panorama, the preview uses studio lighting to approximate metal,
gloss, emission and transmission. Glass keeps the authored vertex alpha.
Use path tracing for reflections of other objects and refracted geometry.

### WebGPU studio geometry memory

For built-in studio materials, WebGPU can look up the material by triangle.
Each eligible part keeps the 64-byte base vertex streams and adds one 32-bit
ID per triangle plus 48 bytes per material and one legacy row. This replaces
48 extra bytes per vertex. Selection is automatic when the buffers fit device
limits and save memory. The original layout remains available for other
parts, HDR lighting and custom surface hooks. No MDG changes are needed.

### Displace a surface with a height map

Pass `heightMaps` to `compileGeometry`, `compileGeometryAsync`,
`createModeler` or `createModelerAsync` to bake relief into the triangles
used for preview, geometry snapshots, STL and GLB. This example starts
with two ordinary triangles facing +Y. The derived material refines
them into 8,192 triangles and inherits the map and amplitude.

```ts
import { compileGeometry } from '@longknot/modeler'

const source = `
startshape LAND
material SOIL {
  displacement "Hill" amplitude .3 midpoint 0 interpolation spline
}
material FINE : SOIL { subdivision 6 }
rule LAND {
  MATERIAL FINE
  VERTEX {v 1} VERTEX {z 1} VERTEX {x 1 u 1 v 1}
  VERTEX {x 1 z 1 u 1} VERTEX {x 1 u 1 v 1} VERTEX {z 1}
}`
const heightMaps = {
  Hill: {
    width: 3, height: 3,
    data: Float32Array.of(0, .1, 0, .1, 1, .1, 0, .1, 0)
  }
}
const result = compileGeometry(source, { heightMaps })
if (!result.ok) throw Error(result.diagnostics[0]?.message)
```

For a sphere, use the same material with a local detail override.

```mdg
rule LAND { MATERIAL SOIL { subdivision 2 } BALL {} }
```

- Supply decoded rows from top to bottom. Use finite `Float32Array`
  samples, including signed heights, or grayscale bytes in a `Uint8Array`
  or `Uint8ClampedArray`. Opaque grayscale RGBA is also accepted. Bytes
  are divided by 255. Color images and their texture settings are separate.
  Each side needs at least two samples. Compilation snapshots up to 16 maps
  with 16,777,216 samples total.
- Local relief is `amplitude * (height - midpoint)` and scales with the
  surface. Defaults are 1 and 0.5. Negative amplitude inverts the relief.
  The default `linear` filter is bilinear. Catmull–Rom `spline` can overshoot.
- On `VERTEX` triangles, winding determines the direction of relief. UVs
  clamp at the edges, with (0,1) at the top left. Neighbors with matching
  settings and UVs share edge samples. Keep subdivision consistent across
  connected faces to avoid cracks. Large relief can fold a surface.
- `BALL` generates spherical coordinates automatically. Longitude wraps,
  so omit a duplicate final column. Poles use the mean of their row.
  Displaced spheres render as triangles even in the path tracer.
- Each subdivision level multiplies the triangle count by four. Levels
  range from 0 (default) to 8, with a limit of 200,000 displaced triangles
  per geometry build. A single sphere starts at 960 and fits up to level 3.
- Omit `heightMaps` to inspect `geometry.materials` without changing the
  geometry. With maps enabled, a missing binding on an eligible surface
  reports `GEO-E012`. Use `displacement ""` to clear an inherited binding.
  Sweeps, imported meshes and solid operands still carry metadata only.

### Load height maps from a scene

Save the terrain source above as `island.mdg` and name the height PNG in
the same directory's `island.scene.json`.

```json
{
  "version": 1,
  "source": "./island.mdg",
  "resources": {
    "Hill": { "kind": "heightmap", "uri": "./hill.png" }
  }
}
```

```ts
import { compileGeometry } from '@longknot/modeler'
import { fetchSceneResource, loadScene, parseSceneManifest } from '@longknot/modeler/scene'

const response = await fetch('./island.scene.json')
if (!response.ok) throw Error(`Scene HTTP ${response.status}`)
const manifest = parseSceneManifest(await response.text())
if (!manifest.ok) throw Error(manifest.diagnostics[0]?.message)
const scene = await loadScene(manifest.value, { baseURL: response.url, load: fetchSceneResource })
if (!scene.ok) throw Error(scene.diagnostics[0]?.message)
const terrain = compileGeometry(scene.value.source, scene.value)
```

`loadScene` prepares all height maps, including embedded data URIs. Pass
`scene.value.heightMaps` to a view to use the same maps interactively.
Use noninterlaced 8-bit grayscale PNGs. RGB must have equal channels,
alpha must be opaque, and indexed color is unsupported. The scene loader
uses `DecompressionStream` and preserves the sample bytes without gamma
correction. Keep color textures in separate `image` resources.

### Wrap an image around a sphere

Pass named images to `createModelerAsync` for WebGPU studio lighting and
automatic WebGL2 fallback. Each image contains top-row-first sRGB RGBA8
pixels in a `Uint8Array`. The view takes a copy before requesting a device.

```ts
import { createModelerAsync } from '@longknot/modeler'

const view = await createModelerAsync({
  element: canvas,
  images: { Bands: {
    width: 2, height: 1,
    data: new Uint8Array([220, 100, 40, 255, 40, 130, 160, 255]),
  } },
})
```

Use the same name in MDG. The shader multiplies the sampled RGB by the
material's base color. Use white to keep the image colors. Emission and
vertex opacity remain independent of the image.

```mdg
startshape WORLD
material METAL { metallicity 1 glossiness .7 }
material STRIPES : METAL {
  basecolor 1 1 1 texture "Bands" uvscale 12 1 filter "nearest"
}
rule WORLD { BALL { material STRIPES } }
```

A textured `BALL` generates spherical UVs automatically. Use a 2:1 equirectangular
map with north at the top. The center faces local +Z and the seam runs along
−Z. Clamp keeps the two poles separate. For other shapes, supply UVs on
vertices, sweep profiles or imported OBJ meshes.

For explicit backend factories pass `{ images, materialPreview: true }`
to either raster backend for studio lighting. The same options work with
synchronous `createModeler({ element: canvas, images, materialPreview: true })`.
With `images` alone WebGL2 retains Phong shading and its base-color restrictions,
and WebGPU keeps the mapped shader. For HDR lighting on either raster backend use
`{ images, environmentMap }`. Custom shaders and the path tracer cannot use
these image bindings.

WebGL2 studio preview automatically batches adjacent visible draws for
untextured parts with at least 64 material runs and 2–16 referenced
materials. The renderer packs a material slot alongside each bone index
during upload. Public geometry buffers and triangle order stay unchanged.
Planar reflections can use the same path. Parts with unassigned triangles,
image tables, HDR, shadows or shader hooks use ordinary draws.

### Customize textured surfaces

Pass a trusted fragment function to keep native material sampling, camera
and light bindings, and optional shadows. For example, add a blue rim to
the studio result on explicit materials with this WebGL2 hook.

```ts
const view = createModeler({
  element: canvas, images,
  surfaceShader: `
    vec4 shadeSurface(vec4 shaded, vec3 base, vec3 normal, vec3 eye) {
      float edge = pow(1.0 - clamp(dot(normal, eye), 0.0, 1.0), 3.0);
      return vec4(shaded.rgb + edge * vec3(0.1, 0.3, 0.5), shaded.a);
    }`,
});
```

`base` includes the linear texture sample. Return display RGBA.
`createModelerAsync` takes a `surfaceShader` pair with `webgl2` and `webgpu`
sources. The WGSL function receives an additional first argument
`vertex: Vertex`. See [the shader interface](spec/1080-custom-surface-shaders.md)
for material fields, samplers and shadow access. This host option is
incompatible with full shader overrides and HDR environment maps.

### Send game state to a shader

Declare up to 16 inputs with initial values. Modeler generates
`app_NAME()` functions with the same names in GLSL and WGSL, for both
surface and post hooks. This WebGL2 example pulses the tint on explicit
materials using a host clock that can advance independently of playback.

```ts
const view = createModeler({
  element: canvas,
  uniforms: { gameTime: 0, tint: [0.05, 0.3, 0.5], active: true },
  surfaceShader: `
    vec4 shadeSurface(vec4 shaded, vec3 base, vec3 normal, vec3 eye) {
      float pulse = app_active() ? 0.5 + 0.5 * sin(app_gameTime()) : 0.0;
      return vec4(shaded.rgb + pulse * app_tint(), shaded.a);
    }`,
});
view.compile(source);
view.batch(() => {
  view.setLiveParams(pose);
  view.setUniforms({ gameTime: elapsed });
});
```

Names start with an ASCII letter and contain up to 32 ASCII letters,
digits or underscores without consecutive underscores. Use booleans,
finite float32 numbers or numeric arrays of length 2–4. A patch keeps
omitted values and rejects unknown names or changes of type or length
atomically. Uniforms persist across recompiles. See the
[interactive view contract](spec/1300-interactive-views.md).

### Reflect a scene and process the finished frame

Use one planar mirror on either raster backend. This WebGL2 example reflects
the scene above y = 0 onto an existing horizontal floor, then softens bright
highlights. The optional noise image is a top-first RGBA8 data map.

```ts
const view = createModeler({
  element: canvas,
  planarReflection: {
    plane: [0, 1, 0, 0], resolutionScale: .5, roughness: .25, strength: .35,
  },
  auxiliaryImages: { noise },
  postShader: `
    vec4 postProcess(vec2 uv, vec2 size, float time) {
      vec4 c = sceneColor(uv, 0.);
      vec3 halo = max(sceneColor(uv, 3.).rgb - .6, vec3(0.));
      float grain = aux_noise(fract(uv * size / 128.)).r - .5;
      return vec4(c.rgb + .2 * halo + grain * .012, c.a);
    }`,
});
```

- **Reflection.** The positive side of the plane is visible in the mirror.
  The equation is `dot(plane.xyz, world) + plane.w = 0`. The renderer draws
  the scene a second time at the chosen scale. The built-in mix applies to
  coplanar faces. A surface hook can use `planarReflection(world, offset)`
  for distorted reflections and `reflectionPass()` to omit details.
- **Post-processing.** `sceneColor(uv, lod)` reads display color from the
  finished scene. `sceneDepth(uv)` gives raw nonlinear window depth for a
  perspective camera. UV starts at the top left. The shader receives the
  actual output size, including for PNG export, and time in seconds.
- **Auxiliary images.** Up to four named maps are available as `aux_NAME(uv)`
  in both hooks. The renderer samples the normalized channels directly, so
  masks, lookup tables and noise retain their original values.

Use `{ webgl2, webgpu }` source pairs for `postShader` with `createModelerAsync`.
These options are independent, with no extra passes when omitted. They use
the built-in raster shaders and exclude HDR environment maps and raw shader
overrides. See [the full effect interface](spec/1090-raster-effects.md).

## HDR environment lighting

Pass a decoded equirectangular panorama as `environmentMap`. The async view
preserves the map and optional `images` on WebGL2 fallback. Synchronous
`createModeler` and both built-in raster factories accept the same map.
Omit `materialPreview` and custom shaders when using HDR.

```ts
// pixels is a top-first Float32Array with three linear RGB values per pixel.
const environmentMap = { width, height, pixels, intensity: 1, rotation: Math.PI / 4 };
const view = await createModelerAsync({ element: canvas, environmentMap });
```

Rotation is in radians. A positive turn samples increasing longitude.
Intensity affects the background, diffuse illumination, reflections and
refraction. At zero intensity, authored lights and emission still contribute.
Use a scene manifest in the playground to load a Radiance HDR file.

## Frustum culling

WebGL2 and WebGPU automatically skip offscreen triangle ranges in built-in
raster views. Each camera, including a mirror, tests its own view against
bounds computed at geometry upload. Camera motion reuses those bounds.
Custom vertex programs keep the complete draw because they can move vertices.

For a large tree or building, finish each branch or room in a local rule
before moving on to the next. The renderer groups consecutive triangles.
Depth-first expansion of nearby details helps it reject a whole group at once.
Interleaving details from opposite sides of the scene can make every group
span the camera view. Objects hidden behind walls still draw if they lie
within the frustum.

For the optional browser comparison, run
`node scripts/frustum-browser.mjs ../modeler-playground/public/samples`.
It compares full and culled captures on each backend and reports draw counts,
triangle counts and CPU time for visibility queries. See
[SPEC-1120](spec/1120-raster-frustum-culling.md) for thresholds and fallbacks.

## Raster shadows

Enable soft shadows on a built-in WebGL2 or WebGPU shader with the
`shadows` option. Both view factories and both raster backend factories
accept the same settings. Omit the option, pass `false` or set strength to
zero to skip the shadow pass and its GPU allocations.

```ts
const view = await createModelerAsync({
  element: canvas,
  shadows: { mode: 'contact', ground: 0, strength: 0.8, softness: 0.6, resolution: 512 },
});
```

- **Contact** (default) projects a soft footprint onto an existing horizontal
  surface at world Y = `ground`. Include the floor in your model. By default
  all geometry above the floor casts shadows and the map fits automatically.
  Use `casters: 'moving'` to exclude geometry on bone zero, and
  `bounds: [centerX, centerZ, width]` to keep the square footprint area fixed
  during animation.
- **PCSS** (`shadows: { mode: 'pcss' }`) casts shadows between surfaces and
  lets objects shadow themselves. Each of up to four direct lights uses its
  own position and radius. A positive radius softens edges as the gap between
  caster and receiver grows. A zero or omitted radius gives hard shadows.
  HDR lighting and reflections remain visible in shadow.

Strength and softness range from 0 to 1. Map resolution can be 128, 256,
512 (default) or 1024. PCSS reserves six faces per light slot, using 24 MiB
at 512 or 96 MiB at 1024 for the color maps alone. Camera-only changes reuse
the maps. For animated scenes, PCSS filters up to 48 samples per pixel per
light. Reducing the preview dimensions or the number of shadow-casting lights
can save more time than lowering map resolution. Both modes treat casters
as opaque and require built-in shading.

Store settings in a scene's `render.shadows` or override them on a preset.
When creating the view, pass `preset?.render?.shadows ?? manifest.render?.shadows`
to honor an explicit `false`. A standalone MDG carries no shadow settings.

## Animate, explore, and export

Play, pause, or seek directly to a time in seconds. Keyframe rotations interpolate
smoothly. Geometry is retained by default: rigid assemblies update bone poses
without rebuilding or uploading their meshes. Mark constructions `dynamic` when
their geometry must change over time. Mixed scenes retain rigid meshes and
rebuild only dynamic parts on WebGL2 and WebGPU raster. Unsupported rigid
dependencies report `ANIM-E005`; backends without mixed-part submission report
`ANIM-E006`. Separate articulated meshes can follow connected bones; a single
triangle or sweep spanning independent motion roots is unsupported.

### Reuse local geometry with `shared`

Use `shared` when every call builds the same shape in its own local coordinates.
Keep variation in the caller. Here the six leaves have separate placements
and all use one blade definition.

```mdg
startshape SPRIG
rule SPRIG { 6*{rz 137.5 z .2} BLADE {ry 60} }
rule BLADE shared {
  MOVETO {s .02}
  LINETO(EDGE) {z 25 s 10}
  LINETO(EDGE) {z 2.5 s .02}
}
rule EDGE { VERTEX {x -1 rx -90} VERTEX {x 1 rx -90} }
```

A shared rule implies `rigid`. Its helpers and line profiles must also be
deterministic. Put random choices, animation tracks and live controls outside
the rule. A caller can move, scale or recolor each placement. The compiler
checks even unused declarations. Size pruning can omit a whole placement,
but pruning a nested helper raises `EVAL-E012`.

In a fully retained scene the CPU can reuse a sweep layout for a direct
`MOVETO` followed by one or more `LINETO` commands naming the same simple,
uncapped profile. Other accepted rules use ordinary expansion. Rendering and
export still receive expanded triangles. See [SPEC-1130](spec/1130-shared-geometry.md)
for the supported subset.

### Rigid motion over long distances

Keep moving parts close to their own pivots and put travel on the parent
transform. A vehicle modelled in metres can then drive hundreds of metres
with the same mesh. There is no fixed travel limit for rigid motion.
The compiler checks position accuracy on each axis over the declared
range. Large opposing offsets can still fail with `ANIM-E005` when their
difference would lose precision. At extreme distances, Float32 coordinates
can also lose fine detail. See [SPEC-0580](spec/0580-retained-rigid-rotation-groups.md#numeric-admission).

### Animated sweeps

By default, animated `LINETO` sweeps use `rigidchecks relaxed`. This lets
meshes with nearly collapsed triangles at a pole stay rigid. Thin faces may
flicker or shade differently. To enforce per-triangle precision checks, add
`rigidchecks strict` on its own line at the top of the scene. Both modes
enforce geometry validation, sweep and group bounds, topology and bone limits.

Scene-authored cameras and targets work alongside orbit, pan, and zoom controls.
Lights can follow rules and animation tracks, making lighting part of the design.

Export the selected pose as **GLB** or **STL**, or capture the scene as **PNG** at a requested
resolution. PNG capture preserves the current scene time, and path-traced captures
can use a separate sample budget from the interactive preview.

### Static GLB and geometry snapshots

Compile MDG in Node or a browser without a renderer. Pass the contents of
`field-oak.mdg` to this function to get a GLB ready to save or download.

```js
import { compileGeometry, exportGLB } from '@longknot/modeler';

function exportOak(source, leafSize = 9) {
  const result = compileGeometry(source, { params: { LeafSize: leafSize }, time: 0 });
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return exportGLB(result.geometry);
}
```

Time is in seconds and follows `seek()` bounds. The default is zero.
The [anchor snapshots](#attach-game-data-to-a-placement) in
`result.anchors` are separate from the geometry passed to `exportGLB`.
`compileGeometry` also accepts the same `resolver`, `fonts` and `meshes` as
`createModeler`. In a compiled view, use `view.exportGLB()` for the current
pose or `view.getGeometry()` for a detached copy you can edit and pass to
`exportGLB`. Both export functions return a `Uint8Array`.

Snapshots contain non-indexed world-space triangles, including BALL fallback
meshes. Positions (xyzw), normals (xyz), colors (RGBA with offset alpha) and
weights (uvHL) are Float32 arrays. Bone transforms are baked and indices reset
to zero. Optional material IDs correspond to triangles.

GLB export indexes vertices, preserves normal and color seams, and converts
materials to basic metallic-roughness shading. It bakes linear vertex color
and opacity to RGBA8. Textures, UVs, transmission, IOR, reflectivity,
cameras, lights and animation tracks are omitted. Empty or incomplete
triangles and unbaked bone indices raise `ExportError` with code `EXP-E001`.

### Playing a rule at a different time

Use `sample(RULE, offset)` to start an animated rule ahead of or behind
the scene. The offset is measured in scene frames, including fractions.
At 36 fps, 18 frames advance the motion by half a second. Adding `reverse`
starts at the same offset and then plays backward.

```mdg
startshape PAIR
duration 8
fps 36
camerarule CAMERA
lightrule STUDIO
rule CAMERA { FRAME {z -5} }
rule STUDIO { LIGHT {x -2 y 3 z -4 R 1 G 1 B 1} }

rule KEY { FRAME {} }
rule TURN cyclic { 72*[rz 5] KEY {} }
rule MARKER : TURN { BALL {x .6 s .12} }
rule WHEEL { BALL {s .08} MARKER {} }
rule PAIR {
  sample(WHEEL, 18)         {x -1}
  sample(WHEEL, reverse 18) {x  1}
}
```

Both markers start a quarter turn from the positive X axis. Each wheel
passes its local time to its children. The clock stops at the invocation
boundary, so the two wheels can share TURN and move independently.

- `sample(WHEEL, -2.5)` reads 2½ frames earlier and moves forward.
  `sample(WHEEL, reverse 18)` reads frame 18 minus the current frame.
  Numeric parameters such as `$Offset` work in both forms.
- Nested calls compose. Offsets use scene fps (default 24). Each track
  then converts the resulting time to its own frame rate.
- `cyclic` wraps a track over the intervals between its keys. TURN has
  73 keys and 72 intervals, so it repeats every two seconds. Supply a
  closing pose that matches the first for a smooth seam. Ordinary tracks
  clamp. Put `cyclic` after any `fps` and before `spline` or an animation mode.
- Indexed reads with `*` still visit all stored keys. Mark each newly
  generated track that should loop. A pure `connect()` forwarding rule
  inherits its driver's looping behavior.
- Retained scenes with `cameratarget` require noncyclic camera and target
  tracks. The scene timeline itself still ends at `duration`.

### Spacing objects by distance

Use `resample(PATH, count)` to divide a track into equal **arc-length
intervals**. For example, a path through X = 0, 1, 4 and 10 with five
intervals gives six sites at X = 0, 2, 4, 6, 8 and 10.

Here a 3 × 1 rectangle gets 16 studs spaced half a unit apart. A larger
marker follows the same sites and completes a lap every four seconds.

```mdg
startshape SIGN
duration 8
fps 24
param int Count = 16 [4, 64]
camerarule CAMERA
lightrule STUDIO
rule CAMERA { FRAME {z -4} }
rule STUDIO { LIGHT {x -2 y 3 z -4 R 1 G 1 B 1} }

rule PATH cyclic {
  FRAME {x -1.5 y -.5}
  FRAME {x 3}
  FRAME {y 1}
  FRAME {x -3}
  FRAME {y -1}
}
rule SITES * resample(PATH, $Count) fps 4 { FRAME {} }
rule SIGN { STUDS {} MARKER {} }
rule STUDS * SITES { BALL {s .07 R .2 G .7 B 1} }
rule MARKER : SITES { BALL {s .13 R 1 G .5 B .1} }
```

For placements alone, write `rule STUDS * resample(PATH, 16) { STUD {} }`.
An open path includes both ends. When the endpoints coincide, the star
visits the seam once. Timed reads keep the return key. The `cyclic`
modifier controls playback, so an open path can still jump back to its
start when it loops.

- Distances follow straight segments between stored positions in 3D.
  A spline uses its generated keys. Increasing the count adds sites,
  but does not refine the source curve. A timed marker travels along
  chords between the new sites and may cut across unsampled corners.
- Orientation follows shortest-path quaternion interpolation. Scale,
  color and weight interpolate linearly. A pause adds no distance. A
  stationary track yields its first pose once, and an empty track yields
  no poses.
- `: resample(PATH, 16)` uses the source frame rate. A forwarding rule
  like SITES keeps that rate unless it specifies its own. At 4 fps,
  doubling Count doubles the lap time. Use `sample(MARKER, 12)` to
  shift the marker by 12 scene frames without changing its path.
- Use `position(resample(PATH, 16))` to keep just the positions.
  Resampling a solved linkage interpolates between its solved keys.
  To keep a constraint active between keys, apply it afterward with
  `: resample(DRIVER, 16) : connect(GUIDE, 2)`.

### Named track expressions

Use `rule NAME = expression` with a track operation to name a track operand. In this example,
the studs and the moving marker use the same positions. With the default
count, the studs occupy 16 distinct sites and the marker returns to its
starting point every four seconds.

```mdg
startshape DISPLAY
duration 8
param int Count = 16 [4, 64]

rule SITES = resample(ROUTE, $Count)
rule POINTS = position(SITES)

rule DISPLAY { STUDS {} MARKER {} }
rule STUDS * POINTS { BALL {s .055 R .2 G .7 B 1} }
rule MARKER : POINTS { BALL {s .13 R 1 G .5 B .1} }

rule ROUTE fps 4 cyclic {
  FRAME {x -1 y -1}
  FRAME {x 2}
  FRAME {y 2}
  FRAME {x -2}
  FRAME {y -2}
}
```

A binding can name a track directly (`rule PATH = ROUTE`), resample it,
select one of `position`, `rotation`, `scale`, `color` and `weight`, or
invert it (`rule UNDO = ~PATH`). Put one declaration on each line. You can
combine steps through names or nest calls directly. For example, the two
bindings above can be replaced by one.

```mdg
rule POINTS = position(resample(ROUTE, $Count))
```

Within each stage, resample first, then select a component, then invert.
Each operation is optional and can appear once. For example,
`rule BACK = ~position(ROUTE)` negates just the translation.

Bindings work with `*` and `:` and inherit the source timing. Use a
procedural rule with `FRAME` to specify a new frame rate. Forward references
and qualified names such as `Oak.SITES` work. Duplicate names, cycles and
unsupported uses such as `POINTS {}` produce `LANG-E016`.

A connection starts a fresh stage. Its driver and guide can both be
expressions. A named expression can also supply the guide in the existing
`: POINTS : connect(GUIDE)` syntax.

```mdg
rule SLIDE = connect(position(DRIVER), resample(GUIDE, 32))
rule SWING = rotation(connect(DRIVER, GUIDE))
```

The position in the first declaration comes from the driver before the
projection. The rotation in the second comes from the guide after the
projection. A guide uses all its sampled keys, including the return key of
a closed loop. Nest at most 64 connections along a dependency path.

### Inverse tracks

Prefix a track name with `~` after `*` or `:` to undo its transformation at
the same index or playback time. For example, this marker orbits the origin
and stays upright as it moves.

```mdg
startshape MARKER
duration 2
camerarule CAMERA
lightrule STUDIO
rule CAMERA { FRAME {z -4} }
rule STUDIO { LIGHT {x -2 y 3 z -4 R 1 G 1 B 1} }

rule TURN fps 16 { /32*[rz 360] FRAME {} }
rule OFFSET { FRAME {x 1} }
rule MARKER : TURN : OFFSET : ~TURN {
  BALL {s .15 R .2 G .7 B 1}
  BALL {y .22 s .06 R 1 G .6 B .1}
}
```

The first rotation turns the offset. The inverse cancels the rotation of the
marker. Timing stays forward. A timed attachment inverts the interpolated
pose, so `: TURN : ~TURN` also cancels between keys.

Use `* ~TURN` to visit all inverse poses in the original order. Inside a
`*` iteration, each following `:` reads the matching index. For example,
`rule TILTED * TURN : TILT : ~TURN { FRAME {} }` rotates the axis of a
tilt. Supply one TILT frame per TURN frame, since missing indices contribute
no transform.

Inversion undoes translation in the rotated, scaled coordinate system, takes
the reciprocal scale and negates additive colour and weight channels. A zero
scale has no inverse. Timed inversion also rejects a scale that crosses zero
between samples (`ANIM-E007`).

### Selecting a track component

Use one part of a track's pose while leaving the other parts of the
caller's frame unchanged. For example, a vehicle can follow one path
and take its orientation from another.

```mdg
rule VEHICLE : position(ROUTE) : rotation(ATTITUDE) { BODY {} }
```

| Selector | What it contributes |
| --- | --- |
| `rotation(T)` | Quaternion orientation |
| `position(T)` | Local XYZ translation |
| `scale(T)` | Signed uniform scale |
| `color(T)` | Additive RGBA values |
| `weight(T)` | Additive u, v, H and L values |

Selectors work with timed attachments (`:`) and indexed iteration (`*`).
Modeler resolves the named track, including its connections, then selects
the component. Inversion applies next, so `: ~position(T)` negates just
the translation. A following `: connect(...)` uses that result as its driver.
Use `dynamic` on geometry with changing color or weight, for example
`rule LAMP : color(PALETTE) dynamic { BALL {} }`.

### Connecting two paths

Use `: connect(GUIDE, length)` after a named driver to keep a point on
a guide at a fixed distance from the driver. This length is a 3D straight-line
distance in their shared local coordinates. Only the driver supplies timing.

```mdg
param float Reach = 2.18 [2.1, 2.4]
startshape SCENE
duration 3
camerarule CAMERA
lightrule STUDIO
rule CAMERA { FRAME {y 1.15 z 5.6 ry 180} }
rule STUDIO { LIGHT {x -2 y 3 z 4 R 1 G 1 B 1} }

rule POSE { FRAME {} }
rule CRANK fps 16 { /48*[rz 360] POSE {y .56} }
rule GUIDE fps 1 spline {
  FRAME(0) {y 1.5}
  FRAME(1) {y 3}
}
rule PISTON = connect(CRANK, GUIDE, $Reach)

rule SCENE { PIN {} HEAD {} }
rule PIN : CRANK { BALL {s .1 R .1 G .8 B .9} }
rule HEAD : PISTON { BALL {s .12 R 1 G .55 B .1} }
```

A guide is an open sequence of line segments between sampled keys. The first
intersection in guide order wins, including a tangent or endpoint. Reverse
the guide to search from the other end. The destination inherits the guide's
interpolated orientation, scale, color and weight. Orienting a rod toward that
point is a separate operation. You can chain links by appending another
`: connect(OTHER, length)`.

`: PISTON` samples the driver first and solves the constraint at playback
time. Use `* PISTON` for one pose per driver key. The equivalent procedural
form is `rule PISTON * CRANK : connect(GUIDE, $Reach) { FRAME {} }`. Use
that form to specify a new `fps` before the body. A more complex track body
bakes ordinary keyframes.

Order matters. `connect(resample(CRANK, 48), GUIDE, $Reach)` keeps solving
at playback time. `resample(PISTON, 48)` follows the polyline through the
solved poses and can depart from the constraint between keys.

The link holds relative to the sampled path. For example, the crank pin
travels along short chords between keys. Increase the crank sampling rate
for a closer circle. A curved guide also depends on its sampling density.
A branch can change abruptly, and an unreachable guide reports `ANIM-E008`
at the affected sample, including during a seek. Keep the guide long enough
over the full driver cycle.

### Projecting onto a guide

Use `: connect(GUIDE)` to take the complete pose at the **closest point**
on the sampled guide. Modeler checks every segment in 3D, clamps to the
ends and takes the earliest point in traversal order on ties. A single key
works as a point. An empty guide reports `ANIM-E008`. Writing
`: connect(GUIDE, 0)` still requires the driver to touch the guide.

The horizontal guide maps position to an angle between −15° and +15°.
The pendulum takes only the rotation, keeping its pivot fixed. A separate
marker could use `position(SWING)` to show the same projection on the guide.

```mdg
startshape SCENE
duration 2
camerarule CAMERA
lightrule LIGHTS
rule CAMERA { FRAME {y -1 z -4} }
rule LIGHTS { LIGHT {x -2 y 2 z -3 R 1 G 1 B 1} }
rule POSE { FRAME {} }
rule DRIVER fps 16 { 32*[rz -11.25] POSE {y 1} }
rule GUIDE { POSE {x -1 rz -15} POSE {x 1 rz 15} }
rule SWING = connect(DRIVER, GUIDE)

rule SCENE { BALL {s .1 R 1 G .6 B .2} PENDULUM {} }
rule PENDULUM : rotation(SWING) {
  ROD {rx 90 R 1 G .6 B .2}
  BALL {y -2 s .24 R .05 G .77 B .85}
}
rule ROD { MOVETO {} LINETO(ROUND) {z 2} }
rule ROUND { 12*{rz 30} VERTEX {x .027 ry 90} CLOSE }
```

The driver starts above the center. At each driver key the angle in
degrees is `15 sin(πt)` for time in seconds. Between keys the projection
follows the chords of the sampled circle. Increase the driver's sample
density for smoother motion. A curved guide can switch branches abruptly
where two different points are equally close.

### Projecting placements onto geometry

Use `: project(TARGET, dx, dy, dz)` after a single indexed iterator to
place objects on a surface. Here each marker starts above a sphere and
lands on the first triangle below it.

```mdg
startshape WORLD
rule WORLD { DOME {} MARKERS {} }
rule DOME { BALL {s 2 R .2 G .4 B .6} }
rule CANDIDATES {
  SITE {x -1.5} SITE {x -.75} SITE {} SITE {x .75} SITE {x 1.5}
}
rule SITE { FRAME {y 3} }
rule MARKERS * CANDIDATES : project(DOME, 0, -1, 0) {
  BALL["marker"] {s .1 R 1 G .6 B .1}
}
```

- The direction uses world axes, so a rotated or scaled candidate still
  projects straight down. Either side of a triangle can be hit, including
  at distance zero. A miss skips the body for that site.
- Use `: project(DOME)` to snap to the nearest point in any direction.
  This can move a site sideways or onto an underside. Use `connect(GUIDE)`
  for a point on a path.
- A plain target changes only the origin. The body keeps the composed
  rotation, scale, color, weights and material. A label inside the body
  records each hit.
  You can also use `* resample(PATH, 30) : project(DOME, 0, -1, 0)`.
- The target is a separate time-zero evaluation of the named rule, with
  its own seed state. Put world transforms inside that definition and
  invoke it separately to draw it. The query follows CPU triangles,
  including imported meshes and displacement. It ignores shader-only
  changes. Each target index is shared until recompilation.
- A moving parent requires a `dynamic` placement to query each sample.
  The target stays fixed. Animated children can move after placement.
  Keep projection out of targets, track definitions, lights and profiles.

To tilt the markers with the slope, replace the `MARKERS` rule above.
The tip sits 0.3 units above the base along the hit triangle's normal.

```mdg
rule MARKERS * CANDIDATES : project(surface(DOME), 0, -1, 0) {
  BALL["base"] {s .1 R 1 G .6 B .1}
  BALL {y .15 s .08 R 1 G .6 B .1}
  BALL["tip"] {y .3 s .1 R 1 G .6 B .1}
}
```

Use `project(surface(DOME))` for the same tilt at the nearest point.
Both forms turn the site's local +Y onto the geometric normal by the
shortest rotation, carrying the original heading along. If +Y points
exactly opposite the normal, the site turns halfway around its local
+Z axis. Triangle winding determines the direction even on a back face.
The normal follows the displaced mesh and is independent of smooth
shading. Both placement modes share the same surface index.

A custom renderer can reuse the exact mesh used for placement. For the
example above, change the body of `WORLD` to `{ MARKERS {} }` and ask
for the isolated dome when compiling.

```ts
const result = compileGeometry(source, { captureProjectionTargets: ['DOME'] });
if (result.ok) {
  const dome = result.projectionTargets?.get('DOME');
  if (dome) console.log(dome.positions.length / 12, 'dome triangles');
  // result.geometry contains the markers.
}
```

Both headless compilers accept qualified target names such as `Kit.DOME`.
Only reached targets appear in the map. The target stays at time zero
even when sampling a later pose. A separate visible invocation still
builds independently, with its own transforms and selector state. Omit
the option to release the extra geometry as soon as the index is built.

### Timed camera paths

Use a spline for a camera that should move through a few specific poses.
Times are seconds, starting at zero and increasing strictly. Each key starts
from the same incoming transform, so omitted rotations return to their
inherited values. Ordinary untimed `FRAME` commands remain cumulative.

```mdg
startshape SCENE
duration 4
camerarule TOUR

lightrule STUDIO
rule STUDIO { LIGHT {x -2 y 3 z -4 R 1 G 1 B 1} }
rule SCENE { BALL {R .9 G .45 B .2} }
rule TOUR fps 24 spline {
  FRAME(0) {x -2 z -6 ry 18}
  FRAME(2) {y 1 z -4 rx 14}
  FRAME(4) {x 2 z -6 ry -18}
}
```

Position and orientation ease in and out using cubic Hermite interpolation.
You can aim the camera independently of its direction of travel. The engine
samples the curve at the outer track's `fps` (otherwise scene `fps`, then 24).
Place keys on sample boundaries for exact timing. An off-grid final pose
lands on the next sample. The scene's `duration` still controls playback.

Use `rule MARKERS * TOUR { BALL {s .05} }` to place a marker at every
sample (97 here), or `rule RIDER : TOUR { BALL {s .2} }` for one moving
object. Samples are equally spaced in time, so markers bunch up where the
camera slows down. Include the desired rule in your start shape to draw it.

## Add it to your application

The library provides the modeling and rendering engine; your application supplies
its interface. Use a canvas with the default renderer, or inject a rendering
backend. TypeScript types and structured compilation diagnostics support editor
and configurator integrations.

Install the package from npm.

```sh
npm install @longknot/modeler@0.7.0
```

<details>
<summary>Build and install from a local checkout</summary>

Clone and build the library with Node.js 24, matching `.nvmrc` and CI.

```sh
git clone https://github.com/longknot/modeler.git
cd modeler
npm ci
npm run build
```

From your application project, install that checkout as a local dependency.

```sh
npm install /path/to/modeler
```

Replace `/path/to/modeler` with the path to the built checkout. The package name
is `@longknot/modeler`, so imports use that name regardless of the repository
folder name.

</details>

Add a canvas to your page:

```html
<canvas id="model"></canvas>
```

Then create a view and compile a model:

```ts
import { attachOrbitControls, createModelerAsync } from '@longknot/modeler';

const canvas = document.querySelector<HTMLCanvasElement>('#model')!;
const view = await createModelerAsync({ element: canvas });
console.log(view.technology); // webgpu or webgl2
view.resize(800, 600, window.devicePixelRatio);

const result = view.compile(`
  param float radius = .18 [.05, .4]
  startshape FLOWER
  rule FLOWER {
    R .95 G .55 B .2
    12*{rz 30} BALL { x 1 s $radius }
  }
`);

if (!result.ok) {
  console.error(result.diagnostics);
} else {
  view.setParams({ radius: .25 });
}

const detachControls = attachOrbitControls(view, canvas);

// Release resources when the view is removed.
// detachControls();
// view.dispose();
```

Pass `backend: 'webgpu'` or `backend: 'webgl2'` to `createModelerAsync` to
require that renderer. Automatic startup cannot switch technologies once a
canvas has acquired its context. Configuration failures and later device loss
require host recovery on a fresh canvas.

The synchronous `createModeler({ element: canvas })` keeps its original WebGL2
behavior. Pass `materialPreview: true` for studio materials with optional images.
For HDR pass `environmentMap` instead. For ray tracing supply a backend explicitly.

```ts
import { createModeler } from '@longknot/modeler';
import { createWebGPUPathTracerBackend } from '@longknot/modeler/render';

const backend = await createWebGPUPathTracerBackend(canvas, {
  previewSamples: 64,
  captureSamples: 128,
  maxSurfaceInteractions: 6,
});
const view = createModeler({ backend });
// Compile source, then use the same camera, playback, and export API.
```

For WebGPU raster, use `await createWebGPUBackend(canvas)` from the same entry
point. Preview and PNG capture use **4× multisample antialiasing (MSAA)** by
default. This smooths geometry edges at the requested resolution and uses
additional GPU memory for color and depth. To use one sample per pixel,
call `await createWebGPUBackend(canvas, { sampleCount: 1 })`.

## Bring your own assets

Scene manifests package model source with named resources and display metadata.
Resources can use relative URLs, absolute URLs, or embedded data, allowing a host
to load a scene from a server, a local bundle, or its own storage system.

- **Fonts:** load TTF/OTF files with `@longknot/modeler/fonts` and use `GLYPHS` in profiles.
- **Meshes:** decode OBJ/STL with `parseMesh`, bind them by name, and place them
  with `MESH("Part")` in model source.
- **Images:** supply decoded images to either raster backend and reference them in materials.
- **Environments:** load Radiance HDR panoramas for WebGPU lighting and backgrounds.

The `@longknot/modeler/scene` entry point handles manifests and resource loading with a
loader supplied by the host. Metadata can be inspected before loading assets or
creating a renderer.

### Include other MDG models

Keep one root MDG file for the scene. Register each additional file as a
named `mdg` resource in `garden.scene.json`. Its optional `params` set the
starting values for parameters declared in that file.

```json
{
  "version": 1,
  "source": "./garden.mdg",
  "resources": {
    "tree": {
      "kind": "mdg",
      "uri": "./parts/tree.mdg",
      "params": { "Height": 3, "Radius": 0.8 }
    }
  }
}
```

In `garden.mdg`, import the resource by its exact key once. Place as many
copies as you need with ordinary MDG rule calls.

```mdg
import "tree"
startshape GARDEN
rule GARDEN { TREE {} TREE { x 4 s .75 } }
```

In `parts/tree.mdg`, declare the parameters and rules. Keep scene-wide
directives such as `startshape` and `duration` in the root file.

```mdg
param float Height = 2 [1, 5]
param float Radius = .6 [.1, 1]
rule TREE {
  LINETO {y $Height}
  BALL {s $Radius R .18 G .58 B .34}
}
```

The loader reads each MDG resource as UTF-8. URIs resolve relative to the
manifest. A data URI works offline. Pass the prepared resolver to the view
or to `compileGeometry` along with any fonts and meshes.

```js
import { compileGeometry } from '@longknot/modeler';
import { fetchSceneResource, loadScene, parseSceneManifest } from '@longknot/modeler/scene';

const response = await fetch('./garden.scene.json');
if (!response.ok) throw Error(`Scene HTTP ${response.status}`);
const parsed = parseSceneManifest(await response.text());
if (!parsed.ok) throw Error(parsed.diagnostics[0].message);
const loaded = await loadScene(parsed.value, { baseURL: response.url, load: fetchSceneResource });
if (!loaded.ok) throw Error(loaded.diagnostics[0].message);
const result = compileGeometry(loaded.value.source, loaded.value);
```

A flat import such as `import "tree"` shares the enclosing scope. Within a
scope, parameters must have unique names and duplicate rule names form a
rule group. A module can import other resources. Each key may appear only
once in the entire import graph, including indirect imports. Cycles fail
compilation. Unimported models contribute no definitions.

Each configured value must match the declaring module's type and range.
Use JSON numbers for integer and float parameters, booleans for bools and
strings for enum choices. The resource settings apply to all calls of that
module. They become the defaults reported by `getParams()`. Explicit
`params` or `setParams()` take priority. Calling `setParams({})` and compiling
again restores the scene defaults. The original source stays unchanged.

### Reuse one model with independent settings

Give the same file two resource keys. In each resource, use the parameter
names declared in the file.

```json
{
  "version": 1,
  "source": "./garden.mdg",
  "resources": {
    "small": { "kind": "mdg", "uri": "./parts/tree.mdg", "params": { "Height": 1.7 } },
    "large": { "kind": "mdg", "uri": "./parts/tree.mdg", "params": { "Height": 3.2 } }
  }
}
```

In `garden.mdg`, import each key with a distinct alias. Both calls to
`Young.TREE` share the smaller tree's settings.

```mdg
import "small" as Young
import "large" as Old
startshape GARDEN
rule GARDEN {
  Young.TREE { x -2 }
  Old.TREE {}
  Young.TREE { x 2 }
}
```

Use `$Young.Height` to read the parameter from the main file. Use qualified
keys in the view API, for example `view.setParams({ 'Young.Height': 2 })`,
then compile again. The same qualification applies to live parameters,
presets, rules, animation tracks, selectors and materials.

An alias reserves its name and dot prefix in its enclosing scope. A conflict
reports `MOD-E004`. Inside the module, references stay local. A flat import
inherits that scope and a nested alias adds another level, as in
`Young.Crown.LEAF`. The root controls the start shape, camera, lighting and
timeline. A module's own `linerule` still supplies its default line profile.

### Scene audio

A version 1 scene can schedule multiple recordings on its MDG animation
timeline. For example, this scene starts the soundtrack at zero and plays
a second copy of the bell at 12 seconds.

```json
{
  "version": 1,
  "source": "./clock.mdg",
  "resources": {
    "music": { "kind": "audio", "uri": "./music.mp3" },
    "bell": { "kind": "audio", "uri": "./bell.wav" }
  },
  "audio": {
    "tracks": [
      { "resource": "music", "volume": 0.6, "loop": true, "fadeOut": 2 },
      { "resource": "bell", "start": 6 },
      { "resource": "bell", "start": 12 }
    ]
  }
}
```

`start` is the scene time and `offset` is the position in the recording.
Both default to zero seconds. `volume` ranges from 0 to 1 and defaults to 1.
`loop` defaults to false. Linear `fadeIn` and `fadeOut` use seconds, default
to zero and span the whole track across repeats. Playback ends at the earlier
of the scene duration and the end of a non-looping recording.

The `@longknot/modeler/scene` entry exports `SceneAudio` and `SceneAudioTrack`.
`loadScene` checks the bindings without fetching the recordings. Hosts can
request bytes with `loadSceneResource(manifest, track.resource, options)`.
Decoding and playback belong to the host. The playground uses Web Audio.

### Animated scene shaders

A version 1 scene can include a WebGL2 shader pair, a WebGPU module, or both.
Each binding names a UTF-8 resource. Start from `DEFAULT_SHADERS` or
`DEFAULT_WEBGPU_SHADER` in `@longknot/modeler/render` to preserve the renderer's
attributes, lights, bone bindings and entry points.

```json
{
  "version": 1,
  "source": "city.mdg",
  "resources": {
    "geometry": { "kind": "shader", "uri": "city.vert" },
    "water": { "kind": "shader", "uri": "water.frag" },
    "ocean": { "kind": "shader", "uri": "ocean.wgsl" }
  },
  "render": {
    "shaders": {
      "webgl2": { "vertex": "geometry", "fragment": "water" },
      "webgpu": "ocean"
    }
  }
}
```

`loadScene` leaves shaders unloaded. Call `loadSceneShaders` from the scene entry
with the same loader options to read the selected group. A named preset can
replace the entire group. If it omits shaders, it inherits the root group.
The loader returns text. Only compile shaders from sources you trust.

```ts
import { loadSceneShaders, fetchSceneResource } from '@longknot/modeler/scene';
import { createWebGL2Backend } from '@longknot/modeler/render';

const result = await loadSceneShaders(manifest, { baseURL: manifestURL, load: fetchSceneResource });
if (!result.ok) throw Error(result.diagnostics[0]?.message);
const pair = result.value?.webgl2;
const backend = createWebGL2Backend(canvas, pair ? { shaders: pair } : {});
```

For WebGPU use `createWebGPUBackend(canvas, { shader: moduleSource })` with
`result.value.webgpu` when available. Custom shaders apply to raster rendering
without the built-in material image or environment map profiles.

In GLSL ES 300 declare `uniform float uTime;` in either stage. In the default
WGSL layout read `state.time`. Older modules with a four-component `count`
can read `state.count.w` at the same offset. These values follow the Modeler
playhead in seconds, including pause and seek. Set `duration` in MDG for
playback. Direct renderer callers can supply `RenderFrame.time` (default zero).

## Working from source

`npm run check` validates and builds the library independently of the separate
playground at `../modeler-playground` (test owner `webapp`). Wrapper and shipped-sample checks run with `npm run check` in that
application's checkout. With both checkouts present, library
`npm run traceability:workspace` audits their combined requirement coverage.
Optional native browser and GPU tests run separately from the default checks.
Run `node scripts/interactive-browser.mjs` to check camera coordinates and captured
shader inputs on WebGL2 and WebGPU. Set `MODELER_BROWSER=swiftshader` for
the software adapter.

## npm release preparation

The package is configured as `@longknot/modeler` for public publication to
`https://registry.npmjs.org/`.

From the library checkout with Node.js 24 and dependencies installed:

```sh
npm run check
npm run test:package
```

`test:package` uses `npm pack` (whose prepack hook builds fresh files), audits the
archive, and installs the resulting tarball into a new temporary npm project
with lifecycle scripts disabled. The install downloads declared dependencies
from the public npm registry. It checks all five public ESM entrypoints and
valid/malformed parsing, compiles a consumer with strict TypeScript in NodeNext
and Bundler modes, and renders both browser filenames in separate Chromium pages.
The browser check needs Playwright Chromium installed (`npx playwright install
chromium`); it uses software rendering explicitly and does not establish native
GPU or ChatGPT preview compatibility. A system `tar` command is also required.

Successful verification prints `VERIFIED`, the retained tarball's absolute path
and its SHA256. The tarball and consumer project remain in the system temporary
directory for inspection. You can also inspect packaging with `npm pack --dry-run`.
The archive includes README, LICENSE, ESM chunks, declarations and source maps,
plus `dist/THIRD_PARTY_NOTICES.txt` containing full bundled dependency licenses.
It excludes repository tests, tooling and node_modules.

For a standalone browser page, copy `dist/modeler.js` beside your HTML file.
Load it as a classic script to use the global `Modeler` object.

```html
<script src="./modeler.js"></script>
```

The `jsdelivr` and `unpkg` fields select `./dist/modeler.js`. For example,
after publishing a version with this file, replace `VERSION` with that
release number in the following URL.

```html
<script src="https://cdn.jsdelivr.net/npm/@longknot/modeler@VERSION/dist/modeler.js"></script>
```

The shorter `https://cdn.jsdelivr.net/npm/@longknot/modeler@latest` follows
the package default. Pin a version for reproducible deployments.
`dist/modeler.umd.js` and `dist/modeler.umd.cjs` remain byte-identical
compatibility files. All three reference `modeler.umd.cjs.map`. Copy the
map alongside the script for debugging. ES module imports are unchanged.

After reviewing the artifact, the owner can authenticate to npm and publish the
exact verified tarball (substitute its actual path):

```sh
npm login --registry=https://registry.npmjs.org/
npm publish /absolute/path/longknot-modeler-0.7.0.tgz --access public --registry=https://registry.npmjs.org/
```

Verification performs no publication. Confirm npm account/scope permissions,
2FA and name/version availability at the release step. Later releases can use
npm trusted publishing from GitHub Actions. Source-checkout builds and playground
Pages distribution remain independent of registry publication.

## License

[MPL-2.0](./LICENSE).
