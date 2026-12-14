# modeler.js — Agent Operating Contract

Work from the **library root**, the checkout containing `spec/0000-conventions.md`
and `package.json` for `@longknot/modeler`. When starting from the parent
workspace, enter `modeler-v2/` first. All paths and commands below are relative
to the library root. A standalone checkout may have any directory name.

- `spec/` is the source of truth for library development. Implement only
  behavior covered by approved specifications.
- `../modeler/` contains the legacy Pascal implementation. **Read-only.** Never
  edit it. Use it only for behavioral reference and parity evidence.
- `../modeler-playground/` owns the separate editor, gallery and wrapper tests.
  Library checks run independently of both siblings (SPEC-0790).
- `../modeler-plugin/` owns user-facing authoring skills. Follow that project's
  instructions for plugin work.

## Workspace setup

For a standalone checkout, start OpenCode in the library root. No setup links
are required. To start from a parent workspace with a `modeler-v2` checkout,
use these optional relative links. Preserve existing workspace instructions
and configuration when setting up a new workspace.

| Parent workspace path | Relative link target |
| --- | --- |
| `AGENTS.md` | `modeler-v2/AGENTS.md` |
| `.opencode/skills` | `../modeler-v2/.opencode/skills` |
| `.opencode/agent` | `../modeler-v2/.opencode/agent` |
| `.opencode/command` | `../modeler-v2/.opencode/command` |

Check discovery with `opencode debug skill` and `opencode debug config`.
Keep the workspace's `.opencode` dependency files local.

## Autonomy policy (ADR-0009)

During a bounded autonomous run, the agent may create, amend, and approve
specifications. It may move a spec from `Draft`/`In review` to `Approved` after
self-reviewing it against the `spec-authoring` skill and `spec-reviewer` checklist, provided
it records the approval and rationale in the spec `Changelog`. It may resolve
open questions with recorded decisions and use ADRs for architectural choices.
It may create local git commits for significant, verified changes; it must never
push, force-push, hard-reset, or rewrite history. It must not weaken tests,
traceability, or acceptance criteria, and must not change a spec merely to make
an implementation appear compliant. The owner reassesses after each bounded run.
Loop control-plane files in the parent workspace are read-only, including
`PROMPT.md`, `agent-loop.sh`, `opencode.json` and `.agent-loop-logs/`.

## Non-negotiable rules

1. **No implementation without an approved spec.** A spec must have
   status `Approved`, `Implemented` or `Verified` before non-throwaway code is written for it.
   Approval is by a human, or by the agent under ADR-0009. Spikes are allowed
   only under `spikes/` and must not be merged into `src/`.
2. **Every requirement has a stable ID.** The format is `AREA-RNNN`, e.g.
   `LANG-R001`, `PRE-R003`, `RND-R012`. Areas are defined in
   `spec/0000-conventions.md`.
3. **Every requirement is traceable to a test.** Tests must reference the
   requirement ID in their title, e.g.
   `it('[LANG-R001] classifies tokens and records line/column spans', ...)`. Untested requirements in
   `Implemented` or `Verified` specs fail their owner’s traceability check.
   `Approved` specs without tests only warn until implementation.
4. **Spec changes precede code changes.** If reality must diverge from a spec,
   amend the spec first (bump `updated`, add a `Changelog` entry), then change
   code.
5. **Definition of Done** for any task:
   - the relevant spec is approved and updated;
   - tests tagged with requirement IDs exist and pass;
   - `npm run check` passes in `modeler-v2`;
   - no new untested requirement IDs; no orphan test tags;
   - relevant skill(s) loaded and their checklists satisfied.
6. **Never weaken tests or the traceability tooling to make CI pass.** Fix the
   cause, or amend the spec with justification.
7. **Legacy parity is evidence, not truth.** Where new behavior intentionally
   diverges from `../modeler/`, record it in the spec's `Parity Notes`.

## Required workflow

Use the matching skill (`spec-driven-development` plus the domain skill) for each
step. In short:

