# Scoped package identity amendment

Approved source: spec/0100-public-api.md API-R033.

1. Review the spec and add a tagged packaging regression that fails for the old
   manifest, lockfile root identities and README import paths.
2. Rename package.json and both root package-lock.json name fields; correct README
   root/subpath imports and local install description. Preserve all dependencies,
   versions, exports, privacy and bundle names.
3. Run focused packaging tests and the full npm run check; independent conformance
   review; mark Verified, regenerate traceability, update handover and locally
   commit the scoped change. No publication or remote writes.
