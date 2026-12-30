import { createModeler } from '../../dist/modeler.es.js';
import { DT, gateFrames, spawn, yaw } from './physics.mjs';

// Dustline measures heading towards +X from -Z, opposite MDG's positive Y rotation.
export const courseSource = `angle radians
evalmode dfs
startshape CIRCUIT
rule CIRCUIT {
  ${gateFrames.map(([x, y, z, heading]) => `GATE["checkpoint"] { x ${x} y ${y} z ${z} ry ${-heading} }`).join('\n  ')}
}
rule GATE {
  ANCHOR["left"] { x -5.85 }
  ANCHOR["right"] { x 5.85 }
  ANCHOR["waypoint"] { y 5.5 }
  ANCHOR["recovery"] {}
}`;

// Anchor queries require a view. Keep this static pass off the car's live
// pose and avoid creating a second WebGL context for a geometry-free layout.
export function compileGates(source = courseSource) {
  const view = createModeler({
    backend: {
      isAvailable: () => true,
      upload() {},
      render() {},
      resize() {},
      capturePixels() {},
      dispose() {},
    },
  });
  try {
    const result = view.compile(source);
    if (!result.ok) throw Error(`Course layout: ${result.diagnostics[0].message}`);
    const gates = [];
    const roles = ['left', 'right', 'waypoint', 'recovery'];
    // DFS puts each named invocation immediately before its own children.
    for (const pose of view.getAnchors()) {
      if (pose.name === 'checkpoint') {
        gates.push({ checkpoint: pose });
        continue;
      }
      const gate = gates.at(-1);
      if (!gate || !roles.includes(pose.name) || gate[pose.name])
        throw Error(`Unexpected course anchor "${pose.name}" at gate ${gates.length}`);
      gate[pose.name] = pose;
    }
    if (gates.length !== gateFrames.length)
      throw Error(`Expected ${gateFrames.length} course gates, got ${gates.length}`);
    for (const [i, gate] of gates.entries())
      for (const role of roles)
        if (!gate[role]) throw Error(`Missing course anchor "${role}" at gate ${i + 1}`);
    return gates;
  } finally {
    view.dispose();
  }
}

export function course(gates) {
  return { gates, next: 0, time: 0, started: false, finished: false };
}

export function advance(lap, p, input) {
  if (lap.finished) return false;
  if (input) lap.started = true;
  if (!lap.started) return false;
  lap.time += DT;
  const [x, , z] = lap.gates[lap.next].checkpoint.position;
  if (Math.hypot(p[0] - x, p[2] - z) > 7.8) return false;
  lap.finished = ++lap.next === lap.gates.length;
  return true;
}

export function recover(lap) {
  const {
    position: [x, , z],
    rotation,
  } = lap.gates.at(lap.next - 1).recovery;
  return spawn(x, z, yaw(rotation));
}
