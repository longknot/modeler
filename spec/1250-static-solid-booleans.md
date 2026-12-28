---
id: SPEC-1250
title: Static indexed solid Booleans and checked buffer conversion
status: Verified
owners: [core]
created: 2026-12-27
updated: 2026-12-28
---

# SPEC-1250 — Static indexed solid Booleans and checked buffer conversion

## Summary

Exact solid semantics apply to the default native kernel. SPEC-1270 defines the explicit approximate Manifold alternative.

Compute regularized intersection, union and ordered difference of two
bounded static solids. Keep exact positions and source corners through a
chain of operations. Validate a separate Float32 expansion.

## Motivation

Nonconvex sweeps, flush bores and enclosed cavities need more than convex
half-spaces. Four changes of surface ownership can meet on an ordinary
roof. A real pinch violates the link of the vertex itself. A separate
counterbore experiment found distinct exact positions rounding together.

## Goals and Non-goals

Private geometry library only. No MDG syntax, public API, package entry,
animation, XOR, GPU changes or implicit processing of ordinary builds.
Target modest, embedded closed meshes with planar triangle faces.
Exclude repair of self-intersecting inputs and arbitrary triangle soups.

## Terminology

A shell is a connected oriented triangular boundary. Its depth counts
enclosing shells. A vertex link is the cycle of neighbouring vertices
induced by its incident oriented triangles. A seam separates different
source operands on the result.

## Requirements

- **GEO-R098** (MUST) Preparation MUST produce exact indexed positions and consistently oriented shells with material on the negative side of every face.
- **GEO-R099** (MUST) Applying a solid operation MUST return the regularized boundary and exact signed volume of the operation on the input interiors, including disconnected results and cavities.
- **GEO-R100** (MUST) Shared surface patches MUST obey the two-sided occupancy and attribute ownership rule below.
- **GEO-R101** (MUST) Contact and seam junctions MUST be accepted or rejected by the manifold criteria of the selected boundary.
- **GEO-R102** (MUST) Exact results MUST be reusable as either operand without expansion or loss of original source-face provenance.
- **GEO-R103** (MUST) Expansion MUST produce the static attribute streams and triangle materials specified below.
- **GEO-R104** (MUST) Conversion to Float32 MUST enforce the contraction and validation rules below before returning buffers.
- **GEO-R105** (MUST) Invalid or unsupported calls MUST return the specified diagnostic without partial output or input mutation.
- **GEO-R106** (MUST) Boundary validation MUST certify each shell and total volume sign before returning success, falling back to exact arithmetic for any uncertain sign.
- **GEO-R107** (MUST) A solid MUST defer reduced rational volume summation until a sign requires it or the volume is read, and cache the exact volume per solid.
- **GEO-R108** (MUST) Exact volume addition MUST return a reduced fraction with positive denominator, using the common-factor shortcut only for two known reduced inputs.
- **GEO-R109** (MUST) Solid face queries MUST return each overlapping closed binary64 face box exactly once in original index order, pruning disjoint subtrees without changing exact results or diagnostics.
- **GEO-R110** (MUST) Solid triangle interval comparisons MUST use exact positive-weight coordinates without GCD reduction of temporary crossings, canonicalizing retained endpoints before identity or subdivision.
- **GEO-R111** (MUST) If a rounded boundary fails validation after valid contractions, conversion MUST attempt the bounded source-local diagonal repair below and accept only a fully revalidated result.
- **GEO-R112** (MUST) Diagonal repair MUST preserve source ownership, exact geometry, surviving face slots, vertex positions and corner interpolation, leaving the triangulation of successful first attempts unchanged.
- **GEO-R113** (MUST) Conversion MUST defer blocked equal-position pairs and contract eligible edges in the deterministic order below, rejecting unresolved duplicates with GEO-E011.
- **GEO-R116** (MUST) Boundary and cross-operand triangle scans MUST refine GEO-R109 candidates using the cached closed diagonal intervals below, preserving exact results, diagnostics and output order.
- **GEO-R117** (MUST) Boundary pair validation MUST recognize contact confined to a shared indexed vertex or edge by the exact tests below and use the general pair check in all other cases.
- **GEO-R118** (MUST) Within the general boundary check, coplanar pairs without shared indices MUST use the exact projected separating-edge test below before the existing containment and edge-crossing checks.
- **GEO-R119** (MUST) Subdivision MUST decide collinearity, strict crossings and local winding by the exact projected tests and order filters below, preserving ordered triangles and first diagnostics.
- **GEO-R120** (MUST) Ray parity for fragment classification and shell depth MUST use the exact projected tests below with unchanged candidate order, retries and diagnostics.
- **GEO-R121** (MUST) During a boundary scan the shared-contact test MUST reuse exact plane signs for repeated vertex references against the current query face as specified below.
- **GEO-R122** (MUST) Coplanar shared-edge and shared-vertex tests MUST use the projected strict exterior tests below with unchanged handling of ties.
- **GEO-R123** (MUST) Noncoplanar triangles sharing one vertex MUST also accept opposite intersection rays under the exact sign rule below, retaining the general check for all unresolved pairs.
- **GEO-R124** (MUST) Each triangle-plane section MUST evaluate the plane once per triangle vertex and reuse the full exact value on both incident edges, preserving the ordered intersection results below.
- **GEO-R125** (MUST) Solid point comparisons for intersections, boundary contacts, subdivision and edge splits MUST use one exact lexicographic comparator that stops at the first differing coordinate.
- **GEO-R126** (MUST) Boolean edge split planning MUST reuse canonical event tuples without reducing them again, preserving the general SPEC-1240 planner for independent callers.
- **GEO-R127** (MUST) Subdivision MUST filter open-segment membership and proper crossing candidates by both exact rank orders below before evaluating the remaining exact predicates.
- **GEO-R128** (MUST) Subdivision MUST check surviving segment pairs in the existing-edge-first order below, preserving insertion order, ordered fragments and diagnostics.
- **GEO-R129** (MUST) Each indexed solid face build MUST convert each referenced vertex index to binary64 XYZ at most once for axis-aligned bounds, preserving exact geometry and validation order.
- **GEO-R130** (MUST) Within one solid buffer conversion, compute barycentric factors only once per original ordered source corner triple and exact output vertex identity pair, preserving all per-corner attributes and diagnostics.
- **GEO-R131** (MUST) Compare solid boxes with one bounds lookup per operand and an ordered scan ending at the first strictly disjoint interval.
- **GEO-R132** (MUST) Omit zero-normal coordinate terms from exact plane distances while preserving the full signed integer result.
- **GEO-R133** (MUST) Within one face subdivision, evaluate the exact turn at most once per unordered triple of distinct local point indices, preserving ordered fragments and diagnostics.
- **GEO-R134** (MUST) For optional subdivision diagonals, start each face with the interior-point check first and thereafter prioritize the most recent rejection reason, preserving all required constraints, ordered fragments and diagnostics.
- **GEO-R135** (MUST) Solid index queries MUST skip subtrees whose minimum face index reaches or exceeds the exclusive cutoff before comparing their spatial bounds, preserving GEO-R109 results and order.
- **GEO-R138** (MUST) Solid expansion MUST use the rounded outward face normal at any corner whose shading normal fails the two direction checks below.

## Grammar and Interface

Internal exports from `src/geometry/solids/index.ts`. Tuple and Triangle
follow SPEC-1220. SolidOperation follows SPEC-1240. A Solid is read-only
and retains immutable references to unmodified SPEC-1210 mesh sources.

```ts
type Solid = {
  vertices: readonly Tuple[]
  faces: readonly Triangle[]
  volume: readonly [bigint,bigint]
  shells: readonly {depth:number,genus:number}[]
  // internal face provenance
}
type Result<T> = {ok:true,value:T} |
  {ok:false,diagnostics:readonly GeometryDiagnostic[]}
prepareSolid(mesh: IntermediateGeometry): Result<Solid>
combineSolids(op: SolidOperation, a: Solid, b: Solid): Result<Solid>
solidBuffers(solid: Solid, frame?: Frame, kernel?: SolidKernel): Result<GeometryBuffers>
```

The optional kernel argument defaults to native and selects only
the GEO-R138 shading tolerance during buffer conversion.

The private edge planner additionally accepts a fourth argument
`'canonical'` only for events carrying the exact reducer's compile-time
canonical tuple type. The ordinary three-argument SPEC-1240 call still
accepts arbitrary positive-weight tuples. No public API change.

