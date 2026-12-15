import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import { afterAll, expect, it } from 'vitest';
import {
  feedEncoder,
  frameCount,
  frames,
  optionsFor,
  publish,
  verifyStream,
  withFrameReceiver,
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

function fakeView(seek) {
  return {
    seek,
    exportPNG: async () => new Blob(['sample'], { type: 'image/png' }),
  };
}

it('[EXP-R010] streams ordered samples starting at zero and omits the repeated endpoint', async () => {
  const opts = { ...defaults(), fps: 4, orbit: true };
  const poses = [];
  const data = [];
  const view = {
    seek: (time) => poses.push({ time, yaw: 0 }),
    resetCamera: () => {
      poses.at(-1).reset = true;
    },
    orbit: (yaw, pitch) => {
      expect(pitch).toBe(0);
      expect(poses.at(-1).reset).toBe(true);
      poses.at(-1).yaw = yaw;
    },
    exportPNG: async (w, h) => {
      expect([w, h]).toEqual([960, 960]);
      return new Blob([Uint8Array.of(poses.length)], { type: 'image/png' });
    },
  };
  await frames(
    { ...opts, count: frameCount(opts, 1), token: 'run' },
    view,
    async (path, request) => {
      expect(path).toBe(`/run/${data.length}`);
      expect(request.method).toBe('POST');
      expect(request.body).toBeInstanceOf(Blob);
      data.push(new Uint8Array(await request.body.arrayBuffer())[0]);
      return { status: 204 };
    },
  );
  expect(data).toEqual([1, 2, 3, 4]);
  expect(poses.map((p) => p.time)).toEqual([0, 0.25, 0.5, 0.75]);
  expect(poses.map((p) => p.yaw)).toEqual([0, 0.5, 1, 1.5]);
  expect(frameCount(opts, 0)).toBe(24);
  expect(frameCount({ ...opts, duration: 0.51 }, 1)).toBe(3);
  expect(frameCount({ ...opts, fps: 100 }, 0.07)).toBe(7);
  expect(() => frameCount(defaults(), 0)).toThrow(/duration/);
  expect(() => frameCount({ ...opts, duration: 2 }, 1)).toThrow(/duration/);
});

it('[EXP-R013] overlaps one capture and waits for every acknowledgement', async () => {
  const log = [];
  const acks = [];
  const send = (path) => {
    log.push(path);
    return new Promise((resolve) => acks.push(() => resolve({ status: 204 })));
  };
  const done = frames(
    { ...defaults(), fps: 1, count: 3, token: 'run' },
    fakeView((t) => log.push(t)),
    send,
  ).then(() => log.push('done'));
  const tick = () => new Promise((resolve) => setImmediate(resolve));
  await tick();
  expect(log).toEqual([0, '/run/0', 1]);
  acks[0]();
  await tick();
  expect(log).toEqual([0, '/run/0', 1, '/run/1', 2]);
  acks[1]();
  await tick();
  expect(log.at(-1)).toBe('/run/2');
  acks[2]();
  await done;
  expect(log.at(-1)).toBe('done');
});

it('[EXP-R013] stops on failed acknowledgement or capture', async () => {
  for (const fail of ['request', 'response', 'capture']) {
    const sent = [];
    const view = fakeView((t) => {
      if (fail === 'capture' && t > 0) throw Error('capture failed');
    });
    await expect(
      frames({ ...defaults(), token: 'test', count: 4 }, view, async (path) => {
        sent.push(path);
        if (fail === 'request') throw Error('request failed');
        return { status: fail === 'response' ? 409 : 204 };
      }),
    ).rejects.toThrow(/409|request failed|capture failed/);
    expect(sent).toEqual(['/test/0']);
  }
});

function upload(url, token, i, body, origin = url) {
  return fetch(`${url}/${token}/${i}`, {
    method: 'POST',
    headers: { origin, 'content-type': 'image/png' },
    body,
  });
}

it('[EXP-R012] [EXP-R013] accepts only ordered binary frames and blocks acknowledgement on writes', async () => {
  const received = [];
  const payload = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0, 255, 1);
  let unblock;
  const gate = new Promise((resolve) => {
    unblock = resolve;
  });
  let started;
  const writing = new Promise((resolve) => {
    started = resolve;
  });
  await withFrameReceiver(async (url, receive, receiverId) => {
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    const page = await fetch(url);
    expect(page.headers.get('x-modeler-receiver')).toBe(receiverId);
    expect(await page.text()).toContain('<canvas');
    await receive(
      2,
      async (bytes) => {
        received.push(...bytes);
        started();
        await gate;
      },
      async (token) => {
        const post = (i) => upload(url, token, i, payload);
        expect((await upload(url, 'wrong', 0, payload)).ok).toBe(false);
        expect((await upload(url, token, 0, payload, 'https://other.invalid')).ok).toBe(false);
        expect((await upload(url, token, 0, new Uint8Array())).ok).toBe(false);
        expect(
          (
            await fetch(`${url}/${token}/0`, {
              method: 'POST',
              headers: { origin: url },
              body: 'not a PNG',
            })
          ).ok,
        ).toBe(false);
        expect((await post(1)).ok).toBe(false);
        expect(received).toEqual([]);
        let acknowledged = false;
        const first = post(0).then((r) => {
          acknowledged = true;
          return r;
        });
        await writing;
        expect((await post(0)).ok).toBe(false);
        expect((await post(1)).ok).toBe(false);
        expect(acknowledged).toBe(false);
        unblock();
        expect((await first).status).toBe(204);
        expect((await post(0)).ok).toBe(false);
        expect((await post(1)).status).toBe(204);
        expect((await post(2)).ok).toBe(false);
      },
    );
  });
  expect(received).toEqual([...payload, ...payload]);
});

