import type { GeometryBuffers } from '../../../src/geometry/index.js';

export interface FakeCall {
  readonly name: string;
  readonly args: readonly unknown[];
}

let nextId = 1;

function object(kind: string): { readonly kind: string; readonly id: number } {
  return { kind, id: nextId++ };
}

export class FakeGL {
  readonly MAX_TEXTURE_SIZE = 0x0d33;
  readonly TEXTURE0 = 0x84c0;
  readonly TEXTURE1 = 0x84c1;
  readonly SRGB8_ALPHA8 = 0x8c43;
  readonly REPEAT = 0x2901;
  readonly LINEAR = 0x2601;
  readonly LINEAR_MIPMAP_LINEAR = 0x2703;
  readonly NEAREST_MIPMAP_NEAREST = 0x2700;
  uniform4f(...args: unknown[]): void {
    this.record('uniform4f', ...args);
  }
  readonly TEXTURE_2D = 0x0de1;
  readonly RGBA32F = 0x8814;
  readonly TEXTURE_MIN_FILTER = 0x2801;
  readonly TEXTURE_MAG_FILTER = 0x2800;
  readonly TEXTURE_WRAP_S = 0x2802;
  readonly TEXTURE_WRAP_T = 0x2803;
  readonly NEAREST = 0x2600;
  readonly CLAMP_TO_EDGE = 0x812f;
  maxTextureSize = 4096;
  createdTextures = 0;
  deletedTextures = 0;
  readonly boneTexels: Float32Array[] = [];
  createTexture(): object {
    this.createdTextures++;
    this.record('createTexture');
    return object('texture');
  }
  deleteTexture(texture: object): void {
    this.deletedTextures++;
    this.record('deleteTexture', texture);
  }
  activeTexture(unit: number): void {
    this.record('activeTexture', unit);
  }
  bindTexture(target: number, texture: object | null): void {
    this.record('bindTexture', target, texture);
  }
  texParameteri(...args: unknown[]): void {
    this.record('texParameteri', ...args);
  }
  texImage2D(...args: unknown[]): void {
    this.record('texImage2D', ...args);
  }
  texSubImage2D(...args: unknown[]): void {
    this.record('texSubImage2D', ...args);
    const data = args[8];
    if (data instanceof Float32Array) this.boneTexels.push(data.slice());
  }

  readonly VERTEX_SHADER = 0x8b31;
  readonly FRAGMENT_SHADER = 0x8b30;
  readonly COMPILE_STATUS = 0x8b81;
  readonly LINK_STATUS = 0x8b82;
  readonly ARRAY_BUFFER = 0x8892;
  readonly ELEMENT_ARRAY_BUFFER = 0x8893;
  readonly STATIC_DRAW = 0x88e4;
  readonly FLOAT = 0x1406;
  readonly UNSIGNED_SHORT = 0x1403;
  readonly TRIANGLES = 0x0004;
  readonly COLOR_BUFFER_BIT = 0x4000;
  readonly DEPTH_BUFFER_BIT = 0x0100;
  readonly DEPTH_TEST = 0x0b71;
  readonly LEQUAL = 0x0203;
  readonly CULL_FACE = 0x0b44;
  readonly BACK = 0x0405;
  readonly FRAMEBUFFER = 0x8d40;
  readonly RENDERBUFFER = 0x8d41;
  readonly RGBA8 = 0x8058;
  readonly DEPTH_COMPONENT16 = 0x81a5;
  readonly COLOR_ATTACHMENT0 = 0x8ce0;
  readonly DEPTH_ATTACHMENT = 0x8d00;
  readonly FRAMEBUFFER_COMPLETE = 0x8cd5;
  readonly FRAMEBUFFER_BINDING = 0x8ca6;
  readonly VIEWPORT = 0x0ba2;
  readonly MAX_VIEWPORT_DIMS = 0x0d3a;
  readonly MAX_RENDERBUFFER_SIZE = 0x84e8;
  readonly NO_ERROR = 0;
  error = 0;
  readonly RGBA = 0x1908;
  readonly UNSIGNED_BYTE = 0x1401;

  readonly calls: FakeCall[] = [];
  readonly shaderSources: string[] = [];
  readonly programLogs: string[] = [];
  readonly draws: Array<{ readonly mode: number; readonly first: number; readonly count: number }> =
    [];
  readonly drawFramebufferBindings: Array<object | null> = [];
  readonly uniformMatrices: Float32Array[] = [];
  readonly uniforms: Array<{ readonly name: string; readonly value: unknown }> = [];
  readonly buffers: Array<{ readonly kind: string; readonly id: number }> = [];
  readonly vaos: Array<{ readonly kind: string; readonly id: number }> = [];
  readonly viewports: Array<readonly [number, number, number, number]> = [];