Private helper in `solids/exact.ts` for GEO-R129
`indexedFaces(vertices: readonly Tuple[], faces: readonly Triangle[]): Face[]`.
No change to the standalone triangle call or public API.

## Semantics

Use a successful, unmodified static SPEC-1210 mesh. If every corner has
a profile placement, recover exact positions as in SPEC-1220. Otherwise
use exact values of finite binary64 positions. Reconcile winding across
edges, orient even depth outwards and odd depth inwards. Make all
geometric sign, incidence and occupancy decisions consistent with exact
rational values. Only volume signs may use the certified filter below.
Return reduced positions with positive denominators and reduced volume
in cubic model units. Volume is the sum of oriented tetrahedra with
the origin. An empty input mesh is valid. Empty results have no vertices, triangles or shells, volume
0/1 and expand to empty streams. Empty operands obey ordinary set identities.

For GEO-R131 read each bounds array once per separation test. Compare
corresponding closed intervals by index in ascending order, for both
XYZ and the six diagonal axes. Stop on a strict gap in either direction.
Endpoint contact counts as overlap, including signed zeros and matching
infinities. Use the existing equal-length internal boxes and retain
candidate order and all subsequent checks.

For GEO-R132 with origin o at the first face corner, point p and the
original exact normal n, sum n[i] * (p[i] * o[3] - o[i] * p[3])
over spatial indices with nonzero n[i]. Skip reading both spatial
coordinates on omitted axes. Do not normalize or rescale the result.
This applies to both sign queries and section interpolation (GEO-R124).

For GEO-R129 use a separate temporary index table on each boundary
build (including rounded audits) and each operand face build. Visit
triangles in source order. Resolve the original corner references and
validate the exact normal before requesting any coordinates for that
triangle. On first use of an index, apply the existing Cartesian
conversion with its exact binary64 rounding. Reuse that vector for
subsequent bounds in this build alone. Never key by rounded value.
Skip unused indices and discard the table after building the faces.
Preserve closed bounds including ties, exact corners and normals,
first diagnostics and the independent exact diagonal projections of
GEO-R116. Empty face lists need no conversions.

For a closed shell, changing the reference point of every tetrahedron
to the same shell vertex preserves signed volume. Round each exact
local contribution once to binary64 and use Neumaier compensated
summation. Track a conservative absolute error covering term conversion,
summation, subnormal rounding and the combination of signed shell sums.
Accept a sign only if the resulting finite interval excludes zero.
On an ambiguous or nonfinite estimate or bound, compute the exact sign
by balanced rational addition. Apply the same rules during preparation,
combination and the rounded boundary audit. Repair reversed winding only
during preparation. A failed sign check still fails immediately.

The read-only volume property returns the same reduced fraction on every
read, including after repair or exact fallback. A read may trigger
balanced summation but never deferred validation. Combining or expanding
an existing solid must not require reading its volume. Keep caches local
to each immutable result. No new public entry point.

Treat raw tetrahedron terms as possibly unreduced, including zeros.
Each completed addition returns a reduced fraction. In the balanced
tree, a face range with at least two terms yields a reduced partial sum.
Shell totals are reduced from the outset. When adding a/b and c/d
with positive denominators, set h = gcd(b,d), p = b/h, q = d/h.
The numerator is a*q + c*p and the denominator is p*d. If both inputs
are known reduced, the numerator is coprime to p and q. Reduce against
h alone, skipping the second GCD for h = 1. Otherwise use the full
denominator for reduction. Equal denominators may be combined directly.
Zero results always use 0/1.

Use an operation-local CPU hierarchy over face bounds for cross-operand
pairs, boundary validation (including rounded output), fragment tests
and ray parity. Take bounds from the per-axis min and max of correctly
rounded binary64 vertex coordinates. Parent boxes enclose their children.
Monotone rounding permits rejection only on strict interval separation.
Keep equal endpoints, planar faces, zero-width axes and rounded ties.
No Float32 conversion or epsilon padding participates in this filter.

For each query visit matching face indices in increasing order, restricting
to indices less than the current face for a boundary self-check. For
cross-operand pairs, query B for each face of A in original order.
A point queries its singleton box. For parity ray (1,k,k²), each axis
ranges from its rounded origin to positive infinity if the component
is positive and equals the rounded origin otherwise. Keep all existing
exact tests and retry rules after filtering. Empty sets have no hits.
Do not reorder caller data or materialize all pairs. Dense overlap can
still require all pairs.

For GEO-R135, retain the least original index among each node's
descendant faces, with positive infinity for an empty node. Indices
refer to the input array of that specific index, independent of spatial
sorting. Before any node overlap test, skip the node if its minimum is
at least the query cutoff. A partially eligible leaf still checks each
index against the exclusive cutoff. The default cutoff is the face
count. This changes neither spatial splits nor diagonal refinement,
point or ray semantics, or the order of subsequent contact checks.

After a GEO-R109 query, refine only triangle pairs. For boundary validation
(including prepared inputs, exact results and rounded output) apply the
existing index cutoff. For each cross-operand face query use the full
opposite index. Return the original ordered candidates except those strictly
separated on at least one of x+y, x−y, x+z, x−z, y+z, y−z. These six
directions plus the coordinate axes form an 18-plane bounding volume
(18-DOP). Point, ray and ordinary box queries remain unchanged.

For each exact homogeneous vertex (X,Y,Z,W) with W positive, add or
subtract the integer numerators before correctly rounding the quotient
by W once to binary64, including subnormal and signed overflow results.
Use each triangle's closed minimum and maximum on each direction.
Keep ties, including equal infinities. No tolerance, intermediate coordinate
rounding or normalization of directions is allowed. Cache projections by
vertex tuple identity and intervals by face identity within one index only.
No projected data survives into subsequent builds. Empty queries produce no pairs.
Retain exact contact, overlap and orientation validation for all surviving
pairs, using GEO-R117 only within a single indexed boundary.

### Exact shared contacts

Apply the following rules after nondegeneracy and connectivity checks on
prepared inputs, exact results and every rounded boundary audit including
retries. Count shared vertices by index in this boundary (equivalently,
identity of references into its unique position table). Never infer
adjacency from rounded proximity or across operands. Use exact signs on
the current boundary coordinates, with no epsilon.

- With two common vertices, accept the contact if the triangles are in
  distinct planes. The planes meet along the common edge line, and each
  triangle meets that line only along the edge. For coplanar triangles
  accept if the opposite vertices lie on strictly opposite sides of the
  shared line in their plane.
- With one common vertex, accept if both other vertices of either
  triangle are strictly on the same side of the other's plane.
  For coplanar triangles, test the two edges incident on the common
  vertex of each triangle. Accept if both nonshared vertices of the other
  triangle lie strictly across any such line from the triangle interior.
  For noncoplanar triangles also apply GEO-R123 below. In each
  accepted case only the common vertex can belong to both triangles.
- For every remaining pair, including zero or three common indices,
  use the existing general triangle intersection and coplanar overlap
  checks. A zero sign does not establish a strict side. An inconclusive
  direction may still be resolved by a different strict test above.

Only the pair predicate changes. Preserve candidate order, topology,
winding, diagnostics including the first error, contraction and repair
rules, exact results, source attribution and emitted buffers.

### Reusing shared-contact signs

For each query face A, cache only the sign (−1, 0, +1) of each requested
plane evaluation of A against a vertex of a candidate B. Key by tuple
identity. Cache zero as well. Limit reuse to shared-contact tests during
the current scan of A. Discard entries before another query face, audit
or retry. Reverse tests against B do not populate this cache. Preserve
full exact evaluations where intersection coordinates are needed.

For a proven common plane, use the cyclic projection of GEO-R118 for
both faces. Test the directed shared edge against the opposite vertex,
or each directed incident edge against both other vertices as applicable.
Require every tested vertex for one edge to have sign strictly opposite
to the interior sign for that edge's face. A zero cannot certify that
edge. Preserve the existing fallback for unresolved coplanar contacts.

### Opposite intersection rays

For one common vertex P, write A = (P,S,T) and B = (P,Q,R) by cyclic
rotation, preserving winding. Denote the signs of Q and R against A by
u and v, and those of S and T against B by x and y. After excluding
coplanarity and the strict same-side cases of GEO-R117, each pair has
opposite signs or one zero. Each triangle intersects the common line
of the planes in a segment starting at P.

