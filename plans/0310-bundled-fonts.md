# SPEC0310 bundled fonts amendment

Approved after independent docs_spec_review; owner requested four representative
Open Sans static assets and extruded text. No production engine API changes.

- RND087: CPU test first for licensed assets, all four actual loader/geometry
  executions, distinct output and deterministic seek. Copy unmodified fonts/OFL.
- RND087: native wrapper test first for startup opt-in, sample auto binding,
  four-style switching/rendering, errors/last-valid binding, stale load and direct
  sample URL. Preserve RND086 local picker regression.
- Add selector, same-origin lazy load and guarded publication, explicit sample,
  wrapper README. Verify build, native tests, core check, independent conformance.
