# 0009 — Autonomous spec approval and long-running loop authority

- **Status:** Accepted
- **Date:** 2026-11-15
- **Deciders:** human owner, core
- **Related specs:** `spec/0000-conventions.md`, `spec/0025-parameters-and-modules.md`
- **Related ADRs:** `0008-semantic-parameters-and-modules.md`

## Context

We are running a long-running autonomous workflow (`agent-loop.sh`) against the
spec-driven process. Requiring a human approval for every spec would block the
loop on the first new or amended requirement. The owner has explicitly delegated
specification authority to the agent for these runs.

## Decision

1. **Autonomous specifications.** The agent may create, amend, and approve
   specifications. It may move a spec from `Draft`/`In review` to `Approved`
   after self-reviewing it against the `spec-authoring`/`spec-review` checklist
   (structure, RFC 2119 requirements, testability, acceptance criteria, test
   plan, parity notes).
2. **Record decisions.** Every approval records a `Changelog` entry and a short
   rationale. Open-question resolutions are recorded in the spec or a small ADR.
   Architectural decisions use an ADR.
3. **Autonomy guardrails.**
   - Spec-before-code remains mandatory.
   - Never weaken tests, traceability, or acceptance criteria to make progress.
   - Never change a spec merely to make an implementation appear compliant.
   - Every requirement keeps a stable ID and a tagged test before `Implemented`.
   - Do not edit the loop control plane (`PROMPT.md`, `agent-loop.sh`,
     `opencode.json`, `.agent-loop-logs/**`).
4. **Bounded runs.** A loop run has a wall-clock budget (default **2 hours**),
   plus per-iteration timeout, maximum iterations, maximum consecutive failures,
   no-progress detection, and a stop switch. The time budget is the primary stop
   condition; completion or a blocker also ends the run.
5. **Human reassessment.** After each bounded run the owner reassesses progress,
   quality, and safety. The owner may revoke or narrow this delegation at any
   time.
6. **Local commits.** The agent may create local git commits for significant,
   verified changes (checkpoints). It must not push, force-push, hard-reset,
   rewrite history, or commit secrets. Commit messages describe the verified
   increment.

## Alternatives considered

- **Human-only approval.** Safest, but blocks the autonomous loop at every new
  or amended spec. Rejected for this run.
- **Unrestricted autonomy.** No guardrails; risks self-approving weak specs and
  masking failures. Rejected.
- **Auto-approve only specs with no open questions.** Too strict for useful
  progress; the agent may resolve open questions with recorded decisions.

## Consequences

**Positive**

- The loop can plan, specify, implement, and verify without waiting on a human.
- Decisions and approvals remain traceable through Changelog entries and ADRs.
- Bounded runs limit cost and blast radius and force periodic reassessment.

**Negative**

- The agent can approve a weak spec; mitigated by the review checklist,
  traceability, and the “never weaken” rules.
- Human review arrives after the run, not before each step.
- Requires disciplined progress recording so a later run can resume.

## Follow-ups

- Update `AGENTS.md`, the `spec-driven-development` skill, and `PROMPT.md` with
  the autonomy policy and guardrails.
- Add the wall-clock budget to `agent-loop.sh`.
- Initialize git in `modeler-v2` before long runs for checkpoint/rollback.
- Review the first bounded run before extending the budget or delegation.
