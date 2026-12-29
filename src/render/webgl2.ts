import type { GeometryBuffers } from '../geometry/index.js';
import { packedBones, requiredBones } from './bones.js';
import { rasterEffects } from './effects.js';
import { type Visibility, visibility } from './frustum.js';
import { IMAGE_SHADERS, MAPPED_SHADERS, PREVIEW_SHADERS, phongShaders } from './shaders.js';
import { shadowOptions } from './shadows.js';
import { type TextureRun, snapshotTextureImages, textureDrawRuns } from './texture-images.js';
import {
  BONE_CAP,
  type BackendCapabilities,
  type DescribedRenderBackend,
  MAX_LIGHTS,
  RenderError,
  type RenderFrame,
  type ShaderSources,
  type WebGL2BackendOptions,
} from './types.js';
import { assertMaterialSupport } from './validation.js';
import { snapshotFrame, snapshotGeometry, validateOptions } from './validation.js';
import { WebGL2Effects } from './webgl2-effects.js';
import { WebGL2Environment, locateEnvironment } from './webgl2-environment.js';
import { type ImageUniforms, WebGL2Images } from './webgl2-images.js';
import { drawPalette, packPalette } from './webgl2-palette.js';
import { WebGLShadows } from './webgl2-shadows.js';
import { validateMappedFrame, validateMappedGeometry } from './webgpu-environment.js';

interface AttributeLocations {
  readonly position: number;
  readonly normal: number;
  readonly weight: number;
  readonly color: number;
  readonly bone: number;
}

interface UniformLocations {
  readonly images?: ImageUniforms;
  readonly environment?: ReturnType<typeof locateEnvironment>;
  readonly projection: WebGLUniformLocation;
  readonly bones: WebGLUniformLocation;
  readonly camera: WebGLUniformLocation;
  readonly lightPosition: WebGLUniformLocation;
  readonly lightColor: WebGLUniformLocation;
  readonly inputs: WebGLUniformLocation | null;
  readonly time: WebGLUniformLocation | null;
  readonly lightCount: WebGLUniformLocation;
}

interface ProgramLocations {
  readonly attributes: AttributeLocations;
  readonly uniforms: UniformLocations;
}

interface GeometryResources {
  readonly positions: WebGLBuffer | null;
  readonly normals: WebGLBuffer | null;
  readonly colors: WebGLBuffer | null;
  readonly weights: WebGLBuffer | null;
  readonly bones: WebGLBuffer | null;
}

const NO_GEOMETRY: GeometryResources = {
  positions: null,
  normals: null,
  colors: null,
  weights: null,
  bones: null,
};

class WebGL2Backend implements DescribedRenderBackend {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly effects: WebGL2Effects | undefined;
  private readonly shaders: ShaderSources;
  private readonly shadows: WebGLShadows | undefined;

  private readonly environment: WebGL2Environment | undefined;
  private readonly images: WebGL2Images | undefined;
  private visible: Visibility<TextureRun> = () => [];
  private readonly paletteShaders: (() => ShaderSources) | undefined;
  private paletteProgram:
    | {
        program: WebGLProgram;
        locations: ProgramLocations;
        table: WebGLUniformLocation;
        mode: WebGLUniformLocation;
      }
    | null
    | undefined;
  private packed = false;
  private lastRunCount = 0;
  private readonly maxBones: number;
  private readonly boneWidth: number;
  private boneTexture: WebGLTexture | null = null;
  private boneHighWater = 1;
  private geometryBoneCount = 1;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private geometry: GeometryResources = NO_GEOMETRY;
  private locations: ProgramLocations | null = null;

