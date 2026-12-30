---
id: SPEC-1270
title: Selectable solid kernel and demand-driven compilation
status: Verified
owners: [core]
created: 2026-12-28
updated: 2026-12-30
---

# SPEC-1270 — Selectable solid kernel and demand-driven compilation

## Summary

SPEC-1420 extends solid demand to isolated projection targets. When a cold target interrupts evaluation, async compilation may replay the interrupted outer evaluation after initialization using the same lowered snapshot. No repeated parsing or module resolution is allowed.

Expose an optional approximate Manifold kernel through a host loader.
Retain the synchronous exact native path and separate rendering choices.

## Motivation

Repeated static solid chains benefit from WASM. Ordinary scenes should
require no WASM, network policy or application initialization.

## Goals and Non-goals

Support view and headless compilation. Exclude automatic fallback, worker
execution, implicit URLs, changes to planar operations and a new default.

## Terminology

A loader is a trusted host function producing a fresh uninitialized
Manifold 3.4.1 module instance per invocation (Module() before setup).
A session owns the intermediate solids of one geometry build.

## Requirements

- **API-R060** (MUST) View factories and geometry helpers MUST select the requested solidKernel independently of rendering, defaulting to native.
- **API-R061** (MUST) Async compilation MUST initialize Manifold only for demanded solid sources and share initialization by loader identity.
- **API-R062** (MUST) Synchronous compilation MUST never initiate a load and MUST allow a previously initialized loader.
- **API-R063** (MUST) A superseded or disposed pending compile MUST return a diagnostic without installing or clearing geometry.
- **GEO-R136** (MUST) A Manifold build MUST use one isolated session for its demanded chain and release all WASM solids on success or failure.
- **GEO-R137** (MUST) The approximate kernel MUST preserve corner attributes and materials through checked placement or report diagnostics.

## Grammar and Interface

Root exports SolidKernel = 'native' | 'manifold' and ManifoldLoader =
() => Promise<unknown>. ModelerOptions, AsyncModelerOptions and
CompileGeometryOptions accept optional solidKernel and loadManifold.
ModelerView exposes readonly solidKernel and compileAsync(source: string):
Promise<CompileResult>. Export compileGeometryAsync with the same arguments
as compileGeometry and Promise<CompileGeometryResult>. No MDG syntax.

## Semantics

Validate and snapshot kernel selection and loader before renderer creation. Explicit manifold requires
a loader. Parse, resolve, snapshot and evaluate at time zero once, then
await initialization if evaluated solidSources is nonempty. The only
exception is a demanded SPEC-1420 target that needs a cold kernel before
evaluation can finish. Initialize and replay the interrupted outer
evaluation once with the same resolved snapshot and seed. Use one
successful module per loader identity per library instance, including
concurrent requests. Call setup once per successful initialization.
Discard failed loads for retry. Sync calls on cold demanded Manifold
return API-E008. Reuse the selected kernel for subsequent geometry
builds including sampling. Export consumes the compiled geometry.
Ordinary compile failures retain the existing failure policy. Keep the
prior view during loading and on initialization failure. A later compile
(sync or async), successful setParams or nonempty setLiveParams, or disposal
invalidates a pending continuation including its failure path.

Native follows SPEC-1250 and SPEC-1260 unchanged. For explicit Manifold,
validate and orient native inputs, pass Float32 positions with shared
indices and distinct per-corner properties, keep Boolean intermediates
in WASM, check status and the 4096 triangle bound per solid. Handle
empty sets by ordinary Boolean identities. Map named and legacy faces
and carry normals, colors and weights. Validate nonempty local output
as a closed oriented indexed boundary and apply SPEC-1260 placement,
mirroring, material inheritance, budgets and checked Float32 conversion.
Float32 input, WASM simplification and interpolation can change seams,
topology, triangle counts and tiny volumes including complete loss of a
thin feature. Exact intermediate and native topology equivalence are
excluded only in this opt-in mode. Never retry geometry in another kernel.

## IR Mapping

No serialized changes. Use demanded CommandStream solidSources and
solidOperations. Keep loader state out of the IR and renderer.

## Errors and Edge Cases

Use API-E004 for invalid options, API-E008 for unavailable or failed
initialization and API-E009 for stale pending work. Preserve normal
disposed-entry errors. compileAsync on a disposed view rejects with API-E001.
API-E008 and API-E009 resolve as ok:false results, preserving any prior
state even for cold synchronous calls. Stale work takes precedence over
initialization errors. Use GEO-E010 for invalid inputs or failed operations
and GEO-E011 for invalid conversion including nonfinite output. No partial
geometry. Do not retry a resolver after an await.

## Acceptance Criteria

- Given a cold loader, when ordinary or unused declarations compile,
  then the loader remains idle. A demanded async pair shares one setup.
- Given a pending load, when newer work wins, then stale completion
  leaves the winning view intact.
- Given closed operands, when transformed differences and empty results
  are drawn, then the geometry is finite, correctly oriented and tagged.
- Given a failed operation, when the build ends, then owned handles are deleted.

## Test Plan

Library file test/conformance/api/solid-kernel.test.ts covers the following.

| Requirement | Test |
| --- | --- |
| API-R060 | selects kernels independently |
| API-R061 | shares and retries demanded loads |
| API-R062 | keeps sync calls synchronous |
| API-R063 | discards stale work |
| GEO-R136 | releases a chain |
| GEO-R137 | checks placed attributes |

## Parity Notes

Manifold is an explicit approximate alternative to the exact native
implementation. Legacy Pascal has no corresponding selection contract.

## Open Questions

None for this opt-in API. A future default requires separate review.

## Changelog

- 2026-12-30 — Recorded SPEC-1420 projection target semantics for compilation.
- 2026-12-28 — Verified all six IDs after independent conformance review, ten focused tests, library checks, packed-consumer verification and a WebGL2 UMD smoke test with real Manifold 3.4.1 assets.

- 2026-12-28 — Clarified the loader snapshot before renderer startup and empty live patch no-op after conformance review.

- 2026-12-28 — Implemented the opt-in kernel, lifecycle and checked conversion. All six requirements covered by eight passing focused tests.

- 2026-12-28 — Approved under ADR-0009 after independent review and self-review. Explicit opt-in preserves native precision, and stale and failed loads retain the prior view.

- 2026-12-28 — Drafted after the placement and demand-loading experiments.
