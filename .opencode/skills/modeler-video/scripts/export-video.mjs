import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import {
  linkSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { finished } from 'node:stream/promises';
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

export async function frames(
  { width, height, fps, orbit, count, token },
  view = globalThis.modelerView,
  post = globalThis.fetch,
) {
  async function capture(i) {
    view.seek(i / fps);
    if (orbit && i > 0) {
      view.resetCamera();
      view.orbit((2 * i) / count, 0);
    }
    return view.exportPNG(width, height);
  }
  async function send(i, png) {
    const response = await post(`/${token}/${i}`, {
      method: 'POST',
      body: png,
      redirect: 'error',
    });
    if (response.status !== 204)
      throw Error(`Frame ${i} transfer failed (HTTP ${response.status})`);
  }
  let pending;
  for (let i = 0; i < count; i++) {
    // Capture one frame ahead while the previous PNG drains to FFmpeg.
    const [png] = await Promise.all([capture(i), pending]);
    pending = send(i, png);
  }
  await pending;
}

export async function withFrameReceiver(action) {
  let origin;
  let accept;
  const receiverId = randomUUID();
  const server = createServer((req, res) => {
    if (`http://${req.headers.host}` !== origin) return res.writeHead(403).end();
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, {
        'Content-Type': 'text/html',
        'Cache-Control': 'no-store',
        'X-Modeler-Receiver': receiverId,
      });
      return res.end('<canvas></canvas>');
    }
    if (!accept || req.method !== 'POST' || req.headers.origin !== origin) {
      return res.writeHead(403).end();
    }
    accept(req, res);
  });

  async function receive(count, write, produce) {
    const token = randomUUID();
    let next = 0;
    let busy = false;
    let failure;
    accept = async (req, res) => {
      if (
        busy ||
        failure ||
        next >= count ||
        req.url !== `/${token}/${next}` ||
        req.headers['content-type'] !== 'image/png' ||
        !(Number(req.headers['content-length']) > 0)
      ) {
        return res.writeHead(409).end();
      }
      busy = true;
      try {
        for await (const chunk of req) await write(chunk);
        if (!req.complete) throw Error(`Truncated frame ${next}`);
        next++;
        res.writeHead(204).end();
      } catch (error) {
        failure = error;
        res.writeHead(500).end();
      } finally {
        busy = false;
      }
    };
    try {
      await produce(token);
      if (failure) throw failure;
      if (next !== count) throw Error(`Unexpected frame count: received ${next} of ${count}`);
    } catch (error) {
      throw failure ?? error;
    } finally {
      accept = undefined;
    }
  }

  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    origin = `http://127.0.0.1:${server.address().port}`;
    return await action(origin, receive, receiverId);
  } finally {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  }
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

async function encode(page, options, count, temp, receive) {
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
  const { width, height, fps, orbit } = options;
  await feedEncoder(encoder, (write) =>
    receive(count, write, (token) =>
      page.evaluate(frames, { width, height, fps, orbit, count, token }),
    ),
  );
}

export async function feedEncoder(encoder, deliver) {
  const input = encoder.child.stdin;
  async function pump() {
    await deliver(promisify(input.write.bind(input)));
    input.end();
  }
  try {
    await Promise.all([encoder, finished(input), pump()]);
  } catch (error) {
    input.destroy();
    encoder.child.kill();
    // A broken pipe often arrives before FFmpeg's more useful stderr.
    const [result] = await Promise.allSettled([encoder]);
    if (error.code === 'EPIPE' && result.status === 'rejected') throw result.reason;
    throw error;
  }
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
    () =>
      withFrameReceiver(async (origin, receive, receiverId) => {
        const page = await session.browser.newPage();
        const response = await page.goto(origin);
        // Native Chrome and Node can run on different sides of WSL localhost forwarding.
        if (!response?.ok() || response.headers()['x-modeler-receiver'] !== receiverId)
          throw Error('Could not open the local video receiver');
        await page.addScriptTag({ path: bundle });
        const authored = await page.evaluate(compile, source);
        const count = frameCount(options, authored);
        await encode(page, options, count, temp, receive);
        return count;
      }),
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
