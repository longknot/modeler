import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { ExportError } from '../../../src/export/index.js';
import {
  ExportError as RootExportError,
  RenderError as RootRenderError,
} from '../../../src/index.js';
import { RenderError } from '../../../src/render/index.js';

interface Manifest {
  readonly exports?: Record<string, unknown>;
}

const manifest = JSON.parse(
  readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'),
) as Manifest;

describe('public api subpaths', () => {
  it('[API-R016] exposes exactly root, fonts, language, render, and scene subpaths', () => {
    expect(Object.keys(manifest.exports ?? {}).sort()).toEqual([
      '.',
      './fonts',
      './language',
      './render',
      './scene',
    ]);
  });

  it('[API-R016] re-exports ExportError and RenderError from the root', () => {
    expect(RootExportError).toBe(ExportError);
    expect(RootRenderError).toBe(RenderError);
    expect(new RootExportError('EXP-E002', 'bad')).toBeInstanceOf(ExportError);
    expect(new RootRenderError('RND-E001', 'bad')).toBeInstanceOf(RenderError);
  });
});