Orient the line by N_A × N_B. In A the segment extends in the direction
given by x if nonzero, otherwise −y. In B use v if nonzero, otherwise
−u. Accept contact at P alone if these two directions have strictly
opposite signs. Otherwise run the original general check.

To see this, treat S,T,Q,R as Cartesian vectors from P and use the
corresponding oriented normals. The line direction equals both
T(N_B · S) − S(N_B · T) and Q(N_A · R) − R(N_A · Q).
In each expression the nonzero coefficients have the same sign.
Positive homogeneous scaling preserves these signs. No actual line,
intersection coordinates or new plane evaluations are needed.

### Coplanar pairs without shared indices

This refines the general pair check of GEO-R117 on all boundary audits.
Only after exact coplanarity is established, and only for two triangles
with no common vertex index, test the six directed edges for strict
separation. Shared vertices, noncoplanar pairs, and cross-operand
intersection retain their existing handling.

Choose any nonzero component of the first triangle's exact normal.
Drop that coordinate from both faces, keeping the remaining two in cyclic
order (drop X for YZ, Y for ZX, Z for XY). Projection is one-to-one on
this plane. Preserve positive homogeneous weights. For each triangle use
the sign of its own corresponding normal component as its interior sign.
For each directed edge form the homogeneous line once from its projected
endpoints. Evaluate the sign of its dot product with each projected
opposite-face vertex. Use exact integer arithmetic with no division,
rounding or tolerance. Keep line coefficients local to this pair.

Accept the pair as disjoint as soon as all three signs for one edge are
strictly opposite to the interior sign. A zero sign cannot prove separation
on that edge. If no edge proves separation, run the existing vertex
containment and proper edge-crossing checks in their original order.
Preserve first diagnostics, source attribution, exact solids and rounded
buffers, including repair retries.

### Exact intersection and boundary construction

For every triangle-plane section actually visited by the general
boundary or cross-operand intersection check, compute the three signed
homogeneous plane evaluations once each. Keep their full magnitudes
local to the section, including exact zeros. Process directed edges
(0,1), (1,2), (2,0) in that order. Emit an on-plane vertex by its
original reference at the start of its outgoing edge. Retain the same
unreduced crossing tuples, interval order and endpoint tie choices.
Preserve existing bounding-box, empty-section and coplanarity exits
before computing a second section.

For a strict edge-plane crossing, weight each homogeneous endpoint
by the absolute plane evaluation at the opposite endpoint. This yields
a positive denominator. Compare homogeneous positions by exact cross
multiplication. No GCD is required when clipping the two intervals or
checking boundary contacts. Before either operand records a retained
cut, reduce every endpoint to a positive-weight tuple with no shared
factor. Use the same tuples for both faces. Existing canonical vertex
references can be reused. Do not defer normalization of keys or output.

For GEO-R125 compare finite positions represented by positive-weight
integer tuples A and B. For each axis i in X, Y, Z order compute the
sign of A[i] × B[3] − B[i] × A[3]. Return the first nonzero sign without
reading later axes. Return zero for equal positions even at different
scales. Keep all existing tie choices, raw interval endpoints, directed
split ordering and diagnostics. Operations needing a whole displacement
vector still evaluate all coordinates.

For GEO-R126 only the events collected from already reduced retained
endpoints use the canonical mode. Keep the event tuple itself as the
split representative, with no second GCD. Equal reports use the last
registered representative for that indexed edge. Canonicality is a
producer guarantee, with no runtime tag or persistent cache. Both modes
use the same membership, deduplication, ordering and GEO-E009 validation
rules of SPEC-1240. Ordinary calls still reduce each accepted split.
Preserve GEO-E010 handling in the Boolean caller.

### Exact ray parity

Retain the homogeneous interior sample and the separate on-surface
test for shared patches before parity. For each sample requiring parity,
try directions (1,k,k²) for k from 0 through 63 in order. Start each
attempt with even parity. Query the unchanged GEO-R109 ray bounds.

For a face with normal N let s be its dot product with the direction.
Let d be the signed plane evaluation at the sample (positive homogeneous
scale). If s is zero, retry the direction sequence at the next k when
d is zero and otherwise skip this face. For nonzero s only nonzero d
with opposite sign gives a strictly forward plane hit.

Test this hit by projecting the sample and triangle vertices along the
ray to (Y−kX, Z−k²X, W) in homogeneous coordinates. This is constant
along the ray in Cartesian coordinates. The projected triangle has
orientation sign equal to the sign of s. Use exact integer turns with
positive weights, without constructing the 3D hit or rounding. If any
directed edge gives the opposite sign, skip this face even if another
edge gives zero. Otherwise a zero turn means a boundary hit and restarts
the attempt at the next k. Three strictly interior turns toggle parity.
Return the parity of the first completed attempt. Exhausting 64
directions retains the existing ambiguous classification diagnostic.

### Exact subdivision on a face

The corners, retained hits and shared edge splits of a face lie in its
plane. For a subdivision with more than three unique points, project
them once in cyclic order as in GEO-R118. The sign of a projected turn
times the sign of the selected normal component equals the sign of the
original 3D side test. Reuse each requested directed line within this
face. Memoize exact turn signs, including zero, locally to the subdivision.
Do not round coordinates for these decisions.

For GEO-R133, if the winding-adjusted turn of (i, j, k) is s, reuse
s for (j, k, i) and (k, i, j), and -s for (j, i, k), (i, k, j)
and (k, j, i). A cached collinear result is zero in all orders and
is distinct from a missing result. A repeated point gives zero.
Keep this reuse within one subdivision, build directed lines only
when required for a fresh test, and leave the order of constraints,
diagonals, triangle emission and the first failure unchanged.

Rank the unique points by exact lexicographic XYZ order, comparing
positive-weight homogeneous coordinates by cross multiplication.
Every strict interior point of a segment lies strictly between its
endpoints in that order, since the first unequal coordinate interpolates
strictly. For a point on an open segment require strict rank inclusion
before testing collinearity. For two segments skip the proper crossing
test if their open rank intervals do not overlap. Overlapping intervals
in both orders still require the exact opposite-side tests. Ranks alone
prove neither incidence nor crossing.

For GEO-R127 keep the XYZ rank for constraint traversal. Within each
nontrivial subdivision also rank the same points by Y if the face
normal has nonzero Z, otherwise by Z. Compare this coordinate by exact
cross multiplication and break ties with the XYZ rank. Thus the
second ordering uses the other coordinate of XY, XZ or YZ even when
the first coordinate is constant along an edge. A strict interior
point lies strictly between its endpoints in both orders, including
when a coordinate is constant and ties use XYZ. Eliminate a point
outside either open interval. Eliminate a segment pair if either
order gives disjoint open intervals, including touching endpoints.
In each order overlap means max(lo₁, lo₂) < min(hi₁, hi₂), even when
no integer rank lies between them. Preserve exact tests for remaining candidates.

For GEO-R128 scan previously inserted segments newest first. For a
surviving pair, first test the candidate endpoints against the existing
directed line. Only if the signs are strictly opposite, test the
existing endpoints against the candidate line. Reject a crossing only
when both pairs of signs are strictly opposite. A zero is never a
strict crossing. Stop at the first blocker. This segment order is independent of
the optional diagonal policy in GEO-R134.

For GEO-R134, each subdivision starts with the interior-point test
first. Ignore already connected endpoints. For each other optional
diagonal, try the preferred test first and the other only if the
first passes. Reject on the first failure. A point strictly inside
the segment makes the point test preferred. A proper crossing makes
the crossing test preferred. When both would reject, only the first
reason counts. Success and existing edges leave the preference
unchanged. Insert only after both tests pass. Use the same exact
rank filters, collinearity and GEO-R128 crossing order throughout.
Required constraints keep their original point splitting and crossing
diagnostics and do not participate in this policy.

Preserve point insertion order, constraint splitting and order, the
existing binary64 3D shortest-first diagonal heuristic and its tie order,
the 128-point limit and all graph audits. Preserve original point tuples,
ordered fragments, winding, provenance and first errors.

### Selected boundary

Split faces at boundary intersections, conform shared edges, retain
outward triangles with material on exactly one side and orient toward
empty space. Use the SPEC-1240 selection for ordinary pieces. On shared
patches with aligned outward normals keep A once for union and intersection
and discard for difference. With opposite normals keep A for difference
only. A minus B reverses retained cutter walls. Retain the original
source mesh, face and orientation for each piece even across repeated cuts.
Order must be deterministic for identical calls.

