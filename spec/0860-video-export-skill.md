---
id: SPEC-0860
title: Modeler video export skill
status: Verified
owners: [core]
created: 2026-12-14
updated: 2026-12-15
---

# SPEC-0860 — Modeler video export skill

## Summary

Provide a repository skill that renders a local MDG file to a silent H.264 MP4.

## Motivation

Frame sampling gives reproducible timing even when rendering runs slower than playback.
Binary transfer avoids serializing large PNGs as text through Playwright.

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
- **EXP-R012** (MUST) The CLI MUST deliver the original PNG bytes from the browser to FFmpeg through a private, per-export loopback receiver without Base64 or Playwright frame payloads.
- **EXP-R013** (MUST) The browser MUST overlap capture with delivery using a single pending transfer and at most one subsequent capture, respecting encoder backpressure.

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
Run the frame loop in the page. Bind an ephemeral HTTP listener only on
`127.0.0.1` for this export. Serve a blank canvas and accept only same-origin
PNG POSTs with a fresh unpredictable per-export capability and the next
zero-based index. Reject unauthorized, concurrent, repeated and out-of-order
requests without writing their bytes. Stream each accepted body unchanged,
acknowledging only after its complete delivery to the encoder input.

Begin capture i+1 without waiting for acknowledgement of i. Before sending
i+1 or capturing i+2, require success for i. Wait for the final acknowledgement
and exactly N complete requests before completing the input. Preserve the
existing libx264 veryfast preset, CRF, silent yuv420p output and faststart.
Verify the encoded stream with ffprobe for H.264, yuv420p, dimensions, rate and N
decoded frames. Report path, dimensions, rate, count and encoded duration N/F.

## IR Mapping

The CLI consumes the public view API and produces a file. No IR changes.

## Errors and Edge Cases

Invalid input, missing tools/build/browser, compilation diagnostics, capture,
encoder or verification failure produce nonzero exit and no new destination.
This includes unavailable loopback, failed or truncated frame transfers,
missing acknowledgements and count mismatches. Abort further delivery on
failure. Close the listener, active connections and owned encoder on all
paths. The browser and Node must be able to communicate on IPv4 loopback.
Use temporary output beside the destination and refuse a racing overwrite.
Keep default tests independent of browsers, build outputs, external tools and siblings.

## Acceptance Criteria

- Given a one-second animation at 4 fps, exporting produces four frames at 0, .25, .5 and .75 seconds.
- Given a static model with orbit enabled, the default camera completes a revolution over six seconds without duplicating the first pose.
- Given an existing output or failed verification, the destination is unchanged.
- Given a receiver awaiting frame 0, when a wrong capability or index is sent, then no bytes reach the encoder. A valid frame 0 still succeeds.
- Given a blocked first transfer in a three-frame clip, when the second capture finishes, then no third capture or second transfer starts until acknowledgement. A failed transfer prevents publication.

## Test Plan

Extend the GOV-R011 inventory for the new skill and include .test.mjs alongside .test.ts in Vitest. In `test/conformance/export/video.test.mjs`,
cover EXP-R009 with argument and destination checks, EXP-R010 with a controlled
view and sampling checks, and EXP-R011 with stream metadata and publication
failure checks. Run an explicit integration test with real Chromium, FFmpeg and
ffprobe on isolated animated and static MDG sources and inspect decoded frames.
After building, run `MODELER_TEST_VIDEO=1 npm test -- test/conformance/export/video.test.mjs`
with the selected browser mode.

In the same library test file cover EXP-R012 with binary byte identity,
request isolation and receiver cleanup, and EXP-R013 with controlled capture,
delayed writes, rejection and final acknowledgement. Exercise failure cleanup
under EXP-R011. Compare a representative clip with the previous exporter
under identical settings and record timing separately from correctness gates.

## Parity Notes

No legacy behavior is involved.

## Open Questions

None.

## Changelog

- 2026-12-15 — Proposed EXP-R012 and EXP-R013 to overlap bounded binary delivery with capture while preserving the frame sequence and encoding settings.
- 2026-12-15 — Approved under ADR-0009 after independent review and self-review. The one-frame lookahead and ordered acknowledgements are testable without timing assumptions. The change stays inside the local skill.
- 2026-12-15 — Implemented EXP-R012 and EXP-R013. The browser sends PNG blobs directly to the per-export receiver. Tests cover order, bounded delivery, interrupted requests, cleanup and encoder diagnostics.
- 2026-12-15 — Verified after independent conformance review, the Node 24 library check and all ten video tests with both native NVIDIA Chrome and SwiftShader. A 96-frame 960×960 comparison at 24 fps produced byte-identical MP4s. The complete CLI took 22.87 s before and 14.03 s after on this machine. Timings are illustrative.

- 2026-12-14 — Proposed reusable local video rendering for OpenCode.
- 2026-12-14 — Approved under ADR-0009 after independent review and self-review. Argument validation is separate from checking the compiled duration. Local unit tests and explicit video checks cover the workflow without adding runtime dependencies.
- 2026-12-14 — Implemented EXP-R009 through EXP-R011 with a local script, tagged tests and a documented browser integration run.
- 2026-12-14 — Verified after independent conformance review, the full library check and both traceability audits. Native Chrome and SwiftShader passed decoded animation, orbit and failure checks. The npm dry run matched the previous package.
