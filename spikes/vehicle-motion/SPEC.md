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

Use procedural height displacement. Only terrain and the course boundary
participate in contact. Decorations and gates are passable. The host can
render the landscape and Modeler bone palette on a custom WebGL2 backend.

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
