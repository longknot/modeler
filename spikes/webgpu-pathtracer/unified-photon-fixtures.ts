import { buildBvh } from './bvh.js';
import { tracingLayout } from './compute-layout.js';
import type { LoopMode } from './loop-source.js';
import { PhotonCaustics } from './photons.js';
/** The mirror's subtended solid angle fixes total reflected flux into an enclosing diffuse box. */
export async function checkUnifiedPhotonFixtures(loops: LoopMode = 'original') {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error('WebGPU required');
  const device = await adapter.requestDevice();
  const errors: string[] = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  const owned: GPUBuffer[] = [];
  const base = tracingLayout(device);
  const empty = device.createBindGroupLayout({ entries: [] });
  const photons = new PhotonCaustics(device, base, empty, loops);
  const upload = (
    data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
    usage: GPUBufferUsageFlags,
  ) => {
    const b = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    owned.push(b);
    device.queue.writeBuffer(b, 0, data);
    return b;
  };
  const rows = [];
  try {
    for (const scenario of [
      'point',
      'area',
      'reversed',
      'subdivided',
      'first-blocker',
      'second-blocker',
      'mirror-receiver',
      'edge-on',
    ] as const) {
      const packed: number[] = [];
      const positions: number[] = [];
      const tri = (a: number[], b: number[], c: number[], tag: number, color = [0.5, 0.6, 0.7]) => {
        for (const p of scenario === 'reversed' ? [a, c, b] : [a, b, c]) {
          positions.push(...p, 1);
          packed.push(...p, 1, 0, 0, 0, tag, ...color, 0);
        }
      };
      const quad = (points: number[][], tag: number, color?: number[]) => {
        const [a, b, c, d] = points as [number[], number[], number[], number[]];
        tri(a, b, c, tag, color);
        tri(a, c, d, tag, color);
      };
      const point = (x: number, y: number) => [x, y, 0];
      if (scenario === 'subdivided')
        for (let y = -1; y < 1; y++)
          for (let x = -1; x < 1; x++)
            quad([point(x, y), point(x + 1, y), point(x + 1, y + 1), point(x, y + 1)], 1);
      else quad([point(-1, -1), point(1, -1), point(1, 1), point(-1, 1)], 1);
      const targets = positions.length / 12;
      for (let axis = 0; axis < 3; axis++)
        for (const side of [-10, 10]) {
          const vertex = (u: number, v: number) => {
            const p = [0, 0, 0];
            p[axis] = side;
            p[(axis + 1) % 3] = u;
            p[(axis + 2) % 3] = v;
            return p;
          };
          quad([vertex(-10, -10), vertex(10, -10), vertex(10, 10), vertex(-10, 10)], 0, [1, 1, 1]);
        }
      if (scenario === 'first-blocker')
        quad(
          [
            [-4, -4, 2],
            [4, -4, 2],
            [4, 4, 2],
            [-4, 4, 2],
          ],
          0,
          [1, 1, 1],
        );
      // Reflected rays from the z=0 panel expand to x/y±1.5 at z=2; the second blocker is beyond the emitter and outside incident segments.
      if (scenario === 'second-blocker' || scenario === 'mirror-receiver') {
        quad(
          [
            [-4, -4, 6],
            [4, -4, 6],
            [4, 4, 6],
            [-4, 4, 6],
          ],
          scenario === 'mirror-receiver' ? 1 : 0,
          [0.25, 0.25, 0.25],
        );
      }
      const geometry = new Float32Array(packed);
      const bvh = buildBvh(new Float32Array(positions));
      const data = new ArrayBuffer(128);
      const f = new Float32Array(data);
      const u = new Uint32Array(data);
      f.set(scenario === 'edge-on' ? [4, 0, 0, 0] : [0, 0, 4, scenario === 'area' ? 0.25 : 0], 16);
      f.set([2, 3, 4], 20);
      u.set([1, 1, positions.length / 12, 0], 24);
      u.set([8, 1, 17, 3], 28);
      const dummy = () => upload(new Float32Array(16), GPUBufferUsage.STORAGE);
      const resources = {
        geometry: upload(geometry, GPUBufferUsage.STORAGE),
        uniform: upload(u, GPUBufferUsage.UNIFORM),
        nodes: upload(new Uint32Array(bvh.nodes), GPUBufferUsage.STORAGE),
        indices: upload(bvh.indices, GPUBufferUsage.STORAGE),
        sums: dummy(),
        hits: dummy(),
        maps: dummy(),
      };
      photons.setGeometry(geometry);
      await photons.prepare(
        'unified-photons',
        scenario === 'mirror-receiver' ? 65536 : 16384,
        0.2,
        false,
        false,
        resources,
        new Uint8Array(data),
        false,
        () => true,
      );
      const result = await photons.readCache();
      const flux = [0, 0, 0];
      for (let at = (result[4] ?? 0) * 4; at < result.length; at += 12)
        for (let c = 0; c < 3; c++) flux[c] = (flux[c] ?? 0) + (result[at + 8 + c] ?? 0);
      const omega = 4 * Math.atan(1 / (4 * Math.sqrt(18)));
      const squareOmega = (half: number, distance: number) =>
        4 *
        Math.atan((half * half) / (distance * Math.sqrt(distance * distance + 2 * half * half)));
      // The far panel is itself an eligible target. Its valid single-reflection flux
      // excludes directions that then hit the near panel (a second mirror).
      const expected =
        scenario === 'mirror-receiver'
          ? [2, 3, 4].map((v) => v * 0.25 * (squareOmega(4, 2) - squareOmega(0.25, 2)))
          : [2 * 0.5 * omega, 3 * 0.6 * omega, 4 * 0.7 * omega];
      if (
        ['point', 'reversed', 'subdivided', 'area', 'second-blocker', 'mirror-receiver'].includes(
          scenario,
        )
      )
        expected.forEach((v, c) => {
          if (
            Math.abs((flux[c] ?? 0) - v) >
            (['area', 'mirror-receiver'].includes(scenario) ? 0.03 : 0.002)
          )
            throw Error(`${scenario} flux${c}: ${flux[c]} vs ${v}`);
        });
      else if (flux.some((v) => v !== 0))
        throw Error(`${scenario} should reject deposits: ${flux}`);
      if (scenario === 'second-blocker') {
        for (let at = (result[4] ?? 0) * 4; at < result.length; at += 12)
          if (Math.abs((result[at + 2] ?? 0) - 6) > 0.001)
            throw Error('Reflected segment passed through diffuse blocker');
      }
      if (photons.stats().planarTargets !== targets + (scenario === 'mirror-receiver' ? 2 : 0))
        throw Error('Wrong planar target count');
      if (errors.length) throw Error(errors.join('\n'));
      rows.push({ scenario, flux, deposits: result[3], targets: photons.stats().targets });
    }
    return { result: 'PASS', rows };
  } finally {
    photons.dispose();
    for (const b of owned) b.destroy();
    device.destroy();
  }
}
