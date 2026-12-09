import type { CommandStream, Document, Frame, SceneDef, SourceRef } from '../../../src/ir/index.js';
import { serializeCommandStream, serializeDocument } from '../../../src/ir/index.js';

export const sampleSpan: SourceRef = {
  sourceId: 0,
  start: 0,
  end: 12,
  line: 1,
  column: 1,
};

const sampleFrame: Frame = {
  position: [0, 0, 0],
  orientation: [0, 0, 0, 1],
  scale: 1,
  color: [1, 1, 1, 1],
  weight: [0, 0, 0, 0],
  bone: 0,
};

export function sampleDocument(): Document {
  const scene: SceneDef = {
    rules: [
      {
        kind: 'rule',
        name: 'SCENE',
        weight: 0.75,
        iterators: [],
        fps: null,
        body: {
          kind: 'shape',
          items: [
            {
              kind: 'transform',
              key: 'rz',
              value: Math.PI / 2,
              unit: null,
              source: sampleSpan,
            },
            {
              kind: 'command',
              name: 'FRAME',
              body: {
                kind: 'shape',
                items: [
                  {
                    kind: 'transform',
                    key: 'x',
                    value: 2,
                    unit: null,
                    source: sampleSpan,
                  },
                ],
                source: sampleSpan,
              },
              source: sampleSpan,
            },
          ],
          source: sampleSpan,
        },
        source: sampleSpan,
      },
    ],
    selectors: [
      {
        kind: 'selector',
        name: 'SCENE',
        strategy: 'hash',
        arg: null,
        source: sampleSpan,
      },
    ],
    settings: {
      angleMode: 'degrees',
      startshape: 'SCENE',
      minsize: 0.05,
      duration: 60,
      fps: 24,
      maxiter: 5000,
      lightRule: null,
      cameraTarget: null,
      background: [0, 0, 0],
      hashsize: 512,
      cellsize: 0.01,
      center: false,
      normal: [0, 0, 1],
      linerule: null,
      camerarule: null,
      evalmode: 'bfs',
      wrapmode: 'none',
      uniforms: [{ name: 'lightPos', index: 0, values: [1, 2, 3], source: sampleSpan }],
      isosurfaces: [
        {
          kind: 'isosurface',
          name: 'BLOB',
          properties: [
            { kind: 'axis-range', axis: 'xyz', min: -1, max: 1, resolution: 8 },
            {
              kind: 'function',
              expression: {
                kind: 'binary',
                operator: '+',
                left: {
                  kind: 'unary',
                  operator: '-',
                  operand: {
                    kind: 'binary',
                    operator: '*',
                    left: { kind: 'variable', name: 'x' },
                    right: { kind: 'variable', name: 'x' },
                  },
                },
                right: {
                  kind: 'call',
                  name: 'sqrt',
                  args: [{ kind: 'number', value: 2 }],
                },
              },
            },
          ],
          source: sampleSpan,
        },
      ],
    },
    sources: [{ id: 0, uri: 'memory://sample.mdg', length: 200, hash: 'abc' }],
    paramValues: { protons: 2, enabled: true, label: 'sample' },
  };

  return { irVersion: 1, scene };
}

export function sampleStream(): CommandStream {
  return {
    irVersion: 1,
    commands: [
      { kind: 'vertex', frame: sampleFrame },
      { kind: 'segment', from: sampleFrame, to: sampleFrame, command: 'BLENDTO' },
      { kind: 'isosurface', name: 'BLOB', frame: sampleFrame },
    ],
  };
}

export function rawDocument(): Record<string, unknown> {
  return JSON.parse(serializeDocument(sampleDocument())) as Record<string, unknown>;
}

export function rawStream(): Record<string, unknown> {
  return JSON.parse(serializeCommandStream(sampleStream())) as Record<string, unknown>;
}

export function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('expected an object');
  }
  return value as Record<string, unknown>;
}

export function records(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) throw new Error('expected an array');
  return value as Array<Record<string, unknown>>;
}
