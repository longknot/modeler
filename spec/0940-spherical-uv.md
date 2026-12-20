---
id: SPEC-0940
title: Spherical UVs for textured BALL
status: Verified
owners: [core]
created: 2026-12-20
updated: 2026-12-20
---

# Spherical UVs for textured BALL

## Summary

Provide equirectangular UV coordinates on the existing BALL mesh to both image-enabled raster backends.

## Motivation

Wrap a planetary map without importing or hand-authoring a mesh.

## Goals and Non-goals

Preserve non-indexed topology, untextured assets and analytic metadata. No changes to ray tracing, texture export or asset resolution.

## Terminology

Local +Y is north. Local +Z is the central meridian.

## Requirements

- **GEO-R072** (MUST) BALL with a nonempty texture MUST emit the local UVs below in weight.xy while retaining invocation weight.zw, color, bone, material, analytic frame weight and topology. All untextured weights MUST remain unchanged.
- **RND-R181** (MUST) Both raster image profiles MUST accept textured BALL with named images and use its generated UVs under the same validation and sampler rules as textured triangles.
- **RND-R182** (MUST) The playground MUST include a loadable Earth and Moon example using two named images and textured BALLs.

## Grammar and Interface

No new syntax. Use existing scoped MATERIAL texture and BALL.

## Semantics

For local unrotated unit directions use U = 0.5 + atan2(x,z)/(2π), V = 1 - colatitude/π. Assign the duplicated -Z seam U=0 or 1 on each triangle's own side. At either pole choose the midpoint U of the adjacent longitude pair. Add the invocation u,v before the existing material transform. Use the same coordinates under rotation, translation, nonzero scale of either sign and retained playback. Preserve zero-radius omission.

## IR Mapping

Change only fallback vertex weights of textured balls. Retain the original analytic metadata and triangle ranges. As for custom triangles, backend callers supplying buffers own their UVs.

## Errors and Edge Cases

Keep existing finite attribute checks, missing-image RND-E008 and unsupported profile RND-E006. No alpha blending. Use clamp for maps with different polar colors to avoid vertical wrap.

## Acceptance Criteria

Given a textured sphere, when inspecting any triangle, then its U span is at most 1/32 before texture scaling. Given a rotating globe, when seeking, then coordinates stay attached. Given two image resources, when opened in either raster backend, then both spheres show their own maps.

## Test Plan

- GEO-R072 — test/conformance/geometry/ball-uv.test.ts checks seam, poles, transforms, weights, legacy and retained playback.
- RND-R181 — test/conformance/materials/textures.test.ts checks named sphere runs and admission. Playground browser test verifies pixels on both renderers.
- RND-R182 — playground test/conformance/materials/textures.test.ts validates the two example resources and geometry.

## Parity Notes

New opt-in behavior for a previously unsupported textured primitive.

## Open Questions

None.

## Changelog

- 2026-12-20 — Verified after independent conformance review, both check suites and workspace traceability. Checked local UVs, poles, seam, retained animation and raster pixels. Opened and captured the gallery scene with WebGL2 and WebGPU at 0 and 6 seconds.

- 2026-12-20 — Implemented. Added textured BALL coordinates, shared raster admission and the Earth and Moon gallery scene.

- 2026-12-20 — Approved under ADR-0009 after independent spec review and self-review. Keep legacy shading intact and share the raster UV and image contracts.

- 2026-12-20 — Proposed to replace the textured BALL exclusion of SPEC-0740.
