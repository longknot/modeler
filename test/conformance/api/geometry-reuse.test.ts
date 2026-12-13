import { describe, expect, it } from 'vitest';

import type { GeometryBuffers } from '../../../src/geometry/index.js';
import { createModeler } from '../../../src/index.js';
import type { Scheduler } from '../../../src/index.js';
import { geometry } from '../geometry/linerule-helpers.js';
import { expectModelerError, fakeBackend } from './helpers.js';

class ManualScheduler implements Scheduler {
  private callback: ((timestamp: number) => void) | undefined;

  now(): number {
    return 0;
  }

  request(callback: (timestamp: number) => void): number {
    this.callback = callback;
    return 1;
  }

  cancel(): void {
    this.callback = undefined;
  }

  advance(timestamp: number): void {
    const callback = this.callback;
    this.callback = undefined;
    callback?.(timestamp);
  }
}

const STATIC_GEOMETRY = `
  startshape S
  duration 1
  fps 1
  camerarule CAM
  lightrule LIGHTS
  rule S { LINETO { x 1 } }
  rule CAM { FRAME { z -10 } FRAME { x 1 } }
  rule LIGHTS : SHIFT { LIGHT { R 1 G 1 B 1 } }
  rule SHIFT { FRAME {} FRAME { y 1 } }
`;

function latest(backend: ReturnType<typeof fakeBackend>): GeometryBuffers {
  const buffers = backend.state.uploads.at(-1);
  if (buffers === undefined) throw new Error('expected uploaded geometry');
  return buffers;
}