Check closed opposite edge incidence, one cyclic link per vertex, no
degenerate faces and no triangle intersections outside shared indexed
vertices or edges. Allow any seam degree consistent with these checks.
Point and edge contact alone contributes no intersection volume. Reject
a union joined only at such contact or a cavity tangent to the exterior.
Do not perturb surfaces or collapse short features during selection.

Evaluate barycentric weights against each original face at the exact
output corner. Linearly interpolate RGBA and four weight components and
normalize interpolated normals, reversing for reversed source winding.
For GEO-R138, test each normalized, oriented and placed shading normal
against both outward unit face normals from the successful placement
audit. Use the placed triangle before Float32 rounding and its surviving
rounded triangle, including any accepted diagonal repair. Compute each
unit direction from the exact cross product divided by its L1 length
and normalized in binary64. Keep the shading normal only if both unit
dot products exceed the kernel threshold. Use 1e-12 for native.
For SPEC-1270 use 2^-20 (eight binary32 spacings at one) because the
decoded source positions and normals have already passed through
Float32. This angular tolerance covers small roundoff in both operands,
without guaranteeing a bound for ill-conditioned triangles.
Otherwise, including zero interpolation,
use the rounded outward unit face normal. This rejects tangent normals
even when rounding tilts a narrow fragment toward them. Do not average
across corners or seams. For SPEC-1270 the pre-rounding triangle comes
from the placed decoded Manifold boundary.

Preserve legacy material IDs and remap nonlegacy materials by
source mesh and ID in first-use order. Write non-indexed Float32 XYZ1,
normals, colors and weights, Uint16 bone slot zero and no primitive ranges.

For GEO-R130 use reference identity of the source corners tuple and
the local exact vertex tuple selected by the surviving index. On
first use compute the existing three factors in original corner order,
checking nonnegative exact subareas before binary64 rounding. Keep
only successful results and reuse them only for the same pair during
this call. Never merge by position, rounded coordinates or face
number alone. Discard all entries on return or failure. Continue to
read each corner's own attribute streams and apply reversal, placement,
normal fallback and material handling per occurrence. Preserve traversal
order and the first GEO-E011 diagnostic, including Outside source
triangle. Empty results require no factors.

Convert Cartesian rational coordinates to nearest binary64 then Float32.
Only when endpoints round to identical XYZ may an edge contract. Require
two incident faces and precisely their two opposite vertices as common
neighbours. Remove only those two triangles per contraction. Reject any
remaining duplicate positions, zero-area or reversed surviving faces,
non-manifold or newly intersecting boundaries, changed shell count, depth
or genus per shell, or nonpositive volume for nonempty output. Preserve
each surviving corner's source attributes. No tolerance welding.
Conversion can fail independently of an exact operation.

For every contraction pass, use the following order. Visit vertices in
index order. For each duplicate rounded XYZ, try to contract its vertex
into the first vertex with that XYZ. Apply a legal contraction immediately.
If the pair is not an edge or fails the link test, defer it without
changing the mesh. Continue the index scan.

While duplicate positions remain, scan surviving face slots in increasing
order. For each current triangle (i,j,k) examine (i,j), (j,k), (k,i)
in order. Consider only edges (a,b) with a < b and equal rounded XYZ.
Contract the first legal edge of the triangle, replacing b by a, then
continue at the next surviving slot. Use current incidence for every
test. A scan that makes no progress with duplicates remaining ends
conversion with GEO-E011. Each contraction eliminates one duplicate.
Do not backtrack, move points or change source slots. Keep the original
exact corner IDs for attribute interpolation. Apply this same ordering
when checking a revised triangulation after diagonal repair.

If contractions pass but the rounded orientation or boundary audit
fails, allow a single deterministic retry on a private copy of the exact
triangle list. Never attempt diagonal repair on unresolved duplicates
or a failed attribute conversion. Visit surviving face slots once in
slot order. Let N and R be the
oriented area vectors (edge cross products in Cartesian coordinates)
of a triangle before and after rounding. A triangle is stable for the
repair heuristic when dot(N,N)/2 < dot(N,R) < 2 dot(N,N), evaluated
exactly. A reversal, collapse or change by a factor of two or more
in either direction makes a triangle a candidate. This comparison
uses the signed area projected onto the original plane. It guides
diagonal selection only.
A valid first conversion always wins.

For an unstable triangle (a,b,c), consider each cyclic edge (a,b) in
order. Its surviving neighbour must use (b,a,d) in the exact mesh.
Both slots must have identical original mesh identity, source triangle
index and reversal flag. Thus they lie on the same oriented planar
source. Replace the first eligible pair by (c,a,d) and (d,b,c) in
those slots. Both replacements must face forward relative to the old
exact triangle in exact coordinates (strictly convex union) and both
must be stable. Keep the four perimeter edges. Never move or merge
vertices as part of this repair. Use current triangles after each flip.

If no edge qualifies anywhere, return GEO-E011. Otherwise rerun all
contractions, orientation checks and boundary validation on the revised
triangulation. Require the same surviving face indices as the first
contraction pass. On failure return GEO-E011. Interpolate each revised
corner at its original exact position on the unchanged source face.
Do not modify the input solid, its cached volume or its source data.

## IR Mapping

This opt-in path consumes indexed intermediate geometry and returns a
private exact mesh or ordinary geometry buffers. No serialized IR changes.

## Errors and Edge Cases

Use one GEO-E010 for unsupported preparation or operation, including
nonzero bones, invalid indices, open or invalid boundaries, exhausted
classification directions and exceeded budgets. Use one GEO-E011 on
unsafe expansion, including nonfinite streams. Accept only results of
these functions as Solid inputs. Limit each prepared or resulting
boundary to 4096 triangles, each face subdivision to 128 distinct points,
and parity classification to 64 deterministic ray directions per sample.
A failure yields no value. Do not silently drop small triangles.

## Acceptance Criteria

- Given the flange fixture with axial profile normals, when either
  kernel expands it, then every wall corner follows its rounded face
  direction and the flat caps retain their outward normals.
- Given a reversed native face with unit corner normals at and above the
  threshold, when expanded, then a dot of 1e-12 falls back and a dot
  of 2e-12 retains the oriented smooth normal if both checks pass.
- Given a sloping face that becomes horizontal on rounding, when its
  shading normal passes only the pre-rounding check, then expansion
  uses the rounded outward normal.
- Given the tilted branch of the pipe fixture, when Manifold returns
  axial normals affected by Float32 roundoff, then all expanded corner
  normals align with their rounded faces (unit dot greater than .99).

- Given a query covering all boxes, when the cutoff is zero, then no
  spatial bounds are read. Given a cutoff excluding a complete branch,
  when querying, then skip the bounds of that branch and return all
  eligible overlapping indices in input order even for spatially
  shuffled inputs.

- Given a dense comb with repeated blocked diagonals, when subdividing,
  then use fewer than 4,500 fresh exact turns and preserve the original
  ordered 97 triangles. Given a 128-point face with 125 points on one
  edge, when subdividing after the comb, then retain the ordered fan
  with at most 16,000 fresh turns.

- Given a split face with collinear and noncollinear triples visited
  in different orders, when subdividing in each winding, then perform
  one exact side evaluation per requested unordered distinct triple
  within each call and return the same ordered original corners as
  before. Crossing constraints still fail at the first blocker.

- Given touching XYZ or diagonal intervals followed by a strict gap,
  when testing separation, then fetch each array once, detect the gap
  and leave any later intervals unread. Touching alone yields overlap.
- Given unequal homogeneous weights and sparse or dense normals, when
  measuring plane distance, then match the full offset dot product
  without accessing point or origin coordinates on zero-normal axes.

- Given a cut with repeated vertex references within and across source
  triangles, when converting twice, then evaluate one factor triple per
  distinct pair in each call, preserving the original face-specific
  colors and weights and identical buffers on repeat conversion.
- Given a later source triangle excluding an already visited vertex,
  when converting, then report GEO-E011 Outside source triangle
  without emitting partial buffers or affecting another conversion.

- Given adjacent indexed triangles with distinct exact coordinates
  rounding to the same binary64 value, when building faces twice,
  then convert each used index once per build and match independent
  triangle bounds, normals, corner identities and order.
- Given an empty list or a degenerate first face followed by a bad
  index, when constructing the faces, then perform no conversions
  and preserve the empty result or first degeneracy diagnostic.

