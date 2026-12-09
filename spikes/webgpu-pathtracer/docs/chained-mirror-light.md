# Chained-mirror emitter suppression and future replacement

2026-11-28 · owner-authorized spike experiment; future estimator is proposed only.

## Immediate experiment

Add an opt-in **Suppress chained mirror light** checkbox in normal-guided planar
Replacement mode, default off. When enabled, discard only ordinary emitter
contributions reached after two or more mirrors following the first diffuse hit.
Track depth from that diffuse surface, not from the camera. Camera → mirror →
diffuse → mirror → light remains single-mirror lighting; camera → mirror → diffuse
→ mirror → mirror → light is suppressed. Camera-only mirror/light paths, reflected
environment and paths ending at diffuse geometry retain their existing behaviour.
Terminate at the emitter normally; do not substitute environment behind it.

This deliberately loses illumination and is not an unbiased estimator. It removes
all such emitter contributions, not only those above a brightness threshold.
The flag is independent of candidate success and candidate budget: budget0 does
not disable this separately requested suppression. Turning the checkbox off
restores those ordinary terms. Other indirect modes and the additive strategy
ignore the retained setting. No extra rays, buffer or geometry-cache invalidation.

Verify controlled one-/two-mirror and camera-only paths on both shader loops,
independence from targeted success, unchanged default mode, setting validation/UI,
and the previously observed tendrils multi-mirror outliers. The existing public
one-mirror diagnostic excludes this family; do not interpret zero there as proof
that no chained paths were present. The experimental flag is confined to the spike.

## Follow-up: restore contributions through mirror sequences

For planar mirrors, sample an ordered sequence of supported groups. Start with
two groups, e.g. floor → wall or wall → floor. Reflect the spherical emitter
through the last plane first, working back toward the receiver. Sample the virtual
emitter, then validate the actual finite mirrors in order and the final segment
to the emitter. Multiply the actual mirror tints and use the receiver BSDF/cosine.
A length-n proposal needs at most n+1 visibility traversals.

Choose sequence length and ordered groups with known probabilities. Divide by
those probabilities and the light-direction sampling PDF, averaging failures as
zero. Alternatively allocate independent budgets per length and sum each length's
estimate without a length-selection probability. Do not condition selection or
ordinary suppression on whether a targeted sample succeeds.

With M groups and no immediate repeats of a group, there are M*(M-1)^(n-1)
sequences of length n. Sample a bounded subset rather than enumerating all chains.
For two mirrors only alternating sequences remain. Bound length by the remaining
interaction budget and start with one two-mirror candidate per diffuse receiver.
Keep the one-mirror and two-mirror estimator budgets independent.

Replace exactly the path families supported by the new estimator. Then narrow
this temporary suppression flag (or remove it) rather than leaving an unexplained
energy gap. Retain ordinary sampling for unsupported groups, sequence lengths or
geometry. Curved mirrors need a separate connection solver; planar reflection
images do not generalize directly to curved specular surfaces.

Compare against high-sample ordinary paths and controlled planar scenes: total
and spatial energy, blockers on every segment, order of planes, tints, source
radius, budget convergence, candidate rejection and residual bright tails. Use
additive/source-isolation diagnostics to establish the partition before switching
ordinary terms off. Do not hide normalization errors with a global brightness
multiplier. No sequence-replacement implementation is authorized by this note.

## Initial verification

Focused GPU fixtures pass36 controlled cases (off on original loop, on with both
loops): camera-only light and single-mirror replacement are retained; the covered
two-mirror emitter term disappears. Offscreen display checks remain unchanged.
The tendrils preview at64×48/N64/B8/radius0.5/seed17 records3 retained chain events
with the flag off and0 with it on; isolated retained chain energy becomes zero.
UI toggling off restores the same3 events, reuses summaries, and rejects invalid
boolean settings atomically. Logs: /tmp/mirror-chain-suppression-fixtures.log and
/tmp/tendrils-chain-suppression.log. Spike typecheck, focused Biome and documentation
checks pass; no full suite or native performance benchmark was run.

## Untargeted single-mirror suppression (2026-11-28)

Owner-authorized extension for scenes exceeding the eight-target table. Keep the
existing chained-light checkbox unchanged. Add a separate default-off **Suppress
untargeted single-mirror light** checkbox, effective in Replacement and Specular
connections only. When enabled, discard ordinary emitter contributions after
exactly one mirror following the first diffuse receiver, including unsupported or
unregistered mirrors. Supported one-mirror paths are already replaced normally.
Targeted contributions remain unchanged. No dependence on proposal success or
budget; budget zero still honors this explicit lossy setting. Camera-only light,
environment, diffuse-surface lighting and chains retain existing behavior. Enable
both checkboxes to suppress both single-mirror and chained ordinary emitter hits.
This loses energy for the 56 unregistered spheres; it does not target all 64.

Verification: controlled unsupported one-mirror paths suppressed with nonzero and
zero budget, camera-only/chained paths preserved, targeted contribution unchanged,
flag-off restoration, settings validation/UI and no effect outside non-additive
normal-guided strategies. No extra rays, storage or geometry rebake.


Focused verification passes 96 controlled cases across both traversal loops.
On the 64-BALL scene at64×48, N32, three interactions, radius0.5, ordinary isolated
RGB52.1778 becomes zero with the new checkbox and returns exactly when disabled.
Targeted light at N8 sums to RGB7.60695 and is unchanged by suppression. UI defaults,
checkbox interaction and invalid boolean rejection pass. Typecheck/Biome pass;
no full suite. These are SwiftShader correctness checks, not native GPU timings.
