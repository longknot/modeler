import { type EnvironmentMap, snapshotEnvironmentMap } from '../environment/index.js';
import {
  PREFILTER_HEIGHT,
  PREFILTER_LEVELS,
  PREFILTER_WIDTH,
  prepareRasterEnvironment,
} from './environment-lighting.js';
import { RenderError } from './types.js';
import { SKY_FRAGMENT, SKY_VERTEX } from './webgl2-environment-shader.js';

type GL = WebGL2RenderingContext;
type Locate = (name: string) => WebGLUniformLocation;

export function locateEnvironment(uniform: Locate) {
  return {
    panorama: uniform('uPanorama'),
    prefilter: uniform('uPrefilter'),
    settings: uniform('uEnvironment'),
    sh: uniform('uSH[0]'),
  };
}

/** One lighting set and background program per root, shared across all parts. */
export class WebGL2Environment {
  private readonly map;
  private readonly textures: WebGLTexture[] = [];
  private sh = new Float32Array(27);
  private sky: WebGLProgram | null = null;
  private skyUniforms: {
    inverse: WebGLUniformLocation;
    panorama: WebGLUniformLocation;
    settings: WebGLUniformLocation;
  } | null = null;

  constructor(input: EnvironmentMap) {
    try {
      this.map = snapshotEnvironmentMap(input);
    } catch (error) {
      throw new RenderError('RND-E008', String(error));
    }
  }

  create(gl: GL, link: (vertex: string, fragment: string) => WebGLProgram) {
    const { width, height } = this.map;
    const rows = PREFILTER_HEIGHT * PREFILTER_LEVELS;
    if (Math.max(width, height, PREFILTER_WIDTH, rows) > gl.getParameter(gl.MAX_TEXTURE_SIZE))
      throw new RenderError('RND-E008', 'Environment exceeds device dimensions');
    const program = link(SKY_VERTEX, SKY_FRAGMENT);
    this.sky = program;
    const uniform = (name: string) => {
      const location = gl.getUniformLocation(program, name);
      if (location === null)
        throw new RenderError('RND-E003', `Missing background uniform ${name}`);
      return location;
    };
    this.skyUniforms = {
      inverse: uniform('uInverseProjection'),
      panorama: uniform('uPanorama'),
      settings: uniform('uEnvironment'),
    };
    const lighting = prepareRasterEnvironment(this.map);
    this.sh = lighting.sh.filter((_, i) => i % 4 !== 3);
    try {
      for (const [w, h, pixels] of [
        [width, height, lighting.raw],
        [PREFILTER_WIDTH, rows, lighting.prefilter],
      ] as const) {
        const texture = gl.createTexture();
        if (!texture) throw new RenderError('RND-E003', 'Cannot allocate environment texture');
        gl.activeTexture(gl.TEXTURE0 + 2 + this.textures.length);
        this.textures.push(texture);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, pixels);
      }
    } finally {
      gl.activeTexture(gl.TEXTURE0);
    }
  }

  drawSky(gl: GL, inverse: Float32Array) {
    const u = this.skyUniforms;
    if (!u || !this.sky) throw new RenderError('RND-E008', 'Missing environment program');
    gl.useProgram(this.sky);
    gl.bindVertexArray(null);
    gl.uniformMatrix4fv(u.inverse, false, inverse);
    gl.uniform3f(u.settings, this.map.intensity, this.map.rotation, 0);
    gl.uniform1i(u.panorama, 2);
    gl.activeTexture(gl.TEXTURE0 + 2);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[0] ?? null);
    gl.activeTexture(gl.TEXTURE0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  bind(gl: GL, u: ReturnType<typeof locateEnvironment>) {
    gl.uniform3f(u.settings, this.map.intensity, this.map.rotation, 0);
    gl.uniform3fv(u.sh, this.sh);
    gl.uniform1i(u.panorama, 2);
    gl.uniform1i(u.prefilter, 3);
    this.textures.forEach((tex, i) => {
      gl.activeTexture(gl.TEXTURE0 + 2 + i);
      gl.bindTexture(gl.TEXTURE_2D, tex);
    });
    gl.activeTexture(gl.TEXTURE0);
  }

  release(gl: GL) {
    if (this.sky) gl.deleteProgram(this.sky);
    this.sky = null;
    this.skyUniforms = null;
    for (const texture of this.textures) gl.deleteTexture(texture);
    this.textures.length = 0;
  }
}
