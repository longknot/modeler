# Dustline · vehicle motion experiment

Verified · 2026-12-30. Spike-local IDs only, as in the surface displacement experiment.
Build a self-contained, offline browser SPA under spikes with a copy in
outputs. Use the SPEC-1060 API and ANIM-R092 precision checks. Keep
simulation code in the spike. No legacy requirements, imported artwork
or network services. The target is a playable
arcade handling experiment, with no claim of engineering accuracy.

## Requirements and test plan

- CAR-S001. Fixed steps at 120 Hz MUST apply gravity and integrate an XYZW
  unit orientation from angular velocity. Four spring and damper wheel
  contacts MUST use the same height samples as the rendered ground. Drive,
  brake and steering grip MUST require contact. In check.mjs compare
  identical repeats, acceleration, deceleration, steering both ways,
  cross-slope roll, and a straight launch over the first ridge with at
  least 0.1 s free flight and a landing. Airborne input must not add thrust.
- CAR-S002. The vehicle MUST compile once, patch position, quaternion,
  steering, suspension and spin together with setLiveParams, and keep the
  same mesh on reset. Check with an instrumented backend in check.mjs,
  including an offset anchor for rotated world position and a single upload.
  The simulation, vehicle, rendered world and anchor MUST all use metres
  directly. Compare the nose position to the rotated offset within 1e-5 m.
  Check the retained positions and normals in vertex order against a
  static rebuild at a rotated course extreme using SPEC-0160 tolerances.
- CAR-S003. The player MUST be able to follow a marked circuit through
  ordered gates, recover at the previous gate and restart the timed run.
  In check.mjs verify out-of-order rejection, recovery, completing a lap
  and reset. Keep time on the simulation clock, starting on drive input.
- CAR-S004. The offline standalone file MUST allow keyboard and simultaneous
  touch driving, camera switching and pause/resume. Clear held controls
  on blur, pause and reset. Bound catch-up after stalls. In browser.mjs
  exercise these actions, inspect desktop and phone captures and check
  errors and initial state on repeated reset. Show failures to initialize
  WebGL2 or compile in the page.
- CAR-S005. Every short roadside post MUST join the dark shaft and yellow
  reflector at one shared edge 0.56 m above ground. The shaft ends there
  and the reflector extends to 0.77 m. Neither face may overlap the other.
  In check.mjs verify the boundary positions in the generated Float32 mesh
  on both sides of the route. Inspect the rebuilt demo in motion.

- CAR-S006. Each draw MUST submit the chase, high or offset look-at pose
  and live vehicle patch in one Modeler batch with one backend render.
  On resize include the CSS viewport, capped pixel ratio and setProjection
  in that draw. Clamp CSS width and height to at least one pixel and
  cap DPR at min(2, 1800 / max(width, height)). Preserve the vertical half-angle tangent max(0.48,
  0.44 / aspect) up to the API limit of 179° vertical field of view.
  Preserve near/far distances 0.17 / 2.0003 and 0.17 / 0.0003 m.
  The custom WebGL2 backend MUST use the resulting frame for sky, terrain
  tile culling, surfaces and dust. Position the waypoint with view.project
  in CSS pixels. Preserve the directional arrow below 0.1 m forward depth
  (including null projections) and beyond 91% of the horizontal half-width.
  In check.mjs count renders and uploads, check desktop and portrait
  framing against the original projection within 0.01 CSS px for in-view
  gates, check clipping, edge arrows and tile visibility. In browser.mjs
  exercise all three cameras and inspect desktop and phone captures.

- CAR-S007. Build the static course once at startup with SPEC-1390 MDG
  VERTEX displacement on the procedural Float32 heights. Preserve the
  213 × 213 sites, two upward triangles per 2 m cell and existing ground
  lookup, suspension footprint, lighting, road distances and tile bounds.
  Preserve the WebGL2 shaders. In check.mjs compare every packed ground
  triangle and its attributes to the original grid and check tile bounds.
  Compare desktop and phone captures and check camera controls in browser.mjs.
- CAR-S008. Build one independent SPEC-1410 index at startup from authored
  rock geometry (width parameter at least 0.5 m, excluding the distant
  horizon) and the main cactus stalks. Keep branches, small stones, gates,
  shadows, grass and markers passable. In check.mjs check an outcrop,
  roadside rock, cactus, clear lane and gate with bounded queries.
- CAR-S009. In each driving step use body-fixed spherical probes against
  the static obstacles. Resolve closest-point penetrations and raycast
  moving probe centers along their step segments to catch face crossings
  in either winding. Separate contacts and apply impulses at contact
  offsets, retaining tangential movement and allowing angular response.
  Preserve CAR-S001 and CAR-S003 on the indexed course. In check.mjs
  exercise head-on, glancing, high-speed crossing, stationary overlap
  and off-center impacts, repeatability, a real scenery impact, a clear
  launch and a full lap without recovery. No sphere sweep, general
  containment solver or guarantee against all tunneling.

