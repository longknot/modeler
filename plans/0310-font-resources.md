# Font resource implementation plan

Approved SPEC0310. Tagged tests first: LANG025+IR035 metadata; API024 snapshots
and errors; EVAL023 compound glyph semantics; GEO029 portable generated SFNT
fixture and curves/layout; RND086 native picker witness. Implement separate font
loader/flattening, evaluator adapter and host API, then wrapper picker/sample.
Run full check, wrapper build/native regression, independent conformance review.
