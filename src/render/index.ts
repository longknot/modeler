import type { GeometryBuffers } from '../geometry/index.js';
import { DEFAULT_SHADERS } from './shaders.js';
import {
  BONE_CAP,
  MAX_LIGHTS,
  type RenderBackend,
  RenderError,
  type RenderFrame,
  type ShaderSources,
  type WebGL2BackendOptions,
} from './types.js';

export {
  BONE_CAP,
  MAX_LIGHTS,
  RenderError,
  type RenderBackend,
  type RenderFrame,
  type RenderLight,
  type ShaderSources,
  type WebGL2BackendOptions,
} from './types.js';
export { DEFAULT_SHADERS } from './shaders.js';

interface AttributeLocations {
  readonly position: number;
  readonly normal: number;
  readonly weight: number;
  readonly color: number;
  readonly bone: number;
}

interface UniformLocations {
  readonly projection: WebGLUniformLocation;
  readonly bones: WebGLUniformLocation;
  readonly camera: WebGLUniformLocation;
  readonly lightPosition: WebGLUniformLocation;
  readonly lightColor: WebGLUniformLocation;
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

class WebGL2Backend implements RenderBackend {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly shaders: ShaderSources;

  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private geometry: GeometryResources = NO_GEOMETRY;
  private locations: ProgramLocations | null = null;

  private lastBuffers: GeometryBuffers | null = null;
  private lastFrame: RenderFrame | null = null;
  private vertexCount = 0;
  private lastBackingWidth = 0;
  private lastBackingHeight = 0;
  private available = true;
  private disposed = false;

  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.available = false;
  };

  private readonly handleContextRestored = (): void => {
    if (this.disposed) return;
    try {
      this.releaseResources();
      this.createResources();
      this.applyState();
      if (this.lastBackingWidth > 0 && this.lastBackingHeight > 0) {
        this.gl.viewport(0, 0, this.lastBackingWidth, this.lastBackingHeight);
      }
      if (this.lastBuffers !== null) {
        this.uploadData(this.lastBuffers);
      }
      this.available = true;
    } catch {
      this.available = false;
    }
  };

  constructor(canvas: HTMLCanvasElement, options: WebGL2BackendOptions = {}) {
    const gl = canvas.getContext('webgl2');
    if (gl === null) {
      throw new RenderError('RND-E001', 'WebGL2 is not available on this canvas');
    }
    this.canvas = canvas;
    this.gl = gl;
    this.shaders = options.shaders ?? DEFAULT_SHADERS;
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost as EventListener);
    this.canvas.addEventListener(
      'webglcontextrestored',
      this.handleContextRestored as EventListener,
    );

