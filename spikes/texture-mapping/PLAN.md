# Initial implementation plan

1. Independent spec review; resolve findings; approve under ADR0009.
2. TEX-S002/003/004 Node tests first: immutable resource acceptance, invalid sizes,
   settings and hue defaults. Real-engine geometry tests for TEX-S001.
3. Implement throwaway shader/backend adapter and local-file loader with bounded
   bytes/pixels, latest-request-wins and last-valid-resource preservation.
4. Implement accessible standalone comparison UI, original checker, quad/profile
   fixtures, source display, settings, orbit controls and scene-only PNG export.
5. TEX-S001/003/004/005/006 actual native browser pixel/readback and file tests,
   context restoration and no external writes. Build spike and full core check.
6. Independent conformance review, evidence/limits README, durable core handover.

No production API/DSL changes in this phase. No commits of preexisting core work.
