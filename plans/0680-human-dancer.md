# Human dancer

Scope guard: SPEC0680 Approved before implementation. Existing DSL/renderer only.

| Requirement | Implementation | Test |
| --- | --- | --- |
| GEO-R065 | author script and human-dancer.mdg shaped meshes/anatomy | human-dancer.test.ts finite/bounded plus native anatomy inspection |
| GEO-R066 | hierarchy and generated closed joint tracks | same test repeated/endpoint samples, isolated tracks, actual shoe vertices at keys |
| RND-R145 | sample library/catalog/manifest/rendered PNG | same test registration/image plus native URL/search/activation |

TDD: red tests, deterministic authoring script/DSL, catalog metadata, render/inspect
poses, thumbnail, full core check and wrapper build, independent conformance review,
Verified spec/handover. Risks: rigid mesh joints approximate deformation; offline IK
only guarantees planted key poses, so inspect interpolated motion. No open questions.
