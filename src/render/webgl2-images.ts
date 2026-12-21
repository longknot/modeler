import { type TextureImages, type TextureRun, textureMipmaps } from './texture-images.js';
import { RenderError } from './types.js';

export interface ImageUniforms {
  readonly emissionMetal?: WebGLUniformLocation;
  readonly surface?: WebGLUniformLocation;
  readonly image: WebGLUniformLocation;
  readonly mode: WebGLUniformLocation;
  readonly base: WebGLUniformLocation;
  readonly transform: WebGLUniformLocation;
}

/** One immutable image set per backend, shared by all of its retained parts. */
export class WebGL2Images {
  private readonly textures = new Map<string, WebGLTexture>();

  constructor(
    readonly images: TextureImages | undefined,
    readonly preview = false,
  ) {}

  create(gl: WebGL2RenderingContext): void {
    const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    const white = { width: 1, height: 1, data: new Uint8Array([255, 255, 255, 255]) };
    gl.activeTexture(gl.TEXTURE1);
    try {
      // The sampler needs a complete texture even for legacy draws.
      for (const [name, image] of [['', white], ...Object.entries(this.images ?? {})] as const) {
        if (Math.max(image.width, image.height) > limit)
          throw new RenderError('RND-E008', `Texture exceeds device dimensions: ${name}`);
        const handle = gl.createTexture();
        if (!handle) throw new RenderError('RND-E003', 'Unable to allocate material texture');
        this.textures.set(name, handle);
        gl.bindTexture(gl.TEXTURE_2D, handle);
        for (const [level, mip] of textureMipmaps(image).entries()) {
          gl.texImage2D(
            gl.TEXTURE_2D,
            level,
            gl.SRGB8_ALPHA8,
            mip.width,
            mip.height,
            0,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            mip.data,
          );
        }
      }
    } finally {
      gl.activeTexture(gl.TEXTURE0);
    }
  }

  draw(gl: WebGL2RenderingContext, uniforms: ImageUniforms, runs: readonly TextureRun[]): void {
    gl.uniform1i(uniforms.image, 1);
    gl.activeTexture(gl.TEXTURE1);
    try {
      for (const run of runs) {
        const m = run.material;
        const handle = this.textures.get(run.texture);
        if (!handle) throw new RenderError('RND-E008', `Missing texture image ${run.texture}`);
        gl.bindTexture(gl.TEXTURE_2D, handle);
        gl.uniform1i(uniforms.mode, !m ? 0 : run.texture ? 2 : 1);
        if (m) gl.uniform3f(uniforms.base, ...m.baseColor);
        if (m && uniforms.emissionMetal && uniforms.surface) {
          gl.uniform4f(uniforms.emissionMetal, ...m.emission, m.metallicity);
          gl.uniform4f(uniforms.surface, m.glossiness, m.transmission, m.ior, m.reflectivity);
        }
        if (run.texture) {
          const wrap = m?.textureWrap === 'clamp' ? gl.CLAMP_TO_EDGE : gl.REPEAT;
          const nearest = m?.textureFilter === 'nearest';
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
          gl.texParameteri(
            gl.TEXTURE_2D,
            gl.TEXTURE_MIN_FILTER,
            nearest ? gl.NEAREST_MIPMAP_NEAREST : gl.LINEAR_MIPMAP_LINEAR,
          );
          gl.uniform4f(
            uniforms.transform,
            m?.uvScale?.[0] ?? 1,
            m?.uvScale?.[1] ?? 1,
            m?.uvOffset?.[0] ?? 0,
            m?.uvOffset?.[1] ?? 0,
          );
        }
        gl.drawArrays(gl.TRIANGLES, run.first, run.count);
      }
    } finally {
      gl.activeTexture(gl.TEXTURE0);
    }
  }

  release(gl: WebGL2RenderingContext): void {
    for (const handle of this.textures.values()) gl.deleteTexture(handle);
    this.textures.clear();
  }
}