- CAR-S010. Replace the JavaScript cactus geometry builder with a reusable
  MDG model of the main six-sided stalk, pointed top, two arms and their
  connectors. Compile the unit model once per landscape, place it with
  the existing height, position and shadow logic, and distinguish the
  trunk for CAR-S008 without relying on triangle order. In check.mjs
  verify 62 triangles, including 18 solid trunk faces, the three tips,
  arm positions, trunk dimensions, flat facet colors and a passable arm.
- CAR-S011. Replace JavaScript rock ring construction with two reusable
  MDG models for six-sided stones and twelve-sided mesas. MDG defines
  the swept layers, taper, top fan and base colors. Compile each once
  per landscape. JavaScript retains seeded per-instance radial and height
  variation, flat lighting and placement. In check.mjs verify 40 and 298
  triangles respectively, ring heights, radii, colors, top closure and
  shared seams. Use the same warped faces for rendering and CAR-S008.
- CAR-S012. Both stages MUST preserve the seeded layout and random draw
  order, existing shaders, controls, terrain and obstacle selection. Keep
  compilation outside simulation and drawing. In check.mjs check scene
  counts, seeded placement and existing CAR-S001–009 scenarios. Before
  verification compare the packed world against the pre-migration version
  (same oriented faces within 0.0001 m and RGB within 0.00001 per channel,
  allowing face reordering). Check native desktop and phone captures and
  report startup cost. The initial migration left grass, flags, posts
  and shadows in JavaScript. CAR-S013–015 supersede that boundary.

- CAR-S013. Static roadside posts, checkpoint flags and finish flags MUST
  use reusable MDG models. Preserve the CAR-S005 seam, independent ground
  height on either side, mirrored flags 5.85 m from the gate center,
  pole, cloth, three chevrons and checked trim or the finish checks and
  orange hem. Offset the markings 0.025 m on both sides along the local
  +Z axis (-sin(a), 0, cos(a)) for gate heading a. Only the lateral axis
  mirrors. In check.mjs verify the post seam, flag positions,
  decoration counts, colors and offsets across the 14 gates.
- CAR-S014. Grass MUST use a reusable MDG tuft of eight blades. Preserve
  seeded variation in angle, reach, height and tint in that draw order
  per blade. In check.mjs verify root and tip positions, color sequence
  and draw count with a controlled stream.
- CAR-S015. The common ground shadow and six-section cactus shadow MUST
  use MDG footprints, fitting each corner to terrain at offsets of
  0.027 and 0.041 m respectively. In check.mjs verify dimensions, winding,
  color and ground clearance on a slope.
- CAR-S016. Each new model MUST compile once per landscape, outside the
  simulation and draw loops. Keep placement, variation, terrain fitting,
  tile packing, game logic and custom rendering in JavaScript. Preserve
  CAR-S001–012 gameplay, layout, random stream and obstacle membership.
  Fail compilation through the existing startup error path. In check.mjs
  verify packed scenery counts and placement. Before verification compare
  the full oriented render mesh to f37cad5 at CAR-S012 tolerances and
  require identical obstacle positions and final random seed. Run the
  complete CPU suite and browser.mjs and compare desktop and phone views.
  CAR-S017–019 add a separate gameplay anchor experiment.

- CAR-S017. Compile one geometry-free MDG course with SPEC-1320 at
  startup. Each of the 14 ordered route placements MUST name its GATE
  invocation "checkpoint" and supply one standalone "left", "right",
  "waypoint" and "recovery" anchor. Use depth-first order to group the
  detached world poses by gate. Reject a failed compile, incorrect gate
  count or missing, duplicate or unrecognized role within a gate through
  the startup error path. Use the SPEC-0920 headless result for this
  layout with no host view or backend. The helper owns disposal even
  on failure. In check.mjs compare all gate poses with the headless result.
  No recompiles or anchor queries during driving, recovery or restart.
  In check.mjs verify all roles and poses on the route and malformed
  layouts. Preserve the renderer and vehicle grammar.
- CAR-S018. Gate detection, distance and minimap markers MUST use the
  checkpoint XZ. Retain the inclusive 7.8 m horizontal radius, sequence
  and lap timing. Project the waypoint world position for the HUD.
  Use the left and right anchor XZ and yaw for the mirrored flags,
  sampling terrain independently. Local defaults are X = ±5.85 m
  for flags and Y = 5.5 m for the waypoint. In check.mjs exercise a
  changed layout, boundary distances, projection and CAR-S013. Compare
  the packed world and opening views to 8446faf and run browser.mjs.
