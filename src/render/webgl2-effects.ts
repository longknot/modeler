import { POST_VERTEX, postGLSL } from './effect-shaders.js';
import { type RasterEffects, mipCount, reflectedFrame } from './effects.js';
import { RenderError, type RenderFrame } from './types.js';

interface Target {
  width: number;
  height: number;
  framebuffer: WebGLFramebuffer;
  color: WebGLTexture;
  depth: WebGLTexture;
}

// Units 0–7 belong to the bones, material image, environment and shadow maps.
export class WebGL2Effects {
  private post: WebGLProgram | null = null;
  private mirror: Target | undefined;
  private scene: Target | undefined;
  private fallback: WebGLTexture | null = null;
  private auxiliary = new Map<string, WebGLTexture>();
  private reflecting = false;
  constructor(
    private gl: WebGL2RenderingContext,
    private settings: RasterEffects,
  ) {}
  private texture(unit: number, filter: number) {
    const gl = this.gl;
    const texture = gl.createTexture();
    if (!texture) throw new RenderError('RND-E003', 'Unable to create effect texture');
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MAG_FILTER,
      filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR,
    );
    return texture;
  }
  create(link: (v: string, f: string) => WebGLProgram) {
    const gl = this.gl;
    const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    for (const image of Object.values(this.settings.auxiliary)) {
      if (Math.max(image.width, image.height) > limit)
        throw new RenderError('RND-E008', 'Auxiliary image exceeds device limit');
    }
    if (this.settings.post) this.post = link(POST_VERTEX, postGLSL(this.settings));
    if (this.settings.mirror) {
      this.fallback = this.texture(8, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    for (const [name, image] of Object.entries(this.settings.auxiliary)) {
      const texture = this.texture(9 + this.auxiliary.size, gl.LINEAR);
      this.auxiliary.set(name, texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8,
        image.width,
        image.height,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        image.data,
      );
    }
  }
  validateSize(width: number, height: number) {
    const scale = this.settings.post ? 1 : this.settings.mirror?.resolutionScale;
    if (
      scale &&
      Math.ceil(Math.max(width, height) * scale) > this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE)
    )
      throw new RenderError('RND-E008', 'Effect target exceeds texture size limit');
  }
  private target(previous: Target | undefined, width: number, height: number): Target {
    if (previous?.width === width && previous.height === height) return previous;
    const gl = this.gl;
    const framebuffer = gl.createFramebuffer();
    if (!framebuffer) throw new RenderError('RND-E003', 'Unable to create effect framebuffer');
    let color: WebGLTexture | null = null;
    let depth: WebGLTexture | null = null;
    try {
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      color = this.texture(13, gl.LINEAR_MIPMAP_LINEAR);
      gl.texStorage2D(gl.TEXTURE_2D, mipCount(width, height), gl.RGBA8, width, height);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
      depth = this.texture(14, gl.NEAREST);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, width, height);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw new RenderError('RND-E003', 'Incomplete effects framebuffer');
      this.free(previous);
      return { color, depth, framebuffer, width, height };
    } catch (error) {
      gl.deleteFramebuffer(framebuffer);
      gl.deleteTexture(color);
      gl.deleteTexture(depth);
      // An incomplete attachment can leave a storage error queued.
      for (let i = 0; i < 8; i++) if (gl.getError() === gl.NO_ERROR) break;
      throw error;
    }
  }
  private free(target?: Target) {
    if (!target) return;
    this.gl.deleteFramebuffer(target.framebuffer);
    this.gl.deleteTexture(target.color);
    this.gl.deleteTexture(target.depth);
  }
  private bind(program: WebGLProgram, name: string, texture: WebGLTexture | null, unit: number) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(gl.getUniformLocation(program, name), unit);
  }
  private bindAux(program: WebGLProgram) {
    let i = 9;
    for (const [name, tex] of this.auxiliary) this.bind(program, `auxImage_${name}`, tex, i++);
    this.gl.activeTexture(this.gl.TEXTURE0);
  }
  bindScene(program: WebGLProgram) {
    if (this.mirror) {
      this.bind(program, 'uReflection', this.reflecting ? this.fallback : this.mirror.color, 8);
      this.gl.uniform1i(this.gl.getUniformLocation(program, 'uReflected'), Number(this.reflecting));
    }
    this.bindAux(program);
  }
  draw(frame: RenderFrame, drawScene: (current: RenderFrame) => void) {
    const gl = this.gl;
    const output = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const [x = 0, y = 0, width = 0, height = 0] = gl.getParameter(gl.VIEWPORT) as Int32Array;
    if (!width || !height) return;
    const restore = () => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, output);
      gl.viewport(x, y, width, height);
    };
    const render = (target: Target, current: RenderFrame) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
      gl.viewport(0, 0, target.width, target.height);
      drawScene(current);
      restore();
      gl.activeTexture(gl.TEXTURE0 + 13);
      gl.bindTexture(gl.TEXTURE_2D, target.color);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE0);
    };
    try {
      const m = this.settings.mirror;
      if (m) {
        this.mirror = this.target(
          this.mirror,
          Math.ceil(width * m.resolutionScale),
          Math.ceil(height * m.resolutionScale),
        );
        this.reflecting = true;
        render(this.mirror, reflectedFrame(frame, m));
        this.reflecting = false;
      }
      if (!this.post) {
        drawScene(frame);
        return;
      }
      this.scene = this.target(this.scene, width, height);
      render(this.scene, frame);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(this.post);
      gl.bindVertexArray(null);
      this.bind(this.post, 'uScene', this.scene.color, 13);
      this.bind(this.post, 'uDepth', this.scene.depth, 14);
      this.bindAux(this.post);
      gl.uniform2f(gl.getUniformLocation(this.post, 'uSize'), width, height);
      gl.uniform1f(gl.getUniformLocation(this.post, 'uTime'), frame.time ?? 0);
      if (frame.shaderInputs)
        gl.uniform4fv(gl.getUniformLocation(this.post, 'modelerInputs[0]'), frame.shaderInputs);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } finally {
      this.reflecting = false;
      restore();
      gl.enable(gl.DEPTH_TEST);
      gl.activeTexture(gl.TEXTURE0);
    }
  }
  release() {
    this.free(this.mirror);
    this.free(this.scene);
    this.mirror = this.scene = undefined;
    for (const texture of this.auxiliary.values()) this.gl.deleteTexture(texture);
    this.auxiliary.clear();
    if (this.fallback) this.gl.deleteTexture(this.fallback);
    this.fallback = null;
    if (this.post) this.gl.deleteProgram(this.post);
    this.post = null;
  }
}