1. `/spec-new <name>` — scaffold a spec (or edit an existing one).
2. `/spec-review spec/NNNN-*.md` — independent review by the `spec-reviewer`
   agent until the spec is unambiguous and testable.
3. Approve the spec (status `Approved`) — a human, or the agent under ADR-0009
   after self-review, with a `Changelog` entry.
4. `/plan spec/NNNN-*.md` — produce a requirement-to-task and
   requirement-to-test plan.
5. `/implement spec/NNNN-*.md` — TDD: write tagged tests first, then code.
6. `/verify spec/NNNN-*.md` — run the full check suite and report requirement
   coverage; `conformance-reviewer` checks code against spec.
7. Update the spec status (`Implemented` → `Verified`) and changelog.

## Session handover (fresh sessions)

Autonomous iterations run in fresh sessions. `IMPLEMENTATION_STATUS.md`
is the durable handover; treat it as a map, not ground truth. At the start of an
iteration, read its `Handover` section, then verify its claims against specs,
tests, and git. At the end, overwrite the `Handover` section with objective,
completed work + evidence, next task, decisions, open questions, repo state, and
cautions, then commit significant verified changes. The loop rejects
`TASK_PROGRESS` if the handover file was not updated.

## Commands at the library root

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | Biome check |
| `npm run lint:fix` | Biome autofix |
| `npm run lint:specs` | Validate spec structure, metadata, IDs |
| `npm run traceability` | Audit library coverage and regenerate `spec/TRACEABILITY.md` |
| `npm test` | Vitest |
| `npm run build` | Vite library build + declarations |
| `npm run parity` | Report legacy parity prerequisites only |
| `npm run check` | typecheck + lint + specs + traceability + tests + build |
| `npm run traceability:workspace` | Audit both repositories when the playground is present |

## Conventions

- TypeScript strict mode; no `any` in public APIs unless justified in a comment.
- ESM only. No CommonJS in `src/`.
- Determinism is a hard requirement: seeded RNG and `seek()` must reproduce the
  same output. Never use `Math.random()` in engine code; use the injected RNG.
- Public API changes require an update to `spec/0100-public-api.md`.
- Errors are values with `<AREA>-E<NNN>` codes; parsers must not throw for
  malformed user source.
- **Compatibility** follows ADR-0003. Parse `.mdg` grammars and author isolated
  fixtures in `test/fixtures/models/`. Do not migrate the legacy corpus.
- **Parameters** follow ADR-0008 and verified SPEC-0025. Bind parameters,
  presets and modules semantically. Reject text directives with `LANG-E006`.
- **Animation** follows SPEC-0070. The evaluator samples explicit `t` for
  keyframe tracks and playback. The DSL has no implicit `t`.
- **Rendering** follows SPEC-0130, SPEC-0140 and SPEC-0190. WebGL2 is the default.
  WebGPU raster and path tracing are separate backends. Preserve non-indexed
  geometry and the WebGL2 shader override contract. Bone indices are Uint16.
  Respect backend `maxBones` including slot zero (SPEC-0590) and strict rigid
  retention (SPEC-0820). Keep the editor outside the library package.
- **Tests** follow `spec/test-ownership.json`. For changes spanning the playground,
  run both repositories' checks and `npm run traceability:workspace` here.
  Use isolated fixtures for regressions. Live gallery acceptance enumerates the
  editable registry (SPEC-0830).

## Knowledge skills

The library owns `.opencode/skills/`, `.opencode/command/` and `.opencode/agent/`.
Read the relevant `.opencode/skills/<name>/SKILL.md` before working.

- `spec-driven-development` (master), `spec-authoring`
- `language-grammar`, `parameters-and-modules`, `evaluator-and-ir`,
  `geometry-drawables`, `webgl2-renderer`, `animation-timeline`,
  `isosurfaces-marchingcubes`, `export-stl-png`, `modeler-video`
- `preprocessor` (historical only; superseded by ADR-0008)
- `conformance-testing`, `legacy-parity`

If a skill and a spec disagree, the spec wins — and the skill must be updated.
