import { sampleTrack } from '../../src/animation/tracks.ts';
import {
  applyTrackFrame,
  applyTransformValue,
  cloneFrame,
  unitOrientation,
} from '../../src/evaluator/frame.ts';
import { toRadians } from '../../src/language/units.ts';

// Compile the original parent-first order once. Each output is a consumer,
// even when it also feeds another node. Keep all scratch frames sample-local.
export function schedule(outputs, connections, reuse) {
  const indices = new Map();
  const steps = [];
  for (const output of outputs) {
    const stack = [];
    for (let n = output; !indices.has(n); n = n.input) {
      stack.push(n);
      if (n.kind === 'constant') break;
    }
    for (const node of stack.reverse()) {
      const parent = node.kind === 'constant' ? -1 : indices.get(node.input);
      if (parent >= 0) steps[parent].uses++;
      indices.set(node, steps.length);
      steps.push({ node, parent, uses: 0, copy: true });
    }
  }
  const slots = outputs.map((o) => indices.get(o));
  for (const index of slots) steps[index].uses++;
  for (const step of steps) {
    step.copy = !reuse || step.parent < 0 || steps[step.parent].uses !== 1;
  }
  function sample(t, liveValues) {
    const resolved = connections?.size ? new Map() : undefined;
    if (resolved) for (const track of connections) resolved.set(track, sampleTrack(track, t));
    const frames = new Array(steps.length);
    for (let i = 0; i < steps.length; i++) {
      const { node, parent, copy } = steps[i];
      if (node.kind === 'constant') {
        frames[i] = cloneFrame(node.frame);
        continue;
      }
      const frame = copy ? cloneFrame(frames[parent]) : frames[parent];
      // cloneFrame normalizes even when its orientation is already close to
      // unit length. Keep that boundary even when avoiding the array copies.
      if (!copy) frame.orientation = unitOrientation(frame.orientation);
      if (node.kind === 'transform') {
        const { key, value, live } = node.transform;
        const supplied = live && liveValues?.get(live.name);
        const scalar =
          supplied === undefined
            ? value
            : live?.angleMode
              ? toRadians(supplied, null, live.angleMode)
              : supplied;
        applyTransformValue(frame, key, scalar);
      } else {
        const track =
          node.kind === 'track'
            ? (resolved?.get(node.track) ?? sampleTrack(node.track, t))
            : node.frame;
        if (track !== null) applyTrackFrame(frame, track);
      }
      frames[i] = frame;
    }
    return slots.map((index) => frames[index]);
  }
  function counts() {
    return {
      nodes: steps.length,
      clones: steps.filter((step) => step.copy).length,
      outputs: slots.length,
    };
  }
  return { sample, counts };
}
