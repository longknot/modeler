---
id: SPEC-0860
title: Modeler video export skill
status: Verified
owners: [core]
created: 2026-12-14
updated: 2026-12-14
---

# SPEC-0860 — Modeler video export skill

## Summary

Provide a repository skill that renders a local MDG file to a silent H.264 MP4.

## Motivation

Frame sampling gives reproducible timing even when rendering runs slower than playback.

## Goals and Non-goals

Support self-contained MDG animation and turntables using the existing library.
External assets, audio, browser UI, npm distribution and engine changes are outside scope.

## Terminology

A clip has N frames at F frames per second. The authored duration is the positive
timeline duration reported by the compiled scene, if present.

## Requirements

- **EXP-R009** (MUST) The registered `modeler-video` skill MUST provide the local CLI below, accept valid settings, and reject syntactically invalid arguments, out-of-range option values or an existing destination before launching the browser.
- **EXP-R010** (MUST) The CLI MUST render the compiled scene at each specified time and camera pose via the local Modeler browser bundle, preserving frame zero and excluding the clip endpoint.
- **EXP-R011** (MUST) The CLI MUST stream ordered frames to FFmpeg and publish a new file only after successful encoding and verification. On handled failures it MUST report an error, release owned resources and preserve existing files.

## Grammar and Interface

From the library root run
`node .opencode/skills/modeler-video/scripts/export-video.mjs input.mdg output.mp4 [--size WxH] [--fps F] [--duration seconds] [--crf Q] [--orbit]`.
Resolve user paths from the invoking directory. Accept even positive integer dimensions
(default 960x960), positive integer fps (default 24), finite positive seconds and
integer CRF 0 through 51 (default 18). The output parent must exist.
`--help` prints usage without launching a browser.

## Semantics

Use the SPEC-0270 browser launcher with native default and explicit
`MODELER_BROWSER=swiftshader` for software rendering. Compile once with WebGL2.
After compilation and before encoding, reject a requested clip longer than a positive
authored duration. Otherwise use the requested duration or the authored duration. For a scene
without duration, use explicit seconds or six seconds with `--orbit`. Otherwise
report missing duration. N is the count of integer indices i ≥ 0 satisfying i/F < seconds
(ceil of seconds × F, correcting floating-point boundary errors). N must be a positive safe integer.
For i from zero through N−1 seek to i/F. Orbit adds one turn, measured from a reset
camera at i/N turns. Capture at the requested dimensions using exportPNG.
Verify the encoded stream with ffprobe for H.264, yuv420p, dimensions, rate and N
decoded frames. Report path, dimensions, rate, count and encoded duration N/F.

## IR Mapping

The CLI consumes the public view API and produces a file. No IR changes.

## Errors and Edge Cases

Invalid input, missing tools/build/browser, compilation diagnostics, capture,
encoder or verification failure produce nonzero exit and no new destination.
Use temporary output beside the destination and refuse a racing overwrite.
Keep default tests independent of browsers, build outputs, external tools and siblings.

## Acceptance Criteria

- Given a one-second animation at 4 fps, exporting produces four frames at 0, .25, .5 and .75 seconds.
- Given a static model with orbit enabled, the default camera completes a revolution over six seconds without duplicating the first pose.
- Given an existing output or failed verification, the destination is unchanged.

## Test Plan

Extend the GOV-R011 inventory for the new skill and include .test.mjs alongside .test.ts in Vitest. In `test/conformance/export/video.test.mjs`,
cover EXP-R009 with argument and destination checks, EXP-R010 with a controlled
view and sampling checks, and EXP-R011 with stream metadata and publication
failure checks. Run an explicit integration test with real Chromium, FFmpeg and
ffprobe on isolated animated and static MDG sources and inspect decoded frames.
After building, run `MODELER_TEST_VIDEO=1 npm test -- test/conformance/export/video.test.mjs`
with the selected browser mode.

## Parity Notes

No legacy behavior is involved.

## Open Questions

None.

## Changelog

- 2026-12-14 — Proposed reusable local video rendering for OpenCode.
- 2026-12-14 — Approved under ADR-0009 after independent review and self-review. Argument validation is separate from checking the compiled duration. Local unit tests and explicit video checks cover the workflow without adding runtime dependencies.
- 2026-12-14 — Implemented EXP-R009 through EXP-R011 with a local script, tagged tests and a documented browser integration run.
- 2026-12-14 — Verified after independent conformance review, the full library check and both traceability audits. Native Chrome and SwiftShader passed decoded animation, orbit and failure checks. The npm dry run matched the previous package.