- CAR-S019. Initial spawn, restart and recovery MUST use the previous
  gate's recovery XZ and yaw, using the finish gate before checkpoint
  one. The default local pose is identity. Follow local forward -Z for
  the car and initial camera heading. Fit the chassis to the terrain at
  the resulting XZ with the existing 0.81 m clearance. Support local
  horizontal offsets and yaw on turned gates. Preserve lap progress on
  recovery. In check.mjs verify default poses, a shifted and rotated
  recovery, reset, and the full no-recovery lap. Keep gate, recovery and
  flag transforms upright with unit scale. Arbitrary tilt and scaling
  are outside this experiment.

Keep the terrain and course boundary response. The host renders the
landscape and Modeler bone palette on a custom WebGL2 backend.

Approved under ADR-0009 after independent and self-review on 2026-12-30.
This isolates the simulation from the engine and tests the live pose contract.
Limit catch-up to 12 steps. Count entry into the next gate radius. Recover
at the start before gate one. A full reset clears progress and time.

Implemented and verified on 2026-12-30 after independent conformance review.
All four CPU checks passed, including a continuous 1.98 s flight with a landing,
a single vehicle upload over 70 pose changes and reset, and a 61.69 s simulated
lap without recovery. The browser test passed in native Chrome with NVIDIA
WebGL2, including touch emulation and recovery. A separate offline Chromium
check loaded a copy in /tmp with only one file request and exercised sound.

2026-12-30 — Approved the CAR-S002 units clarification under ADR-0009
after review of ANIM-R092. The vehicle fits the revised precision bounds,
so its host and retained geometry can share one coordinate system.

2026-12-30 — Approved a CAR-S002 regression check under ADR-0009. The
rectangle's default normals were tangent to the sweep walls, which
made triangle order sensitive to rounding under rotation. Author
outward profile normals in this model.

2026-12-30 — Verified the metre-scale CAR-S002 amendment after independent
review. All four CPU tests and the NVIDIA WebGL2 browser check passed.
Six rotated poses compared with static builds showed a maximum coordinate
difference of 0.00003052 m. The car uses the default relaxed face checks.

2026-12-30 — Proposed CAR-S005. The two faces currently overlap in the
same plane across the reflector, causing depth conflicts as the camera moves.

2026-12-30 — Approved CAR-S005 under ADR-0009 after independent and self-review.
A shared edge prevents the overlap for both viewing directions without a
depth bias. Check the two endpoints in both bands of every generated post.

2026-12-30 — Implemented and verified CAR-S005 after independent review.
The regression failed on the old geometry and passed for all 150 repaired
posts. All five CPU tests and the native browser test passed. Compared
25 camera positions near the finish on NVIDIA WebGL2. Yellow tips stayed
visible where the old shafts had previously broken through.

2026-12-30 — Proposed CAR-S006 to use SPEC-1360 and SPEC-1370 for the
camera shared by the custom renderer and the HUD. Retain the course,
vehicle dynamics and existing art direction.

2026-12-30 — Approved CAR-S006 under ADR-0009 after independent and
self-review. Use the existing lens and pose contracts to keep the HUD
and scene aligned. Exercise batched updates and projected markers in
check.mjs and verify the shader integration in browser.mjs.

2026-12-30 — Proposed a CAR-S006 resize guard. A temporarily collapsed pane
can be one pixel wide. In check.mjs verify the maximum field of view at
1 × 844 and normal framing after restoring the viewport.

2026-12-30 — Approved the resize amendment under ADR-0009 after independent
and self-review. Respect the inclusive SPEC-1370 limit during layout changes.

2026-12-30 — Implemented and verified CAR-S006 after independent
conformance review. All six CPU checks passed, including one render per
batched draw and restoring the viewport after a 1 px resize. Native
NVIDIA Chrome passed all three camera modes, driving, recovery and touch.
Desktop and portrait captures matched the original framing. A separate
comparison of 11,720 projected points across 600 chase poses measured
a maximum displacement below 0.0014 CSS px. The library check passed.


2026-12-30 — Proposed CAR-S007–009. Reuse the current grid for contact
and the native displacement mesh for rendering. Replace the former
passable-scenery policy for substantial rocks and cactus trunks only.

2026-12-30 — Approved CAR-S007–009 after independent and self-review
under ADR-0009. Keep obstacle membership independent of camera culling.
Test opposite windings and stationary separation without added speed.
The static scene can reuse both library contracts without new APIs.