- Given points tied in the secondary coordinate, including a transverse
  difference below binary64 precision, when subdividing in each axial
  projection and either winding, then split collinear points in the
  original order and still reject true crossings.
- Given an interleaved set of constraints, when adding a crossing
  constraint, then the most recently inserted overlapping edge is
  tested first and the existing line is queried before the candidate.
- Given a dense set of cuts with overlapping XYZ ranges, when completing
  the graph, then the original fragments and order remain unchanged
  with fewer than 11,000 fresh projected turns on the 24-cut comb
  fixture in the test plan.
- Given unequal homogeneous points with large weights, when comparing
  in either direction, then stop after the deciding axis. Given scaled
  equal points, then return zero after all axes.
- Given canonical events from a Boolean cut, when distributing splits,
  then reuse the retained tuples in opposite edge orders without further
  reduction. Given ordinary scaled events, then produce the same reduced
  coordinates. Both paths reject malformed references and denominators
  without a partial plan.
- Given triangle pairs requiring zero, one or two sections, when finding
  their intersection, then evaluate the target plane exactly three times
  per visited section and leave skipped planes unevaluated.
- Given strict crossings with unequal weights or a contact at a vertex
  or along an edge, when intersecting the triangles, then preserve
  unreduced coordinates, order and original on-plane vertex references.

- Given repeated vertex references including points exactly on a
  plane, when scanning a query face, then compute each requested sign
  once and never reuse it against another face or in another audit.
- Given coplanar shared vertices or edges in either winding on axial
  and oblique planes, when projecting, then accept the same strict
  exterior contacts and preserve overlap and tie behavior.
- Given triangles sharing one vertex with noncoplanar sections including
  endpoints exactly on a plane, when the sections extend in opposite
  directions, then accept without computing intersections. When they
  extend together, preserve the original self-intersection diagnostic.
- Given a finite fan of triangles around a common point, when comparing
  the new predicate and the general check, then verdicts agree.

- Given axial or oblique rays and triangles of either winding, when
  classifying samples including rounded ties, then exact projected
  turns preserve the forward, outside and interior decisions.
- Given parallel, coplanar, origin, edge, vertex and edge-extension
  cases, when tracing parity, then restart only for the specified
  ambiguities and preserve the 64-direction failure.
- Given a grid of samples and shell faces, when compared with the
  previous exact 3D method, then parity and attempted directions agree.

- Given axial or oblique faces in either winding with a split edge and
  an interior hit, when subdividing, then the ordered original tuples
  agree with the 3D method and each directed line is formed at most once.
- Given collinear points with equal leading coordinates or coordinates
  indistinguishable in binary64, when splitting a constraint, then
  preserve all exact subsegments and orientation.
- Given crossing constraints, excessive points or a dense valid face,
  when subdividing, then retain the first rejection or ordered result
  and use strict rank separation to avoid unnecessary orientation tests.

- Given disjoint coplanar triangles with overlapping coordinate boxes,
  when tested in either winding and order on axial and oblique planes,
  then a separating edge resolves the pair before containment checks.
- Given a gap of 2⁻⁵⁰⁰, exact contact or an overlap of 2⁻⁵⁰⁰, when
  validating coplanar triangles, then only the gap proves separation.
  Containment, crossing and collinear contact retain their diagnostics.
- Given pairs with shared indices or in different planes, when validating
  then no projected separation can bypass their existing checks.
- Given a sweep of coplanar triangles, when compared with the original
  containment and crossing path, then all verdicts and diagnostics agree.

- Given two incident faces, when sharing an edge in different planes
  or with coplanar opposite sides, then resolve the pair without the
  general intersection check even for reversed winding and narrow folds.
- Given one common vertex, when strict plane or incident-edge separation
  holds in either order, then resolve the pair without the general check.
- Given insufficient strict separation, same-side overlap, crossing away
  from a shared point, or zero or three common indices, then the general
  check runs and retains its previous verdict and diagnostic.
- Given exact and rounded boundaries including rejections, when comparing
  to the general checker alone, then results and diagnostics agree.

- Given overlapping coordinate boxes but strict separation on any one
  diagonal, when scanning pairs, then omit that pair in either order.
  Given shared contacts, rounded ties or an empty index, then retain
  touching intervals in source order, or return no hits for the empty index.
- Given repeated queries with shared vertices and a cancellation-sensitive
  projection, when refining, then reuse the per-index projections and
  preserve the result of rounding the exact sum or difference once.
- Given a Boolean cut, a non-manifold contact and a failed Float32 audit,
  when compared to unrefined closed-box scans, then exact solids, buffers
  and diagnostics agree.

- Given a static fork and a bar crossing both arms, when intersected,
  then the two shells enclose the sum of both rectangular intersections.
- Given adjacent boxes, when joined, then the interior wall disappears.
  Given edge-only contact, when joined, then GEO-E010 is returned.
- Given two roofs exchanging ownership four times at their common apex,
  when unioned, then the apex has a single cyclic link.
- Given a bored plate, when cut again, then its surviving materials and
  hole persist. Given an unsafe Float32 collapse, when expanded, then
  the exact result remains available and no damaged buffers are returned.
- Given a cube with one extra edge subdivision rounding onto a corner,
  when expanded, then twelve triangles survive. Given two
  unrelated shells rounding into contact, then return GEO-E011.
- Given a translated solid with well-separated volume signs, when prepared,
  combined or expanded, then no fraction addition is required until the
  first volume read. Subsequent reads reuse the reduced result.
- Given an underflowing or overflowing tetrahedron or nearly cancelling
  nested shells, when validated, then the correct exact signs and reduced
  volume survive, including repaired winding.
- Given reduced inputs with coprime or shared denominators and raw
  inputs including zero, when added, then results match full reduction.
  Given an uneven face tree, when evaluated, then a raw leaf paired
  with a partial sum still uses general reduction.
- Given shuffled, tied, flat, empty or extreme face bounds, when queried
  for pairs, contacts, points or rays, then candidates match exhaustive
  inclusive scans in order. Given a sparse query, disjoint subtrees are
  skipped. Given indexed Boolean cuts, then exact identity, orientation,
  materials, checked output and diagnostics match the exhaustive path.
- Given two triangles with a proper intersection, when their intervals
  are compared in either order, then no GCD runs, weights are positive
  and reducing the result gives the same endpoints. Given a cut through
  several faces, then the retained vertices are canonical and reusable.
- Given a native BALL minus another at x .5 or x .47 y .11 rz 17,
  when converted, then the closed rounded shells pass all audits and
  emit 1,236 and 1,310 triangles respectively. Repetition is identical.
- Given the same two BALL placements, when their intersections are
  converted, then the closed rounded shells pass all audits and emit
  900 and 1,014 triangles respectively. Repetition is identical.
- Given a repairable cut, then original corner attributes follow the
  revised indices and the exact solid remains unchanged. Given a sliver
  across different source faces, then the diagonal cannot change and
  unsafe conversion still returns GEO-E011.
- Given vertices along a cube edge that round to its endpoint in
  non-geometric index order, then adjacent legal contractions restore
  the twelve faces. Disconnected sheets with identical rounded corners
  must still fail with GEO-E011.
- Given two native BALL meshes with B translated by x 1, then their
  intersection, union, A−B and B−A convert to 580, 1,716, 1,148 and
  1,148 triangles. Given a ball and a box spanning [−1,1] translated
  by x 1, their union must still fail the final orientation audit.

## Test Plan

Library-owned `test/conformance/geometry/solid-booleans.test.ts` unless noted.

