import { withBrowser } from '../spikes/webgpu-pathtracer/browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text());
  });
  await page.goto(url);
  console.log(
    await page.evaluate(async () => {
      const { createWebGPUPathTracerBackend: create } = await import(
        '/src/render/pathtracer/backend.ts'
      );
      const { buildGeometry } = await import('/src/geometry/index.ts');
      const check = (ok, message) => {
        if (!ok) throw Error(message);
      };
      const vp = Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      const diffuse = {
        model: 'surface-v1',
        baseColor: [1, 1, 1],
        emission: [0, 0, 0],
        reflectivity: 0,
        metallicity: 0,
        transmission: 0,
        glossiness: 1,
        ior: 1.5,
      };
      const metal = { ...diffuse, baseColor: [0.8, 0.2, 0.1], metallicity: 1 };
      const receiver = [-0.5, -0.5, 0, 1, 0.5, -0.5, 0, 1, 0, 0.5, 0, 1];
      const plane = [
        -3, -3, -2, 1, 3, -3, -2, 1, 3, 3, -2, 1, -3, -3, -2, 1, 3, 3, -2, 1, -3, 3, -2, 1,
      ];
      const makeGeometry = (positions) => ({
        positions: Float32Array.from(positions),
        normals: Float32Array.from(
          Array(positions.length / 4)
            .fill([0, 0, 1])
            .flat(),
        ),
        colors: new Float32Array(positions.length).fill(1),
        weights: new Float32Array(positions.length),
        bones: new Uint16Array(positions.length / 4),
      });
      const geometry = {
        ...makeGeometry([...receiver, ...plane]),
        materials: [diffuse, metal],
        materialIds: Uint32Array.from([0, 1, 1]),
      };
      const frame = {
        viewProjection: vp,
        lights: [{ position: [1.5, 0, 0.5], color: [20, 20, 20], radius: 0.15 }],
      };
      const backends = [];
      const createBackend = async (reflectionSampling, indirectLighting) => {
        const b = await create(document.createElement('canvas'), {
          captureSamples: 16,
          maxSurfaceInteractions: 4,
          features: ['shadows'],
          reflectionSampling,
          indirectLighting,
        });
        backends.push(b);
        return b;
      };
      const ordinary = await createBackend({ mode: 'ordinary' });
      const target = await createBackend({ mode: 'targeted-replacement', candidates: 2 });
      const zero = await createBackend({ mode: 'targeted-replacement', candidates: 0 });
      const capture = async (b, g = geometry, f = frame) => {
        b.upload(g);
        b.render(f);
        return b.capturePixels(8, 8);
      };
      const center = (4 * 8 + 4) * 4;
      const base = await capture(ordinary);
      const disabled = await capture(zero);
      check(base.join(',') === disabled.join(','), 'Budget0 changed ordinary image');
      const image = await capture(target);
      check(
        image[center] > 20 && image[center] > image[center + 1],
        'Targeted plane light must be nonzero and colored',
      );
      check(target.getIndirectLightingStats().reflectionTargets === 1, 'Planar target count');
      check(target.getIndirectLightingStats().reflectionBuilds === 1, 'Initial target build count');
      target.render({ ...frame, lights: [{ ...frame.lights[0], color: [10, 10, 10] }] });
      target.render(frame);
      check(target.getIndirectLightingStats().reflectionBuilds === 1, 'Lighting rebuilt registry');
      const pending = target.capturePixels(8, 8);
      const pose = vp.slice();
      pose[12] = 0.1;
      target.render({ ...frame, bones: [pose] });
      check(
        target.getIndirectLightingStats().reflectionBuilds === 2,
        'Pose did not rebuild targets',
      );
      check((await pending).join(',') === image.join(','), 'Capture lost target snapshot');
      const saved = await target.capturePixels(8, 8);
      let rejected = false;
      try {
        target.render({ ...frame, lights: [{ ...frame.lights[0], radius: -1 }] });
      } catch (e) {
        rejected = e.code === 'RND-E008';
      }
      check(rejected, 'Invalid frame accepted');
      check(
        (await target.capturePixels(8, 8)).join(',') === saved.join(','),
        'Rejection lost accepted frame',
      );
      const blocker = makeGeometry([
        -3, -3, -1.5, 1, 3, -3, -1.5, 1, 3, 3, -1.5, 1, -3, -3, -1.5, 1, 3, 3, -1.5, 1, -3, 3, -1.5,
        1,
      ]);
      const blocked = {
        ...makeGeometry([...receiver, ...plane, ...blocker.positions]),
        materials: [diffuse, metal],
        materialIds: Uint32Array.from([0, 1, 1, 0xffffffff, 0xffffffff]),
      };
      blocked.colors.fill(0, 36);
      const occluded = await capture(target, blocked);
      check(
        occluded.every((v, i) => i % 4 === 3 || v === 0),
        'Occluded target connection leaked light',
      );
      const prefix = {
        ...makeGeometry([-3, -3, 0, 1, 3, -3, 0, 1, 0, 3, 0, 1]),
        materials: [metal],
        materialIds: Uint32Array.from([0]),
      };
      const prefixFrame = {
        viewProjection: vp,
        lights: [{ position: [0, 0, -3], color: [3, 3, 3], radius: 0.7 }],
      };
      const primary = await capture(ordinary, prefix, prefixFrame);
      const primaryTarget = await capture(target, prefix, prefixFrame);
      check(primary[center] > 100, 'Primary mirror fixture is black');
      check(
        primary.join(',') === primaryTarget.join(','),
        'Suppression removed camera mirror lighting',
      );
      const ball = buildGeometry({
        irVersion: 1,
        commands: [
          {
            kind: 'ball',
            frame: {
              position: [0, 0, -3],
              orientation: [0, 0, 0, 1],
              scale: 1,
              color: [1, 1, 1, 0],
              weight: [0, 0, 0, 0],
              material: { baseColor: [0.8, 0.2, 0.1], metallicity: 1, glossiness: 1 },
            },
          },
        ],
      });
      check(ball.ok, 'BALL fixture failed');
      const concat = (a, b, Type) => Type.from([...a, ...b]);
      const r = makeGeometry(receiver);
      const bg = ball.buffers;
      const sphere = {
        positions: concat(r.positions, bg.positions, Float32Array),
        normals: concat(r.normals, bg.normals, Float32Array),
        colors: concat(r.colors, bg.colors, Float32Array),
        weights: concat(r.weights, bg.weights, Float32Array),
        bones: concat(r.bones, bg.bones, Uint16Array),
        materials: [diffuse, ...bg.materials],
        materialIds: Uint32Array.from([0, ...Array.from(bg.materialIds, (id) => id + 1)]),
        primitives: bg.primitives.map((p) => ({
          ...p,
          firstTriangle: p.firstTriangle + 1,
          materialId: p.materialId + 1,
        })),
      };
      const spherical = await capture(target, sphere);
      check(
        target.getIndirectLightingStats().reflectionTargets === 1,
        'Analytic sphere target missing',
      );
      const doubled = await capture(target, geometry, {
        ...frame,
        lights: [
          { ...frame.lights[0], color: [10, 10, 10] },
          { ...frame.lights[0], color: [10, 10, 10] },
        ],
      });
      check(
        doubled.join(',') === image.join(','),
        'Uniform light selection compensation changed energy',
      );
      check(
        spherical[center] > 2 && spherical[center] > spherical[center + 2],
        'Sphere connection must contribute colored light',
      );
      const combined = await createBackend(
        { mode: 'targeted-replacement', candidates: 1 },
        { mode: 'bvh-normal-maps', resolution: 4 },
      );
      const combinedImage = await capture(combined);
      check(combinedImage[center] > 20, 'Combined normal/target cache did not render');
      for (const b of backends) b.dispose();
      const { runReflectionTargetProbes } = await import(
        '/scripts/reflection-target-probe-client.mjs'
      );
      await runReflectionTargetProbes();
      return `PASS reflection targets planar=${image[center]} sphere=${spherical[center]} prefix=${primary[center]}`;
    }),
  );
});
