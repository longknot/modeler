import { describe, expect, it } from 'vitest';

import { validateCommandStream } from '../../../src/ir/index.js';

const frame = {
  position: [0, 0, 0],
  orientation: [0, 0, 0, 1],
  scale: 1,
  color: [0, 0, 0, 0],
  weight: [0, 0, 0, 0],
};

const profile = {
  points: [
    {
      position: [1, 0, 0],
      normal: [0, 0, 1],
      color: [0, 0, 0, 0],
      weight: [0, 0, 0, 0],
    },
  ],
  closed: true,
  cap: false,
};

describe('line profile IR', () => {
  it('[IR-R029] validates line profiles and segment path ids', () => {
    expect(
      validateCommandStream({
        irVersion: 1,
        commands: [{ kind: 'segment', from: frame, to: frame, command: 'LINETO', path: 0 }],
        lineProfile: profile,
      }).ok,
    ).toBe(true);

    const badPath = validateCommandStream({
      irVersion: 1,
      commands: [{ kind: 'segment', from: frame, to: frame, command: 'LINETO', path: -1 }],
      lineProfile: profile,
    });
    expect(badPath.ok).toBe(false);
    if (!badPath.ok) expect(badPath.diagnostics[0]?.code).toBe('IR-E002');

    const badProfile = validateCommandStream({
      irVersion: 1,
      commands: [],
      lineProfile: { ...profile, points: [{ ...profile.points[0], position: [1, 0] }] },
    });
    expect(badProfile.ok).toBe(false);
    if (!badProfile.ok) expect(badProfile.diagnostics[0]?.code).toBe('IR-E002');
  });

  it('[IR-R030] rejects non-integer segment paths', () => {
    const result = validateCommandStream({
      irVersion: 1,
      commands: [{ kind: 'segment', from: frame, to: frame, path: 0.5 }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E002');
  });
});
