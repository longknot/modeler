---
id: SPEC-0270
title: Native NVIDIA Browser Harness
status: Verified
owners: [core]
created: 2026-11-29
updated: 2026-12-14
---

# SPEC-0270 — Native NVIDIA Browser Harness

## Summary

Promote the native Windows Chrome/CDP evaluation into supported browser-test tools.
Default local browser runs require native NVIDIA hardware. Explicit SwiftShader
mode remains available for portable software coverage. Library/browser-host GPU
selection outside automation is unchanged.

## Motivation

The feasibility spike passed all six GPU suites on NVIDIA and found a Windows
artifact-path mismatch for exports. Consolidate launch/verification/downloads and
cleanup so tests and render diagnostics use hardware consistently by default.

## Goals and Non-goals

Shared Node launch session for production GPU tests, wrapper UI tests, CLI browser
fixtures, pathtracer spike harness and sphere assessment; native default, explicit
software fallback, current-adapter verification, isolated profiles and readable
exports. No renderer/DSL/public-library API changes, personal profile/OS preference
changes, silent fallback or relaxed numerical/image assertions. Historical standalone
experiments need not all be rewritten; tools using the shared spike harness inherit
its default. The feasibility scripts remain explicitly selectable experiments.

## Terminology

Native means Windows Chrome launched from WSL through PowerShell, attached by
Playwright CDP. A session owns one fresh profile, browser and its export directory.
Software means the existing bundled Linux Chromium/SwiftShader flags.

## Requirements

- **RND-R074** (MUST) Shared harness configuration MUST default MODELER_BROWSER to
  native and accept explicit native or swiftshader only. Invalid modes MUST fail
  before launch. Native absence/connection/wrong-adapter MUST fail with actionable
  errors, never silently select software or skip as if hardware passed. Existing
  optional integration gates and missing-dist checks remain unchanged.
- **RND-R075** (MUST) Native sessions MUST launch isolated Windows Chrome with
  headless/new, remote-debugging-port0 and force-high-performance-gpu, without any
  SwiftShader flags. Before returning a usable browser, they MUST verify actual
  default WebGPU vendor nvidia and isFallbackAdapter=false, and report browser/GPU
  identity. Software sessions MUST remain explicit and use the existing software
  flags. A browser-type name or preference hint alone MUST NOT certify NVIDIA.
- **RND-R076** (MUST) Each session MUST own its profile and cleanup, including
  initialization failure, callback/test failure and idempotent close. Cleanup MUST
  close only its browser/process tree and remove only its generated profile/export
  directory; failure MUST be surfaced without hiding the primary test error.
  Native endpoint discovery and connection MUST have bounded timeouts; application
  data/profile/registry and unrelated Chrome instances MUST remain untouched.
- **RND-R077** (MUST) Native test contexts that download MUST use an owned Windows
  export directory. A shared resolver MUST await download completion, reject failed
  or invalid artifact names and return a readable WSL path for that exact artifact.
  Software resolver MUST retain normal Playwright paths. Wrapper export tests MUST
  continue reading/validating actual STL/PNG bytes with existing assertions.
- **RND-R078** (MUST) The wrapper browser suite, six production pathtracer GPU
  suites via shared spike helper, library browser/renderer/WebGPU/animation CLI
  fixtures and sphere assessment MUST use this default session. CLI fixtures MUST
  preserve asynchronous #out polling/results without forcing software arguments in
  native mode. Explicit fallback MUST work. Report/document mode, prerequisites,
  overrides and native full UI/export validation without changing library behavior.

## Grammar and Interface

Node-only scripts/browser-session.mjs with typed declaration for TS CLI callers.
No package/public library export. Configuration:
MODELER_BROWSER=native|swiftshader (defaultnative);
WINDOWS_CHROME_PATH optional Windows executable (default installed x86 Chrome);
MODELER_POWERSHELL_PATH optional interop executable (default system PowerShell);
CHROME_PATH continues to override the Linux browser executable in software mode.
Configuration is snapshotted at session launch; child test processes inherit env.