2026-12-30 — Implemented and verified CAR-S007–009 after independent
review. All 12 CPU checks passed. Original and rebuilt packed scenery,
tile bounds and native Chrome start captures (1360 × 800 and 390 × 844)
were identical. Native controls, cameras and touch passed. The same
steering replay reached 48 km/h at 1.69 s in both builds. At 1.89 s
the original reached 53 km/h and the new vehicle rebounded at 3 km/h.
The library check passed with four workers. The final offline rebuild
matched the replayed HTML byte for byte.

2026-12-30 — Proposed CAR-S010–012 for incremental MDG scenery migration.
Preserve seeded scattering and the renderer. Use only existing library APIs.

2026-12-30 — Approved CAR-S010–012 after independent and self-review
under ADR-0009. Reuse local meshes across placements. Compare oriented
faces with their colors and keep one seeded shade draw per rock side quad.

2026-12-30 — Implemented CAR-S010–012. Compared the cactus stage first,
then the complete migration against the original. All placements and the
final random seed matched. Across the 230,074 rendered and 40,808 solid
triangles, maximum coordinate differences were 0.00003052 m for rendering
and 0.00001526 m for collisions. Maximum RGB difference was below 1.2e-7.
All 15 CPU tests passed, including a 61.69 s lap without recovery.

Native NVIDIA Chrome passed the desktop and emulated touch checks. Two
pixels changed at 1360 × 800 and one at 390 × 844 in the starting views.
The timed impact replay matched all nine speed readings. Time to ready
before and after was 2325 and 1419 ms on desktop, 1322 and 1160 ms in the
phone viewport. Each pair is a single observation with the old build
first, so warm-up could explain the difference. The HTML grew 2304 bytes.

2026-12-30 — Verified CAR-S010–012 after independent conformance review.
After one warm-up per version, six alternating Node runs per version gave
median landscape construction times of 913 ms before and 919 ms after.
The ranges overlapped (882–1002 and 902–1007 ms). The full library check
passed. The rebuilt HTML matched the browser-tested file byte for byte.

2026-12-30 — Proposed CAR-S013–016 to finish static MDG scenery with
course markers, grass and both ground shadows in the vehicle spike.

2026-12-30 — Approved CAR-S013–016 after independent and self-review
under ADR-0009. Clarified the mirrored flag convention. Reuse compiled
local templates to complete the scenery without changing gameplay or APIs.

2026-12-30 — Implemented CAR-S013–016. All 18 CPU checks passed,
including the exact post seam test and a 61.69 s lap without recovery.
Compared with f37cad5, the packed rendering data (230,074 triangles)
and collision positions (40,808 triangles) were byte-identical.
All 296 tile bounds, object placements and the final seed matched.
Native NVIDIA Chrome passed the driving, camera and touch tests.
Starting screenshots were byte-identical at 1360 × 800 and at the
emulated phone size of 390 × 844. The offline HTML grew by 1,507 bytes.

2026-12-30 — Verified CAR-S013–016 after independent conformance review
and npm run check. Instrumentation recorded ten distinct compilations
per landscape, one for the terrain and nine for scenery. The final
rebuild matched the browser-tested HTML byte for byte.

2026-12-30 — Proposed CAR-S017–019 to exercise spatial anchors for
checkpoint gameplay and flag placement in one static course layout.

2026-12-30 — Approved CAR-S017–019 after independent and self-review
under ADR-0009. A separate static layout keeps course anchors out of the
live car pose. Validate roles per gate so errors cannot shift another
gate's associations. Preserve the existing recovery location by default.

2026-12-30 — Implemented CAR-S017–019 using one static 70-anchor layout.
The packed render data and all 296 tile bounds matched 8446faf. Native
NVIDIA Chrome reproduced the desktop and emulated phone opening screenshots
byte for byte and passed keyboard, camera, touch, second-gate recovery
and restart checks. In separate in-memory edits, moving the waypoint 4 m
right changed its screen position from 50% to 56.1392% while keeping the
distance at 32 m. Moving recovery 3 m back changed the distance to 35 m.

2026-12-30 — Verified CAR-S017–019 after independent conformance review.
All 21 CPU checks and npm run check passed. The final offline rebuild
matched the browser-tested HTML byte for byte.

2026-12-30 — Proposed using SPEC-0920 anchors for CAR-S017 to drop
the host's no-op rendering backend and keep the same layout validation.

2026-12-30 — Approved the CAR-S017 amendment after independent and
self-review under ADR-0009. SPEC-0920 now supplies the detached roles
and removes the need to manage a separate view in the game.

2026-12-30 — Implemented the CAR-S017 change. All 21 CPU tests passed
including the comparison of all 70 anchor poses against compileGeometry.

2026-12-30 — Verified CAR-S017 after independent conformance review,
npm run check, package tests and native NVIDIA Chrome driving and touch
tests. The packed scenery and opening screenshots matched the previous
version. The final rebuild matched the browser-tested file byte for byte.
