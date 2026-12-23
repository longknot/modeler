# Local sampling and cyclic tracks

SPEC-1020 is approved. Use isolated library-owned fixtures in
test/conformance/animation/local-sampling.test.ts. Run failing tests before
implementing each path, then verify the combined behavior.

1. ANIM-R071 — parse sample and cyclic in src/language, bind offsets in
   lower.ts and validate the optional fields in src/ir. Test spans,
   numeric parameters, malformed calls and v1 document round trips.
2. ANIM-R072 — carry a composed clock on private frames in src/evaluator.
   Test traversal, repeated calls, indexed reads, continuations and spatial
   resets in profile expansion.
3. ANIM-R073 — wrap timed reads in src/animation/tracks.ts. Test negative
   indices, closing keys, fractional seams, splines and connection forwarding.
4. ANIM-R074 — bind clocks to retained tracks and guard camera proofs.
   Compare reference geometry and retained playback, dynamic output,
   failed connection seeks and geometry upload counts.

Document the loop construction. Check independent review, library checks,
traceability and pose equivalence with a shared linkage. Keep gallery edits,
release changes and GPU instancing outside this implementation.
