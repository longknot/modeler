import type { FrameProgram } from '../animation/program.js';
import type { Track } from '../animation/tracks.js';
import type { Frame, Rule } from '../ir/index.js';
import { freezeFrame } from './frame.js';
import type { MutableFrame } from './frame.js';

/** One recording belongs to one evaluation, including its isolated passes. */
export class EvaluationRecording {
  eligible = true;
  hasDynamic = false;
  timeDependentGeometry = false;
  readonly sharedSweeps = new Map<number, Rule>();
  readonly dynamicFrames = new WeakSet<Frame>();
  readonly dynamicBoundaries: number[] = [];
  readonly frames = new WeakMap<Frame, FrameProgram>();
  readonly liveConnections = new Set<Track>();
  readonly lights: FrameProgram[] = [];
  readonly guards: FrameProgram[] = [];
  camera: { readonly name: string; readonly track: Track } | undefined;
  target: { readonly name: string; readonly track: Track } | undefined;

  freeze(frame: MutableFrame): Frame {
    const frozen = freezeFrame(frame);
    if (frame.animationMode === 'dynamic') this.dynamicFrames.add(frozen);
    if (frame.program !== undefined) this.frames.set(frozen, frame.program);
    return frozen;
  }

  forRigidPlan(): EvaluationRecording {
    const copy = Object.assign(new EvaluationRecording(), this);
    copy.hasDynamic = false;
    if (!copy.timeDependentGeometry) copy.eligible = true;
    return copy;
  }

  light(frame: MutableFrame): void {
    this.lights.push(frame.program ?? { kind: 'constant', frame: freezeFrame(frame) });
  }
}
