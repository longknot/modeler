# SPEC0740 plan

1. Independent review, approve and amend public/grammar/material/backend/asset specs.
2. Failing tagged parser/material/image/mip/admission tests; implement immutable
   material fields through AST/lowering/IR and resource snapshots, no old-record drift.
3. WebGPU texture profile GPU resource/bind groups, ordered draws, typed rejection,
   lifecycle/capture tests and correct pixel sampling on native hardware.
4. Assets PNG/JPEG binding/decode/dependency preparation/stale guards, backend
   selection/compatibility, portable saves and two explicit-UV demo scenes.
5. Full checks/builds/native tests, independent conformance, screenshots/public
   share and durable handover. Preserve legacy and unrelated working-tree changes.


| Requirement | Implementation | Verification |
| --- | --- | --- |
| MAT-R017 | AST/parser/lowering/material snapshots | materials/textures parser and scoped identity tests |
| MAT-R018 | render/texture-images snapshots and mipmaps | bounded pixels, copied bytes, odd linear-light mips |
| RND-R164 | WebGPU texture shader and ordered groups | native pixels/UV/filter/mip/PNG; both demo geometries |
| RND-R165 | capability admission and atomic upload plans | missing/BALL/backend/binding limits, injected allocation failure |
| RND-R166 | texture-assets, main Assets, portable scene loader | native PNG/JPEG/alpha/race/new reference/save/reopen |
| RND-R167 | WebGPU texture manager lifecycle | mock capture/loss/dispose and old regression suite |
