import { describe, expect, it } from 'vitest';

import { validateCommandStream, validateDocument } from '../../../src/ir/index.js';
import { sampleDocument } from './helpers.js';

describe('camera IR', () => {
  it('[IR-R027] validates evaluated camera poses', () => {
    expect(
      validateCommandStream({
        irVersion: 1,
        commands: [],
        camera: { position: [0, 0, -10], orientation: [0, 0, 0, 1] },
      }).ok,
    ).toBe(true);

    const badPosition = validateCommandStream({
      irVersion: 1,
      commands: [],
      camera: { position: [0, 0], orientation: [0, 0, 0, 1] },
    });
    expect(badPosition.ok).toBe(false);
    if (!badPosition.ok) expect(badPosition.diagnostics[0]?.code).toBe('IR-E002');

    const badOrientation = validateCommandStream({
      irVersion: 1,
      commands: [],
      camera: { position: [0, 0, -10], orientation: [0, 0, 0] },
    });
    expect(badOrientation.ok).toBe(false);
    if (!badOrientation.ok) expect(badOrientation.diagnostics[0]?.code).toBe('IR-E002');

    expect(
      validateCommandStream({
        irVersion: 1,
        commands: [],
        camera: { position: [0, 0, -10], orientation: [0, 0, 0, 1], target: [1, 2, 3] },
      }).ok,
    ).toBe(true);
    const badTarget = validateCommandStream({
      irVersion: 1,
      commands: [],
      camera: { position: [0, 0, -10], orientation: [0, 0, 0, 1], target: [1, 2] },
    });
    expect(badTarget.ok).toBe(false);
    if (!badTarget.ok) expect(badTarget.diagnostics[0]?.code).toBe('IR-E002');
  });

  it('[IR-R028] validates the cameraTarget setting', () => {
    const document = sampleDocument();
    const valid = {
      ...document,
      scene: {
        ...document.scene,
        settings: { ...document.scene.settings, cameraTarget: 'TARGET' },
      },
    };
    expect(validateDocument(valid).ok).toBe(true);

    const invalid = {
      ...document,
      scene: {
        ...document.scene,
        settings: { ...document.scene.settings, cameraTarget: 42 },
      },
    };
    const result = validateDocument(invalid);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('IR-E002');
  });
});
