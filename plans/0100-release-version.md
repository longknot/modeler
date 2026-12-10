# Release version synchronization

API-R001 in spec/0100-public-api.md: extend the existing tagged smoke test to
require runtime VERSION equals manifest and both lockfile root versions. Verify
the check catches a mismatch, then update all four values to owner-selected
0.1.1. Preserve scoped identity, dependencies, privacy and bundle names. Run
focused test, full check/build and built ESM/UMD version inspection; independent
review, final spec metadata and handover. No tagging, pushes or publication.
