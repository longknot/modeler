---
name: modeler-video
description: Render a local Modeler MDG animation or a camera turntable of a static model to a verified MP4 with Playwright and FFmpeg. Use for video exports and movie previews. For a single still use export-stl-png.
---

# Export a Modeler video

Run [export-video.mjs](scripts/export-video.mjs) from the library root. In the
parent workspace, enter `modeler-v2/` first. The script resolves user paths
from the current directory and loads the library from its own checkout.

Use a self-contained `.mdg` file. The exporter compiles the source as data using
the local WebGL2 renderer. It uses the authored camera and lights. It does
not load scene manifests, external fonts, meshes, textures or module files.

## Prepare

- Use the repository's Node 24 and installed dependencies (`npm ci` on a fresh checkout).
  Run `npm run build` if `dist/modeler.umd.js` is missing or stale.
- Check for `ffmpeg` with `libx264` and `ffprobe` on PATH. The video tools are
  local prerequisites and do not ship with the npm library.
- Allow the browser to reach Node on `127.0.0.1`. The exporter opens a private
  temporary port for binary PNG uploads and closes it when the export ends.
  Native Windows Chrome needs localhost forwarding to WSL.
- The shared launcher defaults to native Windows Chrome with NVIDIA via WSL.
  On other systems or when native launch is unavailable, explicitly select
  `MODELER_BROWSER=swiftshader` with Playwright Chromium installed
  (`npx playwright install chromium`). Respect a requested hardware mode.
  Report which mode succeeded. A compile error requires fixing the input.

## Render

Choose a new output path in an existing writable directory. Preserve the source
and existing videos. For example, render an authored animation or a turntable.

```sh
node .opencode/skills/modeler-video/scripts/export-video.mjs scene.mdg scene.mp4 --size 1920x1080 --fps 30
MODELER_BROWSER=swiftshader node .opencode/skills/modeler-video/scripts/export-video.mjs sculpture.mdg spin.mp4 --orbit --duration 8
```

- Default output is 960×960 at 24 fps and CRF 18. Use even dimensions. Lower
  `--crf` for higher quality (0–51). Select an aspect ratio that fits the model.
- Omit `--duration` for the whole animation. Supply seconds for a shorter prefix
  or a source with no timeline duration. `--orbit` adds one full camera revolution
  over the clip and defaults to six seconds when the model has no duration.
- Output fps controls sampling independently of MDG track rates. The script
  seeks by frame index, captures lossless PNG frames and omits the endpoint.
  It captures one frame ahead while the previous PNG streams to FFmpeg.
  A seamless loop also requires matching start and end poses in the source.

## Verify and deliver

Wait for the success report. The script checks the decoded frame count, dimensions,
rate and H.264 pixel format with ffprobe before publishing the silent MP4.
Inspect representative decoded frames for framing, lighting and motion.
Return a link to the resulting file with its duration, resolution and frame rate.
