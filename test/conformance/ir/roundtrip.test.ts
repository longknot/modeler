import { describe, expect, it } from 'vitest';

import {
  parseCommandStream,
  parseDocument,
  serializeCommandStream,
  serializeDocument,
} from '../../../src/ir/index.js';
import { sampleDocument, sampleStream } from './helpers.js';

describe('IR round-trip', () => {
  it('[IR-R003] round-trips documents and command streams through JSON', () => {
    const document = sampleDocument();
    const parsed = parseDocument(serializeDocument(document));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value).toEqual(document);

    const stream = sampleStream();
    const parsedStream = parseCommandStream(serializeCommandStream(stream));
    expect(parsedStream.ok).toBe(true);
    if (parsedStream.ok) expect(parsedStream.value).toEqual(stream);
  });
});
