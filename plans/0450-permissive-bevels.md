# Permissive bevel plan

LANG-R029: tagged tests first for boolean parsing, omitted metadata shape and
IR/direct geometry validation. Add optional field throughout existing metadata.
GEO-R041/R042: route permissive bare/compound through common ring builder; skip
derived topology and depth overlap checks, transport original caps. Retain all
strict/source/finite/sweep guards. Test accepted defects and strict equivalence.
RND-R111: update original plaque to .02 permissive; retain strict .001/.02 tests
on same source outline, add actual permissive font/seek test. Browser PNG repeat
and artifact capture, full check/build, independent review and handover.

Verified:17focused, full913pass/19existingoptional skips, all builds, actual .02 permissive plaque PNG repeat and M cavity artifact inspected. Strict regressions retained.