| Requirement | Test title |
| --- | --- |
| GEO-R098 | [GEO-R098] prepares inward and outward static shells |
| GEO-R099 | [GEO-R099] selects exact nonconvex and nested volumes |
| GEO-R100 | [GEO-R100] resolves shared patches and keeps the first material |
| GEO-R101 | [GEO-R101] separates contact from branching seams |
| GEO-R102 | [GEO-R102] chains a flush counterbore without rounding |
| GEO-R103 | [GEO-R103] expands source attributes and reversed walls |
| GEO-R103 | [GEO-R103] interpolates fractional cuts on integer source corners |
| GEO-R104 | [GEO-R104] checks rounded contractions and rejects lost topology |
| GEO-R105 | [GEO-R105] rejects invalid and oversized inputs without mutation |
| GEO-R106 | [GEO-R106] certifies volume signs or resolves uncertain shells and totals exactly |
| GEO-R107 | [GEO-R107] defers and caches exact volume across preparation, cuts and expansion |
| GEO-R108 | [GEO-R108] reduces raw terms and shortcuts only certified pairs |
| GEO-R108 | [GEO-R108] guards uneven face trees and combines reduced shells |
| GEO-R109 | `test/conformance/geometry/solid-spatial.test.ts` — [GEO-R109] matches exhaustive closed-box queries in source order |
| GEO-R109 | `test/conformance/geometry/solid-spatial.test.ts` — [GEO-R109] prunes sparse queries and preserves rounded ties |
| GEO-R109 | [GEO-R109] matches exhaustive Boolean selection and validation |
| GEO-R110 | [GEO-R110] defers crossing reduction until recording canonical endpoints |
| GEO-R111 | [GEO-R111] repairs translated and rotated BALL differences |
| GEO-R111 | [GEO-R111] repairs translated and rotated BALL intersections |
| GEO-R112 | [GEO-R112] preserves exact cut vertices and attributes on repaired faces |
| GEO-R112 | [GEO-R112] refuses to flip across distinct source triangles |
| GEO-R113 | [GEO-R113] contracts a chain in non-geometric index order |
| GEO-R113 | [GEO-R113] contracts blocked BALL edges |
| GEO-R113 | [GEO-R113] keeps topology and orientation gates |
| GEO-R116 | `solid-spatial.test.ts` — [GEO-R116] filters all six diagonals and keeps touching faces in order |
| GEO-R116 | `solid-spatial.test.ts` — [GEO-R116] rounds projections once and caches by identity per index |
| GEO-R116 | [GEO-R116] matches unrefined boundary and cross-operand scans |
| GEO-R117 | `solid-contacts.test.ts` — [GEO-R117] proves edge and vertex contacts in either order |
| GEO-R117 | `solid-contacts.test.ts` — [GEO-R117] defers inconclusive and overlapping pairs to the general check |
| GEO-R117 | `solid-contacts.test.ts` — [GEO-R117] matches the general checker around a shared vertex |
| GEO-R117 | [GEO-R117] preserves exact, rounded and rejected boundaries |
| GEO-R118 | `solid-coplanar.test.ts` — [GEO-R118] separates in either winding and order on all projections |
| GEO-R118 | `solid-coplanar.test.ts` — [GEO-R118] distinguishes exact gaps, touches, overlaps and crossings |
| GEO-R118 | `solid-coplanar.test.ts` — [GEO-R118] preserves shared and noncoplanar checks |
| GEO-R118 | `solid-coplanar.test.ts` — [GEO-R118] matches the original checker on coplanar grids |
| GEO-R119 | `solid-subdivision.test.ts` — [GEO-R119] preserves ordered fragments and reuses projected lines |
| GEO-R119 | `solid-subdivision.test.ts` — [GEO-R119] splits equal-prefix and sub-ulp points exactly |
| GEO-R119 | `solid-subdivision.test.ts` — [GEO-R119] filters disjoint intervals and preserves subdivision errors |
| GEO-R120 | `solid-parity.test.ts` — [GEO-R120] projects axial and oblique rays exactly in either winding |
| GEO-R120 | `solid-parity.test.ts` — [GEO-R120] preserves ray retries, strict hits and exhaustion |
| GEO-R120 | `solid-parity.test.ts` — [GEO-R120] matches the 3D checker on a sample grid |
| GEO-R121 | `solid-signs.test.ts` — [GEO-R121] reuses signs only for the current query face |
| GEO-R122 | `solid-signs.test.ts` — [GEO-R122] projects shared contacts with strict exterior signs |
| GEO-R123 | `solid-signs.test.ts` — [GEO-R123] distinguishes opposite and overlapping intersection rays |
| GEO-R123 | `solid-signs.test.ts` — [GEO-R123] matches the general check around an incident fan |
| GEO-R124 | `solid-section.test.ts` — [GEO-R124] evaluates each visited plane once per vertex |
| GEO-R124 | `solid-section.test.ts` — [GEO-R124] preserves full crossing weights and on-plane references |
| GEO-R125 | `solid-order.test.ts` — [GEO-R125] stops at the first unequal homogeneous coordinate |
| GEO-R126 | `solid-order.test.ts` — [GEO-R126] reuses canonical splits and preserves general validation |
| GEO-R126 | `solid-booleans.test.ts` — [GEO-R126] reduces retained Boolean endpoints only once |
| GEO-R127 | `solid-subdivision.test.ts` — [GEO-R127] preserves exact secondary ties and sub-ulp crossings |
| GEO-R127, GEO-R128, GEO-R134 | `solid-subdivision.test.ts` — [GEO-R127] [GEO-R128] [GEO-R134] prunes dense cuts without changing ordered fragments |
| GEO-R128, GEO-R133 | `solid-subdivision.test.ts` — [GEO-R128] [GEO-R133] tests the newest blocking line first |
| GEO-R129 | `solid-spatial.test.ts` — [GEO-R129] reuses Cartesian coordinates only within one indexed face build |
| GEO-R129 | `solid-spatial.test.ts` — [GEO-R129] retains lazy conversion and first face errors |
| GEO-R130 | [GEO-R130] reuses factors per source and vertex within one conversion |
| GEO-R130 | [GEO-R130] preserves outside-source errors at shared vertices |
| GEO-R131 | `solid-predicates.test.ts` — [GEO-R131] scans closed intervals once through the first gap |
| GEO-R132 | `solid-predicates.test.ts` — [GEO-R132] skips inactive coordinates and keeps exact plane weights |
| GEO-R133 | `solid-subdivision.test.ts` — [GEO-R133] evaluates each unordered triple once per subdivision |
| GEO-R134 | `solid-subdivision.test.ts` — [GEO-R134] keeps point rejection first on a full collinear rim |
| GEO-R135 | `solid-spatial.test.ts` — [GEO-R135] skips ineligible subtrees before reading bounds |
| GEO-R138 | `solid-booleans.test.ts` — [GEO-R138] checks the tangent threshold per reversed corner |
| GEO-R138 | `solid-booleans.test.ts` — [GEO-R138] rejects a normal tangent only after rounding |
| GEO-R138 | `../api/solid-kernel.test.ts` — [GEO-R138] rejects axial flange wall normals in both kernels |
| GEO-R138 | `../api/solid-kernel.test.ts` — [GEO-R138] rejects tilted pipe tangents after Manifold decoding |

## Parity Notes

New internal path. Existing grammar and legacy geometry behavior are unchanged.

## Open Questions

Public syntax, further acceleration and larger budgets require future decisions.

## Changelog

- 2026-12-28 — Verified GEO-R138 with npm run check (1,452 passed,
  21 skipped) and a Chromium WebGL2 comparison of both kernels. All
  1,099 native and 384 Manifold interior flange triangles passed.
  Authored radial normals matched the previous build exactly.

- 2026-12-28 — Implemented the decoded Manifold tolerance. All four
  focused tests and independent conformance review passed. The tilted
  pipe now has a minimum face alignment above .999999 in Manifold.

- 2026-12-28 — Approved the GEO-R138 amendment under ADR-0009 after
  independent review and self-review. Limit the binary32 tolerance
  to the decoded Manifold path and retain the native threshold.

- 2026-12-28 — Reopened GEO-R138 for a Manifold-specific tolerance.
  The tilted pipe retained 291 nearly tangent corners even before
  placement because both decoded streams had already been rounded.

- 2026-12-28 — Implemented GEO-R138 using both directions already
  computed by the orientation audit. Independent conformance review
  passed. The three focused tests cover the flange, threshold and
  loss of outward alignment on rounding.

- 2026-12-28 — Approved GEO-R138 under ADR-0009 after self-review
  and independent review. The two checks distinguish authored smooth
  normals from tangents without changing solid topology or placement.
  Added the converse rounding case suggested in review.

- 2026-12-28 — Proposed GEO-R138 to prevent Float32 tilt from
  admitting tangent shading normals on cut walls under GEO-R103.

- 2026-12-28 — Exact solid semantics apply to the default native kernel. SPEC-1270 defines the explicit approximate Manifold alternative.

- 2026-12-28 — Verified GEO-R135 with npm run check (1,438 passed,
  21 skipped). The [comparison](../spikes/solid-profile/boundary-40c1ceb.md)
  matched original and shuffled candidates, 400 placement operations
  and three GLBs.

- 2026-12-28 — Implemented GEO-R135 using leaf minima and the lesser
  child index at internal nodes. Independent conformance review and
  41 focused tests passed.