  compileStatus = true;
  readonly compileFailures = new Set<number>();
  linkStatus = true;
  compileLog = 'fake compile failure';
  linkLog = 'fake link failure';
  missing = new Set<string>();

  createdShaders = 0;
  deletedShaders = 0;
  createdPrograms = 0;
  deletedPrograms = 0;
  createdBuffers = 0;
  deletedBuffers = 0;
  createdVaos = 0;
  deletedVaos = 0;
  createdFramebuffers = 0;
  deletedFramebuffers = 0;
  createdRenderbuffers = 0;
  deletedRenderbuffers = 0;
  drawElementsCalls = 0;
  clearCalls = 0;
  enabled = new Set<number>();
  boundFramebuffer: object | null = null;
  viewportValue: [number, number, number, number] = [0, 0, 0, 0];
  framebufferStatus = this.FRAMEBUFFER_COMPLETE;
  readPixelsCalls: Array<{
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
    readonly format: number;
    readonly type: number;
  }> = [];
  readonly renderbufferStorageCalls: Array<{
    readonly target: number;
    readonly format: number;
    readonly width: number;
    readonly height: number;
  }> = [];
  readonly framebufferRenderbufferCalls: Array<{
    readonly target: number;
    readonly attachment: number;
    readonly renderbufferTarget: number;
    readonly renderbuffer: object | null;
  }> = [];
  readPixelsImpl: ((pixels: Uint8Array, width: number, height: number) => void) | undefined;

  record(name: string, ...args: unknown[]): void {
    this.calls.push({ name, args });
  }

  createShader(type: number): object {
    this.record('createShader', type);
    this.createdShaders++;
    return object(`shader:${type}`);
  }

  shaderSource(shader: object, source: string): void {
    this.record('shaderSource', shader, source);
    this.shaderSources.push(source);
  }

  compileShader(shader: object): void {
    this.record('compileShader', shader);
  }

  getShaderParameter(shader: object, pname: number): boolean {
    this.record('getShaderParameter', pname);
    const kind = (shader as { readonly kind?: string }).kind ?? '';
    for (const type of this.compileFailures) {
      if (kind === `shader:${type}`) return false;
    }
    return this.compileStatus;
  }

  getShaderInfoLog(_shader: object): string {
    this.record('getShaderInfoLog');
    return this.compileLog;
  }

  deleteShader(shader: object): void {
    this.record('deleteShader', shader);
    this.deletedShaders++;
  }

  createProgram(): object {
    this.record('createProgram');
    this.createdPrograms++;
    return object('program');
  }

  attachShader(program: object, shader: object): void {
    this.record('attachShader', program, shader);
  }

  linkProgram(program: object): void {
    this.record('linkProgram', program);
  }

  getProgramParameter(_program: object, pname: number): boolean {
    this.record('getProgramParameter', pname);
    return this.linkStatus;
  }

  getProgramInfoLog(_program: object): string {
    this.record('getProgramInfoLog');
    return this.linkLog;
  }

  deleteProgram(program: object): void {
    this.record('deleteProgram', program);
    this.deletedPrograms++;
  }

  useProgram(program: object | null): void {
    this.record('useProgram', program);
  }

  getAttribLocation(_program: object, name: string): number {
    this.record('getAttribLocation', name);
    if (this.missing.has(`attr:${name}`)) return -1;
    if (!this.shaderSources.some((source) => source.includes(name))) return -1;
    return this.attributeLocation(name);
  }

  getUniformIndices() {
    return [0];
  }
  getActiveUniform() {
    return {
      name: 'uTime',
      size: 1,
      type: this.shaderSources.some((s) => s.includes('float uTime')) ? this.FLOAT : 0x1404,
    };
  }
  uniform1f(location: object, value: number) {
    this.record('uniform1f', location, value);
  }
  getUniformLocation(_program: object, name: string): object | null {
    this.record('getUniformLocation', name);
    if (this.missing.has(`uniform:${name}`)) return null;
    if (!this.shaderSources.some((source) => source.includes(name))) return null;
    return object(`uniform:${name}`);
  }

  createBuffer(): object {
    this.record('createBuffer');
    this.createdBuffers++;
    const buffer = object('buffer');
    this.buffers.push(buffer);
    return buffer;
  }

  bindBuffer(target: number, buffer: object | null): void {
    this.record('bindBuffer', target, buffer);
  }

