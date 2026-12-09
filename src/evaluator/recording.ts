import type { FrameProgram } from '../animation/program.js';
import type { Track } from '../animation/tracks.js';
import type { Frame } from '../ir/index.js';
import { freezeFrame } from './frame.js';
import type { MutableFrame } from './frame.js';

/** One recording belongs to one evaluation, including its isolated passes. */
export class EvaluationRecording {
  eligible = true;
  readonly frames = new WeakMap<Frame, FrameProgram>();
  readonly lights: FrameProgram[] = [];
  readonly guards: FrameProgram[] = [];
  camera: { readonly name: string; readonly track: Track } | undefined;
  target: { readonly name: string; readonly track: Track } | undefined;

  freeze(frame: MutableFrame): Frame {
    const frozen = freezeFrame(frame);
    if (frame.program !== undefined) this.frames.set(frozen, frame.program);
    return frozen;
  }

  light(frame: MutableFrame): void {
    this.lights.push(frame.program ?? { kind: 'constant', frame: freezeFrame(frame) });
  }
}
