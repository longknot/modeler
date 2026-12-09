# SPEC0720 plan

1. Independent spec review and ADR0009 approval; companion0190/0115 host-policy notes.
2. RND156: failing pure policy matrix + native unlit sphere/empty authored lighting.
3. RND157: failing initial mesh/bone/analytic-ball/scale/degenerate bounds tests; then
   shared helper with cache invalidated at upload and sampled on first render.
4. RND158: tests for calibrated shared offsets/colors and unchanged legacy conversion;
   then remove tracer-only fallback and apply shared lighting once for all backends.
5. RND159: native lifecycle/Lighting selector/PNG/STL/source/backend/animation and
   environment regressions; wrapper build/full core checks, independent conformance,
   screenshots/public share verification and durable handover. Preserve repo boundaries.
