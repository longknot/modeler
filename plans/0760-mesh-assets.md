# SPEC0760 plan

| Requirement | Implementation | Evidence |
| --- | --- | --- |
| MSH-R001 | meshes OBJ parser/triangulation | tagged import fixtures, indices/UV/normals/concavity/errors |
| MSH-R002 | meshes ASCII/binary STL parser | tagged solid-header/truncation/export roundtrip |
| MSH-R003 | snapshot/bounds/resource maps | tagged finite/limits/caller mutation/special names |
| MSH-R004 | MESH parser/lower/IR/evaluator | tagged serializable reference/scope/missing diagnostics |
| MSH-R005 | geometry mesh emission | tagged transformed/reflected/material/UV/bone/limit cases |
| MSH-R006 | API snapshots/scene loading | tagged seek/cache/export and native3backends |
| MSH-R007 | Assets mesh controller/doc/save/demo | native explicit import/preview/usage/race/roundtrip/PNG/gallery |

Independent review/approve and companion amendments precede implementation. Tests
first. Full check/build, native GPU validation, independent conformance, screenshots,
public bundle verification and durable handover precede Verified. No legacy edits.

## Verification evidence

- Red phases: `/tmp/mesh-assets-red.log`, `/tmp/mesh-assets-placement-red.log`.
- Mesh CPU suite: `/tmp/mesh-assets-core-final.log`,17/17; exported posed binary STL
  decodes back to expected translated positions and derived normals.
- Native Chrome158/NVIDIA: `/tmp/mesh-assets-browser1.log`,3/3 with no skips; PNG/STL
  across WebGL2/WebGPU/path tracer, Assets staging/replacement/preview/races/save,
  mobile containment, UV texture pixels and recoverable STL-without-UV rejection.
- Demo generation: `/tmp/mesh-assets-gallery.log`;115 selectable samples; source and
  OBJ/STL dependency hashes in public/samples/gallery-provenance.json.
- Library/wrapper builds: `/tmp/mesh-assets-library-build1.log` and
  `/tmp/mesh-assets-web-build2.log`. Shared9file exact comparison:
  `/tmp/mesh-assets-public.json`.
- Broader native regression: `/tmp/mesh-assets-browser-regression.log`. Gallery
  recovery fixture used owner-removed animation.mdg; changed only its sample to
  supported primitives.mdg, preserving all malformed metadata/missing preview/
  escaped-title/fallback assertions. Isolated final rerun passes in
  `/tmp/mesh-assets-gallery-recovery-final.log`.
- Wrapper tracer adapter: `/tmp/mesh-assets-tracer-adapter.log`,4/4.
- Full check: `/tmp/mesh-assets-full.log` and `.status`.

- Final outcome: independent conformance PASS; SPEC0760 Verified. Full check exit0,
  1189tests pass/33optional skips,267files pass/9skip. Final native suite
  `/tmp/mesh-assets-browser-final.log`10/10 pass0skip. Earlier broad run's gallery
  fixture and missing-image lifecycle failures are resolved and superseded by final
  green cases. Lifecycle refresh move was independently approved in0760/0750 before
  source change; same document refresh no longer invalidates its async image work,
  while later source/asset edits still cancel stale work.
