import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error' || m.text().startsWith('PHOTON ')) console.log(m.text());
  });
  await page.route('**/photon-test.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  );
  await page.goto(new URL('/photon-test.html', url).href);
  console.log(
    await page.evaluate(async () => {
      const { createWebGPUPathTracerBackend: create } = await import(
        '/src/render/pathtracer/backend.ts'
      );
      const { TRACE_SHADER } = await import('/src/render/pathtracer/shaders.ts');
      const check = (ok, message) => {
        if (!ok) throw Error(message);
      };
      const identity = Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      const diffuse = {
        model: 'surface-v1',
        baseColor: [0.6, 0.3, 0.15],
        reflectivity: 0,
        metallicity: 0,
        transmission: 0,
        glossiness: 1,
        ior: 1.5,
        emission: [0, 0, 0],
      };
      const mirror = { ...diffuse, baseColor: [1, 1, 1], reflectivity: 1 };
      const quad = (r, z) => [
        -r,
        -r,
        z,
        1,
        r,
        -r,
        z,
        1,
        r,
        r,
        z,
        1,
        -r,
        -r,
        z,
        1,
        r,
        r,
        z,
        1,
        -r,
        r,
        z,
        1,
      ];
      const geometry = {
        positions: Float32Array.from([...quad(3, 0), ...quad(0.5, -2)]),
        normals: Float32Array.from(Array(12).fill([0, 0, 1]).flat()),
        colors: new Float32Array(48).fill(1),
        weights: new Float32Array(48),
        bones: new Uint16Array(12),
        materials: [diffuse, mirror],
        materialIds: Uint32Array.from([0, 0, 1, 1]),
      };
      const frame = {
        viewProjection: identity,
        lights: [{ position: [0, 0, -1], color: [10, 6, 2], radius: 0 }],
      };
      const backends = [];
      const make = async (options = {}) => {
        const b = await create(document.createElement('canvas'), {
          features: ['shadows'],
          captureSamples: 8,
          maxSurfaceInteractions: 4,
          indirectLighting: { mode: 'bvh-normal-maps', resolution: 8, isolate: true },
          ...options,
        });
        backends.push(b);
        return b;
      };
      const wait = async (b) => {
        await b.photonJob?.promise;
        await b.device.queue.onSubmittedWorkDone();
        check(b.isAvailable(), 'Backend failed during photon preparation');
      };
      const sumFlux = (b) => {
        const c = b.photonCache;
        const rgb = [0, 0, 0];
        for (let i = 0; i < c.deposits; i++)
          for (let k = 0; k < 3; k++) rgb[k] += c.data[c.data[4] * 4 + i * 16 + 8 + k];
        return rgb;
      };
      try {
        const b = await make({
          photonMapping: { mode: 'caustics', photons: 16384, radius: 0.2, maxReflections: 4 },
        });
        b.upload(geometry);
        b.render(frame);
        await wait(b);
        const stats = b.getPhotonMappingStats();
        check(
          stats.targets === 2 && stats.deposits === 16384 && stats.depthDeposits[0] === 16384,
          `Point/plane photons did not reach enclosing receiver: ${JSON.stringify(stats)}`,
        );
        const solidAngle = 4 * Math.atan(0.25 / Math.sqrt(1.5));
        const flux = sumFlux(b);
        flux.forEach((v, k) =>
          check(
            Math.abs(v / (frame.lights[0].color[k] * solidAngle) - 1) < 0.02,
            `Independent rectangular solid-angle energy mismatch: ${flux}`,
          ),
        );
        const image = await b.capturePixels(8, 8);
        check(
          image.some((v, i) => i % 4 !== 3 && v > 10),
          'Photon main render is black',
        );
        console.log(`PHOTON point energy ${JSON.stringify({ flux, solidAngle, stats })}`);
        check(
          (await b.capturePixels(8, 8)).join(',') === image.join(','),
          'Fixed-seed capture changed',
        );
        const savedJob = b.photonJob;
        const moved = identity.slice();
        moved[12] = 0.1;
        b.render({ ...frame, viewProjection: moved });
        b.resize(13, 9, 1);
        b.render(frame);
        await wait(b);
        check(
          b.photonJob === savedJob && b.getPhotonMappingStats().builds === 1,
          'Camera/resize rebuilt world photons',
        );
        // A frozen capture pins its old light cache across a pending replacement.
        const redFrame = { ...frame, lights: [{ ...frame.lights[0], color: [20, 0, 0] }] };
        b.render(redFrame);
        const redJob = b.photonJob;
        const redCapture = b.capturePixels(8, 8);
        b.render({ ...frame, lights: [{ ...frame.lights[0], color: [0, 0, 20] }] });
        const blueCapture = b.capturePixels(8, 8);
        const [redImage, blueImage] = await Promise.all([redCapture, blueCapture]);
        check(
          redImage.some((v, i) => i % 4 === 0 && v > 20) &&
            redImage.every((v, i) => i % 4 !== 2 || v === 0),
          'Pinned red capture lost lighting snapshot',
        );
        check(
          blueImage.some((v, i) => i % 4 === 2 && v > 20) &&
            blueImage.every((v, i) => i % 4 !== 0 || v === 0),
          'New blue capture wrong',
        );
        await redJob.promise;
        await wait(b);
        check(b.photonMapper.scratch.size === 0, 'Photon scratch leaked');
        b.render(redFrame);
        await wait(b);
        check(
          (await b.capturePixels(8, 8)).join(',') === redImage.join(','),
          'Frozen capture differs from independent later rebuild',
        );
        // Upload without render must still prepare a world cache for capture.
        const changed = { ...geometry, positions: geometry.positions.slice() };
        changed.positions[0] -= 0.1;
        const epoch = b.geometryEpoch;
        b.upload(changed);
        await b.capturePixels(8, 8);
        check(
          b.geometryEpoch > epoch && b.photonCache?.deposits > 0,
          'Capture bypassed photon preparation after upload',
        );
        const builds = b.getPhotonMappingStats().builds;
        const pose = identity.slice();
        pose[12] = 0.05;
        b.render({ ...redFrame, bones: [pose] });
        await wait(b);
        check(b.getPhotonMappingStats().builds === builds + 1, 'Pose did not rebuild photons');
        const before = b.geometryEpoch;
        const bad = {
          ...geometry,
          positions: geometry.positions.map((v, i) => (i % 4 === 0 ? v + 1e6 : v)),
        };
        let rejected = false;
        try {
          b.upload(bad);
        } catch (e) {
          rejected = e.code === 'RND-E008';
        }
        check(
          rejected && b.geometryEpoch === before && b.isAvailable(),
          'Rejected geometry changed accepted photons',
        );
        // Superseded builds without readers stop; current cache alone is published.
        b.render(frame);
        const obsolete = b.photonJob;
        b.render({ ...frame, lights: [{ ...frame.lights[0], color: [4, 3, 2] }] });
        await Promise.allSettled([obsolete.promise, b.photonJob.promise]);
        await wait(b);
        check(b.photonMapper.scratch.size === 0, 'Cancelled preparation leaked scratch');
        // Multiple lights compensate global launch selection, not per-light division twice.
        b.render({
          ...frame,
          lights: [
            { ...frame.lights[0], color: [10, 0, 0] },
            { ...frame.lights[0], color: [0, 10, 0] },
          ],
        });
        await wait(b);
        const multi = sumFlux(b);
        check(Math.abs(multi[0] / multi[1] - 1) < 0.04, 'Multiple-light selection compensation');
        // Finite emitter independent quasi-Monte Carlo area integral, including self-light occlusion.
        b.upload(geometry);
        b.render({ ...frame, lights: [{ ...frame.lights[0], radius: 0.25 }] });
        await wait(b);
        const finite = sumFlux(b)[0] / 10;
        const radical = (index, base) => {
          let i = index;
          let f = 1;
          let v = 0;
          while (i) {
            f /= base;
            v += f * (i % base);
            i = Math.floor(i / base);
          }
          return v;
        };
        let integral = 0;
        const oracleN = 65536;
        for (let i = 1; i <= oracleN; i++) {
          const p = [radical(i, 2) - 0.5, radical(i, 3) - 0.5, -2];
          const nz = 1 - 2 * radical(i, 5);
          const a = 2 * Math.PI * radical(i, 7);
          const r = Math.sqrt(1 - nz * nz);
          const n = [r * Math.cos(a), r * Math.sin(a), nz];
          const origin = n.map((v, k) => v * 0.25 + (k === 2 ? -1 : 0));
          const delta = p.map((v, k) => v - origin[k]);
          const d = Math.hypot(...delta);
          const dir = delta.map((v) => v / d);
          const cosine = n.reduce((s, v, k) => s + v * dir[k], 0);
          if (cosine <= 0) continue;
          const outgoing = [dir[0], dir[1], -dir[2]];
          const toLight = p.map((v, k) => v - (k === 2 ? -1 : 0));
          const h = toLight.reduce((s, v, k) => s + v * outgoing[k], 0);
          const discr = h * h - toLight.reduce((s, v) => s + v * v, 0) + 0.25 * 0.25;
          if (discr >= 0 && -h - Math.sqrt(discr) > 1e-4 && -h - Math.sqrt(discr) < 2 / outgoing[2])
            continue;
          integral += (4 * cosine * Math.abs(dir[2])) / (d * d);
        }
        integral /= oracleN;
        check(
          Math.abs(finite / integral - 1) < 0.05,
          `Finite LIGHT flux differs from independent area integral ${JSON.stringify({ finite, integral })}`,
        );
        console.log(`PHOTON finite energy ${JSON.stringify({ finite, integral })}`);
        // Main image must actually consume photons, while off retains old rendering.
        const ordinary = await make();
        ordinary.upload(geometry);
        ordinary.render(frame);
        const off = await make({ photonMapping: { mode: 'off' } });
        off.upload(geometry);
        off.render(frame);
        const original = await ordinary.capturePixels(8, 8);
        check(
          (await off.capturePixels(8, 8)).join(',') === original.join(','),
          'Off changed ordinary output',
        );
        check(
          image.some((v, i) => i % 4 !== 3 && v !== original[i]),
          'Main shader ignored photon cache',
        );
        // A synthetic one-photon record gives an independent actual-WGSL gather/throughput oracle.
        const { buildPhotonIndex } = await import('/src/render/pathtracer/photon-data.ts');
        const raw = Float32Array.from([0, 0, 0, 1, 0, 1, 0, 0, 2, 3, 4, 0]);
        const synthetic = buildPhotonIndex(raw, 0.2, new Float32Array(4), 4);
        const device = b.device;
        const owned = [];
        const buffer = (data, usage) => {
          const value = device.createBuffer({
            size: Math.max(144, data.byteLength),
            usage: usage | GPUBufferUsage.COPY_DST,
          });
          device.queue.writeBuffer(value, 0, data);
          owned.push(value);
          return value;
        };
        const module = device.createShaderModule({
          code: `${TRACE_SHADER}
@compute @workgroup_size(1) fn photonProbe(){
 let s=Surface(vec3<f32>(0),vec3<f32>(0,1,0),vec3<f32>(0,1,0),vec3<f32>(1),true,0u);
 accumulation[0]=vec4<f32>(photonIrradiance(s,1u),1);
 accumulation[1]=vec4<f32>(photonIrradiance(s,0u),1);
 accumulation[2]=vec4<f32>(vec3<f32>(.2,.3,.4)*photonLighting(s,vec3<f32>(.25,.5,1),0u),1);
 accumulation[3]=vec4<f32>(f32(photonSuppressed(true,false,true,1u)),f32(photonSuppressed(true,true,true,1u)),f32(photonSuppressed(true,false,false,1u)),f32(photonSuppressed(true,false,true,5u)));
 accumulation[4]=vec4<f32>(photonLighting(s,vec3<f32>(1),2u),1);
}`,
        });
        const pipeline = await device.createComputePipelineAsync({
          layout: 'auto',
          compute: {
            module,
            entryPoint: 'photonProbe',
            constants: { PHOTON_MAPPING: 1, PHOTON_DEPTH: 4 },
          },
        });
        const output = buffer(
          new Float32Array(20),
          GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
        );
        const uniform = buffer(b.stateData(1, 1, frame, 0, 0, 0), GPUBufferUsage.UNIFORM);
        const cacheBuffer = buffer(synthetic.data, GPUBufferUsage.STORAGE);
        const read = device.createBuffer({
          size: 80,
          usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
        });
        owned.push(read);
        const group = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            { binding: 1, resource: { buffer: output } },
            { binding: 3, resource: { buffer: uniform } },
            { binding: 10, resource: { buffer: cacheBuffer } },
          ],
        });
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.dispatchWorkgroups(1);
        pass.end();
        encoder.copyBufferToBuffer(output, 0, read, 0, 80);
        device.queue.submit([encoder.finish()]);
        await read.mapAsync(GPUMapMode.READ);
        const values = new Float32Array(read.getMappedRange()).slice();
        read.unmap();
        for (const value of owned) value.destroy();
        for (let k = 0; k < 3; k++) {
          const expected = ([2, 3, 4][k] * 3) / (Math.PI * 0.04);
          check(Math.abs(values[k] / expected - 1) < 1e-5, 'GPU kernel normalization');
          check(values[4 + k] === 0 && values[16 + k] === 0, 'GPU depth/interaction budget');
          const weighted = (expected * [0.2, 0.3, 0.4][k] * [0.25, 0.5, 1][k]) / Math.PI;
          check(
            Math.abs(values[8 + k] / weighted - 1) < 1e-5,
            'Receiver material/throughput applied incorrectly',
          );
        }
        check(values.slice(12, 16).join(',') === '1,0,0,0', 'Covered path suppression gates');
        // Dispose during a captured build releases all owned scratch and rejects capture.
        const dying = await make({ photonMapping: { mode: 'caustics', photons: 65536 } });
        dying.upload(geometry);
        dying.render(frame);
        const pending = dying.capturePixels(8, 8);
        dying.dispose();
        check(
          (await Promise.allSettled([pending]))[0].status === 'rejected',
          'Disposed capture resolved',
        );
        check(dying.photonMapper.scratch.size === 0, 'Disposed photon scratch leaked');
        console.log('PHOTON lifecycle, main render, finite/point flux and gather probes PASS');

        const { photonChainProbe } = await import('/scripts/photon-chain-probe-client.mjs');
        console.log(`PHOTON ${await photonChainProbe(b.device)}`);
        const { photonTransportProbe } = await import('/scripts/photon-transport-probe-client.mjs');
        console.log(`PHOTON ${await photonTransportProbe(create)}`);
        const { photonIndexProbe } = await import('/scripts/photon-index-probe-client.mjs');
        console.log(`PHOTON ${await photonIndexProbe(b.device)}`);
        return 'PASS photon mapping';
      } finally {
        for (const b of backends) b.dispose();
      }
    }),
  );
});
