import { execFile } from 'node:child_process';
import {
  linkSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';

const run = promisify(execFile);
const usage =
  'Usage: node export-video.mjs input.mdg output.mp4 [--size 960x960] [--fps 24] [--duration seconds] [--crf 18] [--orbit]';

export function optionsFor(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      size: { type: 'string', default: '960x960' },
      fps: { type: 'string', default: '24' },
      crf: { type: 'string', default: '18' },
      duration: { type: 'string' },
      orbit: { type: 'boolean', default: false },
    },
  });
  const [input, output] = positionals;
  if (positionals.length !== 2 || !/\.mdg$/i.test(input) || !/\.mp4$/i.test(output)) {
    throw Error(usage);
  }
  const [width, height] = values.size.split('x').map(Number);
  if (
    !/^\d+x\d+$/.test(values.size) ||
    ![width, height].every((n) => Number.isSafeInteger(n) && n > 0 && n % 2 === 0)
  ) {
    throw Error('--size requires positive even dimensions, e.g. 1280x720');
  }
  const fps = Number(values.fps);
  const crf = Number(values.crf);
  const duration = values.duration === undefined ? undefined : Number(values.duration);
  if (!Number.isSafeInteger(fps) || fps < 1) throw Error('--fps requires a positive integer');
  if (!values.crf.trim() || !Number.isInteger(crf) || crf < 0 || crf > 51)
    throw Error('--crf requires an integer from 0 to 51');
  if (duration !== undefined && (!Number.isFinite(duration) || duration <= 0))
    throw Error('--duration requires positive finite seconds');
  if (lstatSync(output, { throwIfNoEntry: false })) throw Error(`Output already exists: ${output}`);
  if (!statSync(dirname(output)).isDirectory()) throw Error('Expected an output directory');
  return { input, output: resolve(output), width, height, fps, crf, duration, orbit: values.orbit };
}

export function frameCount({ duration, orbit, fps }, authored) {
  if (authored > 0 && duration > authored)
    throw Error(`Requested duration exceeds scene duration (${authored}s)`);
  const seconds = duration ?? (authored > 0 ? authored : orbit ? 6 : 0);
  if (!seconds) throw Error('Scene has no duration. Supply --duration or --orbit.');
  let count = Math.ceil(seconds * fps);
  // A product like 0.07 * 100 rounds just above an integer.
  if ((count - 1) / fps >= seconds) count--;
  if (count / fps < seconds) count++;
  if (!Number.isSafeInteger(count) || count <= 0) throw Error('Invalid frame count');
  return count;
}

export async function* frames({ width, height, fps, orbit }, count, capture) {
  for (let i = 0; i < count; i++) {
    const png = await capture({ width, height, time: i / fps, yaw: orbit ? (2 * i) / count : 0 });
    yield Buffer.from(png, 'base64');
  }
}

// Playwright runs these functions in the page. Only the bundle is executable.
function compile(source) {
  const view = globalThis.Modeler.createModeler({
    element: document.querySelector('canvas'),
  });
  globalThis.modelerView = view;
  const result = view.compile(source);
  if (!result.ok) throw Error(result.diagnostics.map((d) => `${d.code} ${d.message}`).join('\n'));
  // Duplicate seeks at t=0 do not emit progress. Sample once before frame zero.
  let duration = 0;
  const unsubscribe = view.onProgress((_, total) => {
    duration = total;
  });
  view.seek(Number.EPSILON);
  unsubscribe();
  return duration;
}

async function capture({ time, yaw, width, height }) {
  const view = globalThis.modelerView;
  view.seek(time);
  if (yaw) {
    view.resetCamera();
    view.orbit(yaw, 0);
  }
  const blob = await view.exportPNG(width, height);
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function verifyStream(stream, { width, height, fps }, count) {
  if (
    stream?.codec_name !== 'h264' ||
    stream.pix_fmt !== 'yuv420p' ||
    stream.width !== width ||
    stream.height !== height ||
    stream.avg_frame_rate !== `${fps}/1` ||
    Number(stream.nb_read_frames) !== count
  ) {
    throw Error(`Unexpected ffprobe result: ${JSON.stringify(stream)}`);
  }
}

async function encode(page, options, count, temp) {
  const encoder = run('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-n',
    '-f',
    'image2pipe',
    '-c:v',
    'png',
    '-framerate',
    String(options.fps),
    '-i',
    'pipe:0',
    '-an',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    String(options.crf),
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    temp,
  ]);
  const input = frames(options, count, (pose) => page.evaluate(capture, pose));
  const [pipe, process] = await Promise.allSettled([pipeline(input, encoder.child.stdin), encoder]);
  if (pipe.status === 'rejected' && pipe.reason.code !== 'EPIPE') throw pipe.reason;
  if (process.status === 'rejected') throw process.reason;
  if (pipe.status === 'rejected') throw pipe.reason;
}

export async function publish(output, renderAndVerify) {
  const dir = mkdtempSync(join(dirname(output), '.modeler-video-'));
  const temp = join(dir, 'render.mp4');
  try {
    const count = await renderAndVerify(temp);
    // Both names are on the same filesystem. A concurrent creator wins safely.
    linkSync(temp, output);
    return count;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function render(options, source, bundle, temp) {
  const { launchTestBrowser, withCleanup } = await import(
    '../../../../scripts/browser-session.mjs'
  );
  const session = await launchTestBrowser();
  return withCleanup(
    async () => {
      const page = await session.browser.newPage();
      await page.setContent('<canvas></canvas>');
      await page.addScriptTag({ path: bundle });
      const authored = await page.evaluate(compile, source);
      const count = frameCount(options, authored);
      await encode(page, options, count, temp);
      return count;
    },
    () => session.close(),
  );
}

async function main(args) {
  if (args.length === 1 && args[0] === '--help') {
    console.log(usage);
    return;
  }
  const options = optionsFor(args);
  const { input, output, width, height, fps } = options;
  const source = readFileSync(input, 'utf8');
  const bundle = fileURLToPath(new URL('../../../../dist/modeler.umd.js', import.meta.url));
  if (!statSync(bundle, { throwIfNoEntry: false })?.isFile())
    throw Error('Build the library first with npm run build');
  await Promise.all(['ffmpeg', 'ffprobe'].map((tool) => run(tool, ['-version'])));
  const count = await publish(output, async (temp) => {
    const count = await render(options, source, bundle, temp);
    const { stdout } = await run('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-count_frames',
      '-show_entries',
      'stream=codec_name,pix_fmt,width,height,avg_frame_rate,nb_read_frames',
      '-of',
      'json',
      temp,
    ]);
    verifyStream(JSON.parse(stdout).streams[0], options, count);
    return count;
  });
  console.log(`${output} — ${width}x${height}, ${fps} fps, ${count} frames, ${count / fps}s`);
}

// Keep the CLI usable on Node releases predating import.meta.main.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
