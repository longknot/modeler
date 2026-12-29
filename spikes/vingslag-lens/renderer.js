// A scene-specific WebGPU experiment. Keep Modeler's material evaluation,
// HDR prefiltering, camera conventions and bone transforms.
import { packedBones } from '../../src/render/bones';
import { prepareRasterEnvironment } from '../../src/render/environment-lighting';
import { mappedMaterialVertices, validateMappedFrame } from '../../src/render/webgpu-environment';
import { WEBGPU_ENVIRONMENT_SHADER } from '../../src/render/webgpu-environment-shader';
import lensSource from './lens.wgsl';

const width = 1280;
const height = 720;
const hdr = 'rgba16float';
const display = 'rgba8unorm';
const depthFormat = 'depth24plus';
const attributes = [
  ['float32x4'],
  ['float32x3'],
  ['float32x4'],
  ['float32x4'],
  ['uint32'],
  ['float32x4', 'float32x4', 'float32x4'],
].map((formats, i) => ({
  arrayStride: [16, 12, 16, 16, 4, 48][i],
  attributes: formats.map((format, j) => ({ format, shaderLocation: i + j, offset: j * 16 })),
}));

// Leave the original fragment entry point intact for the sharp subject.
// Use a second entry point to save linear radiance before tone mapping.
// The unscaled perspective matrix makes reciprocal fragment W axial depth.
const shader = WEBGPU_ENVIRONMENT_SHADER;
const fs = shader.slice(
  shader.indexOf('@fragment fn fs('),
  shader.indexOf('@vertex fn backgroundVertex'),
);
const sky = shader.replace(
  'displayEnvironment(environmentLevel(unit(far.xyz/far.w-near.xyz/near.w),0)),1)',
  'environmentLevel(unit(far.xyz/far.w-near.xyz/near.w),0),80.0)',
);
const land = fs
  .replace('fn fs(', 'fn landscape(')
  .replace('displayEnvironment(radiance),alpha', 'radiance,1.0/vertex.position.w');
const displayCurve = shader.slice(
  shader.indexOf('fn displayEnvironment'),
  shader.indexOf('struct Vertex'),
);
if (!land.includes('1.0/vertex.position.w') || sky === shader || !displayCurve)
  throw Error('HDR shader layout changed');

