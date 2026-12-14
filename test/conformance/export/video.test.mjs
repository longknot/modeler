import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import {
  frameCount,
  frames,
  optionsFor,
  publish,
  verifyStream,
} from '../../../.opencode/skills/modeler-video/scripts/export-video.mjs';

const root = mkdtempSync(join(tmpdir(), 'video export '));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const args = ['source.mdg', join(root, 'video.mp4')];
const defaults = () => optionsFor(args);
const script = '.opencode/skills/modeler-video/scripts/export-video.mjs';
function destination() {
  const dir = mkdtempSync(join(root, 'case-'));
  return { dir, out: join(dir, 'clip.mp4') };
}

it('[EXP-R009] parses clip options and rejects invalid settings before rendering', () => {
  expect(defaults()).toMatchObject({ width: 960, height: 960, fps: 24, crf: 18, orbit: false });
  expect(
    optionsFor([
      ...args,
      '--size',
      '1280x720',
      '--fps',
      '30',
      '--duration',
      '1.25',
      '--orbit',
      '--crf',
      '0',
    ]),
  ).toMatchObject({
    width: 1280,
    height: 720,
    fps: 30,
    duration: 1.25,
    orbit: true,
    crf: 0,
  });
  for (const extra of [
    ['--size', '5x8'],
    ['--size', '10x0'],
    ['--fps', '0'],
    ['--fps', '1.2'],
    ['--duration', 'Infinity'],
    ['--duration', '-1'],
    ['--crf', '52'],
    ['--unknown'],
  ]) {
    expect(() => optionsFor([...args, ...extra])).toThrow();
  }
  expect(() => optionsFor(['input.mdg', 'input.mdg'])).toThrow();
  const { out } = destination();
  writeFileSync(out, 'keep');
  expect(() => optionsFor(['source.mdg', out])).toThrow(/exist/i);
  expect(readFileSync(out, 'utf8')).toBe('keep');
});

it('[EXP-R010] streams ordered samples starting at zero and omits the repeated endpoint', async () => {
  const opts = { ...defaults(), fps: 4, orbit: true };
  const poses = [];
  const data = [];
  for await (const frame of frames(opts, frameCount(opts, 1), async (pose) => {
    poses.push(pose);
    return Buffer.from([poses.length]).toString('base64');
  }))
    data.push(frame[0]);
  expect(data).toEqual([1, 2, 3, 4]);
  expect(poses.map((p) => p.time)).toEqual([0, 0.25, 0.5, 0.75]);
  expect(poses.map((p) => p.yaw)).toEqual([0, 0.5, 1, 1.5]);
  expect(frameCount(opts, 0)).toBe(24);
  expect(frameCount({ ...opts, duration: 0.51 }, 1)).toBe(3);
  expect(frameCount({ ...opts, fps: 100 }, 0.07)).toBe(7);
  expect(() => frameCount(defaults(), 0)).toThrow(/duration/);
  expect(() => frameCount({ ...opts, duration: 2 }, 1)).toThrow(/duration/);
});

it('[EXP-R011] rejects mismatched streams and preserves a racing destination', async () => {
  const stream = {
    codec_name: 'h264',
    pix_fmt: 'yuv420p',
    width: 960,
    height: 960,
    avg_frame_rate: '24/1',
    nb_read_frames: '48',
  };
  verifyStream(stream, defaults(), 48);
  for (const key of Object.keys(stream))
    expect(() => verifyStream({ ...stream, [key]: 'bad' }, defaults(), 48)).toThrow();
  const { dir, out } = destination();
  await expect(
    publish(out, async (temp) => {
      writeFileSync(temp, 'partial');
      verifyStream(stream, defaults(), 49);
    }),
  ).rejects.toThrow(/ffprobe/);
  expect(readdirSync(dir)).toEqual([]);
  await expect(
    publish(out, async (temp) => {
      writeFileSync(temp, 'new');
      writeFileSync(out, 'keep');
    }),
  ).rejects.toThrow(/EEXIST/);
  expect(readdirSync(dir)).toEqual(['clip.mp4']);
  expect(readFileSync(out, 'utf8')).toBe('keep');
});

it.skipIf(process.env.MODELER_TEST_VIDEO !== '1')(
  '[EXP-R009] [EXP-R010] [EXP-R011] exports and decodes real animated and orbit clips',
  () => {
    const { dir, out } = destination();
    expect(execFileSync(process.execPath, [script, '--help'], { encoding: 'utf8' })).toContain(
      'Usage:',
    );
    const source = join(dir, 'moving ball.mdg');
    const run = (...options) =>
      execFileSync(
        process.execPath,
        [script, source, out, '--size', '128x96', '--fps', '4', ...options],
        { stdio: 'pipe' },
      );
    const decode = () =>
      execFileSync('ffmpeg', ['-v', 'error', '-i', out, '-f', 'rawvideo', '-pix_fmt', 'gray', '-']);
    writeFileSync(
      source,
      'startshape S\nduration 1\nfps 1\nlightrule STUDIO\nrule STUDIO { LIGHT { z 10 R 1 G 1 B 1 } }\nrule S : MOVE { BALL { R 1 G 1 B 1 } }\nrule MOVE { FRAME {x -2} FRAME {x 4} }',
    );
    run();
    const pixels = decode();
    const area = 128 * 96;
    expect(pixels.length).toBe(4 * area);
    const center = (i) => {
      let sum = 0;
      let x = 0;
      for (const [j, luma] of pixels.subarray(i * area, (i + 1) * area).entries())
        if (luma > 50) {
          sum++;
          x += j % 128;
        }
      expect(sum).toBeGreaterThan(30);
      return x / sum;
    };
    expect(Math.abs(center(0) - center(3))).toBeGreaterThan(15);
    rmSync(out);
    writeFileSync(
      source,
      'startshape S\nlightrule STUDIO\nrule STUDIO { LIGHT { z 10 R 1 G 1 B 1 } }\nrule S { BALL {x 1.5 R 1 G 1 B 1} }',
    );
    run('--orbit', '--duration', '1');
    const orbit = decode();
    expect(orbit.length).toBe(4 * area);
    expect(orbit.subarray(0, area)).not.toEqual(orbit.subarray(2 * area, 3 * area));
    rmSync(out);
    writeFileSync(source, 'startshape');
    expect(() => run()).toThrow(/LANG-/);
    expect(readdirSync(dir)).toEqual(['moving ball.mdg']);
  },
  90000,
);
