---
id: SPEC-0060
title: WebGL2 Renderer
status: Draft
owners: [core]
created: 2026-11-15
updated: 2026-11-15
---

# SPEC-0060 — WebGL2 Renderer

## Summary

Defines the WebGL2 rendering backend: context creation, programs, buffers, the
bone matrix stack, drawing, sizing, resource disposal, and context-loss handling.

## Motivation

Legacy targets WebGL1 with raw GL calls and manual resource management. We target
WebGL2 behind a backend interface so a WebGPU backend can be added later.

## Goals and Non-goals

**Goals**

- Correct, leak-free WebGL2 rendering of `GeometryBuffers`.
- Clear shader/context errors and deterministic bone packing.
- A backend interface independent of the language and evaluator.

**Non-goals**

- WebGL1 fallback and WebGPU (future).
- Scene evaluation or geometry construction.

## Terminology

| Term | Meaning |
| --- | --- |
| Backend | Object implementing the render interface. |
| Program | Linked vertex+fragment shader pair. |
| Bone | A model-view matrix in a capped stack. |

## Requirements

- **RND-R001** (MUST) The backend MUST request a `webgl2` context and MUST report
  shader compile/link failures with the GL log and a coded error.
- **RND-R002** (MUST) Every GL resource MUST have a single owner and a
  `dispose()` path; destroying/recompiling MUST NOT leak buffers, programs, VAOs,
  or textures.
- **RND-R003** (MUST) Bone indices MUST be uploaded as integers (`uint16`) and
  the bone stack MUST be capped at the v1 limit of 32 bones, with overflow
  reported as `RND-E004` (ADR-0006).
- **RND-R004** (MUST) Context loss MUST be handled without throwing; resources
  MUST be recreated or the backend MUST report an unavailable state.
- **RND-R005** (MUST) Canvas sizing MUST account for `devicePixelRatio` and
  resize idempotently.
- **RND-R006** (SHOULD) The backend SHOULD be swappable behind an interface
  without changes to evaluator or geometry code.
- **RND-R007** (MUST) The backend MUST provide built-in default vertex and
  fragment shaders and MUST allow a host GLSL override via
  `ModelerOptions.shaders`; DSL shader blocks are deferred with `PRE`
  (ADR-0006).
- **RND-R008** (MUST) In v1, the backend MUST render non-indexed geometry
  buffers only; indexed and instanced rendering are deferred (ADR-0006).
- **RND-R009** (MUST) The backend MUST target WebGL2 only and MUST NOT fall back
  to WebGL1 (ADR-0006).

## Grammar and Interface

```ts
export interface ShaderSources {
  readonly vertex: string;
  readonly fragment: string;
}

export interface WebGL2BackendOptions {
  readonly shaders?: ShaderSources;
}

export interface RenderBackend {
  resize(width: number, height: number, dpr: number): void;
  upload(buffers: GeometryBuffers): void;
  render(frame: RenderFrame): void;
  dispose(): void;
}

export function createWebGL2Backend(
  canvas: HTMLCanvasElement,
  options?: WebGL2BackendOptions,
): RenderBackend;
```

Fixed shader contract:

- Attributes: position `vec4`, normal `vec3`, weight `vec4`, colour `vec4`, bone
  index (integer `uint16`).
- Uniforms: `uPMatrix`, `uBoneMatrix[32]`, `uCameraPos`, and the light set.
- The default program implements Phong shading plus weight-driven hue rotation.

## Semantics

- Drawing order follows the command stream and geometry buffers.
- Bone matrices are uploaded as a contiguous `mat4[32]` uniform array.
- The 32-bone cap is chosen for the WebGL2/ES 3.0 minimum of 256 vertex uniform
  vectors: 32 matrices use 128 vectors, leaving room for camera and lights
  (ADR-0006). Larger skeletons would require a uniform buffer or texture skinning.
- Geometry is non-indexed in v1; indexed and instanced draws are deferred.
- Device-pixel ratio is applied once per resize; no cumulative scaling.
- The backend targets WebGL2 only; there is no WebGL1 fallback.

## IR Mapping

Consumes `GeometryBuffers` and render uniforms; produces pixels. Emits no IR.

## Errors and Edge Cases

- Context creation failure → `RND-E001`.
- Shader compile/link failure → `RND-E002` with log.
- Missing attributes/uniforms → `RND-E003`.
- Bone index out of range → `RND-E004`.

## Acceptance Criteria

```gherkin
Given a backend with uploaded buffers
When dispose runs
Then no GL resources remain allocated

Given a scene exceeding the bone cap
When it is rendered
Then a deterministic RND-E004 is reported
```

## Test Plan

| Requirement | Test |
| --- | --- |
| RND-R001 | `test/conformance/render/context.test.ts` — `[RND-R001] ...` |
| RND-R002 | `test/conformance/render/dispose.test.ts` — `[RND-R002] ...` |
| RND-R003 | `test/conformance/render/bones.test.ts` — `[RND-R003] ...` |
| RND-R004 | `test/conformance/render/context-loss.test.ts` — `[RND-R004] ...` |
| RND-R005 | `test/conformance/render/sizing.test.ts` — `[RND-R005] ...` |
| RND-R006 | `test/conformance/render/backend-interface.test.ts` — `[RND-R006] ...` |
| RND-R007 | `test/conformance/render/shaders.test.ts` — `[RND-R007] ...` |
| RND-R008 | `test/conformance/render/non-indexed.test.ts` — `[RND-R008] ...` |
| RND-R009 | `test/conformance/render/webgl2-only.test.ts` — `[RND-R009] ...` |

## Parity Notes

Legacy declares `uBoneMatrix[60]` but only allocates/uploads 32 matrices
(`MAX_BONES = 32`); v1 fixes the cap at 32 for consistency and safe WebGL2
minimums. Legacy is WebGL1; v1 is WebGL2-only. Both are intentional (ADR-0006).

## Open Questions

- When to adopt a uniform buffer or texture skinning for larger skeletons.
- Exact light-uniform layout and maximum light count.
- Whether instancing is ever needed for repeated drawables.

## Changelog

- 2026-11-15 — Encoded ADR-0006: built-in shaders with host override, 32-bone cap
  with WebGL2 rationale, non-indexed draws, WebGL2-only.
- 2026-11-15 — Created.