- 2026-12-28 — Approved GEO-R135 under ADR-0009 after self-review
  and independent review. An excluded subtree cannot contain an
  eligible pair, regardless of spatial overlap or rounding.

- 2026-12-28 — Proposed GEO-R135 after profiling boundary candidate
  searches and comparing spatial and source-order trees.

- 2026-12-28 — Verified GEO-R134 and revised GEO-R128 with npm run
  check (1,437 passed, 21 skipped). The [comparison](../spikes/solid-acceleration/diagonal-rejection.md)
  matched ordered subdivisions, all 400 operations and three GLBs.

- 2026-12-28 — Implemented GEO-R134 and amended GEO-R128 with one
  preference flag per subdivision. Independent conformance review
  and all eight focused tests passed.

- 2026-12-28 — Approved GEO-R134 and revised GEO-R128 under ADR-0009
  after self-review and independent review. The rejection tests are
  independent and optional diagonals still must pass both before insertion.

- 2026-12-28 — Proposed GEO-R134 and amended GEO-R128 after comparing
  both fixed orders. Checking points first wastes tests on blocked
  diagonals, while checking crossings first penalizes long split edges.

- 2026-12-28 — Verified GEO-R133 with npm run check (1,436 passed,
  21 skipped). The [comparison](../spikes/solid-acceleration/turns.md)
  matched ordered subdivisions, all 400 operations and three GLBs.

- 2026-12-28 — Implemented GEO-R133 using the existing face-local
  sign table. Independent conformance review and all seven focused
  subdivision tests passed.

- 2026-12-28 — Approved GEO-R133 under ADR-0009 after self-review and
  independent review. Exact determinant symmetry applies to each
  local projection and preserves the original winding and checks.

- 2026-12-28 — Proposed GEO-R133 after a replay found that caching
  equivalent orientations reduced subdivision time on three models.

- 2026-12-28 — Verified GEO-R131 and GEO-R132 with npm run check
  (1,435 passed, 21 skipped). The [replay](../spikes/solid-acceleration/predicates.md)
  matched all query lists, exact distances, 400 placement operations
  and three GLBs.

- 2026-12-28 — Implemented GEO-R131 and GEO-R132 with an indexed interval
  scan and sparse exact plane terms. Independent conformance review
  and 14 focused tests passed.

- 2026-12-28 — Approved GEO-R131 and GEO-R132 under ADR-0009 after self-review
  and independent review. Both omit measurable redundant work while
  retaining closed bounds and exact crossing weights.

- 2026-12-28 — Proposed GEO-R131 and GEO-R132 after query and plane
  distance replays on three solid fixtures.

- 2026-12-28 — Verified GEO-R130 with npm run check (1,433 passed,
  21 skipped). The [comparison](../spikes/solid-acceleration/weights.md)
  matched all 400 placement operations, three GLBs and all buffers
  in four fixture replays against direct evaluation.

- 2026-12-28 — Implemented GEO-R130 with a per-conversion table keyed
  by source corner triple and vertex references. Ten focused tests
  and independent conformance review passed.

- 2026-12-28 — Approved GEO-R130 under ADR-0009 after self-review and
  independent review. Exact factors depend only on the two immutable
  inputs. Source attributes and placement remain occurrence-specific.

- 2026-12-28 — Proposed GEO-R130 after replaying identical factor
  requests from the three profiled models. Keep interpolation local
  to protect source seams and conversion lifetime.

- 2026-12-28 — Verified GEO-R129 with npm run check (1,431 tests
  passed, 21 skipped). The [face replay](../spikes/solid-acceleration/xyz.md)
  matched 30 indexed builds, all 400 placement operations and three
  fixture GLBs against per-corner conversion.

- 2026-12-28 — Implemented GEO-R129 at both indexed face builders.
  Six spatial tests and independent conformance review passed.

- 2026-12-28 — Approved GEO-R129 under ADR-0009 after self-review and
  independent review. An index names one immutable tuple during each
  face build, so repeating the same rounding is unnecessary.

- 2026-12-28 — Proposed GEO-R129 to remove repeated Cartesian conversion
  at shared corners identified in the solid CPU profile.

- 2026-12-28 — Verified GEO-R127 and GEO-R128 with npm run check
  (1,429 tests passed, 21 skipped). The [replay](../spikes/solid-acceleration/ranks.md)
  matched 1,279 nontrivial subdivisions, all 400 placement operations
  and three fixture GLBs against 58ed6a3.

- 2026-12-28 — Implemented GEO-R127 and GEO-R128 with stable secondary
  sorting and reverse segment traversal. Six subdivision tests and
  independent conformance review passed, including original triple
  order on the 24-cut comb.

- 2026-12-28 — Approved GEO-R127 and GEO-R128 under ADR-0009 after
  independent review and self-review. Both lexicographic orders
  retain every strict interior point, and checking the same crossing
  conjunction in reverse order cannot change the accepted graph.

- 2026-12-28 — Proposed GEO-R127 and GEO-R128 after replaying the
  large flange subdivisions and collinear stress cases. Retain the
  point check before crossing tests to avoid extra work on long chains.

- 2026-12-28 — Verified GEO-R125 and GEO-R126 with npm run check
  (1,426 passed, 21 skipped). The [comparison](../spikes/solid-acceleration/order.md)
  matched all 400 placement operations, 15,792 flange intersections,
  four split plans and three fixture GLBs against 2ec133e.

- 2026-12-28 — Implemented GEO-R125 and GEO-R126 with a shared
  short-circuit comparator and a typed canonical event path. All 37
  focused tests and independent conformance review passed.

- 2026-12-28 — Approved GEO-R125 and GEO-R126 under ADR-0009 after
  independent review and self-review. The first nonzero exact sign
  decides the order. The retained cut producer already guarantees
  reduction, so a typed handoff avoids repeated work without changing
  the general planner or contact semantics.

- 2026-12-28 — Proposed GEO-R125 and GEO-R126 after profiling repeated
  coordinate arithmetic and reduction of already canonical events.

- 2026-12-28 — Verified GEO-R124 with npm run check (1,423 passed,
  21 skipped). All 15,792 flange triangle pairs, 400 placement operations
  and three fixture GLBs matched the previous checker.
- 2026-12-28 — Implemented GEO-R124 with three local evaluations per
  section. Both targeted tests and independent conformance review passed,
  including raw homogeneous ties and early exits.
- 2026-12-28 — Approved GEO-R124 under ADR-0009 after self-review and
  independent spec review. Both incident edges use the same exact
  endpoint evaluation, so local reuse preserves interpolation and ties.

- 2026-12-28 — Verified GEO-R121–123 with npm run check (1,421 passed,
  21 skipped). All 400 placement operations and three fixture GLBs
  matched the previous shared-contact checker.
- 2026-12-28 — Implemented GEO-R121–123. Independent conformance
  review and all four targeted tests passed. The 6,972 incident pairs
  retained all 1,068 rejections and all prior accepted contacts.
- 2026-12-28 — Approved GEO-R121–123 under ADR-0009 after self-review
  and independent spec review. Reusing exact signs and using their
  directions extends GEO-R117 without changing the allowed contacts.

- 2026-12-28 — Verified GEO-R120 with npm run check (1,417 passed,
  21 skipped). All 6,604 captured parity queries, 400 placement
  operations and three fixture GLBs matched the previous checker.
- 2026-12-28 — Implemented GEO-R120 with homogeneous 2D turns. Three
  targeted tests and independent conformance review passed, including
  a 343-sample grid and all 64 retry directions.
- 2026-12-28 — Approved GEO-R120 under ADR-0009 after self-review and
  independent spec review. Projecting along the ray preserves exact
  edge signs while avoiding large 3D intersection coordinates.

- 2026-12-28 — Verified GEO-R119 with npm run check (1,414 passed,
  21 skipped). The previous subdivider matched on 920 flange subdivisions,
  400 placement operations and all three fixture GLBs.
- 2026-12-28 — Implemented GEO-R119 with per-face line reuse and
  lexicographic filtering. All three targeted tests and independent
  conformance review passed.
- 2026-12-28 — Approved GEO-R119 under ADR-0009 after self-review and
  independent spec review. Exact projected signs and open rank intervals
  avoid repeated 3D orientation work while retaining exact cuts.

- 2026-12-28 — Verified GEO-R118 with npm run check (1,411 passed,
  21 skipped). All 400 placement operations matched the control with
  projected separation disabled. All three fixture GLBs were identical.
