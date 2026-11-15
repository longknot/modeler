import { describe, expect, it } from 'vitest';

import { BLEND_STEPS, smoothstep } from '../../../src/geometry/index.js';
import { stream, build, color, frame, position, segment, weight } from './helpers.js';

describe('BLENDTO easing', () => {
  it('[GEO-R005] smoothstep is pure, clamped, and monotonic', () => {
    expect(smoothstep(0)).toBe(0);
    expect(smoothstep(0.5)).toBe(0.5);
    expect(smoothstep(1)).toBe(1);
    expect(smoothstep(-1)).toBe(0);
    expect(smoothstep(2)).toBe(1);
    let previous = -1;
    for (let step = 0; step <= 16; step++) {
      const value = smoothstep(step / 16);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });

  it('[GEO-R005] BLENDTO subdivides into eased quads', () => {
    const from = frame({ position: [0, 0, 0], color: [0, 0, 0, 0], scale: 1 });
    const to = frame({ position: [8, 0, 0], color: [1, 1, 1, 1], scale: 1 });
    const buffers = build(stream(segment(from, to, 'BLENDTO')));

    expect(buffers.bones).toHaveLength(BLEND_STEPS * 6);
    expect(position(buffers, 0)).toEqual([0, -0.5, 0]);
    expect(position(buffers, BLEND_STEPS * 6 - 5)).toEqual([8, -0.5, 0]);

    for (let step = 1; step < BLEND_STEPS; step++) {
      const vertex = step * 6;
      const eased = smoothstep(step / BLEND_STEPS);
      expect(position(buffers, vertex)[0]).toBeCloseTo(8 * eased);
      expect(color(buffers, vertex)[0]).toBeCloseTo(eased);
    }
    expect(color(buffers, BLEND_STEPS * 6 - 4)[0]).toBeCloseTo(1);
  });

  it('[GEO-R005] BLENDTO eases weight and scale', () => {
    const from = frame({ position: [0, 0, 0], scale: 1, weight: [0, 0, 0, 0] });
    const to = frame({ position: [8, 0, 0], scale: 3, weight: [1, 1, 1, 1] });
    const buffers = build(stream(segment(from, to, 'BLENDTO')));

    for (let step = 1; step < BLEND_STEPS; step++) {
      const vertex = step * 6;
      const eased = smoothstep(step / BLEND_STEPS);
      const scale = 1 + 2 * eased;
      expect(weight(buffers, vertex)[0]).toBeCloseTo(eased);
      expect(position(buffers, vertex)[1]).toBeCloseTo(-0.5 * scale);
    }

    const finalBMinus = BLEND_STEPS * 6 - 5;
    expect(weight(buffers, finalBMinus)[0]).toBeCloseTo(1);
    expect(position(buffers, finalBMinus)[1]).toBeCloseTo(-1.5);
  });
});