  bufferData(target: number, data: ArrayBufferView, usage: number): void {
    this.record('bufferData', target, data, usage);
  }

  deleteBuffer(buffer: object): void {
    this.record('deleteBuffer', buffer);
    this.deletedBuffers++;
  }

  createVertexArray(): object {
    this.record('createVertexArray');
    this.createdVaos++;
    const vao = object('vao');
    this.vaos.push(vao);
    return vao;
  }

  bindVertexArray(vao: object | null): void {
    this.record('bindVertexArray', vao);
  }

  deleteVertexArray(vao: object): void {
    this.record('deleteVertexArray', vao);
    this.deletedVaos++;
  }

  enableVertexAttribArray(location: number): void {
    this.record('enableVertexAttribArray', location);
  }

  vertexAttribPointer(
    location: number,
    size: number,
    type: number,
    normalized: boolean,
    stride: number,
    offset: number,
  ): void {
    this.record('vertexAttribPointer', location, size, type, normalized, stride, offset);
  }

  vertexAttribIPointer(
    location: number,
    size: number,
    type: number,
    stride: number,
    offset: number,
  ): void {
    this.record('vertexAttribIPointer', location, size, type, stride, offset);
  }

  uniformMatrix4fv(location: object | null, transpose: boolean, value: Float32Array): void {
    this.record('uniformMatrix4fv', location, transpose, value);
    this.uniformMatrices.push(value.slice());
  }

  uniform3f(location: object | null, x: number, y: number, z: number): void {
    this.record('uniform3f', location, x, y, z);
    this.uniforms.push({ name: String(location), value: [x, y, z] });
  }

  uniform3fv(location: object | null, value: Float32Array): void {
    this.record('uniform3fv', location, value);
    this.uniforms.push({ name: String(location), value: value.slice() });
  }

  uniform1i(location: object | null, value: number): void {
    this.record('uniform1i', location, value);
    this.uniforms.push({ name: String(location), value });
  }

  viewport(x: number, y: number, width: number, height: number): void {
    this.record('viewport', x, y, width, height);
    this.viewports.push([x, y, width, height]);
    this.viewportValue = [x, y, width, height];
  }

  clearColor(r: number, g: number, b: number, a: number): void {
    this.record('clearColor', r, g, b, a);
  }

  clear(mask: number): void {
    this.record('clear', mask);
    this.clearCalls++;
  }

  drawArrays(mode: number, first: number, count: number): void {
    this.record('drawArrays', mode, first, count);
    this.draws.push({ mode, first, count });
    this.drawFramebufferBindings.push(this.boundFramebuffer);
  }

  drawElements(): void {
    this.record('drawElements');
    this.drawElementsCalls++;
  }

  enable(capability: number): void {
    this.record('enable', capability);
    this.enabled.add(capability);
  }

  depthFunc(func: number): void {
    this.record('depthFunc', func);
  }

  cullFace(mode: number): void {
    this.record('cullFace', mode);
  }

  createFramebuffer(): object {
    this.record('createFramebuffer');
    this.createdFramebuffers++;
    return object('framebuffer');
  }

  deleteFramebuffer(framebuffer: object): void {
    this.record('deleteFramebuffer', framebuffer);
    this.deletedFramebuffers++;
  }

  bindFramebuffer(target: number, framebuffer: object | null): void {
    this.record('bindFramebuffer', target, framebuffer);
    this.boundFramebuffer = framebuffer;
  }

  createRenderbuffer(): object {
    this.record('createRenderbuffer');
    this.createdRenderbuffers++;
    return object('renderbuffer');
  }

  deleteRenderbuffer(renderbuffer: object): void {
    this.record('deleteRenderbuffer', renderbuffer);
    this.deletedRenderbuffers++;
  }

  bindRenderbuffer(target: number, renderbuffer: object | null): void {
    this.record('bindRenderbuffer', target, renderbuffer);
  }

  renderbufferStorage(target: number, format: number, width: number, height: number): void {
    this.record('renderbufferStorage', target, format, width, height);
    this.renderbufferStorageCalls.push({ target, format, width, height });
  }

  framebufferRenderbuffer(
    target: number,
    attachment: number,
    renderbufferTarget: number,
    renderbuffer: object | null,
  ): void {
    this.record('framebufferRenderbuffer', target, attachment, renderbufferTarget, renderbuffer);
    this.framebufferRenderbufferCalls.push({
      target,
      attachment,
      renderbufferTarget,
      renderbuffer,
    });
  }

