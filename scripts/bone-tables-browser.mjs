import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route('**/bone-tables-test.html', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' }),
  );
  await page.goto(new URL('/bone-tables-test.html', url).href);
  console.log(
    await page.evaluate(async () => {
      const { createWebGPUPathTracerBackend: create } = await import(
        '/src/render/pathtracer/backend.ts'
      );
      const identity = Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      const check = (v, message) => {
        if (!v) throw Error(message);
      };
      const geometry = {
        positions: Float32Array.from([-2, -2, 0, 1, 2, -2, 0, 1, 0, 2, 0, 1]),
        normals: Float32Array.from([0, 0, -1, 0, 0, -1, 0, 0, -1]),
        colors: new Float32Array(12).fill(1),
        weights: new Float32Array(12),
        bones: new Uint16Array(3).fill(256),
        materialIds: new Uint32Array([0]),
        materials: [
          {
            model: 'surface-v1',
            baseColor: [0, 0, 0],
            emission: [2, 0, 0],
            reflectivity: 0,
            metallicity: 0,
            transmission: 0,
            glossiness: 1,
            ior: 1.5,
          },
        ],
      };
      const palette = Array.from({ length: 257 }, () => identity.slice());
      const frame = { viewProjection: identity, bones: palette };
      const center = (6 * 16 + 8) * 4;
      for (const caches of [false, true]) {
        const backend = await create(document.createElement('canvas'), {
          captureSamples: 2,
          previewSamples: 1,
          maxSurfaceInteractions: 1,
          ...(caches
            ? {
                indirectLighting: { mode: 'bvh-normal-maps', resolution: 8 },
                photonMapping: { mode: 'caustics', photons: 1024, radius: 0.2, maxReflections: 1 },
              }
            : {}),
        });
        try {
          check(backend.getCapabilities().maxBones >= 257, 'actual device capacity');
          backend.resize(16, 12, 1);
          backend.upload(geometry);
          backend.render(frame);
          if (caches)
            check(backend.photonJob !== null, 'capture must cross asynchronous photon preparation');
          const oldTail = backend.accepted.buffers[3];
          const writeBuffer = backend.device.queue.writeBuffer.bind(backend.device.queue);
          let tailWrites = 0;
          backend.device.queue.writeBuffer = (buffer, ...args) => {
            if (buffer === oldTail) tailWrites++;
            return writeBuffer(buffer, ...args);
          };
          const invalid = palette.map((m) => m.slice());
          invalid[256][12] = 1e6;
          let rejected = false;
          try {
            backend.render({ ...frame, bones: invalid });
          } catch {
            rejected = true;
          }
          check(
            rejected && tailWrites === 0 && backend.isAvailable(),
            'CPU pose rejection mutated live palette',
          );
          backend.device.queue.writeBuffer = writeBuffer;
          const pending = backend.capturePixels(16, 12);
          // Both immutable prefix/scene and the live pose tail change before the saved capture resumes.
          const moved = palette.map((m) => m.slice());
          moved[256][12] = 6;
          backend.render({ ...frame, bones: moved });
          const changed = {
            ...geometry,
            positions: geometry.positions.map((v, i) => (i % 4 === 0 ? v + 8 : v)),
          };
          backend.upload(changed);
          const captured = await pending;
          check(
            captured[center] > 200 && captured[center + 1] === 0,
            'saved high-slot capture lost scene/pose',
          );
          check(
            (await backend.capturePixels(16, 12))[center] === 0,
            'live pose/geometry did not change',
          );
          backend.upload(geometry);
          backend.render(frame);
          check(
            (await backend.capturePixels(16, 12)).join(',') === captured.join(','),
            'deterministic high-slot capture',
          );
          backend.render({ ...frame, bones: [identity] });
          check(
            (await backend.capturePixels(16, 12))[center] === 0,
            'short palette exposed stale high slot',
          );
          backend.upload({ ...geometry, bones: new Uint16Array(3) });
          backend.render({ viewProjection: identity, bones: [] });
          check(
            (await backend.capturePixels(16, 12))[center] > 200,
            'empty tracer palette lost default identity',
          );
          check(backend.isAvailable(), 'tracer failed');
        } finally {
          backend.dispose();
        }
      }
      // Actual triangle caustics: the photon kernel also consumes binding6.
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
      const diffuse = {
        model: 'surface-v1',
        baseColor: [0.6, 0.3, 0.15],
        emission: [0, 0, 0],
        reflectivity: 0,
        metallicity: 0,
        transmission: 0,
        glossiness: 1,
        ior: 1.5,
      };
      const caustic = {
        positions: Float32Array.from([...quad(3, 0), ...quad(0.5, -2)]),
        normals: Float32Array.from(Array(12).fill([0, 0, 1]).flat()),
        colors: new Float32Array(48).fill(1),
        weights: new Float32Array(48),
        bones: new Uint16Array(12).fill(256),
        materialIds: Uint32Array.from([0, 0, 1, 1]),
        materials: [diffuse, { ...diffuse, baseColor: [1, 1, 1], reflectivity: 1 }],
      };
      const photonPose = palette.map((m) => m.slice());
      photonPose[256][12] = 0.25;
      const photonFrame = {
        ...frame,
        bones: photonPose,
        lights: [{ position: [0.25, 0, -1], color: [10, 6, 2], radius: 0 }],
      };
      const backend = await create(document.createElement('canvas'), {
        captureSamples: 2,
        previewSamples: 1,
        maxSurfaceInteractions: 4,
        indirectLighting: { mode: 'bvh-normal-maps', resolution: 8, isolate: true },
        photonMapping: { mode: 'caustics', photons: 2048, radius: 0.2, maxReflections: 4 },
      });
      try {
        let packedJob = false;
        const start = backend.photonMapper.start.bind(backend.photonMapper);
        backend.photonMapper.start = (targets, transport, state, ...args) => {
          const data = new Float32Array(transport[3].buffer);
          check(data[16 + 256 * 16 + 12] === 0.25, 'photon job omitted high matrix tail');
          check(new Uint32Array(state.buffer)[68] === 4, 'photon attribute prefix offset');
          packedJob = true;
          return start(targets, transport, state, ...args);
        };
        backend.upload(caustic);
        backend.render(photonFrame);
        backend.photonMapper.start = start;
        check(packedJob && backend.photonJob.pending, 'actual photon preparation did not start');
        const job = backend.photonJob;
        const pending = backend.capturePixels(16, 12);
        check(job.readers === 1, 'saved capture did not wait for photon job');
        backend.render({ ...photonFrame, bones: palette });
        backend.upload({
          ...caustic,
          positions: caustic.positions.map((v, i) => (i % 4 === 0 ? v + 8 : v)),
        });
        const image = await pending;
        check(
          image.some((v, i) => i % 4 !== 3 && v > 10),
          'saved caustic capture lost high matrix pose/scene',
        );
        check(
          (await job.promise).deposits === 2048,
          'triangle photons did not reach enclosing receiver',
        );
        backend.upload(caustic);
        backend.render(photonFrame);
        check(
          (await backend.capturePixels(16, 12)).join(',') === image.join(','),
          'photon capture changed after live pose/scene replacement',
        );
      } finally {
        backend.dispose();
      }
      return 'PASS scalable bone tables: high-index tracing, shrink, saved scene/pose capture, eight-buffer cache configuration';
    }),
  );
  if (errors.length) throw Error(errors.join('\n'));
});