export async function makeCamera(canvas, settings, map, fail) {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter)
    throw Error(
      'WebGPU is unavailable. Try a current desktop browser with hardware acceleration enabled.',
    );
  const device = await adapter.requestDevice();
  const context = canvas.getContext('webgpu');
  let alive = true;
  device.lost.then((info) => {
    if (alive) fail(info.message || 'WebGPU device lost');
  });
  device.addEventListener('uncapturederror', (event) => fail(event.error.message));
  canvas.width = width;
  canvas.height = height;
  context.configure({ device, format: display, alphaMode: 'opaque' });
  const buffer = (size, usage) =>
    device.createBuffer({ size, usage: usage | GPUBufferUsage.COPY_DST });
  const texture = (format, sampleCount = 1) =>
    device
      .createTexture({
        size: [width, height],
        format,
        sampleCount,
        usage:
          GPUTextureUsage.RENDER_ATTACHMENT |
          (sampleCount === 1 ? GPUTextureUsage.TEXTURE_BINDING : 0),
      })
      .createView();
  const color = texture(hdr);
  const mist = texture(hdr);
  const horizontal = texture(hdr);
  const sceneMS = texture(hdr, 4);
  const finalMS = texture(display, 4);
  const depth = texture(depthFormat, 4);
  const state = buffer(448, GPUBufferUsage.UNIFORM);
  const palette = buffer(64 * 64, GPUBufferUsage.STORAGE);
  const lens = buffer(80, GPUBufferUsage.UNIFORM);
  const lighting = prepareRasterEnvironment(map);
  function panorama(size, data) {
    const tex = device.createTexture({
      size,
      format: 'rgba32uint',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    device.queue.writeTexture(
      { texture: tex },
      data,
      { bytesPerRow: size[0] * 16, rowsPerImage: size[1] },
      size,
    );
    return tex.createView({ dimension: size[2] === 1 ? '2d' : '2d-array' });
  }
  const env = panorama([map.width, map.height, 1], lighting.raw);
  const prefilter = panorama([64, 32, 6], lighting.prefilter);
  async function compile(code) {
    const module = device.createShaderModule({ code });
    const { messages } = await module.getCompilationInfo();
    const errors = messages.filter((msg) => msg.type === 'error');
    if (errors.length) throw Error(errors.map((e) => `${e.lineNum} ${e.message}`).join('\n'));
    return module;
  }
  const scene = await compile(sky + land);
  const post = await compile(displayCurve + lensSource);
  async function pipeline(module, entryPoint, format, bindings, geometry = false, msaa = true) {
    const pipe = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: {
        module,
        entryPoint: geometry ? 'vs' : module === scene ? 'backgroundVertex' : 'screen',
        buffers: geometry ? attributes : [],
      },
      fragment: { module, entryPoint, targets: [{ format }] },
      multisample: { count: msaa ? 4 : 1 },
      ...(msaa
        ? {
            depthStencil: {
              format: depthFormat,
              depthWriteEnabled: geometry,
              depthCompare: geometry ? 'less-equal' : 'always',
            },
          }
        : {}),
    });
    const group = device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: bindings
        .map((resource, binding) => ({ binding, resource }))
        .filter((e) => e.resource),
    });
    return (pass) => {
      pass.setPipeline(pipe);
      pass.setBindGroup(0, group);
    };
  }
  const bindings = [{ buffer: state }, { buffer: palette }, env, prefilter];
  const background = await pipeline(scene, 'backgroundFragment', hdr, [
    bindings[0],
    null,
    env,
    prefilter,
  ]);
  const landscape = await pipeline(scene, 'landscape', hdr, bindings, true);
  const subject = await pipeline(scene, 'fs', display, bindings, true);
  const atmosphere = await pipeline(
    post,
    'atmosphere',
    hdr,
    [{ buffer: lens }, color],
    false,
    false,
  );
  const blur = await pipeline(post, 'horizontal', hdr, [{ buffer: lens }, mist], false, false);
  const composite = await pipeline(post, 'composite', display, [
    { buffer: lens },
    horizontal,
    color,
  ]);
  let buffers = [];
  let split = 0;
  let count = 0;
  let body = 0;
  let last;
  function upload(g) {
    // WETLAND ends with RIDER. All earlier animated geometry is followed
    // by static vegetation. The final contiguous rig starts at its root.
    split = g.bones.lastIndexOf(0) + 1;
    count = g.bones.length;
    body = g.bones[split];
    if (!body || split % 3 || count <= split) throw Error('Missing final dragonfly rig');
    for (const b of buffers) b.destroy();
    buffers = [
      g.positions,
      g.normals,
      g.colors,
      g.weights,
      Uint32Array.from(g.bones),
      mappedMaterialVertices(g),
    ].map((a) => {
      const b = buffer(a.byteLength, GPUBufferUsage.VERTEX);
      device.queue.writeBuffer(b, 0, a);
      return b;
    });
  }
  function draw(frame = last) {
    if (!alive || !frame || !count) return;
    last = frame;
    const m = frame.viewProjection;
    const u = new Float32Array(112);
    u.set(m);
    u.set(frame.cameraPosition, 16);
    frame.lights.forEach((light, i) => {
      u.set(light.position, 20 + 4 * i);
      u.set(light.color, 36 + 4 * i);
    });
    u.set([frame.lights.length, width, height, frame.time], 52);
    u.set(validateMappedFrame(frame), 56);
    u.set(lighting.sh, 72);
    u.set([map.intensity, map.rotation], 108);
    device.queue.writeBuffer(state, 0, u);
    device.queue.writeBuffer(palette, 0, packedBones(frame.bones));
    const root = frame.bones[body];
    const focus = m[3] * root[12] + m[7] * root[13] + m[11] * root[14] + m[15];
    // Invert the horizontal and vertical focal scales to get world rays.
    const rayAxis = (i) => {
      const a = [m[i], m[i + 4], m[i + 8]];
      const norm2 = a.reduce((s, n) => s + n * n, 0);
      return a.map((n) => n / norm2);
    };
    device.queue.writeBuffer(
      lens,
      0,
      new Float32Array([
        ...frame.cameraPosition,
        frame.time,
        ...rayAxis(3),
        focus,
        ...rayAxis(0),
        settings.mist,
        ...rayAxis(1),
        settings.blur,
        settings.compare,
      ]),
    );
    const encoder = device.createCommandEncoder();
    function pass(view, resolveTarget, load) {
      return encoder.beginRenderPass({
        colorAttachments: [
          {
            view,
            resolveTarget,
            loadOp: 'clear',
            clearValue: [0, 0, 0, 1],
            storeOp: resolveTarget ? 'discard' : 'store',
          },
        ],
        ...(resolveTarget
          ? {
              depthStencilAttachment: {
                view: depth,
                depthClearValue: 1,
                depthLoadOp: load,
                depthStoreOp: load === 'clear' ? 'store' : 'discard',
              },
            }
          : {}),
      });
    }
    const before = pass(sceneMS, color, 'clear');
    background(before);
    before.draw(3);
    landscape(before);
    buffers.forEach((b, i) => before.setVertexBuffer(i, b));
    before.draw(split);
    before.end();
    for (const [target, apply] of [
      [mist, atmosphere],
      [horizontal, blur],
    ]) {
      const stage = pass(target);
      apply(stage);
      stage.draw(3);
      stage.end();
    }
    // Preserve each depth sample for reeds crossing the dragonfly.
    const after = pass(finalMS, context.getCurrentTexture().createView(), 'load');
    composite(after);
    after.draw(3);
    subject(after);
    buffers.forEach((b, i) => after.setVertexBuffer(i, b));
    after.draw(count - split, 1, split);
    after.end();
    device.queue.submit([encoder.finish()]);
  }
  return {
    getCapabilities: () => ({
      contractVersion: 1,
      technology: 'custom',
      mode: 'raster',
      maxBones: 64,
      supportedMaterialModels: ['surface-v1'],
      supportedFeatures: [],
      enabledFeatures: [],
    }),
    resize() {},
    upload,
    render: draw,
    redraw: () => draw(),
    isAvailable: () => alive,
    async capturePixels() {
      throw Error('Use canvas capture in this fixed-size demo');
    },
    dispose() {
      alive = false;
      context.unconfigure();
      device.destroy();
    },
  };
}
