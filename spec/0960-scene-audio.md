---
id: SPEC-0960
title: Synchronized scene audio
status: Verified
owners: [core]
created: 2026-12-21
updated: 2026-12-21
---

# SPEC-0960 — Synchronized scene audio

## Summary

Optional version 1 scene tracks play alongside the playground timeline.

## Motivation

Atlantis has a soundtrack in its standalone viewer. Named recordings let
scenes travel with sound and keep loading and rendering independent of it.

## Goals and Non-goals

Support overlapping tracks, portable documents and opt-in playback.
Defer spatial sources, synthesis, audio analysis and video export.
No MDG changes, new dependencies or audio code in the library renderer.

## Terminology

Scene time is the last accepted sample in seconds. A track schedules an
audio resource once or repeatedly on this timeline.

## Requirements

- **API-R044** (MUST) The scene entry MUST validate root audio bindings without I/O and leave audio bytes lazy for explicit loadSceneResource calls.
- **RND-R186** (MUST) The playground MUST synchronize audible tracks and linear fades with scene time using the mapping below.
- **RND-R187** (MUST) The playground MUST offer a muted-by-default speaker control beside playback for assigned tracks, isolate audio failures and silence stale playback.
- **RND-R188** (MUST) Assets MUST support adding, replacing, editing track assignments and removing audio, preserving bindings and bytes across portable save and reopen.

## Grammar and Interface

SceneResource permits kind "audio" without format. SceneManifest gains optional
audio of type SceneAudio with required tracks, a nonempty readonly array of
SceneAudioTrack. Both types are exported by ./scene. Each track requires
resource (name of an own audio entry). Optional start, offset, fadeIn, fadeOut
are finite nonnegative seconds defaulting to zero. Optional volume is a finite
linear gain in [0,1] defaulting to one. Optional loop is boolean, default false.
Preserve omission. Reject unknown keys, missing or wrong-kind references and
invalid values with API-E006. SPEC-0610 loader limits and API-E007 apply.
Multiple tracks may reference the same resource.

## Semantics

For scene duration D, decoded length L > 0 and sample t, set u = t - start.
End E is D for loops and min(D, start + L - offset) otherwise. Play only
when u >= 0 and t < E. Read from offset + u, modulo L for loops. Gain is
volume times the minimum of one, u/fadeIn and (E-t)/fadeOut, omitting
zero denominators. Fades span the whole track, including across loop points.
A late start or resume applies the same mapping. Schedule future starts and
stops on the audio clock and correct drift over 150 ms at a scene tick.

New documents start muted. Hide the speaker without bindings and disable
it without a positive playable duration. Load and decode referenced audio
only on opt-in, except explicit asset operations and portable save. Reuse
decoded buffers across ordinary playback changes. Pause, paused seek, end,
mute, hidden page, parameter hold, failed compile, new load, backend reset
and disposal silence playback. Resume from the current sample when visible,
enabled and playing. Preserve opt-in on parameter rebuild. Ignore stale
loads after replacement or disposal. Report audio errors separately and
allow visuals and other playable tracks to continue.

Use staged audio import and same-name replacement with decode validation before commit. Adding a recording
creates a default track. Allow additional tracks, changing all options
and detaching tracks. Removing the last track omits audio. Removing a
referenced recording requires explicit detach and remove, clearing only
its tracks. Portable save resolves and embeds audio through normal resource
loading. Keep the scene limit and failure behavior of SPEC-0730.

## IR Mapping

Scene metadata only. The playground owns Web Audio nodes and synchronization.

## Errors and Edge Cases

Unavailable Web Audio or failed decode never prevents compilation.
A non-looping offset at or beyond the clip length yields silence.
Missing external bytes fail portable save. Bare scenes stay silent.

## Acceptance Criteria

Given valid audio, when loading a scene, then no audio is fetched.
Given invalid metadata, when parsing, then API-E006 identifies failure.
Given staggered looping and one-shot tracks, when seeking and resuming,
then playback starts at the correct offset and gain and ends at E.
Given opt-in, when changing parameters or replacing a document during
loading, then audio follows only the active playing scene.
Given a recording, when edited, saved and reopened, then assignments
and bytes survive and removing it preserves unrelated tracks.

## Test Plan

- API-R044 — test/conformance/scene/audio.test.ts, `[API-R044] validates audio and loads bytes only on request`.
- RND-R186 — playground test/conformance/scene/audio.test.ts, `[RND-R186] schedules offsets, loops and fades`.
- RND-R187 — same plus playground test/browser.test.mjs, `[RND-R187] isolates stale playback and failures` and `[RND-R187] [RND-R188] scene audio controls and portable assets`.
- RND-R188 — same, `[RND-R188] saves tracks and detaches only the removed recording` plus the native case above.

## Parity Notes

Host-owned recorded audio is independent of the legacy audiorule experiment.

## Open Questions

None.

## Changelog

- 2026-12-21 — Verified all four requirements with both check suites, workspace traceability, independent conformance review and seven native Chrome cases. The production Atlantis recording decoded to 24 seconds, resumed at 9.25 seconds and survived portable save and reopen byte for byte.

- 2026-12-21 — Implemented lazy validation and explicit byte loading, synchronized Web Audio playback, track editing and portable audio. Independent conformance review led to per-track scheduling failure isolation.

- 2026-12-21 — Approved under ADR-0009 after independent and self-review. SPEC-0730 and SPEC-0750 distinguish staged decode from lazy open and authorize explicit removal of bound tracks.

- 2026-12-21 — Proposed scene-owned recordings with explicit playback and lazy loading.
