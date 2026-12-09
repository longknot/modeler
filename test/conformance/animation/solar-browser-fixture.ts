import type { GeometryBuffers } from '../../../src/geometry/index.js';
import type { createModeler } from '../../../src/index.js';
import type {
  RenderFrame,
  createWebGL2Backend,
  createWebGPUBackend,
} from '../../../src/render/index.js';

/** Browser-only integration through the public library and both real raster backends. */
export async function runSolarBrowser(
  create: typeof createModeler,
  gl: typeof createWebGL2Backend,
  gpu: typeof createWebGPUBackend,
  source: string,
) {
  const check = (condition: boolean, message: string): void => {
    if (!condition) throw new Error(message);
  };
  const results: string[] = [];
  for (const technology of ['webgl2', 'webgpu'] as const) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    document.body.append(canvas);
    if (technology === 'webgl2' && canvas.getContext('webgl2') === null)
      return { skip: 'WebGL2 unavailable' };
    if (technology === 'webgpu' && navigator.gpu === undefined)
      return { skip: 'WebGPU unavailable' };
    const backend = technology === 'webgl2' ? gl(canvas) : await gpu(canvas);
    let uploads = 0;
    let accepted: GeometryBuffers | undefined;
    let latest: RenderFrame | undefined;
    const upload = backend.upload.bind(backend);
    const render = backend.render.bind(backend);
    backend.upload = (buffers) => {
      uploads++;
      accepted = buffers;
      upload(buffers);
    };
    backend.render = (frame) => {
      latest = frame;
      render(frame);
    };
    const view = create({ backend });
    try {
      check(view.compile(source).ok, `${technology}: compile`);
      const initial = view.exportSTL();
      const before = await backend.capturePixels(256, 256);
      view.seek(0.375);
      const posedFrame = latest;
      check(
        posedFrame !== undefined && posedFrame.bones?.length === 5,
        'four moving bodies plus identity',
      );
      if (posedFrame === undefined || accepted === undefined)
        throw new Error('missing frame/geometry');
      const image = await backend.capturePixels(256, 256);
      check(
        image.some((value, index) => value !== before[index]),
        `${technology}: orbital image changes`,
      );
      const currentSTL = view.exportSTL();
      check(
        currentSTL.some((value, index) => value !== initial[index]),
        `${technology}: posed STL`,
      );
      const centers: Array<readonly [number, number]> = [];
      for (let index = 1; index <= 4; index++) {
        const bone = posedFrame.bones?.[index];
        if (bone === undefined) throw new Error('missing matrix');
        const point = [bone[12] ?? 0, bone[13] ?? 0, bone[14] ?? 0, 1];
        const projection = posedFrame.viewProjection;
        const clip = [0, 1, 2, 3].map((row) =>
          point.reduce(
            (sum, value, column) => sum + value * (projection[column * 4 + row] ?? 0),
            0,
          ),
        );
        const x = Math.round(((clip[0] ?? 0) / (clip[3] ?? 1) + 1) * 128);
        const y = Math.round((1 - (clip[1] ?? 0) / (clip[3] ?? 1)) * 128);
        centers.push([x, y]);
        let visible = false;
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const p = ((y + dy) * 256 + x + dx) * 4;
            if (
              (image[p] ?? 0) + (image[p + 1] ?? 0) + (image[p + 2] ?? 0) > 10 &&
              image[p + 3] === 255
            )
              visible = true;
          }
        check(visible, `${technology}: projected body ${index} at ${x},${y}`);
      }
      const png = await view.exportPNG(128, 128);
      check(png.type === 'image/png' && uploads === 1, `${technology}: capture retains upload`);
      check(
        view.exportSTL().every((value, index) => value === currentSTL[index]),
        'capture preserves time',
      );
      check(
        view.compile(source.replace('rule A_SPIN : SPIN', 'rule A_SPIN : ORBIT_B')).ok,
        'spin variant compile',
      );
      view.seek(0.375);
      const spun = latest;
      if (spun === undefined) throw new Error('missing spin frame');
      check(
        spun.bones?.[2]?.every((value, index) => value === posedFrame.bones?.[2]?.[index]) ?? false,
        'planet spin does not move moon',
      );
      const spinImage = await backend.capturePixels(256, 256);
      const center = centers[0];
      if (center === undefined) throw new Error('missing center');
      let changed = 0;
      for (let dy = -10; dy <= 10; dy++)
        for (let dx = -10; dx <= 10; dx++) {
          const p = ((center[1] + dy) * 256 + center[0] + dx) * 4;
          if (
            spinImage[p] !== image[p] ||
            spinImage[p + 1] !== image[p + 1] ||
            spinImage[p + 2] !== image[p + 2]
          )
            changed++;
        }
      check(changed > 3, `${technology}: axial spin changes asymmetric body silhouette`);
      check(uploads === 2, `${technology}: uploads only at the two compiles`);
      results.push(technology);
    } finally {
      view.dispose();
      canvas.remove();
    }
  }
  return { renderers: results };
}
