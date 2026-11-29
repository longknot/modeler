import { DEFAULT_SHADERS, createWebGL2Backend } from '../../src/render/index.ts';
import { checker, shaderSources, validateImage, validateSettings } from './texture.mjs';

export function createTextureBackend(canvas) {
  const core = createWebGL2Backend(canvas, { shaders: shaderSources(DEFAULT_SHADERS) });
  const gl = canvas.getContext('webgl2');
  let image = validateImage(checker());
  let settings = validateSettings({});
  let texture = null;
  let disposed = false;
  let lastFrame = null;
  const upload = (value) => {
    const next = gl.createTexture();
    if (!next) throw Error('Texture allocation failed');
    const rows = new Uint8Array(value.data.length);
    const stride = value.width * 4;
    for (let y = 0; y < value.height; y++)
      rows.set(value.data.subarray(y * stride, (y + 1) * stride), (value.height - 1 - y) * stride);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, next);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.SRGB8_ALPHA8,
      value.width,
      value.height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      rows,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    if (gl.getError() !== gl.NO_ERROR) {
      gl.deleteTexture(next);
      throw Error('Texture upload failed');
    }
    const old = texture;
    texture = next;
    if (old) gl.deleteTexture(old);
  };
  const lost = () => {
    texture = null;
  };
  const restored = () => {
    if (!disposed && lastFrame) backend.render(lastFrame);
  };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);
  const configure = () => {
    if (!texture) upload(image);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    const filter = settings.filter === 'nearest' ? gl.NEAREST : gl.LINEAR;
    const wrap = settings.wrap === 'repeat' ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    const program = gl.getParameter(gl.CURRENT_PROGRAM);
    if (!program) return;
    const uniform = (name) => gl.getUniformLocation(program, name);
    gl.uniform1i(uniform('uImage'), 0);
    gl.uniform1i(uniform('uTextureEnabled'), settings.enabled ? 1 : 0);
    gl.uniform1i(uniform('uTextureHue'), settings.hue ? 1 : 0);
    gl.uniform2fv(uniform('uUVScale'), settings.scale);
    gl.uniform2fv(uniform('uUVOffset'), settings.offset);
  };
  const backend = {
    getCapabilities: () => core.getCapabilities(),
    resize: (...args) => core.resize(...args),
    upload: (buffers) => core.upload(buffers),
    render(frame) {
      if (disposed || !core.isAvailable()) return;
      lastFrame = frame;
      if (!texture) upload(image);
      // Prototype only: public backend binds its own program on the first draw.
      core.render(frame);
      configure();
      core.render(frame);
    },
    isAvailable: () => core.isAvailable(),
    capturePixels: (...args) => core.capturePixels(...args),
    setImage(value) {
      if (disposed) throw Error('View disposed');
      const next = validateImage(value);
      if (!core.isAvailable()) throw Error('Renderer unavailable');
      upload(next);
      image = next;
    },
    setSettings(value) {
      settings = validateSettings(value);
    },
    getSettings: () => validateSettings(settings),
    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      if (texture && core.isAvailable()) gl.deleteTexture(texture);
      texture = null;
      image = null;
      core.dispose();
    },
  };
  return backend;
}