it('[EXP-R011] [EXP-R012] releases the receiver on delivery failure or missing frames', async () => {
  for (const fail of ['encoder', 'missing']) {
    const { dir, out } = destination();
    let address;
    await expect(
      publish(out, async (temp) => {
        writeFileSync(temp, 'partial');
        await withFrameReceiver(async (url, receive) => {
          address = url;
          await receive(
            1,
            async () => {
              throw Error('encoder stopped');
            },
            async (token) => {
              if (fail === 'encoder')
                expect((await upload(url, token, 0, Uint8Array.of(1))).ok).toBe(false);
            },
          );
        });
      }),
    ).rejects.toThrow(fail === 'encoder' ? /encoder stopped/ : /frame count/i);
    expect(readdirSync(dir)).toEqual([]);
    await expect(fetch(address)).rejects.toThrow();
  }
});

it('[EXP-R011] [EXP-R012] rejects an interrupted PNG without counting it as a frame', async () => {
  const chunks = [];
  await expect(
    withFrameReceiver(async (url, receive) => {
      await receive(
        1,
        async (chunk) => chunks.push(chunk),
        async (token) => {
          const { port, host } = new URL(url);
          const socket = connect(Number(port), '127.0.0.1');
          const closed = once(socket, 'close');
          socket.resume();
          socket.end(
            [
              `POST /${token}/0 HTTP/1.1`,
              `Host: ${host}`,
              `Origin: ${url}`,
              'Content-Type: image/png',
              'Content-Length: 1024',
              '',
              'partial',
            ].join('\r\n'),
          );
          await closed;
        },
      );
    }),
  ).rejects.toThrow(/aborted|truncated|frame count|reset/i);
  expect(Buffer.concat(chunks).toString()).toBe('partial');
});

it('[EXP-R011] reports the encoder diagnostic when the input pipe fails', async () => {
  const stdin = new Writable({
    write(_chunk, _encoding, callback) {
      callback(Object.assign(Error('broken pipe'), { code: 'EPIPE' }));
    },
  });
  let stop;
  const encoder = new Promise((_, reject) => {
    stop = () => reject(Error('FFmpeg encoding failed'));
  });
  encoder.child = { stdin, kill: stop };
  await expect(feedEncoder(encoder, (write) => write(Buffer.from('frame')))).rejects.toThrow(
    'FFmpeg encoding failed',
  );
  expect(stdin.destroyed).toBe(true);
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
  '[EXP-R009] [EXP-R010] [EXP-R011] [EXP-R012] [EXP-R013] exports and decodes real animated and orbit clips',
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