launchTestBrowser({softwareExecutable?,softwareArgs?}) returns {browser,mode,gpu,
prepareContext(context),downloadPath(download),close()}. prepareContext sets owned
native exports for its CDP browserContextId; callers invoke it before a download.
close is idempotent. Shared callback harnesses use try/finally and aggregate test
and cleanup failures rather than dropping either. Unit helpers may expose pure
configuration/path/adapter validation for testing, never through ./render.

## Semantics

Native launch uses a unique modeler-native-test-UUID directory under Windows TEMP,
no default user-data-dir. PowerShell scripts are stored locally and passed as
encoded Unicode arguments to avoid shell interpolation. Native Chrome flags include
only native/automation switches; softwareArgs are ignored in native mode. Metadata
from DevToolsActivePort includes port, PID and owned profile. CDP connects only to
its localhost endpoint. Launch timeout must terminate owned processes/remove the
profile before throwing. Later failures use the same cleanup path. If launch throws
before returning metadata, the launcher itself must clean what it created.

GPU verification uses a fresh isolated localhost page fulfilled through Playwright
routing, requests the default WebGPU adapter and reads its actual info. It also creates
a device and retains the verification page/device until browser teardown, avoiding
an idle gap between verification and test use as a precaution against the
observed native GPU instance loss. The idle-instance cause is a hypothesis. This is a session lifetime guard; later GPU failures still fail tests. Reject
missing WebGPU, other vendors or fallback=true; don't infer hardware from WebGL
renderer strings. Current evaluated flag selects NVIDIA but verification remains
mandatory because driver/OS policies can change. Log software mode explicitly.

Context export path is <owned-profile>/downloads. Discover its browserContextId via
Target.getTargetInfo; configure Browser.setDownloadBehavior allowAndName/events.
Resolve a download by awaiting failure()/path(), taking only the GUID basename of
its logical artifact path and mapping to the owned Windows export directory through
/mnt/<drive>/. Validate filename UUID shape and completion; check filesystem access
before returning. Buffer file uploads and CDP screenshots require no export mapping.
Do not patch Download methods or weaken byte/pixel checks. Direct renderer captures
remain transported through CDP as before.

Profile cleanup verifies the generated prefix/UUID and TEMP parent; process-tree
termination additionally requires its command line to include that exact profile.
Remove only the owned profile even when its process has already exited. Close the
CDP browser gracefully first and fall back to verified owned PID termination.
Session initialization must retain launch ownership before awaiting connection or
GPU verification. Error paths always attempt all cleanup; repeated close reuses the
same promise. Exports and live contexts are closed before profile removal.

CLI runBrowserPage uses Playwright through the session and waits for #out text
other than running, preserving45s fixture polling (and diagnostic stage on timeout).
Legacy executable discovery can return a native sentinel in native mode so callers
cannot silently skip for lack of Linux Chromium. Software mode keeps discovery and
explicit optional skip behavior; no renderer result thresholds change.

## IR Mapping

No IR/runtime-library changes. Shared launch/declaration/PowerShell files live in
scripts/, with consumers in modeler-playground/test and the existing spike helper. Tooling tests
live test/conformance/browser-harness with requirement tags. No spike implementation
imports from supported launch code; port and own reviewed launcher logic.

## Errors and Edge Cases

Node tooling errors include selected mode, cause and explicit MODELER_BROWSER=
swiftshader remediation where appropriate; they are not new renderer RND-E codes.
Paths with spaces/quotes must remain literal. Empty/malicious artifact names and
foreign profile paths reject before filesystem mutation. Unsupported native host
fails clearly; hardware mode never pretends a skipped GPU fixture passed.

## Acceptance Criteria

Given no mode env, a supported WSL host launches Chrome and verifies NVIDIA; given
swiftshader, logs identify software and adapter need not be NVIDIA. Given invalid
mode or Intel/fallback info, launch fails before test callback. Given failed connect
or verification, owned process/profile cleanup runs. Given repeated close/callback
failure, no owned profile remains and original errors are retained. Given PNG/STL
exports in the native wrapper suite, byte/shape checks pass via the resolver.
Given library CLI fixtures, asynchronous renderer/context events still settle.

