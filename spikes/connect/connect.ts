import { type Track, interpolateFrame, sampleTrack } from '../../src/animation/tracks.js';
import { createMulberry32 } from '../../src/api/rng.js';
import { evaluate } from '../../src/evaluator/index.js';
import type { Frame, Vec3 } from '../../src/ir/index.js';
import { lowerProgram, parse } from '../../src/language/index.js';
import { addScaled, dot, length, scale, subtract } from '../../src/math/vectors.js';

type Hit = { frame: Frame; segment: number; fraction: number };

// Sweep the guide in author order. A segment can enter and leave the
// sphere even when neither endpoint lies inside it.
export function firstHit(center: Vec3, guide: readonly Frame[], radius: number): Hit | null {
  if (!Number.isFinite(radius) || radius < 0) throw Error('Expected a finite nonnegative radius.');
  for (let i = 0; i < guide.length; i++) {
    const a = guide[i];
    if (!a) continue;
    const b = guide[i + 1];
    const offset = subtract(a.position, center);
    const distance = length(offset);
    const eps = 32 * Number.EPSILON * Math.max(distance, radius);
    if (Math.abs(distance - radius) <= eps) return { frame: a, segment: i, fraction: 0 };
    if (!b) break;
    const step = subtract(b.position, a.position);
    const span = length(step);
    if (!span) continue;
    const direction = scale(step, 1 / span);
    const along = -dot(offset, direction);
    const perpendicular = length(addScaled(offset, direction, along));
    if (perpendicular > radius + eps) continue;
    const halfChord = Math.sqrt(Math.max(0, (radius - perpendicular) * (radius + perpendicular)));
    for (const s of [along - halfChord, along + halfChord]) {
      if (s < -eps || s > span + eps) continue;
      const fraction = Math.min(1, Math.max(0, s / span));
      return { frame: interpolateFrame(a, b, fraction), segment: i, fraction };
    }
  }
  return null;
}

// Spike adapter only. The last rule declares the experiment, while Modeler
// parses and evaluates all input tracks, including nested and spline rules.
const declaration =
  /\brule\s+(\w+)\s*\*\s*(\w+)\s*:\s*connect\s*\(\s*(\w+)\s*,\s*(\d+(?:\.\d*)?|\.\d+)\s*\)\s*\{\s*FRAME\s*\{\s*\}\s*\}\s*$/;
export function prepare(input: string, reverseGuide = false) {
  const source = input.replace(/\/\/[^\n]*/g, '');
  const match = declaration.exec(source);
  if (!match) throw Error('End with rule OUT * DRIVER : connect(GUIDE, radius) { FRAME {} }');
  const [, name, driverName, guideName, number] = match;
  const radius = Number(number);
  if (!driverName || !guideName || !name || !Number.isFinite(radius))
    throw Error('Invalid connect declaration.');
  const definitions = source.slice(0, match.index);
  function trace(track: string): Track {
    const mdg = `startshape SampleProbe\n${definitions}\nrule SampleProbe * ${track} { VERTEX {} }`;
    const parsed = parse(mdg);
    if (!parsed.ok) throw Error(JSON.stringify(parsed.diagnostics));
    const ir = lowerProgram(parsed.ast, mdg);
    if (!ir.ok) throw Error(JSON.stringify(ir.diagnostics));
    const scene = ir.document.scene;
    const rules = scene.rules.filter((r) => r.name === track);
    if (rules.length !== 1) throw Error(`Expected one definition of ${track}`);
    const output = evaluate(scene, { seed: 0, t: 0, rng: createMulberry32() });
    if (!output.ok) throw Error(JSON.stringify(output.diagnostics));
    const frames = output.stream.commands.flatMap((c) => (c.kind === 'vertex' ? [c.frame] : []));
    if (!frames.length || frames.length > 4096) throw Error(`${track} must produce 1–4096 frames.`);
    return { frames, rate: rules[0]?.fps ?? scene.settings.fps ?? 24 };
  }
  const driver = trace(driverName);
  const original = trace(guideName);
  const guide = reverseGuide ? { ...original, frames: [...original.frames].reverse() } : original;
  if (driver.frames.length * guide.frames.length > 1000000)
    throw Error('Reduce the sample counts for this demo.');
  const solve = (origin: Frame) => firstHit(origin.position, guide.frames, radius);
  const frames = driver.frames.flatMap((frame) => {
    const hit = solve(frame);
    return hit ? [hit.frame] : [];
  });
  // Never shift time by silently dropping a missing frame.
  const baked: Track | null =
    frames.length === driver.frames.length ? { frames, rate: driver.rate } : null;
  function at(seconds: number) {
    const origin = sampleTrack(driver, seconds);
    if (!origin) throw Error('Empty driver.');
    return { origin, hit: solve(origin), baked: baked ? sampleTrack(baked, seconds) : null };
  }
  return {
    driver,
    guide,
    baked,
    name,
    driverName,
    guideName,
    radius,
    at,
    duration: (driver.frames.length - 1) / driver.rate,
  };
}
