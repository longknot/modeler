import { describe, expect, it } from 'vitest';

import { DEFAULT_SHADERS, RenderError, createWebGL2Backend } from '../../../src/render/index.js';
import { FakeGL, fakeCanvas, frame, geometryBuffers, identity } from './helpers.js';

const CONTRACT = [
  'aPosition',
  'aNormal',
  'aWeight',
  'aColor',
  'aBone',
  'uPMatrix',
  'uBoneTexture',
  'uCameraPos',
  'uLightPosition',
  'uLightColor',
  'uLightCount',
];

function caught(error: unknown): RenderError {
  if (!(error instanceof RenderError)) throw new Error('expected a RenderError');
  return error;
}

describe('built-in and override shaders', () => {
  it('[RND-R007] ships default shaders implementing the fixed contract', () => {
    const source = `${DEFAULT_SHADERS.vertex}\n${DEFAULT_SHADERS.fragment}`;
    for (const name of CONTRACT) {
      expect(source).toContain(name);
    }
    expect(DEFAULT_SHADERS.vertex).toContain('gl_Position');
    expect(DEFAULT_SHADERS.fragment).toContain('nativeTint(vColor.rgb, vWeight.zw)');
    expect(DEFAULT_SHADERS.fragment.toLowerCase()).toContain('phong');
  });

  it('[RND-R007] default fragment shader keeps legacy opaque coverage alpha', () => {
    expect(DEFAULT_SHADERS.fragment).toMatch(
      /outColor\s*=\s*vec4\(\s*color\s*,\s*clamp\(\s*1\.0\s*\+\s*vColor\.a/,
    );
    expect(DEFAULT_SHADERS.fragment).toContain('base * 0.15');
  });

  it('[RND-R007] uses host shader overrides verbatim', () => {
    const gl = new FakeGL();
    const shaders = {
      vertex: `${DEFAULT_SHADERS.vertex}\n// host vertex override`,
      fragment: `${DEFAULT_SHADERS.fragment}\n// host fragment override`,
    };
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas(), { shaders });
    expect(gl.shaderSources).toEqual([shaders.vertex, shaders.fragment]);
    backend.dispose();
  });

  it('[RND-R007] uploads projection, camera, and light uniform values', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers(3));
    backend.render(
      frame({
        cameraPosition: [1, 2, 3],
        lights: [{ position: [4, 5, 6], color: [0.5, 0.25, 0.125] }],
      }),
    );

    const projection = gl.uniformMatrices.find((matrix) => matrix.length === 16);
    expect(Array.from(projection ?? [])).toEqual(Array.from(frame().viewProjection));
    expect(gl.callsNamed('uniform3f').map((call) => call.args.slice(1))).toContainEqual([1, 2, 3]);
    const lightValues = gl
      .callsNamed('uniform3fv')
      .map((call) => call.args[1])
      .filter((value): value is Float32Array => value instanceof Float32Array);
    expect(Array.from((lightValues[0] as Float32Array).slice(0, 3))).toEqual([4, 5, 6]);
    expect(Array.from((lightValues[1] as Float32Array).slice(0, 3))).toEqual([0.5, 0.25, 0.125]);
    expect(gl.callsNamed('uniform1i').some((call) => call.args[1] === 1)).toBe(true);
    expect(
      gl
        .callsNamed('clear')
        .some((call) => call.args[0] === (gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)),
    ).toBe(true);
    expect(gl.callsNamed('bufferData').every((call) => call.args[2] === gl.STATIC_DRAW)).toBe(true);
    backend.dispose();
  });

  it('[RND-R007] defaults the camera position to the origin', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers(3));
    backend.render({ viewProjection: identity(), bones: [identity()] });
    expect(gl.callsNamed('uniform3f').map((call) => call.args.slice(1))).toContainEqual([0, 0, 0]);
    backend.dispose();
  });

  it('[RND-R007] reports missing contract attributes as RND-E003', () => {
    const gl = new FakeGL();
    gl.missing.add('attr:aNormal');
    let caughtError: unknown;
    try {
      createWebGL2Backend(fakeCanvas(gl).asCanvas());
    } catch (error) {
      caughtError = error;
    }
    expect(caught(caughtError).code).toBe('RND-E003');
    expect(gl.deletedPrograms).toBe(gl.createdPrograms);
  });

  it('[RND-R007] reports missing contract uniforms as RND-E003', () => {
    const gl = new FakeGL();
    gl.missing.add('uniform:uCameraPos');
    let caughtError: unknown;
    try {
      createWebGL2Backend(fakeCanvas(gl).asCanvas());
    } catch (error) {
      caughtError = error;
    }
    expect(caught(caughtError).code).toBe('RND-E003');
  });
});

it('[RND-R183] uploads optional scalar time and rejects invalid values and types', () => {
  const setup = (gl: FakeGL, type: string) =>
    createWebGL2Backend(fakeCanvas(gl).asCanvas(), {
      shaders: {
        ...DEFAULT_SHADERS,
        fragment: DEFAULT_SHADERS.fragment
          .replace('void main()', `uniform ${type} uTime;\nvoid main()`)
          .replace('base * 0.15', 'base * float(uTime)'),
      },
    });
  const gl = new FakeGL();
  const backend = setup(gl, 'float');
  backend.upload(geometryBuffers(3));
  backend.render(frame());
  backend.render(frame({ time: 3.25 }));
  for (const time of [-1, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_VALUE])
    expect(() => backend.render(frame({ time }))).toThrowError(
      expect.objectContaining({ code: 'RND-E008' }),
    );
  expect(gl.callsNamed('uniform1f').map((c) => c.args[1])).toEqual([0, 3.25]);
  expect(() => setup(new FakeGL(), 'int')).toThrowError(
    expect.objectContaining({ code: 'RND-E003' }),
  );
  backend.dispose();
});
