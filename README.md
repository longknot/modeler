# modeler.js

**Procedural 3D models, written as text.**

modeler.js is a JavaScript and TypeScript library for generating, animating, and
rendering 3D scenes from a compact modeling language. Describe a shape once,
repeat and transform it into a structure, then explore variations through
parameters, animation, and seeded randomness.

Use it to build generative art, geometric patterns, procedural objects,
animated mechanisms, typography, and interactive model configurators in the browser.

[Try the playground](https://modeler.longknot.com/) ·
[Read the documentation](https://longknot.github.io/modeler-docs/)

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

## One design, many variations

Typed parameters expose numbers, switches, and choices to your application.
Parameter metadata supplies defaults, ranges, and enum values so a host can
build controls around a model. Named presets collect useful combinations;
modules let you share definitions between models.

Seeded generation makes variation repeatable. Seeking to the same animation time
reproduces the same evaluated scene, making it practical to compare designs,
capture specific poses, and export reproducible results.

## Choose how the scene looks

Use `await createModelerAsync({ element: canvas })` for an interactive preview.
It tries WebGPU raster first and falls back to WebGL2 if preparation fails or
takes more than ten seconds. Read `view.technology` to see which one started.
Both preview textured and untextured materials with studio lighting or an HDR panorama.

| Renderer | Main capabilities |
| --- | --- |
| WebGL2 | Real-time geometry preview, vertex colors, lights, animation, HDR lighting, textured studio materials, Phong image mapping or custom GLSL shaders. |
| WebGPU raster | Real-time material preview, custom WGSL shaders, an optional HDR environment material profile, and image textures on geometry with UVs. |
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

## Animate, explore, and export

Play, pause, or seek directly to a time in seconds. Keyframe rotations interpolate
smoothly. Geometry is retained by default: rigid assemblies update bone poses
without rebuilding or uploading their meshes. Mark constructions `dynamic` when
their geometry must change over time. Mixed scenes retain rigid meshes and
rebuild only dynamic parts on WebGL2 and WebGPU raster. Unsupported rigid
dependencies report `ANIM-E005`; backends without mixed-part submission report
`ANIM-E006`. Separate articulated meshes can follow connected bones; a single
triangle or sweep spanning independent motion roots is unsupported.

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
rule PISTON * CRANK : connect(GUIDE, $Reach) { FRAME {} }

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

A single linked star with only `FRAME {}` forwards the driver clock.
`: PISTON` samples the driver first and solves the constraint at playback time.
Use `* PISTON` for one pose per driver key. An explicit `fps` on PISTON
retimes those keys. You can also write `rule HEAD : CRANK : connect(GUIDE, 2.18)`
directly. A more complex track body bakes ordinary keyframes.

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
rule SWING * DRIVER : connect(GUIDE) { FRAME {} }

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

Clone and build the library with Node.js 24, matching `.nvmrc` and CI:

```sh
git clone https://github.com/longknot/modeler.git
cd modeler
npm ci
npm run build
```

From your application project, install that checkout as a local dependency:

```sh
npm install /path/to/modeler
```

Replace `/path/to/modeler` with the path to the built checkout. The package name
is `@longknot/modeler`, so imports use that name regardless of the repository
folder name. These instructions install from source; no npm registry release is
required.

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

## npm release preparation

The package is configured as `@longknot/modeler` for public publication to
`https://registry.npmjs.org/`. Registry availability begins after the owner
publishes a release; the local-checkout installation instructions below work now.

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
and Bundler modes, and renders the installed UMD asset in software Chromium.
The browser check needs Playwright Chromium installed (`npx playwright install
chromium`); it uses software rendering explicitly and does not establish native
GPU or ChatGPT preview compatibility. A system `tar` command is also required.

Successful verification prints `VERIFIED`, the retained tarball's absolute path
and its SHA256. The tarball and consumer project remain in the system temporary
directory for inspection. You can also inspect packaging with `npm pack --dry-run`.
The archive includes README, LICENSE, ESM chunks, declarations and source maps,
plus `dist/THIRD_PARTY_NOTICES.txt` containing full bundled dependency licenses.
It excludes repository tests, tooling and node_modules.

For browser/CDN use, `dist/modeler.umd.js` is the classic-script companion exposing
`Modeler`. Its existing `modeler.umd.cjs.map` reference is retained; the original
`.cjs` file also remains available. The `jsdelivr` and `unpkg` metadata select the
`.js` companion. For example, after version 0.1.1 is published, its explicit URL is:

```text
https://cdn.jsdelivr.net/npm/@longknot/modeler@0.1.1/dist/modeler.umd.js
```

After reviewing the artifact, the owner can authenticate to npm and publish the
exact verified tarball (substitute its actual path):

```sh
npm login --registry=https://registry.npmjs.org/
npm publish /absolute/path/longknot-modeler-0.1.1.tgz --access public --registry=https://registry.npmjs.org/
```

Verification performs no publication. Confirm npm account/scope permissions,
2FA and name/version availability at the release step. Later releases can use
npm trusted publishing from GitHub Actions. Source-checkout builds and playground
Pages distribution remain independent of registry publication.

## License

[MPL-2.0](./LICENSE).
