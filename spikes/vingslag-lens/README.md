# Vingslag · Morning mist

This WebGPU experiment renders the Cinematic preset of *Flight by the Field Oak* at 1280 × 720. It uses Modeler's custom backend interface. The gallery, grammar and production renderers remain unchanged.

## Try it

Run these commands from the library root with dependencies installed and the adjacent playground checkout available.

```sh
node spikes/vingslag-lens/build.mjs
node spikes/vingslag-lens/render.mjs
node spikes/vingslag-lens/render.mjs --movie
```

The build embeds the MDG, ReedBed HDR, supplied MP3 and renderer into `../outputs/vingslag-lens.html`. Open the file in a WebGPU browser with hardware acceleration enabled. If local files lack WebGPU access, serve the output from localhost. Playback starts muted when you press Play. Sound enables the supplied score.

Compare reveals the untreated landscape on the left. Drag the divider to compare the same point in the frame. Try the daisy at 1 s, the low pass at 10 s and the oak at 15 s. Mist controls the atmospheric density. Defocus controls the maximum blur radius in pixels. Set both to zero to disable the effects.

The second command uses the library browser launcher and checks repeatable seeks, independent effects, the three edits and playback. It saves a comparison screenshot. The third uses the same viewer and the video skill's local frame receiver, FFmpeg and ffprobe. It seeks 768 frames at 24 fps and requires a free output name for `../outputs/vingslag-lens.mp4`.

## Rendering

- The first pass shades the wetland using Modeler's HDR material shader. It stores linear RGB and axial depth in a floating-point target, and keeps the original four-sample depth buffer.
- `lens.wgsl` integrates a layer of mist that thins exponentially with height. A separate distance term adds haze, and light in the direction of the sun warms it. The drift uses scene time, so seeks have no history dependency.
- Focus follows the dragonfly body's projected depth. Two depth-aware Gaussian passes soften the landscape. The lens opens for the close shots and stops down for the wide flyby. The comparison uses the pre-effect HDR buffer and the same display curve.
- The final pass draws the whole dragonfly sharply with the preserved multisample depth test. Foreground geometry can still occlude it. This approximates the film's separate subject pass. It does not simulate optical bokeh, scattering shadows, or focus variation across the wings. Screen-space blur can produce slight edge halos.
- The viewer holds the entire last outgoing frame for the subframe interval before frames 192, 300 and 503. This is local to the demo. Normal 24 fps export samples are unchanged.

The code depends on this scene's draw order. RIDER is the last contiguous animated group after the final static vertex. The renderer also adapts the current internal WGSL source to emit linear radiance and depth. Recheck both assumptions if the scene or library changes. The fixed-size viewer uses canvas capture directly. No WebGL fallback or general-purpose export API is provided.
