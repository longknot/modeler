export async function createGpu(canvas) {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) throw Error('WebGPU unavailable; outlines still work');
  const device = await adapter.requestDevice();
  const format = navigator.gpu.getPreferredCanvasFormat();
  const context = canvas.getContext('webgpu');
  context.configure({ device, format, alphaMode: 'opaque' });
  const code = `struct U{v:vec4<f32>};@group(0) @binding(0) var<uniform> u:U;
 struct O{@builtin(position)p:vec4<f32>,@location(0)n:vec3<f32>};
 fn rotate(p:vec3<f32>)->vec3<f32>{let y=u.v.y;let x=u.v.z;let q=vec3<f32>(p.x*cos(y)+p.z*sin(y),p.y,-p.x*sin(y)+p.z*cos(y));return vec3<f32>(q.x,q.y*cos(x)-q.z*sin(x),q.y*sin(x)+q.z*cos(x));}
 @vertex fn vs(@location(0)p:vec3<f32>,@location(1)n:vec3<f32>)->O{var o:O;let q=rotate(p);o.p=vec4<f32>(q.x/u.v.x,q.y,.5-q.z*.2,1);o.n=rotate(n);return o;}
 @fragment fn fs(o:O)->@location(0)vec4<f32>{let l=.25+.75*max(dot(normalize(o.n),normalize(vec3<f32>(.3,.6,1))),0);return vec4<f32>(vec3<f32>(.25,.7,1)*l,1);}`;
  const module = device.createShaderModule({ code });
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: {
      module,
      entryPoint: 'vs',
      buffers: [
        {
          arrayStride: 24,
          attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x3' },
            { shaderLocation: 1, offset: 12, format: 'float32x3' },
          ],
        },
      ],
    },
    fragment: { module, entryPoint: 'fs', targets: [{ format }] },
    primitive: { topology: 'triangle-list' },
    depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' },
  });
  const uniform = device.createBuffer({
    size: 16,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uniform } }],
  });
  let buffer;
  let depth;
  device.lost.then(() => {
    canvas.dataset.lost = 'true';
  });
  return {
    name: `${adapter.info.vendor}/${adapter.info.architecture}`,
    draw(vertices, angle = 0) {
      buffer?.destroy();
      depth?.destroy();
      canvas.width = 900;
      canvas.height = 420;
      const aspect = canvas.width / canvas.height;
      const data = vertices.slice();
      const low = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
      const high = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
      for (let i = 0; i < data.length; i += 6)
        for (let a = 0; a < 3; a++) {
          low[a] = Math.min(low[a], data[i + a]);
          high[a] = Math.max(high[a], data[i + a]);
        }
      const scale = data.length
        ? 1.5 / Math.max((high[0] - low[0]) / aspect, high[1] - low[1], high[2] - low[2], 0.01)
        : 1;
      for (let i = 0; i < data.length; i += 6)
        for (let a = 0; a < 3; a++) data[i + a] = (data[i + a] - (low[a] + high[a]) / 2) * scale;
      if (data.length) {
        buffer = device.createBuffer({
          size: data.byteLength,
          usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(buffer, 0, data);
      }
      device.queue.writeBuffer(uniform, 0, new Float32Array([aspect, angle, angle * 0.4, 0]));
      depth = device.createTexture({
        size: [canvas.width, canvas.height],
        format: 'depth24plus',
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
      });
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: context.getCurrentTexture().createView(),
            clearValue: { r: 0.04, g: 0.055, b: 0.08, a: 1 },
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
        depthStencilAttachment: {
          view: depth.createView(),
          depthClearValue: 1,
          depthLoadOp: 'clear',
          depthStoreOp: 'discard',
        },
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      if (data.length) {
        pass.setVertexBuffer(0, buffer);
        pass.draw(data.length / 6);
      }
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
    dispose() {
      buffer?.destroy();
      depth?.destroy();
      uniform.destroy();
      device.destroy();
    },
  };
}