## Test Plan

| Requirement | Evidence |
| --- | --- |
| RND-R074 | `browser-harness/configuration.test.ts` — `[RND-R074] selects native by default and rejects invalid modes before launch` |
| RND-R075 | `configuration.test.ts` — `[RND-R075] verifies actual NVIDIA hardware and separates software flags`; native GPU suites/software smoke |
| RND-R076 | `session.test.ts` — `[RND-R076] cleans owned launch on connection/probe failure and closes idempotently`; `[RND-R076] cleans a launch timeout before metadata`; native cleanup evidence |
| RND-R077 | `configuration.test.ts` — `[RND-R077] resolves only completed GUID exports into the owned Windows directory`; full native wrapper export suite |
| RND-R078 | `cli.test.ts` — `[RND-R078] waits for CLI output and closes the shared session on success or failure`; native six GPU suites/four CLI checks/full wrapper suite/software smoke |

Plan: independent review, approve, tagged failing configuration/lifecycle tests,
supported shared session, consumer migration/download resolver, unchanged native GPU
and complete UI/export tests, explicit fallback, full npm run check and independent
conformance review. No performance claim or test threshold relaxation. Layout overflow measurements
include the occupied native scrollbar width, preserving the viewport equality
check across Linux overlay and Windows classic scrollbars.

## Parity Notes

Ports evaluated native Chrome/CDP mechanics from spikes/native-chrome-evaluation,
with supported cleanup/configuration and no dependency on spike runtime code.
The library's default renderer and host WebGPU selection remain unchanged.

## Open Questions

None for this WSL/NVIDIA environment. Native Windows Node, Linux hardware Chrome
and other GPU vendors can be separate future profiles; they are not silent fallback.

## Changelog

- 2026-11-29 — Proposed owner-authorized default native NVIDIA browser harness,
  explicit software fallback and Windows export path resolver before implementation.

- 2026-11-29 — Approved under ADR0009 after author checklist self-review and
  independent native_harness_review (no behavioral blockers). Added concrete
  tagged test names; predetermined profile ownership covers premetadata timeout.

- 2026-11-29 — Review clarification: layout measurements account for native
  scrollbar occupancy; overflow, shape and export assertions remain required.

- 2026-11-29 — Implemented shared native-default session, explicit software mode,
  verified NVIDIA gate, owned-profile cleanup, remote export resolver and all
  scoped consumers. Independent source conformance review found no remaining
  blockers after download-session lifetime and native scrollbar normalization.
  Full execution verification remains in progress.

- 2026-11-29 — Amended before launcher change: retain a verified GPU device/page
  for the session after two native runs exposed adapter-instance loss between
  verification and consumers. Failures are not retried or converted to software.

- 2026-11-29 — Approved the session lifetime amendment under ADR0009 after
  checklist self-review and independent native_harness_review approval: actual
  device verification is stronger, ownership remains bounded, and failures stay
  visible. Idle-instance causality remains an inference pending stability evidence.

- 2026-11-29 — Verified: npm run check passes803 tests/9 existing optional skips
  (type/lint/specs/traceability/build), all six unchanged native GPU suites pass
  in one91.2s run, full native wrapper UI/export suite passes25/25 with no skips,
  four native CLI fixtures pass, wrapper build/adapter tests pass and explicit
  SwiftShader STL/PNG export smoke passes. Live injected startup failure removes
  the owned Windows profile. All five new requirements have tagged tests;
  independent source conformance/lifetime review approved. Evidence:
  /tmp/native-default-complete-check.log, -gpu-retained.log, -webapp-final.log,
  -cli.log/-cli-recheck.log, -software.log and -failure-cleanup.log.

- 2026-12-14 — Approved path correction under SPEC-0790 and ADR-0009 to match the renamed playground checkout. Behavioral requirements remain unchanged.
