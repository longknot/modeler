import type { GeometryBuffers } from '../geometry/index.js';
import { blurGLSL, casterGLSL } from './shadow-glsl.js';
import { BLUR_PASSES, ShadowCache, type ShadowDraw, type ShadowProfile } from './shadows.js';
import { RenderError, type RenderFrame } from './types.js';

export class WebGLShadows {
  private cleanup: (() => void)[] = [];
  private cache: ShadowCache;
  private map!: WebGLTexture;
  private cubes: WebGLTexture[] = [];
  private scratch?: WebGLTexture;
  private caster!: WebGLProgram;
  private blur?: WebGLProgram;
  private target!: WebGLFramebuffer;
  private data = new Float32Array(24);
  constructor(
    private gl: WebGL2RenderingContext,
    readonly profile: ShadowProfile,
  ) {
    this.cache = new ShadowCache(profile);
  }
  create(link: (v: string, f: string) => WebGLProgram) {
    const gl = this.gl;
    const { mode, resolution: n } = this.profile;
    this.cache = new ShadowCache(this.profile);
    const keep = <T>(resource: T | null, release: (t: T) => void) => {
      if (!resource) throw new RenderError('RND-E003', 'Could not allocate shadow map');
      this.cleanup.push(() => release(resource));
      return resource;
    };
    const program = ({ vertex, fragment }: { vertex: string; fragment: string }) =>
      keep(link(vertex, fragment), (p) => gl.deleteProgram(p));
    this.caster = program(casterGLSL(mode));
    const target = mode === 'contact' ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_CUBE_MAP;
    const texture = () => {
      const t = keep(gl.createTexture(), (value) => gl.deleteTexture(value));
      gl.bindTexture(target, t);
      if (mode === 'contact') gl.texStorage3D(target, 1, gl.RGBA8, n, n, 1);
      else gl.texStorage2D(target, 1, gl.RGBA8, n, n);
      for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(target, axis, gl.CLAMP_TO_EDGE);
      for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
        gl.texParameteri(target, filter, mode === 'contact' ? gl.LINEAR : gl.NEAREST);
      return t;
    };
    if (mode === 'pcss') this.cubes = Array.from({ length: 4 }, texture);
    else this.map = texture();
    if (mode === 'contact' && this.profile.softness > 0) {
      this.scratch = texture();
      this.blur = program(blurGLSL);
    }
    gl.bindTexture(target, null);
    this.target = keep(gl.createFramebuffer(), (f) => gl.deleteFramebuffer(f));
    const depth = keep(gl.createRenderbuffer(), (d) => gl.deleteRenderbuffer(d));
    const previous = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const buffer = gl.getParameter(gl.RENDERBUFFER_BINDING);
    try {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, n, n);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      this.attach(0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw new RenderError('RND-E003', 'Incomplete shadow target');
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, previous);
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
    }
  }
  private attach(layer: number) {
    const gl = this.gl;
    if (this.profile.mode === 'contact')
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.map, 0, 0);
    else
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_CUBE_MAP_POSITIVE_X + (layer % 6),
        this.cubes[Math.floor(layer / 6)] as WebGLTexture,
        0,
      );
  }
  invalidate() {
    this.cache.invalidate();
  }
  release() {
    this.invalidate();
    for (const dispose of this.cleanup.splice(0)) dispose();
  }
  update(frame: RenderFrame, geometry: GeometryBuffers[], draw: (range: ShadowDraw) => void) {
    const gl = this.gl;
    this.cache.update(geometry, frame, (data, faces) => {
      const fb = gl.getParameter(gl.FRAMEBUFFER_BINDING);
      const view = gl.getParameter(gl.VIEWPORT) as Int32Array;
      const { mode, softness, resolution: n } = this.profile;
      const white = mode === 'contact' ? 0 : 1;
      try {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
        gl.viewport(0, 0, n, n);
        gl.clearColor(white, white, white, white);
        gl.useProgram(this.caster);
        gl.uniform4fv(gl.getUniformLocation(this.caster, 'shadow[0]'), data);
        gl.uniform1i(gl.getUniformLocation(this.caster, 'uBoneTexture'), 0);
        const layer = gl.getUniformLocation(this.caster, 'layer');
        for (const [i, ranges] of faces.entries()) {
          this.attach(i);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          gl.uniform1i(layer, i);
          for (const range of ranges) if (range.count) draw(range);
        }
        if (this.blur && this.scratch && softness > 0) {
          gl.bindVertexArray(null);
          gl.disable(gl.DEPTH_TEST);
          gl.activeTexture(gl.TEXTURE4);
          gl.useProgram(this.blur);
          gl.uniform1i(gl.getUniformLocation(this.blur, 'mask'), 4);
          const scale = gl.getUniformLocation(this.blur, 'stepWidth');
          for (let i = 0; i < BLUR_PASSES; i++) {
            gl.framebufferTextureLayer(
              gl.FRAMEBUFFER,
              gl.COLOR_ATTACHMENT0,
              i % 2 ? this.map : this.scratch,
              0,
              0,
            );
            gl.bindTexture(gl.TEXTURE_2D_ARRAY, i % 2 ? this.scratch : this.map);
            gl.uniform1f(scale, (softness / 0.6) * 1.6 ** (i + 1 - BLUR_PASSES));
            gl.drawArrays(gl.TRIANGLES, 0, 3);
          }
        }
        this.data.set(data);
      } finally {
        gl.enable(gl.DEPTH_TEST);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.viewport(view[0] as number, view[1] as number, view[2] as number, view[3] as number);
      }
    });
  }
  bind(program: WebGLProgram) {
    const gl = this.gl;
    if (this.profile.mode === 'contact') {
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.map);
      gl.uniform1i(gl.getUniformLocation(program, 'shadowMap'), 4);
    } else {
      for (const [i, cube] of this.cubes.entries()) {
        gl.activeTexture(gl.TEXTURE4 + i);
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube);
      }
      gl.uniform1iv(gl.getUniformLocation(program, 'shadowMap[0]'), [4, 5, 6, 7]);
    }
    gl.uniform4fv(gl.getUniformLocation(program, 'shadow[0]'), this.data);
    gl.activeTexture(gl.TEXTURE0);
  }
}
