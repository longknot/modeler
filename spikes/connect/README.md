# Distance-constrained track sampling

An isolated experiment with the proposed MDG spelling. The shipped parser and runtime are unchanged.

From the library root with dependencies installed, run

```sh
node --import tsx spikes/connect/check.ts
node spikes/connect/build.mjs ../connect-demo.html
```

Open the generated file locally. It bundles the Modeler code it needs and makes no network requests. Try **Two intersections** and toggle **Reverse guide**. In **Crank slider**, pause between keys and change the playback mode. In **Two splines**, A sets the clock at 24 Hz and B supplies a guide sampled at 12 Hz.

## Scope

```mdg
rule POSE { FRAME {} }
rule CRANK fps 16 { /48*[rz 360] POSE {y .56} }
rule GUIDE fps 1 spline {
  FRAME(0) {y 1.5}
  FRAME(1) {y 3}
}
rule PISTON * CRANK : connect(GUIDE, 2.18) {
  FRAME {}
}
```

The adapter accepts track definitions followed by one output rule in exactly this form, with a nonnegative literal radius. It uses Modeler's parser, lowering and evaluator to expand the two named inputs via independent seeded vertex probes. Use deterministic inputs, one definition per input, no start shape, and no rule named `SampleProbe`. The output is available in the spike as a sampled track and a time-dependent query. It cannot yet be referenced by other MDG rules. The demo limits each input to 4096 frames and the product to one million.

Both tracks use the same coordinate system. For every driver position, scan consecutive guide segments in traversal order. On each segment, project the sphere center onto its supporting line and find the two endpoints of the chord. Accept the first root in segment order, including tangencies and endpoints. A stationary point on the sphere counts. No implicit last-to-first segment is added. The link length is a 3D Euclidean distance. Guide time and arc length do not select a root.

Return the destination frame with Modeler's ordinary interpolation of guide orientation, scale, color and weight at the hit fraction. This orientation belongs to the guide. The SVG draws a line between the two centers separately. The solver works in XYZ, while the display projects onto XY. The dashed reach circle assumes a planar example.

## What the experiment found

The crank example uses a three-second driver with 49 keys and a guide with just two endpoints. At 193 times sampled at 64 Hz, the maximum absolute error in link length was

| Playback | Maximum error in model units |
|---|---:|
| Solve after sampling the driver | 8.88e-16 |
| Interpolate destinations solved at driver keys | 3.06463e-4 |

The first result holds relative to the **sampled** driver. Between keys its pin follows chords and falls inside the ideal crank circle by up to 0.001199 model units. As a separate control, the check rotated the local offset `[0, .56, 0]` by the sampled crank orientation and passed that pin directly to the same solver. The resulting piston height agreed with the analytical slider equation within 1.34e-15 across all 193 times. This control uses knowledge of the crank pivot. The general solver cannot infer it from position samples.

Curved guides are also polylines. Increasing their sampling rate can change both shape and branch selection.

First-hit selection is deterministic under seeking but can jump when an earlier branch appears. A missing live hit returns null. A missing driver-key hit disables baking the entire output, preserving sample times. Even if all keys succeed, interpolating their solutions cannot guarantee a valid intersection between them. The demo uses a linear scan per query and does not address retained scene integration, arbitrary transform contexts, persistent branch tracking or production diagnostics.