- 2026-12-28 — Implemented GEO-R118 using the planar line predicates.
  Independent conformance review and all four targeted tests passed,
  including 22,982 comparisons with the original checker.
- 2026-12-28 — Approved GEO-R118 under ADR-0009 after self-review and
  independent spec review. Strict separation in the common plane proves
  disjointness without altering diagnostics for contact and overlap.

- 2026-12-28 — Verified GEO-R117 after independent conformance review
  and npm run check (1,407 passed, 21 skipped). The comparison with the
  general checker matched all 400 operations and all three fixture GLBs.
  See spikes/solid-acceleration/bounds.md.

- 2026-12-28 — Implemented GEO-R117 in boundary validation. Tagged
  tests cover exact separation, fallback, reversed winding, invalid
  boundaries, Float32 contraction failures and a diagonal repair retry.

- 2026-12-28 — Approved GEO-R117 under ADR-0009 after self-review and
  independent topology_spec review. Strict exact separation proves legal
  indexed contacts and retains general validation on all uncertain pairs.

- 2026-12-28 — Verified GEO-R116 after independent conformance review,
  npm run check (1,403 passed, 21 skipped), 400 operations matching
  unrefined results and byte-identical GLBs on three fixtures. See
  spikes/solid-acceleration/bounds.md for the measurements.

- 2026-12-28 — Implemented GEO-R116 on both triangle scans. Focused
  tests passed for projected intervals, caching and unrefined parity.

- 2026-12-28 — Approved GEO-R116 under ADR-0009 after self-review and
  independent dop_spec review. Strict separation after monotone projection
  can reduce exact pair checks without changing the box query contract.

- 2026-12-27 — Drafted after the roof and Float32 experiments.
- 2026-12-27 — Approved under ADR-0009 after independent boolean_spec_review
  approval and checklist self-review. Clarified empty meshes and positive
  and negative contraction controls. The internal boundary retains exact
  state while conversion can independently reject unsafe rounding.
- 2026-12-27 — Implemented the private exact operations and checked
  expansion. Independent boolean_conformance_review found a missed
  winding repair in source normals. Fixed and rechecked with a smooth
  normal regression. All eight requirements passed review.
- 2026-12-27 — Verified by npm run check (1,366 passing, 21 skipped),
  nine tagged tests, the library fixture sweep, independent GLB validation
  and offline viewer checks. The stepped bore retains genus one.
- 2026-12-27 — Proposed a certified binary64 filter and lazy exact volume
  after profiling repeated GCDs on a triangulated ball difference.
- 2026-12-27 — Approved the amendment under ADR-0009 after checklist
  self-review and independent volume_spec_review approval. The certified
  filter retains exact validation and observable volume, and both new
  requirements have deterministic library tests planned.
- 2026-12-27 — Implemented the local determinant filter, balanced fallback
  and per-solid cache. Independent volume_conformance review passed all
  ten requirements with eleven tagged tests.
- 2026-12-27 — Verified by npm run check (1,368 passed, 21 skipped),
  the 245-placement sweep, byte-identical counterbore GLB and three
  volume comparisons against an independent global-origin sum. Both
  ball cuts still reject unsafe Float32 conversion with GEO-E011.
- 2026-12-27 — Proposed smaller GCD operands for reduced partial sums.
  Raw determinants can contain common factors even for canonical points.
- 2026-12-27 — Approved GEO-R108 under ADR-0009 after checklist
  self-review and independent fraction_spec_review approval. The
  reduction invariant covers unequal subtree sizes and preserves the
  exact volume contract without changing ordinary sign certification.
- 2026-12-27 — Implemented guarded reduction using a single fraction
  adder and explicit input provenance. Independent fraction_conformance
  review passed all eleven requirements and thirteen focused tests.
- 2026-12-27 — Verified GEO-R108 by npm run check (1,370 passed,
  21 skipped), 245 box placements, unchanged counterbore GLB and
  independent exact volume comparisons. See spikes/coplanar/README.md
  for separate construction and first-read profiles.
- 2026-12-27 — Proposed GEO-R109 after profiling exhaustive face scans.
  Preserve the conservative binary64 bounds and exact contact rules.
- 2026-12-27 — Approved GEO-R109 under ADR-0009 after checklist
  self-review and independent spatial_spec_review approval. Closed
  intervals and stable traversal allow exhaustive reference tests.
- 2026-12-27 — Implemented GEO-R109. Indexed and exhaustive tests and
  independent spatial_conformance review passed. Proposed GEO-R110
  after coordinate GCDs took roughly a third of indexed ball-cut time.
- 2026-12-27 — Approved GEO-R110 under ADR-0009 after checklist
  self-review and independent spatial_spec_review approval. Exact
  comparisons permit temporary scale factors while canonical keys
  and all externally observable results remain unchanged.
- 2026-12-27 — Implemented GEO-R110 using positive weights and shared
  endpoint reduction. Independent spatial_conformance review passed,
  including 8,100 interval comparisons with the original algorithm.
- 2026-12-27 — Verified GEO-R109 and GEO-R110 with npm run check
  (1,374 passed, 21 skipped), 245 box placements, a byte-identical
  counterbore GLB and 49 complete comparisons to 295236c. Timings
  and CPU profiles are in spikes/coplanar/README.md.
- 2026-12-27 — Proposed an expansion-only diagonal retry. The two
  BALL cuts expose both reversed slivers and forward-facing slivers
  that intersect nearby triangles after rounding.
- 2026-12-27 — Approved GEO-R111 and GEO-R112 under ADR-0009 after
  checklist self-review and independent diagonal_spec approval. The
  retry preserves exact geometry, source boundaries and every output
  validity check. The stability criterion uses Cartesian area vectors.
- 2026-12-27 — Clarified that the first-pass guarantee concerns
  triangulation. Added a GEO-R103 regression after a fractional cut
  exposed unequal scaling of homogeneous subareas in interpolation.
  The existing linear interpolation requirement is unchanged.
- 2026-12-27 — Implemented GEO-R111 and GEO-R112 with one bounded
  retry and corrected GEO-R103 interpolation at fractional cut corners.
  Independent diagonal_conformance review passed all three requirements.
- 2026-12-27 — Proposed symmetric factor-of-two limits for GEO-R111.
  Intersecting the same balls exposed crossings at forward slivers
  retaining only 6–8% of their original projected area. The one-pass
  retry, source boundaries and acceptance audit remain unchanged.
- 2026-12-27 — Approved the GEO-R111 amendment under ADR-0009
  after self-review and independent diagonal_spec review. The strict
  limits cover shrinkage as well as growth without changing which
  first-pass outputs succeed.
- 2026-12-27 — Implemented the GEO-R111 lower bound with exact
  cross multiplication. Both intersection fixtures reproduced
  GEO-E011 before the change and passed afterwards.
- 2026-12-27 — Verified GEO-R103, GEO-R111 and GEO-R112 with
  independent conformance review and npm run check (1,380 passed,
  21 skipped). All eight BALL exports passed GLB and normal checks.
  The 245 box placements, reference volumes and byte-identical
  counterbore GLB passed.
- 2026-12-27 — Added supplemental placement evidence for GEO-R099,
  GEO-R101, GEO-R104 and GEO-R111 in spikes/solid-placements/results.md.
  Of 400 operations, 379 built, 337 converted and 61 conversions used
  successful diagonal repair. All 280 available volume identities passed.
  No changes to the contract or production behavior.
- 2026-12-27 — Proposed GEO-R113 after 25 placement sweep rejections
  during contraction. Three greedy trial orders recovered the same
  13 cases. Preserve the successful index order and defer only blocked
  pairs. All contraction and boundary checks remain mandatory.
- 2026-12-27 — Approved GEO-R113 under ADR-0009 after checklist
  self-review and independent contraction_spec review. Each successful
  step reduces the duplicate count. A stalled scan fails before repair.
- 2026-12-27 — Implemented GEO-R113 with current face incidence and
  deterministic edge scans. All six regressions failed before the
  change and passed afterwards, including the final rejection checks.
- 2026-12-27 — Verified GEO-R113 with independent conformance review,
  npm run check (1,386 passed, 21 skipped), 245 box placements and
  an unchanged counterbore GLB. The 400-operation sweep preserved
  all 337 successful buffers and recovered 13 more. See
  spikes/solid-placements/contractions.md for the remaining limits.
