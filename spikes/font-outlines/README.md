# Local font outlines — isolated spike

Goal: compare pinned Typr and opentype.js on user-selected font bytes, flatten
quadratic/cubic outlines, preserve holes, triangulate/extrude and display with
WebGPU. No production integration or new engine requirements. Dependencies are
local to this spike. No fonts are bundled or uploaded. No system font enumeration.

Run `npm install` then `npm run dev` here; open http://localhost:5176/.
Choose a downloaded TTF/OTF/WOFF. WOFF2, collections, color glyph layers, variable
axes and complex-script shaping are outside this first experiment. Text uses NFC
Unicode scalar mapping with pair kerning, not full text shaping/bidi. Missing
characters are reported. The file picker does not grant arbitrary disk access.

Limits:16MiB/font,128Unicode scalars,100000flattened points,12curve subdivisions,
15second worker timeout. Parser/mesh work runs in a disposable worker. Curves use
adaptive control-polygon flatness in em units. Simple disjoint/nested contours
use nonzero winding; intersecting/self-intersecting contours are rejected.
Triangulation is CPU Earcut; expanded flat-normal triangle vertices go to WebGPU.
The outline remains available without WebGPU. Extrusion has flat caps/side walls;
no beveling or raytracing integration. Only monochrome outline fonts supported.

Validation: `npm test`; `node check.mjs` runs native NVIDIA Chrome through the
supported harness, selects local Linux font bytes as a Buffer upload (also works
with remote Windows Chrome), checks holes/accents/curves, malformed and unsupported
files, rebuilds, and screenshots. `npm run build` isolates parser chunks. Size
comparison is built minified chunk size +gzip, excluding font assets and common
Earcut/UI code; see results.json for measured evidence after evaluation.

## Observations (2026-11-29)

Pinned builds: @fredli74/typr0.3.7, opentype.js1.3.4, Earcut3.0.2. These are
specific experimental baselines, not a claim that the packages are latest.

| Parser chunk | Minified bytes | Gzip bytes |
| --- | ---: | ---: |
| Typr |46208|14454|
| opentype.js |173529|50266|

Shared worker/triangulation chunk is about12.6kB minified/5.4kB gzip; UI/GPU code
is about7kB/3.2kB gzip. Font bytes are additional. Parser modules load on demand.
These are actual Vite build outputs, not npm unpacked sizes.

On native NVIDIA/Pascal, both parsers produce the same filled areas,9holes and
2944extruded triangles for Noto Sans Mono, and2428triangles for Loma, for
`BO Åé WebGPU` at.002em tolerance/.12em depth. Observed parse times5.5..22.7ms
and mesh times14..24.3ms are small exploratory CPU wall measurements, not a
benchmark guarantee. Typr emits unsupported GSUB/GPOS warnings in Node for some
font tables; this spike intentionally does not promise complex-script shaping.

Validation passed:8CPU cases (including hole/island area, curve convergence,
intersection/touch rejection, malformed formats and closed/outward extrusion),
real TTF/CFF fonts with both parsers and generated WOFF through opentype.js, native GPU O-hole pixel test, downloads
including nonempty scene PNG after idle, empty text, invalid/WOFF2 rejection and
recovery, and no network writes. Visual capture: /tmp/font-outlines-spike.png.
Independent source/geometry review approved. Raw metrics in results.json.

The evaluation uses existing OS fixtures at
/usr/share/fonts/truetype/noto/NotoSansMono-Regular.ttf and
/usr/share/fonts/opentype/tlwg/Loma.otf. Tests/check require these fixtures; fonts
are not copied into this repository. WOFF is available through opentype.js only; this Typr build explicitly rejects
it with a parser-switch suggestion. Touching/overlapping/intersecting contours are rejected,
so some otherwise valid fonts may need boolean contour preprocessing in a future
production design. No engine API, DSL or production webapp change has been made.

Recommendation from this experiment: Typr is the lighter candidate for simple
monochrome glyph outlines. Retain opentype.js as an independent comparison during
further font coverage testing. Production promotion requires an approved spec,
portable fixtures and a decision about shaping, overlaps, WOFF2 and font loading.

Repository verification: npm run check passes807tests/11optional skips; spike
build and source lint pass. No production requirements or runtime files changed.

## Compound-profile extension — experiment plan

Compare glyphs with today's line profiles through a spike-only compound shape.
Reuse production `buildGeometry` independently per contour for side walls; keep
CLOSE/CAP semantics for a single contour, and triangulate compound caps with holes.
The new adapter accepts planar XY contours carrying existing point attributes and
positive-scale quaternion endpoint frames. No DSL/IR/library behavior changes.

Witnesses: single-contour geometry/attributes against production, O/B/i cap holes
and disconnected parts, no internal caps, closed manifold/outward winding for
straight/twisted/tapered/bent multi-frame paths, material/bone preservation,
invalid-frame rejection, native WebGPU previews/exports. Fixed corresponding
vertices along the sweep; no changing topology, arbitrary profile-plane support,
negative/collapsed scales, bevels, closed sweep paths or global self-collision
solver. Fonts/shape sources remain optional adapters. A curved text baseline is a
separate feature; here the glyph itself is the swept cross-section.

### Compound-profile results

The Profile menu now offers local-font glyphs, an authored hollow square, two
islands, and a legacy diamond without selecting a font. Sweep choices: straight,
twist, taper, bend, and original two-plane extrusion. Length0 shows a flat glyph;
positive length uses2frames for straight or9frames for the other sweep presets.

`compound-profile.mjs` preserves point normal/color/weight fields and endpoint
material/bone semantics by using production buildGeometry for per-contour walls.
Compound caps use the existing spike's nonzero contour tessellation, mapped back
to source points and passed through the production vertex builder. Materials are
interned/remapped when buffers merge. Normals follow existing profile semantics;
there is no new smoothing/bevel algorithm. The single-profile adapter delegates
its complete old profile to production, retaining exact buffers and ear clipping.
The generic compound route uses Earcut for caps, so its cap triangulation can differ.

All4new CPU tests pass (in addition to8font/geometry tests). O/B/i are closed,
consistently wound manifolds under all four sweep presets; straight volume agrees
with filled area*length. The legacy route matches all production buffers for open/
closed/capped profiles, including transforms/materials/bones. Compound RGBA/weights
and materials/bones pass independent checks. Caps occur only at endpoints.

Native NVIDIA compound-check.mjs passes authored/legacy source switching and
O/B/i in12glyph/mode combinations, flat GPU-hole pixels and JSON export, with no
uploads. Previous font/browser validation also passes after the extension. For
B:3contours/2holes, straight348triangles;9-frame sweep1552triangles. The176cap
triangles stay constant; only walls grow172→1376triangles. Raw compound-results.json
records the measured geometry. Inspected /tmp/compound-profile-spike.png and glyph
screenshots. Independent compound_review conformance approved.

The shared worker is now48.0kB minified/16.9kB gzip (previous baseline12.6/5.4kB),
because this prototype imports the broad production geometry builder. Typr and
opentype parser chunks remain unchanged. A production design should extract common
profile/cap primitives rather than require a font importer to bundle unrelated
geometry operations. Current full geometry attributes are available from the spike
module; the UI mesh JSON remains position/normal triangles for preview interchange.

Boundary: compound profiles are planar XY with positive uniform scale frames,
fixed contour correspondence and2..64stations. Swept self-collisions, topology
changes, closed paths, bevels, material animation and glyph placement along a text
baseline are not solved. Production DSL/IR profiles remain single-contour and
unchanged. Promotion requires an approved compound-profile spec.