  checkFramebufferStatus(target: number): number {
    this.record('checkFramebufferStatus', target);
    return this.framebufferStatus;
  }

  getParameter(pname: number): unknown {
    this.record('getParameter', pname);
    if (pname === this.MAX_TEXTURE_SIZE) return this.maxTextureSize;
    if (pname === this.MAX_VIEWPORT_DIMS) return new Int32Array([16384, 16384]);
    if (pname === this.MAX_RENDERBUFFER_SIZE) return 16384;
    if (pname === this.FRAMEBUFFER_BINDING) return this.boundFramebuffer;
    if (pname === this.VIEWPORT) return Int32Array.from(this.viewportValue);
    return null;
  }

  getError(): number {
    this.record('getError');
    const error = this.error;
    this.error = 0;
    return error;
  }

  readPixels(
    x: number,
    y: number,
    width: number,
    height: number,
    format: number,
    type: number,
    pixels: Uint8Array,
  ): void {
    this.record('readPixels', x, y, width, height, format, type, pixels);
    this.readPixelsCalls.push({ x, y, width, height, format, type });
    this.readPixelsImpl?.(pixels, width, height);
  }

  private attributeLocation(name: string): number {
    const order = ['aPosition', 'aNormal', 'aWeight', 'aColor', 'aBone'];
    const index = order.indexOf(name);
    return index === -1 ? 10 : index;
  }

  count(name: string): number {
    return this.calls.filter((call) => call.name === name).length;
  }

  callsNamed(name: string): readonly FakeCall[] {
    return this.calls.filter((call) => call.name === name);
  }

  destroy(): void {
    this.createdBuffers = 0;
    this.deletedBuffers = 0;
    this.createdPrograms = 0;
    this.deletedPrograms = 0;
    this.createdVaos = 0;
    this.deletedVaos = 0;
    this.createdShaders = 0;
    this.deletedShaders = 0;
  }
}

type Listener = (event: { preventDefault: () => void; type: string }) => void;

export interface FakeCanvas {
  readonly gl: FakeGL;
  readonly contextRequests: string[];
  width: number;
  height: number;
  getContext(kind: string): FakeGL | null;
  addEventListener(type: string, listener: Listener): void;
  removeEventListener(type: string, listener: Listener): void;
  dispatch(type: string): void;
  listenerCount(type: string): number;
  setContextAvailable(available: boolean): void;
  asCanvas(): HTMLCanvasElement;
}

export function fakeCanvas(gl = new FakeGL()): FakeCanvas {
  let available = true;
  const requests: string[] = [];
  const listeners = new Map<string, Set<Listener>>();
  const canvas: FakeCanvas = {
    gl,
    contextRequests: requests,
    width: 0,
    height: 0,
    getContext(kind: string): FakeGL | null {
      requests.push(kind);
      return kind === 'webgl2' && available ? gl : null;
    },
    addEventListener(type: string, listener: Listener): void {
      const set = listeners.get(type) ?? new Set<Listener>();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener(type: string, listener: Listener): void {
      listeners.get(type)?.delete(listener);
    },
    listenerCount(type: string): number {
      return listeners.get(type)?.size ?? 0;
    },
    dispatch(type: string): void {
      let prevented = false;
      const event = {
        type,
        preventDefault(): void {
          prevented = true;
        },
      };
      for (const listener of listeners.get(type) ?? []) listener(event);
      if (type === 'webglcontextlost' && !prevented) {
        throw new Error('context loss was not prevented');
      }
    },
    setContextAvailable(next: boolean): void {
      available = next;
    },
    asCanvas(): HTMLCanvasElement {
      return canvas as unknown as HTMLCanvasElement;
    },
  };
  return canvas;
}

export function geometryBuffers(vertexCount = 3): GeometryBuffers {
  const positions = new Float32Array(vertexCount * 4);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 4);
  const weights = new Float32Array(vertexCount * 4);
  const bones = new Uint16Array(vertexCount);
  for (let i = 0; i < vertexCount; i++) {
    positions[i * 4] = i;
    positions[i * 4 + 3] = 1;
    normals[i * 3 + 2] = 1;
    colors.fill(1, i * 4, i * 4 + 4);
  }
  return { positions, normals, colors, weights, bones };
}

export function identity(): Float32Array {
  return Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

export function frame(overrides: Partial<import('../../../src/render/index.js').RenderFrame> = {}) {
  return {
    viewProjection: identity(),
    bones: [identity()],
    cameraPosition: [0, 0, 0] as const,
    lights: [],
    ...overrides,
  };
}
