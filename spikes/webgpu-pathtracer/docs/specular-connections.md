# Specular connections: planar and exterior BALL control

2026-11-28 · owner-authorized isolated spike strategy. No production spec/API change.

Add Specular connections inside BVH normal-guided mirrors. Reuse planar
replacement selection, diagnostics and suppression; add analytic exterior convex
BALL connections. Default remains Additive; Planar replacement control remains.
Uniformly choose among up to eight supported planar groups/BALLs, multiply by target
count and average all K proposals including failures. This bypasses seed-hit
cluster probability. No iterative manifold solver for arbitrary meshes or chains
is claimed. Planes retain shared virtual-light fast path.

For a sphere and a sampled finite-emitter surface point, the specular point lies
in the plane through receiver, sphere centre and emitter point. Restrict to the
minor arc visible from both endpoints. The optical-length derivative is strictly
increasing on that exterior visible arc; use 24 bounded bisection steps followed by three tangent Newton refinements, handling
collinear endpoints explicitly. This gives the unique exterior convex solution
without seed-basin/root-selection probability. Endpoints inside/on the reflector
are invalid. Entire targets overlapping/touching the emitter are unsupported and
keep ordinary lighting. Point emitters retain ordinary fallback.

Sample the spherical emitter uniformly in area, including zero back-facing
samples in normalization. For u=(x-p)/a, v=(z-p)/b, n=(p-c)/r, lambda=n·(u+v),
A=(I-uuT)/a+(I-vvT)/b and B=(I-vvT)/b, the tangent-space derivative satisfies
H ds = T B dz, H=T(A+lambda/r I)T^T. For two unit emitter-surface tangent vectors,
differentiate p and then omega=(p-x)/a. J=abs(omega·(domega1 cross domega2)) converts
emitter area to receiver solid angle. Weight receiverBSDF*cos*mirrorTint*Le*J/pArea,
with Le/pArea=4*lightIntensity under the spike's existing spherical-light power
convention. Reject singular/invalid constraints rather than inventing Jacobian
clamps. Tests must check analytic axial values and finite differences off axis.

Solve and differentiate from the same offset receiver origin used for visibility.
After convergence, trace receiver→mirror and mirror→emitter against exact geometry;
require the selected BALL to be the first hit and verify reflection alignment.
Use actual material tint and outward emitter radiance. At most two visibility
traversals per proposal, plus bounded local arithmetic. Replacement coverage is
chosen before success. Suppress only matching one-post-diffuse-mirror emitter
terms; camera-only, unsupported and longer chains remain ordinary unless the
separate explicitly lossy suppression checkbox is on.

Store typed targets in the existing direction.w table: planes unchanged; BALL
record centre/-1 and radius/0/0/primitiveID. No new GPU buffer or mesh fallback.
Geometry strategy key and pipeline override distinguish this strategy. Native BALL
UI allows Additive and Specular connections, still rejects Planar replacement.
Initial checks cover solver law/visibility, Jacobian, unchanged planar output,
known target PDF, no-success fallback, diagnostics, mixed/unsupported shapes,
zero budget/radius, and rough energy/convergence against ordinary references.
Finite iteration error remains; this is a prototype, not a full SMS implementation.


## Experiment notes

The UI strategy is **Specular connections · planes + BALL**, under **BVH
normal-guided mirrors**. Start with one or two candidates. Analytic BALL objects
use their exact radial normal, not histogram normals. The normal-bin summaries
remain available for the additive control. Triangulated curved reflectors are
outside the sphere solver's scope and keep ordinary sampling; a sphere-shaped
mesh is not automatically an analytic BALL.

Focused GPU checks cover the axial Jacobian 1/289, an off-axis finite-difference
comparison, opposite/inside endpoints, exact selected-primitive visibility,
blockers on each segment, emitter backfaces, point/overlapping emitters and
radiometric weight. Numerical refinement reduced the off-axis reflection residual
from 9.3e-5 to 1.1e-6 on SwiftShader. A small app regression confirms bit-identical
planar output and finite output for eight native mirror BALLs. Target metadata
checks cover mixed plane/BALL IDs, eight-target cap and unchanged direction xyz.
These are correctness probes on a software adapter, not hardware benchmarks.


At 64×48, three surface interactions, light radius 0.5, the isolated targeted
contribution at 1024 samples/seed 17 summed to RGB 37.9398. Ordinary references at 1024
samples for seeds 17–20 gave 37.9167, 39.3908, 37.6075, 35.2015: mean 37.5291,
ratio 1.01094. This is a rough scene-level consistency check, not an unbiasedness
proof or a spatial-quality assessment. The ordinary isolated replacement term is
zero; budget 0 beauty exactly matches the one-bounce reference. Earlier runs lost
substantial energy by rejecting valid connections due to trig/offset error; the
common ray origin and tangent refinement are necessary parts of this experiment.