describe('per-compile geometry reuse', () => {
  it('[API-R022] reuses geometry while seek and playback refresh camera and lights', () => {
    const backend = fakeBackend();
    const scheduler = new ManualScheduler();
    const view = createModeler({ backend, scheduler });
    expect(view.compile(STATIC_GEOMETRY).ok).toBe(true);
    const initial = latest(backend);
    const stl = view.exportSTL();

    view.seek(0.25);
    expect(latest(backend)).toBe(initial);
    expect(backend.state.renders.at(-1)?.cameraPosition).toEqual([0.25, 0, -10]);
    expect(backend.state.renders.at(-1)?.lights?.[0]?.position).toEqual([0, 0.25, 0]);

    view.play();
    scheduler.advance(250);
    view.pause();
    expect(latest(backend)).toBe(initial);
    expect(backend.state.renders.at(-1)?.cameraPosition).toEqual([0.5, 0, -10]);
    expect(backend.state.renders.at(-1)?.lights?.[0]?.position).toEqual([0, 0.5, 0]);
    expect(view.exportSTL()).toEqual(stl);
    view.dispose();
  });

  it('[API-R022] rebuilds changed commands to match fresh geometry', () => {
    const source = `
      startshape S
      duration 1
      fps 1
      rule S : SHIFT dynamic { LINETO { z 1 } }
      rule SHIFT { FRAME {} FRAME { x 1 } }
    `;
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(source).ok).toBe(true);
    const initial = latest(backend);
    const before = view.exportSTL();
    view.seek(0.5);
    expect(latest(backend)).not.toBe(initial);
    expect(latest(backend)).toEqual(geometry(source, 0.5));
    expect(view.exportSTL()).not.toEqual(before);
    const changed = latest(backend);
    view.seek(0.5);
    expect(latest(backend)).toBe(changed);
    view.dispose();
  });

  it.each(['default', 'named'])('[API-R022] rebuilds a changing %s line profile', (mode) => {
    const source = `
      startshape S
      duration 1
      fps 1
      ${mode === 'default' ? 'linerule PROFILE' : ''}
      rule S dynamic { ${mode === 'default' ? 'LINETO' : 'LINETO(PROFILE)'} { z 1 } }
      rule PROFILE : SHIFT {
        VERTEX { x 1 ry 90 }
        VERTEX { y 1 rx -90 }
        VERTEX { x -1 ry -90 }
        CLOSE
      }
      rule SHIFT { FRAME {} FRAME { x 0.25 } }
    `;
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(source).ok).toBe(true);
    const initial = latest(backend);
    view.seek(0.5);
    expect(latest(backend)).not.toBe(initial);
    expect(latest(backend)).toEqual(geometry(source, 0.5));
    view.dispose();
  });

  it('[API-R022] distinguishes negative zero in geometry inputs', () => {
    const source = `
      startshape S
      duration 1
      fps 1
      rule S : SIGN dynamic { LINETO { z 1 } }
      rule SIGN { FRAME { s -0 } FRAME { s -1 } }
    `;
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(source).ok).toBe(true);
    const initial = latest(backend);
    view.seek(0.5);
    expect(latest(backend)).not.toBe(initial);
    expect(latest(backend)).toEqual(geometry(source, 0.5));
    view.dispose();
  });

  it('[API-R022] rebuilds on recompile and isolates views with different isosurfaces', () => {
    const source = (radiusSquared: number) => `
      startshape S
      isosurface BALL {
        xyz -1 1 6
        function { ${radiusSquared} - x*x - y*y - z*z }
      }
      rule S { BALL }
    `;
    const firstBackend = fakeBackend();
    const first = createModeler({ backend: firstBackend });
    expect(first.compile(source(0.64)).ok).toBe(true);
    const initial = latest(firstBackend);
    const large = first.exportSTL();
    expect(first.compile(source(0.36)).ok).toBe(true);
    expect(latest(firstBackend)).not.toBe(initial);
    expect(first.exportSTL()).not.toEqual(large);
    const small = latest(firstBackend);
    expect(first.compile(source(0.36)).ok).toBe(true);
    expect(latest(firstBackend)).not.toBe(small);

    const secondBackend = fakeBackend();
    const second = createModeler({ backend: secondBackend });
    expect(second.compile(source(0.64)).ok).toBe(true);
    expect(latest(secondBackend)).not.toBe(latest(firstBackend));
    expect(second.exportSTL()).toEqual(large);
    first.dispose();
    second.dispose();
  });

  it('[API-R022] preserves geometry diagnostics without replacing valid compiled buffers', () => {
    const source = `
      startshape S
      duration 1
      fps 1
      rule S : SCALE dynamic { LINETO { z 1 } }
      rule SCALE { FRAME {} FRAME { s 1e308 } }
    `;
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(source).ok).toBe(true);
    const initial = latest(backend);
    const stl = view.exportSTL();
    expectModelerError(() => view.seek(1), 'GEO-E003');
    expect(view.exportSTL()).toEqual(stl);
    view.seek(0);
    expect(latest(backend)).toBe(initial);
    view.dispose();
  });

  it('[API-R022] refreshes unavailable backends after recovery and clears failed compiles', () => {
    const backend = fakeBackend({ available: false });
    const view = createModeler({ backend });
    expect(view.compile(STATIC_GEOMETRY).ok).toBe(true);
    view.seek(0.25);
    expect(backend.state.uploads).toHaveLength(0);
    backend.setAvailable(true);
    view.seek(0.5);
    const initial = latest(backend);
    expect(backend.state.renders.at(-1)?.cameraPosition).toEqual([0.5, 0, -10]);
    backend.setAvailable(false);
    view.seek(0.75);
    backend.setAvailable(true);
    view.seek(1);
    expect(latest(backend)).toBe(initial);
    expect(backend.state.renders.at(-1)?.cameraPosition).toEqual([1, 0, -10]);
    expect(view.compile('rule S {').ok).toBe(false);
    expectModelerError(() => view.exportSTL(), 'API-E004');
    expect(view.compile(STATIC_GEOMETRY).ok).toBe(true);
    expect(latest(backend)).not.toBe(initial);
    view.dispose();
  });
});
