# Native Windows Chrome evaluation — 2026-11-29

Feasible for local GPU rendering. WSL Playwright successfully controlled isolated
Windows Chrome through CDP, selected the NVIDIA hardware adapter, and rendered the
production pathtracer with normal maps and photon mapping. This is an evaluation
spike: the production harness and its defaults are unchanged.

## Observed setup

Playwright1.60.0, Windows Chrome158.0.8127.88, bundled Linux Chromium148.0.7778.96.

| Launch | Actual default WebGPU adapter | Fallback |
| --- | --- | --- |
| Windows Chrome, normal flags | Intel UHD Graphics630 / gen-9 | false |
| Windows Chrome, `--force-high-performance-gpu` | NVIDIA GeForce GTX1050Ti Max-Q / pascal | false |
| Existing Chromium/SwiftShader flags | Google SwiftShader | true |

`requestAdapter({powerPreference:'high-performance'})` alone still selected Intel
in the normal Chrome launch. The process flag selected NVIDIA for both preferences;
the production backend's actual GPUDevice also reported nvidia/pascal. This was
headless Chrome, with no SwiftShader flags on the native launches. No Windows GPU
preferences or normal Chrome profile were changed.

## Checks performed

- CDP connection from WSL, isolated contexts/pages, localhost Vite access,
  request interception, screenshots and file uploads from Buffer payloads.
- Production renderer at96×96: shadows16samples;64reflective spheres with normal
  maps/photon mapping16samples; metallic tendrils/planar mirrors with maps/photons
  8samples. Photon cases used16384launches/radius0.2/depth4, eight interactions.
- Fixed-seed captures repeat byte-for-byte within each backend and across fresh
  browser launches. Camera orbit/resize reuse the photon world cache.
- Actual native webapp at128×128/8samples with metallic tendrils:18052targets,
 1758deposits,30normal clusters, about0.43MiB photon cache; no page errors.
- Native photon conformance probes: independent point/rectangle energy error
 0.0657%;1..4mirror chains/Fresnel/depth5 cutoff; indexed negative-cell/depth/
  normal/plane gather versus flat oracle; actual trace-loop covered-zero replacement,
  unsupported mirrors, later diffuse paths and camera-visible mirror prefixes.
- All owned Windows Chrome profiles were removed after use. Only processes belonging
  to the unique evaluation profile were eligible for fallback termination.

## Small timing comparison

Second capture after pipeline/cache preparation; wall milliseconds,96×96. These
are the initial matched run, before repository checks ran concurrently. Later runs
with CPU checks in progress were slower on SwiftShader and are not used here.

| Scene / samples | Native NVIDIA | SwiftShader |
| --- | ---: | ---: |
| Shadows /16 |11.5ms|1005.1ms|
|64reflective spheres + photons /16 |81.4ms|5611.9ms|
| Metallic tendrils + photons /8 |83.3ms|5347.9ms|

These are exploratory captures, not GPU timestamps, an FPS benchmark or a universal
speedup claim. Browser versions differ. Cold pipeline creation and first photon
preparation are separate costs. A later native webapp smoke completed in3.8s
including startup/compilation/preparation; its final photon preparation was456ms.

## Compatibility work before replacing the harness

1. Add a shared native launch/CDP option. Launch `chrome.exe` via Windows
   PowerShell with a unique temporary user-data directory, remote-debugging port0
   and the high-performance flag. Discover DevToolsActivePort, connect from WSL,
   check the actual adapter and close/clean only the owned browser/profile.
2. Add a download-path resolver. The evaluation deliberately directs native
   downloads into its owned Windows profile. Download events/completion and actual
   bytes work, but Playwright's reported artifact path still points to its Linux
   directory. Reading the Windows file through `/mnt/c/...`, using the basename
   of the public `download.path()` as its GUID, works. Existing tests that call
   `readFile(await download.path())` need that adapter or a Windows Node runner.
   The corrected Linux control uses Playwright's default download directory and
   its reported path is readable. Buffer uploads and screenshots already work.
3. The six existing production GPU suites now pass unchanged on native NVIDIA
   (114.8s total): baseline9.6s, materials12.2s, spherical lights9.1s, normal maps
   19.8s, targeted reflections45.6s and photons18.5s. An evaluation-only ESM loader
   redirects only the launch helper; all renderer/test assertions stay unchanged.
   Every launch checks nvidia/pascal/nonfallback and requires owned-profile cleanup.
   The complete UI/export suite still needs native validation after path adaptation.
   Retain the software option for portable CI/reference coverage.

Images are close, not identical across drivers/browser versions. Mean absolute
RGB differences (0..255 bytes) are0.018 shadows,0.130 spheres,0.195 tendrils. Rare
specular pixels differ much more (max16/96/255). Sphere photon deposit counts are
2264native versus2171software; tendrils1758versus1759. Both backends reproduce
those counts across runs, and the independent native energy/path probes pass.
Cross-device bitwise image equality is therefore not established; investigate
native test failures against their physical oracles rather than weakening tests.

## Reproduce

From the workspace root (Windows interop and the installed Chrome path required):

```sh
node modeler-v2/spikes/native-chrome-evaluation/evaluate.mjs
NATIVE_ONLY=1 NATIVE_PROBES=1 NATIVE_EVAL_OUTPUT=/tmp/modeler-native-chrome-probes \
  node modeler-v2/spikes/native-chrome-evaluation/evaluate.mjs
```

The unchanged GPU suites can be evaluated from `modeler-v2/`:

```sh
NODE_OPTIONS="--experimental-loader=$PWD/spikes/native-chrome-evaluation/redirect-loader.mjs" \
  MODELER_WEBGPU_BROWSER=1 npx vitest run test/conformance/pathtracer/browser.test.ts
```

This loader is evaluation-only and can emit Node experimental-loader warnings.
It changes no renderer or test implementation. Results: `/tmp/native-eval-full-gpu.log`.

The first command writes results, raw RGBA/PNG captures and cleanup confirmations
to `/tmp/modeler-native-chrome-evaluation`. `results.json` in this folder records
the initial comparison, corrected compatibility control and native probes. The
final control artifacts are `/tmp/modeler-native-chrome-final-evaluation`; detailed
logs are `/tmp/modeler-native-chrome-{evaluation,probes,final-evaluation}.log`.

Repository validation: final `npm run check` passes793tests with9optional browser skips,
including types/lint/specs/traceability/build. No new requirements or production
behavior. `.git` metadata is empty/read-only in this environment; no commit made.

Reference: Playwright [CDP connection](https://playwright.dev/docs/api/class-browsertype#browser-type-connect-over-cdp)
and Chrome's [isolated-profile debugging requirement](https://developer.chrome.com/blog/remote-debugging-port).
