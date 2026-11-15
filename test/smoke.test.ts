import { describe, expect, it } from 'vitest';

import { VERSION } from '../src/index.js';

describe('public api', () => {
  it('[API-R001] exposes a semantic version string', () => {
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);
  });
});