  private parts: readonly WebGL2Backend[] | null = null;
  private partSources = new Map<GeometryBuffers, WebGL2Backend>();
  private lastBuffers: GeometryBuffers | null = null;
  private lastFrame: RenderFrame | null = null;
  private vertexCount = 0;
  private lastBackingWidth = 0;
  private lastBackingHeight = 0;
  private contextRevision = 0;
  private sizeRevision = 0;
  private available = true;
  private disposed = false;

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextRevision++;
    this.available = false;
    // Lost-context handles cannot be deleted against a later restored context.
    this.releaseResources();
  };

  private readonly handleContextRestored = (): void => {
    if (this.disposed) return;
    try {
      this.releaseResources();
      this.createResources();
      this.applyState();
      if (!this.isPart) {
        this.canvas.width = this.lastBackingWidth;
        this.canvas.height = this.lastBackingHeight;
        if (this.lastBackingWidth > 0 && this.lastBackingHeight > 0) {
          this.gl.viewport(0, 0, this.lastBackingWidth, this.lastBackingHeight);
        }
      }
      if (this.lastBuffers !== null) {
        this.uploadData(this.lastBuffers);
      }
      this.checkError('RND-E003');
      this.available = true;
    } catch {
      this.releaseFailedInitialization();
      this.available = false;
    }
  };

  constructor(
    canvas: HTMLCanvasElement,
    options: WebGL2BackendOptions = {},
    private readonly isPart = false,
    sharedImages?: WebGL2Images,
    sharedEnvironment?: WebGL2Environment,
    sharedShadows?: WebGLShadows,
    sharedEffects?: WebGL2Effects,
    private readonly cull = options?.shaders === undefined,
    partPalette?: () => ShaderSources,
  ) {
    const shaders = validateOptions(options);
    const effects = rasterEffects(options);
    const profile = shadowOptions(options.shadows, options.shaders !== undefined);
    this.environment =
      sharedEnvironment ??
      (options.environmentMap === undefined
        ? undefined
        : new WebGL2Environment(options.environmentMap));
    const preview =
      !!this.environment ||
      !!effects?.mirror ||
      options.surfaceShader !== undefined ||
      options.materialPreview;
    this.images =
      sharedImages ??
      (options.images !== undefined || preview
        ? new WebGL2Images(
            options.images === undefined ? undefined : snapshotTextureImages(options.images),
            preview,
          )
        : undefined);
    const gl = canvas.getContext('webgl2');
    if (gl === null) {
      throw new RenderError('RND-E001', 'WebGL2 is not available on this canvas');
    }
    this.canvas = canvas;
    this.gl = gl;
    this.effects = sharedEffects ?? (effects ? new WebGL2Effects(gl, effects) : undefined);
    this.shadows = sharedShadows ?? (profile ? new WebGLShadows(gl, profile) : undefined);
    this.shaders = isPart
      ? shaders
      : this.shadows || effects?.mirror || options.surfaceShader !== undefined
        ? phongShaders(
            !!this.images,
            !!this.images?.preview && !this.environment,
            !!this.environment,
            this.shadows?.profile.mode,
            options.surfaceShader,
            effects,
          )
        : this.environment
          ? MAPPED_SHADERS
          : this.images?.preview
            ? PREVIEW_SHADERS
            : this.images
              ? IMAGE_SHADERS
              : shaders;
    this.paletteShaders = isPart
      ? partPalette
      : preview &&
          !this.environment &&
          !this.shadows &&
          options.images === undefined &&
          !options.shaders &&
          options.surfaceShader === undefined &&
          !effects?.post &&
          options.auxiliaryImages === undefined
        ? () => phongShaders(false, true, false, undefined, undefined, effects, true)
        : undefined;
    const textureLimit = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    if (!Number.isInteger(textureLimit) || textureLimit < 4)
      throw new RenderError('RND-E003', 'Invalid bone texture limit');
    this.boneWidth = Math.min(1024, Math.floor(textureLimit / 4) * 4);
    this.maxBones = Math.min(BONE_CAP, (this.boneWidth / 4) * textureLimit);
    this.lastBackingWidth = canvas.width;
    this.lastBackingHeight = canvas.height;
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost as EventListener);
    this.canvas.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored as EventListener,
    );

    try {
      this.createResources();
      this.applyState();
      this.checkError('RND-E003');
    } catch (error) {
      this.releaseFailedInitialization();
      this.canvas.removeEventListener('webglcontextlost', this.handleContextLost as EventListener);
      this.canvas.removeEventListener(
        'webglcontextrestored',
        this.handleContextRestored as EventListener,
      );
      if (error instanceof RenderError) throw error;
      throw new RenderError('RND-E003', `WebGL2 initialization failed: ${String(error)}`);
    }
  }

  getCapabilities(): BackendCapabilities {
    return {
      maxBones: this.maxBones,
      contractVersion: 1,
      technology: 'webgl2',
      mode: 'raster',
      supportedFeatures: this.shadows ? ['shadows'] : [],
      enabledFeatures: this.shadows ? ['shadows'] : [],
      supportedMaterialModels: this.images?.preview
        ? ['surface-v1']
        : this.images
          ? ['phong-basecolor']
          : [],
      ...(this.images?.images !== undefined ? { supportedMaterialTextures: true } : {}),
    };
  }

  resize(width: number, height: number, dpr: number): void {
    if (!this.isAvailable()) return;
    if (
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      !Number.isFinite(dpr) ||
      width <= 0 ||
      height <= 0 ||
      dpr <= 0
    ) {
      return;
    }
    const backingWidth = Math.round(width * dpr);
    const backingHeight = Math.round(height * dpr);
    if (backingWidth === 0 || backingHeight === 0) return;
    this.validateSize(backingWidth, backingHeight, 'RND-E008');
    if (backingWidth === this.lastBackingWidth && backingHeight === this.lastBackingHeight) return;
    const oldWidth = this.lastBackingWidth;
    const oldHeight = this.lastBackingHeight;
    try {
      this.canvas.width = backingWidth;
      this.canvas.height = backingHeight;
      if (this.canvas.width !== backingWidth || this.canvas.height !== backingHeight)
        throw new Error('Canvas rejected backing size');
      this.gl.viewport(0, 0, backingWidth, backingHeight);
      this.checkError('RND-E008');
    } catch (error) {
      // Keep accepted dimensions for recovery even if a lost device cannot roll back now.
      safely(() => {
        this.canvas.width = oldWidth;
      });
      safely(() => {
        this.canvas.height = oldHeight;
      });
      safely(() => this.gl.viewport(0, 0, oldWidth, oldHeight));
      if (this.lastFrame !== null && this.isAvailable())
        safely(() =>
          this.draw(this.lastFrame as RenderFrame, this.packBones(this.lastFrame?.bones)),
        );
      throw new RenderError('RND-E008', `Resize failed: ${String(error)}`);
    }
    this.lastBackingWidth = backingWidth;
    this.lastBackingHeight = backingHeight;
    this.sizeRevision++;
  }

  upload(buffers: GeometryBuffers): void {
    if (!this.isAvailable()) return;
    const snapshot = snapshotGeometry(buffers, this.lastBuffers, this.maxBones);
    assertMaterialSupport(snapshot, this.getCapabilities());
    if (snapshot === this.lastBuffers) return;
    if (this.environment) validateMappedGeometry(snapshot);
    const runs = this.images
      ? textureDrawRuns(
          snapshot,
          this.images.images ?? {},
          this.images.preview ? 'preview' : 'phong',
        )
      : [{ first: 0, count: snapshot.bones.length, texture: '', key: '' }];
    const visible = this.cull ? visibility(snapshot, runs) : () => runs;
    try {
      this.uploadData(snapshot, runs.length);
      this.checkError('RND-E008');
    } catch (error) {
      if (this.lastBuffers !== null)
        safely(() => this.uploadData(this.lastBuffers as GeometryBuffers));
      throw new RenderError('RND-E008', `Geometry submission failed: ${String(error)}`);
    }
    this.clearParts();
    this.visible = visible;
    this.lastRunCount = runs.length;
    this.lastBuffers = snapshot;
    this.vertexCount = snapshot.positions.length / 4;
    this.geometryBoneCount = requiredBones(snapshot.bones);
  }

  uploadParts(parts: readonly GeometryBuffers[]): void {
    if (!this.isAvailable()) return;
    if (!Array.isArray(parts)) throw new RenderError('RND-E008', 'Expected geometry parts array');
    const next = new Map<GeometryBuffers, WebGL2Backend>();
    try {
      for (const source of parts) {
        if (next.has(source)) continue;
        let part = this.partSources.get(source);
        if (!part) {
          part = new WebGL2Backend(
            this.canvas,
            { shaders: this.shaders },
            true,
            this.images,
            this.environment,
            this.shadows,
            this.effects,
            this.cull,
            this.paletteShaders,
          );
          next.set(source, part);
          part.upload(source);
        } else next.set(source, part);
      }
    } catch (error) {
      for (const [source, part] of next) if (!this.partSources.has(source)) part.dispose();
      throw error;
    }
    for (const [source, part] of this.partSources) if (!next.has(source)) part.dispose();
    this.partSources = next;
    this.parts = parts.map((source) => next.get(source) as WebGL2Backend);
    this.lastBuffers = null;
    this.visible = () => [];
    this.vertexCount = this.parts.reduce((sum, part) => sum + part.vertexCount, 0);
    this.geometryBoneCount = Math.max(1, ...this.parts.map((part) => part.geometryBoneCount));
  }

  private clearParts(): void {
    for (const part of this.partSources.values()) part.dispose();
    this.partSources.clear();
    this.parts = null;
  }

  render(frame: RenderFrame): void {
    if (!this.isAvailable()) return;
    const snapshot = snapshotFrame(frame, this.maxBones);
    if (
      this.effects ||
      this.environment ||
      this.shadows ||
      this.vertexCount > 0 ||
      this.parts !== null
    ) {
      try {
        this.draw(snapshot, this.packBones(snapshot.bones));
        this.checkError('RND-E008');
      } catch (error) {
        this.shadows?.invalidate();
        throw new RenderError('RND-E008', `Frame submission failed: ${String(error)}`);
      }
    }
    this.lastFrame = snapshot;
  }

  async capturePixels(width: number, height: number): Promise<Uint8Array> {
    if (!this.isAvailable())
      throw new RenderError('RND-E005', 'Renderer is unavailable for capture');
    this.validateSize(width, height, 'RND-E005');
    const rowBytes = width * 4;
    const byteLength = rowBytes * height;
    if (!Number.isSafeInteger(byteLength))
      throw new RenderError('RND-E005', 'Capture byte length is too large');
    // All GL commands/readback execute before yielding; later submissions cannot
    // change these accepted values or the returned pixels.
    const frame = this.lastFrame;
    const contextRevision = this.contextRevision;
    const sizeRevision = this.sizeRevision;
    const gl = this.gl;
    let pixels = new Uint8Array(0);
    let previousFramebuffer: WebGLFramebuffer | null = null;
    let previousViewport: Int32Array | null = null;
    let previousRenderbuffer: WebGLRenderbuffer | null = null;
    let framebuffer: WebGLFramebuffer | null = null;
    let color: WebGLRenderbuffer | null = null;
    let depth: WebGLRenderbuffer | null = null;
    let failure: unknown;
    const cleanup = (action: () => void): void => {
      try {
        action();
      } catch (error) {
        failure ??= error;
      }
    };
    try {
      previousFramebuffer = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
      previousViewport = gl.getParameter(gl.VIEWPORT) as Int32Array;
      previousRenderbuffer = gl.getParameter(gl.RENDERBUFFER_BINDING) as WebGLRenderbuffer | null;
      framebuffer = gl.createFramebuffer();
      color = gl.createRenderbuffer();
      depth = gl.createRenderbuffer();
      if (framebuffer === null || color === null || depth === null)
        throw new Error('Unable to allocate offscreen capture resources');
      pixels = new Uint8Array(byteLength);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.bindRenderbuffer(gl.RENDERBUFFER, color);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw new Error('Offscreen capture framebuffer is incomplete');
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (frame !== null && (this.effects || this.environment || this.vertexCount > 0))
        this.draw(frame, this.packBones(frame.bones));
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      this.checkError('RND-E005');
      if (!this.isAvailable() || contextRevision !== this.contextRevision)
        throw new Error('Renderer became unavailable during capture');
    } catch (error) {
      failure = error;
    } finally {
      cleanup(() => gl.bindFramebuffer(gl.FRAMEBUFFER, previousFramebuffer));
      cleanup(() => gl.bindRenderbuffer(gl.RENDERBUFFER, previousRenderbuffer));
      if (sizeRevision !== this.sizeRevision)
        cleanup(() => gl.viewport(0, 0, this.lastBackingWidth, this.lastBackingHeight));
      else if (previousViewport !== null) {
        const viewport = previousViewport;
        cleanup(() =>
          gl.viewport(viewport[0] ?? 0, viewport[1] ?? 0, viewport[2] ?? 0, viewport[3] ?? 0),
        );
      }
      if (framebuffer !== null) {
        const resource = framebuffer;
        cleanup(() => gl.deleteFramebuffer(resource));
      }
      if (color !== null) {
        const resource = color;
        cleanup(() => gl.deleteRenderbuffer(resource));
      }
      if (depth !== null) {
        const resource = depth;
        cleanup(() => gl.deleteRenderbuffer(resource));
      }
    }
    if (failure !== undefined) {
      this.shadows?.invalidate();
      throw new RenderError('RND-E005', `Offscreen capture failed: ${String(failure)}`);
    }
    try {
      return flipRows(pixels, rowBytes, height);
    } catch (error) {
      throw new RenderError('RND-E005', `Capture row allocation failed: ${String(error)}`);
    }
  }

  isAvailable(): boolean {
    return (
      this.available && !this.disposed && (this.parts?.every((part) => part.isAvailable()) ?? true)
    );
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearParts();
    this.contextRevision++;
    this.available = false;
    safely(() =>
      this.canvas.removeEventListener('webglcontextlost', this.handleContextLost as EventListener),
    );
    safely(() =>
      this.canvas.removeEventListener(
        'webglcontextrestored',
        this.handleContextRestored as EventListener,
      ),
    );
    this.releaseResources();
    this.lastBuffers = null;
    this.visible = () => [];
    this.lastFrame = null;
    this.vertexCount = 0;
  }

  private uploadBones(packedBones: Float32Array) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.boneTexture);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      this.boneWidth,
      packedBones.length / (this.boneWidth * 4),
      gl.RGBA,
      gl.FLOAT,
      packedBones,
    );
  }

  private draw(frame: RenderFrame, packedBones: Float32Array): void {
    const gl = this.gl;
    const inverse = this.environment && validateMappedFrame(frame);
    if (this.shadows && this.vertexCount === 0) this.shadows.invalidate();
    else if (this.shadows) {
      const parts = this.parts ?? [this];
      this.uploadBones(packedBones);
      this.shadows.update(
        frame,
        parts.flatMap((part) => (part.lastBuffers ? [part.lastBuffers] : [])),
        (range) => {
          const part = parts[range.part] as WebGL2Backend;
          gl.bindVertexArray(part.vao);
          gl.drawArrays(gl.TRIANGLES, range.first, range.count);
        },
      );
    }
    const scene = (current: RenderFrame) => {
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (inverse) this.environment?.drawSky(gl, inverse);
      this.drawScene(current, packedBones);
    };
    if (this.effects) this.effects.draw(frame, scene);
    else scene(frame);
  }

  private drawScene(frame: RenderFrame, packedBones: Float32Array) {
    const gl = this.gl;
    if (this.vertexCount === 0) return;
    if (this.parts?.length) {
      for (const part of this.parts) part.drawScene(frame, part.packBones(frame.bones));
      return;
    }
    const active = this.packed ? this.paletteProgram : null;
    const locations = active?.locations ?? this.locations;
    const program = active?.program ?? this.program;
    if (!locations || !program || !this.vao) return;
    gl.useProgram(program);
    gl.bindVertexArray(this.vao);

    if (locations.uniforms.environment) this.environment?.bind(gl, locations.uniforms.environment);
    const magnitude = this.environment ? Math.max(...frame.viewProjection.map(Math.abs)) : 1;
    const projection = this.environment
      ? frame.viewProjection.map((v) => v / magnitude)
      : frame.viewProjection;
    gl.uniformMatrix4fv(locations.uniforms.projection, false, projection);
    this.shadows?.bind(program);
    this.effects?.bindScene(program);
    if (!this.shadows || this.isPart) this.uploadBones(packedBones);
    gl.uniform1i(locations.uniforms.bones, 0);

    const camera = frame.cameraPosition ?? [0, 0, 0];
    gl.uniform3f(locations.uniforms.camera, camera[0], camera[1], camera[2]);

    const lights = (frame.lights ?? []).slice(0, MAX_LIGHTS);
    const lightPositions = new Float32Array(MAX_LIGHTS * 3);
    const lightColors = new Float32Array(MAX_LIGHTS * 3);
    lights.forEach((light, index) => {
      lightPositions.set(light.position, index * 3);
      lightColors.set(light.color, index * 3);
    });
    gl.uniform3fv(locations.uniforms.lightPosition, lightPositions);
    gl.uniform3fv(locations.uniforms.lightColor, lightColors);
    gl.uniform1i(locations.uniforms.lightCount, lights.length);
    if (locations.uniforms.time !== null) gl.uniform1f(locations.uniforms.time, frame.time ?? 0);

    if (frame.shaderInputs && locations.uniforms.inputs !== null)
      gl.uniform4fv(locations.uniforms.inputs, frame.shaderInputs);
    const runs = this.visible(projection, frame.bones);
    if (active) drawPalette(gl, runs);
    else if (this.images && locations.uniforms.images)
      this.images.draw(gl, locations.uniforms.images, runs);
    else for (const run of runs) gl.drawArrays(gl.TRIANGLES, run.first, run.count);
  }

  private createResources(): void {
    const program = this.linkProgram(this.shaders.vertex, this.shaders.fragment);
    this.program = program;
    this.locations = this.locateContract(program);
    this.createGeometryResources();
    const gl = this.gl;
    if (!this.isPart) {
      this.effects?.create((v, f) => this.linkProgram(v, f));
      this.shadows?.create((v, f) => this.linkProgram(v, f));
      this.images?.create(gl);
      this.environment?.create(gl, (v, f) => this.linkProgram(v, f));
    }
    this.boneTexture = gl.createTexture();
    if (!this.boneTexture) throw new RenderError('RND-E003', 'Unable to allocate bone texture');
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.boneTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA32F,
      this.boneWidth,
      Math.ceil(this.maxBones / (this.boneWidth / 4)),
      0,
      gl.RGBA,
      gl.FLOAT,
      null,
    );
  }

  private applyState(): void {
    const gl = this.gl;
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
  }

  private linkProgram(
    vertexSource: string,
    fragmentSource: string,
    shared?: AttributeLocations,
  ): WebGLProgram {
    const gl = this.gl;
    const vertex = this.compileShader(gl.VERTEX_SHADER, vertexSource);
    let fragment: WebGLShader;
    try {
      fragment = this.compileShader(gl.FRAGMENT_SHADER, fragmentSource);
    } catch (error) {
      gl.deleteShader(vertex);
      throw error;
    }

    let program: WebGLProgram | null = null;
    try {
      program = gl.createProgram();
      if (program === null) {
        throw new RenderError('RND-E003', 'Unable to create a WebGL program');
      }
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      if (shared) {
        // Share the ordinary VAO. Only the integer component count changes.
        gl.bindAttribLocation(program, shared.position, 'aPosition');
        gl.bindAttribLocation(program, shared.normal, 'aNormal');
        gl.bindAttribLocation(program, shared.color, 'aColor');
        gl.bindAttribLocation(program, shared.weight, 'aWeight');
        gl.bindAttribLocation(program, shared.bone, 'aBone');
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(program) ?? '';
        throw new RenderError('RND-E002', `Shader link failed: ${log}`, log);
      }
      return program;
    } catch (error) {
      if (program !== null) gl.deleteProgram(program);
      throw error;
    } finally {
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
    }
  }

  private compileShader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type);
    if (shader === null) {
      throw new RenderError('RND-E003', 'Unable to create a WebGL shader');
    }
    try {
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader) ?? '';
        throw new RenderError('RND-E002', `Shader compile failed: ${log}`, log);
      }
      return shader;
    } catch (error) {
      safely(() => gl.deleteShader(shader));
      throw error;
    }
  }

  private locateContract(program: WebGLProgram, palette = false): ProgramLocations {
    const gl = this.gl;
    const attribute = (name: string): number => {
      const location = gl.getAttribLocation(program, name);
      if (location < 0) {
        throw new RenderError('RND-E003', `Missing shader attribute ${name}`);
      }
      return location;
    };
    const uniform = (name: string): WebGLUniformLocation => {
      const location = gl.getUniformLocation(program, name);
      if (location === null) {
        throw new RenderError('RND-E003', `Missing shader uniform ${name}`);
      }
      return location;
    };

    const time = gl.getUniformLocation(program, 'uTime');
    if (time !== null) {
      const index = gl.getUniformIndices(program, ['uTime'])?.[0];
      const info =
        index === undefined || index === gl.INVALID_INDEX
          ? null
          : gl.getActiveUniform(program, index);
      if (info?.name !== 'uTime' || info.type !== gl.FLOAT || info.size !== 1)
        throw new RenderError('RND-E003', 'Expected uniform float uTime');
    }
    return {
      attributes: {
        position: attribute('aPosition'),
        normal: attribute('aNormal'),
        weight: attribute('aWeight'),
        color: attribute('aColor'),
        bone: attribute('aBone'),
      },
      uniforms: {
        ...(this.environment ? { environment: locateEnvironment(uniform) } : {}),
        ...(this.images && !palette
          ? {
              images: {
                ...(this.images.preview
                  ? { emissionMetal: uniform('uEmissionMetal'), surface: uniform('uSurface') }
                  : {}),
                image: uniform('uMaterialImage'),
                mode: uniform('uMaterialMode'),
                base: uniform('uBaseColor'),
                transform: uniform('uUVTransform'),
              },
            }
          : {}),
        time,
        inputs: gl.getUniformLocation(program, 'modelerInputs[0]'),
        projection: uniform('uPMatrix'),
        bones: uniform('uBoneTexture'),
        camera: uniform('uCameraPos'),
        lightPosition: uniform('uLightPosition'),
        lightColor: uniform('uLightColor'),
        lightCount: uniform('uLightCount'),
      },
    };
  }

  private createGeometryResources(): void {
    const gl = this.gl;
    const locations = this.locations;
    if (locations === null) {
      throw new RenderError('RND-E003', 'Shader locations are unavailable');
    }
    const vao = gl.createVertexArray();
    if (vao === null) {
      throw new RenderError('RND-E003', 'Unable to create a vertex array');
    }
    this.vao = vao;
    gl.bindVertexArray(vao);

    this.geometry = {
      ...NO_GEOMETRY,
      positions: this.createAttribute(locations.attributes.position, 4, gl.FLOAT, false),
    };
    this.geometry = {
      ...this.geometry,
      normals: this.createAttribute(locations.attributes.normal, 3, gl.FLOAT, false),
    };
    this.geometry = {
      ...this.geometry,
      colors: this.createAttribute(locations.attributes.color, 4, gl.FLOAT, false),
    };
    this.geometry = {
      ...this.geometry,
      weights: this.createAttribute(locations.attributes.weight, 4, gl.FLOAT, false),
    };
    this.geometry = {
      ...this.geometry,
      bones: this.createAttribute(locations.attributes.bone, 1, gl.UNSIGNED_SHORT, true),
    };

    gl.bindVertexArray(null);
  }

  private createAttribute(
    location: number,
    size: number,
    type: number,
    integer: boolean,
  ): WebGLBuffer {
    const gl = this.gl;
    const buffer = gl.createBuffer();
    if (buffer === null) {
      throw new RenderError('RND-E003', 'Unable to create a vertex buffer');
    }
    try {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(location);
      if (integer) gl.vertexAttribIPointer(location, size, type, 0, 0);
      else gl.vertexAttribPointer(location, size, type, false, 0, 0);
      return buffer;
    } catch (error) {
      safely(() => gl.deleteBuffer(buffer));
      throw error;
    }
  }

  private preparePalette() {
    if (this.paletteProgram !== undefined) return this.paletteProgram;
    if (!this.paletteShaders || !this.locations) return null;
    const gl = this.gl;
    // Isolate only errors from the optional attempt.
    this.checkError('RND-E008');
    let program: WebGLProgram | undefined;
    try {
      const source = this.paletteShaders();
      program = this.linkProgram(source.vertex, source.fragment, this.locations.attributes);
      const locations = this.locateContract(program, true);
      const table = gl.getUniformLocation(program, 'uPalette');
      const mode = gl.getUniformLocation(program, 'uMaterialMode');
      if (!table || !mode) throw new RenderError('RND-E003', 'Missing palette uniforms');
      this.checkError('RND-E003');
      this.paletteProgram = { program, locations, table, mode };
    } catch {
      if (program) gl.deleteProgram(program);
      this.drainErrors();
      this.paletteProgram = null;
    }
    return this.paletteProgram;
  }

  private uploadData(buffers: GeometryBuffers, runCount = this.lastRunCount): void {
    const data =
      this.paletteShaders && this.paletteProgram !== null
        ? packPalette(buffers, runCount)
        : undefined;
    const variant = data ? this.preparePalette() : null;

    this.uploadBuffer(this.geometry.positions, buffers.positions);
    this.uploadBuffer(this.geometry.normals, buffers.normals);
    this.uploadBuffer(this.geometry.colors, buffers.colors);
    this.uploadBuffer(this.geometry.weights, buffers.weights);
    const gl = this.gl;
    this.uploadBuffer(this.geometry.bones, variant && data ? data.pairs : buffers.bones);
    if (this.packed !== !!variant && this.locations) {
      gl.bindVertexArray(this.vao);
      gl.vertexAttribIPointer(
        this.locations.attributes.bone,
        variant ? 2 : 1,
        gl.UNSIGNED_SHORT,
        variant ? 4 : 0,
        0,
      );
      gl.bindVertexArray(null);
      this.packed = !!variant;
    }
    if (variant && data) {
      gl.useProgram(variant.program);
      gl.uniform1i(variant.mode, 1);
      gl.uniform4fv(variant.table, data.table);
    }
  }

  private uploadBuffer(buffer: WebGLBuffer | null, data: ArrayBufferView): void {
    if (buffer === null) {
      throw new RenderError('RND-E003', 'Geometry buffers are unavailable');
    }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  }

  private packBones(bones: readonly Float32Array[] | undefined): Float32Array {
    this.boneHighWater = Math.max(this.boneHighWater, this.geometryBoneCount, bones?.length ?? 0);
    const perRow = this.boneWidth / 4;
    return packedBones(bones, Math.ceil(this.boneHighWater / perRow) * perRow);
  }

  private validateSize(width: number, height: number, code: string): void {
    const gl = this.gl;
    if (
      !Number.isSafeInteger(width) ||
      !Number.isSafeInteger(height) ||
      width <= 0 ||
      height <= 0 ||
      width > 0x7fffffff ||
      height > 0x7fffffff
    )
      throw new RenderError(code, `Invalid target size ${width}x${height}`);
    try {
      this.effects?.validateSize(width, height);
      const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
      const max = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number;
      if (width > Math.min(viewport[0] ?? 0, max) || height > Math.min(viewport[1] ?? 0, max))
        throw new Error('Target exceeds device limits');
    } catch (error) {
      throw new RenderError(code, `Unsupported target size: ${String(error)}`);
    }
  }

  private checkError(code: string): void {
    const error = this.gl.getError();
    if (error !== this.gl.NO_ERROR)
      throw new RenderError(code, `WebGL error 0x${error.toString(16)}`);
  }

  private releaseFailedInitialization(): void {
    this.releaseResources();
    // An incomplete shadow framebuffer can throw before checkError consumes
    // the allocation error. The next backend can reuse this same context.
    if (this.shadows || this.effects) this.drainErrors();
  }

  private drainErrors(): void {
    safely(() => {
      for (let i = 0; i < 8; i++) {
        if (this.gl.getError() === this.gl.NO_ERROR) break;
      }
    });
  }

  private releaseResources(): void {
    const gl = this.gl;
    const geometry = this.geometry;
    const program = this.program;
    const vao = this.vao;
    const palette = this.paletteProgram;
    this.paletteProgram = undefined;
    this.packed = false;
    if (palette) safely(() => gl.deleteProgram(palette.program));
    this.geometry = NO_GEOMETRY;
    this.program = null;
    this.vao = null;
    this.locations = null;
    if (!this.isPart) {
      this.effects?.release();
      this.shadows?.release();
      this.images?.release(gl);
      this.environment?.release(gl);
    }
    const texture = this.boneTexture;
    this.boneTexture = null;
    if (texture !== null) safely(() => gl.deleteTexture(texture));
    for (const buffer of Object.values(geometry))
      if (buffer !== null) safely(() => gl.deleteBuffer(buffer));
    if (program !== null) safely(() => gl.deleteProgram(program));
    if (vao !== null) safely(() => gl.deleteVertexArray(vao));
  }
}

function safely(action: () => void): void {
  try {
    action();
  } catch {
    /* Cleanup/recovery must continue on device failure. */
  }
}

function flipRows(pixels: Uint8Array, rowBytes: number, height: number): Uint8Array {
  const flipped = new Uint8Array(pixels.length);
  for (let row = 0; row < height; row++) {
    const source = (height - 1 - row) * rowBytes;
    flipped.set(pixels.subarray(source, source + rowBytes), row * rowBytes);
  }
  return flipped;
}

export function createWebGL2Backend(
  canvas: HTMLCanvasElement,
  options?: WebGL2BackendOptions,
): DescribedRenderBackend {
  return new WebGL2Backend(canvas, options);
}
