import { describe, expect, it } from 'vitest';

import {
  parseCommandStream,
  serializeCommandStream,
  validateCommandStream,
} from '../../../src/ir/index.js';
import type { Frame } from '../../../src/ir/index.js';
import { sampleStream } from './helpers.js';

const FRAME: Frame = {
  position: [0, 0, 0],
  orientation: [0, 0, 0, 1],
  scale: 1,
  color: [1, 1, 1, 1],
  weight: [0, 0, 0, 0],
};

function streamWith(command: Record<string, unknown>): Record<string, unknown> {
  return {
    irVersion: 1,
    commands: [{ kind: 'segment', from: FRAME, to: FRAME, ...command }],
  };
}

describe('IR additive segment/frame fields', () => {
  it('[IR-R003] round-trips segment.command and Frame.bone', () => {
    const stream = sampleStream();
    const parsed = parseCommandStream(serializeCommandStream(stream));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value).toEqual(stream);
  });

  it('[IR-R008] accepts omitted segment.command and Frame.bone', () => {
    expect(validateCommandStream(streamWith({})).ok).toBe(true);
  });

  it('[IR-R008] rejects invalid bone indices with IR-E002', () => {
    for (const bone of [-1, 1.5]) {
      const stream = streamWith({});
      const commands = stream.commands as Array<Record<string, unknown>>;
      commands[0] = { kind: 'segment', from: { ...FRAME, bone }, to: FRAME };
      const result = validateCommandStream(stream);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E002');
    }
  });

  it('[IR-R008] rejects a non-string segment.command with IR-E002', () => {
    const result = validateCommandStream(streamWith({ command: 42 }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E002');
  });
});