    try {
      this.createResources();
      this.applyState();
    } catch (error) {
      this.releaseResources();
      this.canvas.removeEventListener('webglcontextlost', this.handleContextLost as EventListener);
      this.canvas.removeEventListener(
        'webglcontextrestored',
        this.handleContextRestored as EventListener,
      );
      throw error;
    }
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
    if (backingWidth === this.lastBackingWidth && backingHeight === this.lastBackingHeight) {
      return;
    }
    this.canvas.width = backingWidth;
    this.canvas.height = backingHeight;
    this.lastBackingWidth = backingWidth;
    this.lastBackingHeight = backingHeight;
    this.gl.viewport(0, 0, backingWidth, backingHeight);
  }

  upload(buffers: GeometryBuffers): void {
    if (!this.isAvailable()) return;
    validateBones(buffers.bones);
    this.uploadData(buffers);
    this.lastBuffers = buffers;
    this.vertexCount = buffers.positions.length / 4;
  }

  render(frame: RenderFrame): void {
    if (!this.isAvailable()) return;
    const packedBones = packBones(frame.bones);
    this.lastFrame = snapshotFrame(frame);
    if (this.lastBuffers === null || this.vertexCount <= 0) return;
    this.draw(frame, packedBones);
  }

  async capturePixels(width: number, height: number): Promise<Uint8Array> {
    if (
      !Number.isSafeInteger(width) ||
      !Number.isSafeInteger(height) ||
      width <= 0 ||
      height <= 0
    ) {
      throw new RenderError('RND-E005', `Invalid capture size ${width}x${height}`);
    }
    const rowBytes = width * 4;
    const byteLength = rowBytes * height;
    if (!Number.isSafeInteger(byteLength)) {
      throw new RenderError('RND-E005', `Capture size ${width}x${height} is too large`);
    }
    if (!this.isAvailable()) {
      throw new RenderError('RND-E005', 'Renderer is unavailable for capture');
    }

    const gl = this.gl;
    let pixels = new Uint8Array(0);
    const previousFramebuffer = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const previousViewport = gl.getParameter(gl.VIEWPORT) as Int32Array;

    let framebuffer: WebGLFramebuffer | null = null;
    let color: WebGLRenderbuffer | null = null;
    let depth: WebGLRenderbuffer | null = null;
    try {
      framebuffer = gl.createFramebuffer();
      color = gl.createRenderbuffer();
      depth = gl.createRenderbuffer();
      if (framebuffer === null || color === null || depth === null) {
        throw new RenderError('RND-E005', 'Unable to allocate offscreen capture resources');
      }
      pixels = new Uint8Array(byteLength);

      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.bindRenderbuffer(gl.RENDERBUFFER, color);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);

      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        throw new RenderError('RND-E005', 'Offscreen capture framebuffer is incomplete');
      }

      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (this.lastFrame !== null) {
        this.draw(this.lastFrame, packBones(this.lastFrame.bones));
      }
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    } catch (error) {
      if (error instanceof RenderError) throw error;
      throw new RenderError(
        'RND-E005',
        `Offscreen capture failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      gl.bindFramebuffer(gl.FRAMEBUFFER, previousFramebuffer);
      gl.viewport(
        previousViewport[0] ?? 0,
        previousViewport[1] ?? 0,
        previousViewport[2] ?? 0,
        previousViewport[3] ?? 0,
      );
      if (framebuffer !== null) gl.deleteFramebuffer(framebuffer);
      if (color !== null) gl.deleteRenderbuffer(color);
      if (depth !== null) gl.deleteRenderbuffer(depth);
    }

    return flipRows(pixels, rowBytes, height);
  }

  isAvailable(): boolean {
    return this.available && !this.disposed;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.available = false;
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost as EventListener);
    this.canvas.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestored as EventListener,
    );
    this.releaseResources();
    this.lastBuffers = null;
    this.lastFrame = null;
    this.vertexCount = 0;
  }

  private draw(frame: RenderFrame, packedBones: Float32Array): void {
    const locations = this.locations;
    if (locations === null || this.program === null || this.vao === null) return;

    const gl = this.gl;
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    gl.uniformMatrix4fv(locations.uniforms.projection, false, frame.viewProjection);
    gl.uniformMatrix4fv(locations.uniforms.bones, false, packedBones);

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

    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, this.vertexCount);
  }

  private createResources(): void {
    const program = this.linkProgram(this.shaders.vertex, this.shaders.fragment);
    this.program = program;
    this.locations = this.locateContract(program);
    this.createGeometryResources();
  }

  private applyState(): void {
    const gl = this.gl;
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
  }

  private linkProgram(vertexSource: string, fragmentSource: string): WebGLProgram {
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
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) ?? '';
      gl.deleteShader(shader);
      throw new RenderError('RND-E002', `Shader compile failed: ${log}`, log);
    }
    return shader;
  }

  private locateContract(program: WebGLProgram): ProgramLocations {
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

    return {
      attributes: {
        position: attribute('aPosition'),
        normal: attribute('aNormal'),
        weight: attribute('aWeight'),
        color: attribute('aColor'),
        bone: attribute('aBone'),
      },
      uniforms: {
        projection: uniform('uPMatrix'),
        bones: uniform('uBoneMatrix'),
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
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(location);
    if (integer) {
      gl.vertexAttribIPointer(location, size, type, 0, 0);
    } else {
      gl.vertexAttribPointer(location, size, type, false, 0, 0);
    }
    return buffer;
  }

  private uploadData(buffers: GeometryBuffers): void {
    this.uploadBuffer(this.geometry.positions, buffers.positions);
    this.uploadBuffer(this.geometry.normals, buffers.normals);
    this.uploadBuffer(this.geometry.colors, buffers.colors);
    this.uploadBuffer(this.geometry.weights, buffers.weights);
    this.uploadBuffer(this.geometry.bones, buffers.bones);
  }

  private uploadBuffer(buffer: WebGLBuffer | null, data: ArrayBufferView): void {
    if (buffer === null) {
      throw new RenderError('RND-E003', 'Geometry buffers are unavailable');
    }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  }

  private releaseResources(): void {
    const gl = this.gl;
    for (const buffer of Object.values(this.geometry)) {
      if (buffer !== null) gl.deleteBuffer(buffer);
    }
    if (this.program !== null) gl.deleteProgram(this.program);
    if (this.vao !== null) gl.deleteVertexArray(this.vao);
    this.geometry = NO_GEOMETRY;
    this.program = null;
    this.vao = null;
    this.locations = null;
  }
}

function snapshotFrame(frame: RenderFrame): RenderFrame {
  return {
    viewProjection: Float32Array.from(frame.viewProjection),
    ...(frame.bones === undefined
      ? {}
      : { bones: frame.bones.map((matrix) => Float32Array.from(matrix)) }),
    ...(frame.cameraPosition === undefined
      ? {}
      : { cameraPosition: [...frame.cameraPosition] as const }),
    ...(frame.lights === undefined
      ? {}
      : {
          lights: frame.lights.map((light) => ({
            position: [...light.position] as const,
            color: [...light.color] as const,
          })),
        }),
  };
}

function flipRows(pixels: Uint8Array, rowBytes: number, height: number): Uint8Array {
  const flipped = new Uint8Array(pixels.length);
  for (let row = 0; row < height; row++) {
    const source = (height - 1 - row) * rowBytes;
    flipped.set(pixels.subarray(source, source + rowBytes), row * rowBytes);
  }
  return flipped;
}

function validateBones(bones: Uint16Array): void {
  for (const bone of bones) {
    if (bone >= BONE_CAP) {
      throw new RenderError('RND-E004', `Bone index ${bone} exceeds the ${BONE_CAP}-bone cap`);
    }
  }
}

function packBones(bones: readonly Float32Array[] | undefined): Float32Array {
  if (bones === undefined) return new Float32Array(BONE_CAP * 16);
  if (bones.length > BONE_CAP) {
    throw new RenderError(
      'RND-E004',
      `Bone count ${bones.length} exceeds the ${BONE_CAP}-bone cap`,
    );
  }
  const packed = new Float32Array(BONE_CAP * 16);
  bones.forEach((matrix, index) => {
    if (matrix.length !== 16) {
      throw new RenderError('RND-E004', `Bone matrix ${index} must have 16 elements`);
    }
    packed.set(matrix, index * 16);
  });
  return packed;
}

export function createWebGL2Backend(
  canvas: HTMLCanvasElement,
  options?: WebGL2BackendOptions,
): RenderBackend {
  return new WebGL2Backend(canvas, options ?? {});
}
