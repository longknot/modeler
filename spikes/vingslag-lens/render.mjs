// From modeler-v2, run build.mjs first. Exercise the same viewer for
// inspection and export, with frame-index seeks instead of wall time.
import { strict as assert } from 'node:assert';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import {
  feedEncoder,
  frames,
  publish,
  verifyStream,
  withFrameReceiver,
} from '../../.opencode/skills/modeler-video/scripts/export-video.mjs';
import { launchTestBrowser } from '../../scripts/browser-session.mjs';

const run = promisify(execFile);
const session = await launchTestBrowser();
try {
  await withFrameReceiver(async (origin, receive) => {
    const page = await session.browser.newPage({ viewport: { width: 1280, height: 960 } });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.goto(origin);
    await page.setContent(readFileSync('../outputs/vingslag-lens.html', 'utf8'));
    await page.evaluate(async () => {
      const view = await window.ready;
      window.modelerView = {
        seek(t) {
          view.show(t);
          if (!t) view.redraw();
        },
        exportPNG: () => new Promise((resolve) => view.canvas.toBlob(resolve)),
      };
    });
    const check = async () => {
      assert.deepEqual(errors, []);
      assert.equal(
        await page.locator('#status').isVisible(),
        false,
        await page.locator('#status').textContent(),
      );
    };
    await check();
    if (process.argv.includes('--movie')) {
      const opt = { width: 1280, height: 720, fps: 24, count: 768 };
      await publish('../outputs/vingslag-lens.mp4', async (path) => {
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
          '24',
          '-i',
          'pipe:0',
          '-i',
          '../modeler-playground/public/samples/mechanical/vingslag-flight.mp3',
          '-c:a',
          'aac',
          '-b:a',
          '192k',
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '16',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          '+faststart',
          path,
        ]);
        await feedEncoder(encoder, (write) =>
          receive(opt.count, write, (token) => page.evaluate(frames, { ...opt, token })),
        );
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
          path,
        ]);
        verifyStream(JSON.parse(stdout).streams[0], opt, 768);
        await check();
        console.log(stdout);
        return 768;
      });
    } else {
      const tests = await page.evaluate(async () => {
        const view = await window.ready;
        function sample(t, mist, blur) {
          view.show(t);
          document.getElementById('mist').value = mist;
          const lens = document.getElementById('blur');
          lens.value = blur;
          lens.dispatchEvent(new Event('input'));
          return view.canvas.toDataURL();
        }
        const both = sample(1, 100, 11);
        const original = sample(1, 0, 0);
        const fog = sample(1, 100, 0);
        const lens = sample(1, 0, 11);
        const cuts = [192, 300, 503].every((k) => {
          const prior = sample((k - 1) / 24, 100, 11);
          return sample((k - 0.5) / 24, 100, 11) === prior && sample(k / 24, 100, 11) !== prior;
        });
        return {
          distinct: new Set([both, original, fog, lens]).size,
          cuts,
          repeat: sample(1, 100, 11) === both,
        };
      });
      assert.deepEqual(tests, { distinct: 4, cuts: true, repeat: true });
      await page.click('#compare');
      await page.screenshot({ path: '../outputs/vingslag-lens-comparison.png' });
      await page.click('#play');
      await page.waitForFunction(() => Number(document.getElementById('timeline').value) > 1.3);
      await page.click('#play');
      await check();
      console.log(tests);
    }
  });
} finally {
  await session.close();
}
