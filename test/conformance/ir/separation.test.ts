import { describe, expect, it } from 'vitest';

import { serializeCommandStream, serializeDocument } from '../../../src/ir/index.js';
import { record, sampleDocument, sampleStream } from './helpers.js';

describe('IR separation', () => {
  it('[IR-R002] keeps SceneDef and CommandStream separate', () => {
    const scene = record(JSON.parse(serializeDocument(sampleDocument())));
    const stream = record(JSON.parse(serializeCommandStream(sampleStream())));

    expect(scene.scene).toBeDefined();
    expect(scene.commands).toBeUndefined();
    expect(stream.commands).toBeDefined();
    expect(stream.scene).toBeUndefined();
  });
});
