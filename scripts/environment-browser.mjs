import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';

await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/__environment_probe__', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  );
  await page.goto(new URL('/__environment_probe__', url).href);
  const result = await page.evaluate(async () => {
    const { createTraceShader } = await import('/src/render/pathtracer/shaders.ts');
    const { createWebGPUPathTracerBackend: create } = await import(
      '/src/render/pathtracer/backend.ts'
    );
    const check = (value, message) => {
      if (!value) throw Error(message);
    };
    const equal = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
    const adapter = await navigator.gpu.requestAdapter();
    const device = await adapter.requestDevice();
    const gpuErrors = [];
    device.addEventListener('uncapturederror', (event) => gpuErrors.push(event.error.message));
    const owned = [];
    // Texel-centred cardinal diagonals, seam, and poles have hand-computed values.
    const texels = new Float32Array([
      1, 0, 0, 1, 0, 2, 0, 1, 0, 0, 3, 1, 4, 4, 4, 1, 5, 0, 0, 1, 0, 6, 0, 1, 0, 0, 7, 1, 8, 8, 8,
      1,
    ]);
    try {
      const texture = device.createTexture({ size: [4, 2], format: 'rgba32uint', usage: 2 | 4 });
      owned.push(texture);
      device.queue.writeTexture({ texture }, texels, { bytesPerRow: 64 }, [4, 2]);
      const output = device.createBuffer({ size: 96, usage: 128 | 4 });
      owned.push(output);
      const read = device.createBuffer({ size: 96, usage: 1 | 8 });
      owned.push(read);
      const code = `${createTraceShader(true)}
@compute @workgroup_size(1) fn environmentProbe(){
 accumulation[0]=vec4<f32>(environmentRadiance(vec3<f32>(-.5,.707106781,-.5)),1);
 accumulation[1]=vec4<f32>(environmentRadiance(vec3<f32>(.5,.707106781,-.5)),1);
 accumulation[2]=vec4<f32>(environmentRadiance(vec3<f32>(-1,0,0)),1);
 accumulation[3]=vec4<f32>(environmentRadiance(vec3<f32>(0,1,0)),1);
 accumulation[4]=vec4<f32>(environmentRadiance(vec3<f32>(0,-1,0)),1);
 accumulation[5]=vec4<f32>(environmentRadiance(vec3<f32>(1,0,0)),1);
}`;
      const module = device.createShaderModule({ code });
      const info = await module.getCompilationInfo();
      check(!info.messages.some((m) => m.type === 'error'), JSON.stringify(info.messages));
      for (const [rotation, intensity, expected] of [
        [
          0,
          1,
          [
            [1, 0, 0],
            [0, 2, 0],
            [4.5, 3, 3],
            [0, 1, 1.5],
            [0, 3, 3.5],
            [0, 2, 2.5],
          ],
        ],
        [
          Math.PI / 2,
          2,
          [
            [0, 4, 0],
            [0, 0, 6],
            [3, 4, 0],
            [4, 4, 7],
            [8, 8, 15],
            [6, 6, 11],
          ],
        ],
        [0, 0, Array.from({ length: 6 }, () => [0, 0, 0])],
      ]) {
        const pipeline = await device.createComputePipelineAsync({
          layout: 'auto',
          compute: {
            module,
            entryPoint: 'environmentProbe',
            constants: { ENVIRONMENT_ROTATION: rotation, ENVIRONMENT_INTENSITY: intensity },
          },
        });
        const group = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            { binding: 1, resource: { buffer: output } },
            { binding: 11, resource: texture.createView() },
          ],
        });
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.dispatchWorkgroups(1);
        pass.end();
        encoder.copyBufferToBuffer(output, 0, read, 0, 96);
        device.queue.submit([encoder.finish()]);
        await read.mapAsync(1);
        const values = Array.from(new Float32Array(read.getMappedRange()));
        read.unmap();
        expected.forEach((rgb, i) =>
          rgb.forEach((v, c) =>
            check(
              Math.abs(values[i * 4 + c] - v) < 3e-5,
              `Environment probe rotation ${rotation}, index ${i}/${c}: ${values[i * 4 + c]} != ${v}`,
            ),
          ),
        );
      }
      check(gpuErrors.length === 0, gpuErrors.join('\n'));
    } finally {
      for (const item of owned) item.destroy();
      device.destroy();
    }

    const identity = Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const material = {
      model: 'surface-v1',
      baseColor: [1, 1, 1],
      emission: [0, 0, 0],
      reflectivity: 0,
      metallicity: 0,
      glossiness: 1,
      transmission: 0,
      ior: 1,
    };
    const geometry = (changes = {}) => ({
      positions: Float32Array.from([-100, -100, 0, 1, 100, -100, 0, 1, 0, 100, 0, 1]),
      normals: Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1]),
      colors: new Float32Array(12).fill(1),
      weights: new Float32Array(12),
      bones: new Uint16Array(3),
      materialIds: new Uint32Array([0]),
      materials: [{ ...material, ...changes }],
    });
    const environmentMap = { width: 1, height: 1, pixels: new Float32Array([1, 0.25, 0.0625]) };
    const textures = [];
    const devices = [];
    const originalTexture = GPUDevice.prototype.createTexture;
    const originalDevice = GPUAdapter.prototype.requestDevice;
    GPUAdapter.prototype.requestDevice = async function (...args) {
      const result = await originalDevice.apply(this, args);
      devices.push(result);
      return result;
    };
    GPUDevice.prototype.createTexture = function (descriptor) {
      const texture = originalTexture.call(this, descriptor);
      if (descriptor.label === 'modeler-environment') {
        const item = { texture, destroys: 0 };
        textures.push(item);
        const destroy = texture.destroy.bind(texture);
        texture.destroy = () => {
          item.destroys++;
          destroy();
        };
      }
      return texture;
    };
    const render = async (scene, options = {}) => {
      const backend = await create(document.createElement('canvas'), {
        previewSamples: 1,
        captureSamples: 16,
        maxSurfaceInteractions: 3,
        suppressFresnel: true,
        seed: 39,
        ...options,
      });
      try {
        backend.upload(scene);
        backend.render({ viewProjection: identity });
        const a = await backend.capturePixels(8, 8);
        check(equal(a, await backend.capturePixels(8, 8)), 'Repeat capture changed');
        const concurrent = await Promise.all([
          backend.capturePixels(8, 8),
          backend.capturePixels(8, 8),
        ]);
        check(
          concurrent.every((b) => equal(a, b)),
          'Concurrent capture changed',
        );
        return a;
      } finally {
        backend.dispose();
        backend.dispose();
      }
    };
    let imageChecks = 0;
    try {
      for (const changes of [
        {},
        { reflectivity: 1 },
        { reflectivity: 1, glossiness: 0.4 },
        { transmission: 1 },
      ]) {
        const scene = geometry(changes);
        const mapped = await render(scene, { environmentMap });
        const constant = await render(scene, { environment: [1, 0.25, 0.0625] });
        check(
          equal(mapped, constant),
          `Uniform map differs from constant: ${JSON.stringify(changes)}`,
        );
        check(
          mapped[0] > mapped[1] && mapped[1] > mapped[2] && mapped[2] > 0,
          'Surface not environment-lit',
        );
        const dark = await render(scene, { environmentMap: { ...environmentMap, intensity: 0 } });
        check(
          dark.every((v, i) => (i % 4 === 3 ? v === 255 : v === 0)),
          'Zero intensity is not black',
        );
        imageChecks++;
      }
      const miss = geometry();
      for (let i = 0; i < miss.positions.length; i += 4) miss.positions[i] += 1000;
      check(
        equal(
          await render(miss, { environmentMap }),
          await render(miss, { environment: [1, 0.25, 0.0625] }),
        ),
        'Camera background differs',
      );
      // A second diffuse plane behind the near plane exercises the normal-cache hit path.
      const twoPlanes = geometry();
      twoPlanes.positions = Float32Array.from([
        ...twoPlanes.positions,
        -2,
        -2,
        -2,
        1,
        2,
        -2,
        -2,
        1,
        0,
        2,
        -2,
        1,
      ]);
      twoPlanes.normals = Float32Array.from([...twoPlanes.normals, ...twoPlanes.normals]);
      twoPlanes.colors = new Float32Array(24).fill(1);
      twoPlanes.weights = new Float32Array(24);
      twoPlanes.bones = new Uint16Array(6);
      twoPlanes.materialIds = new Uint32Array([0, 0]);
      const plain = await render(twoPlanes, { environmentMap, maxSurfaceInteractions: 4 });
      const cached = await render(twoPlanes, {
        environmentMap,
        maxSurfaceInteractions: 4,
        indirectLighting: { mode: 'bvh-normal-maps' },
      });
      check(equal(plain, cached), 'Normal-map shortcut dropped environment transport');
      check(
        plain.some((v, i) => i % 4 !== 3 && v > 0),
        'Indirect-cache fixture has no environment illumination',
      );

      // Real directional images prove the map is integrated with camera/reflection/transmission rays.
      const hemispheres = {
        width: 4,
        height: 2,
        pixels: Float32Array.from([
          1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1,
        ]),
      };
      const reflected = await render(geometry({ reflectivity: 1 }), {
        environmentMap: hemispheres,
      });
      const transmitted = await render(geometry({ transmission: 1 }), {
        environmentMap: hemispheres,
      });
      check(
        reflected[0] > 200 && reflected[2] < 5,
        'Mirror did not see opposite environment hemisphere',
      );
      check(
        transmitted[2] > 200 && transmitted[0] < 5,
        'Glass did not transmit environment direction',
      );
      const rotated = await render(geometry({ reflectivity: 1 }), {
        environmentMap: { ...hemispheres, rotation: Math.PI },
      });
      check(rotated[2] > 200 && rotated[0] < 5, 'Environment rotation did not change reflection');

      const pixels = new Float32Array([1, 0.25, 0.0625]);
      const pending = create(document.createElement('canvas'), {
        environmentMap: { width: 1, height: 1, pixels },
        captureSamples: 2,
      });
      pixels.fill(0);
      const backend = await pending;
      try {
        backend.upload(geometry());
        backend.render({ viewProjection: identity });
        check(
          (await backend.capturePixels(2, 2))[0] > 200,
          'Caller mutation changed accepted pixels',
        );
        devices.at(-1).destroy();
        await devices.at(-1).lost;
        await Promise.resolve();
        check(!backend.isAvailable(), 'Device loss not observed');
      } finally {
        backend.dispose();
      }

      // Inject shader initialization failure after texture allocation.
      const originalModule = GPUDevice.prototype.createShaderModule;
      GPUDevice.prototype.createShaderModule = () => {
        throw Error('Injected shader initialization failure');
      };
      try {
        let failed = false;
        try {
          await create(document.createElement('canvas'), { environmentMap });
        } catch {
          failed = true;
        }
        check(failed, 'Initialization unexpectedly succeeded');
      } finally {
        GPUDevice.prototype.createShaderModule = originalModule;
      }
      check(
        textures.length > 0 && textures.every((item) => item.destroys === 1),
        `Environment texture ownership: ${textures.map((t) => t.destroys)}`,
      );
    } finally {
      GPUDevice.prototype.createTexture = originalTexture;
      GPUAdapter.prototype.requestDevice = originalDevice;
    }
    return `PASS environment maps: directional/filter GPU probes; ${imageChecks} material comparisons; backgrounds/cache bypass/rotation/snapshots/concurrent captures; ${textures.length} textures released once`;
  });
  console.log(result);
  if (errors.length) throw Error(errors.join('\n'));
  await page.close();
});
