import { patch } from './car.mjs';
import { clamp, dot, ground, sub, unit } from './physics.mjs';

export function followCamera([x, y, z], heading, camY, mode) {
  const h = heading + (mode === 2 ? 0.77 : 0);
  const back = [8.85, 12, 8.2][mode];
  const lift = [2.84, 5.25, 2.3][mode];
  const ex = x - Math.sin(h) * back;
  const ez = z + Math.cos(h) * back;
  const ey = Math.max(camY + lift, ground(ex, ez) + 1.4, y + 1.12);
  const gap = Math.max(0, y - ground(x, z) - 0.82);
  return {
    position: [ex, ey, ez],
    target: [
      x + Math.sin(h) * 8,
      camY + [-0.1, -0.82, 0.21][mode] - Math.min(1.15, 0.22 * gap),
      z - Math.cos(h) * 8,
    ],
  };
}

export function updateView(view, state, pose, resize) {
  view.batch(() => {
    if (resize) {
      const { width, height, dpr } = resize;
      view.resize(width, height, Math.min(2, dpr, 1800 / Math.max(width, height)));
      // Preserve the vertical framing on desktop and a minimum horizontal field on phones.
      const halfHeight = Math.max(0.48, (0.44 * height) / width);
      view.setProjection({
        fov: Math.min(179, (360 * Math.atan(halfHeight)) / Math.PI),
        // Solve the original clip-space z = 1.0003 * distance - 0.17 at ±w.
        near: 0.17 / 2.0003,
        far: 0.17 / 0.0003,
      });
    }
    view.setCamera(pose);
    view.setLiveParams(patch(state));
  });
}

export function waypoint(view, { position, target }, point, { width, height }) {
  const screen = view.project(point);
  // The arrow cutoff is in metres along the camera axis. Screen depth is normalized.
  const forward = unit(sub(target, position));
  const delta = sub(point, position);
  const behind = !screen || dot(delta, forward) < 0.1;
  const side = delta[2] * forward[0] - delta[0] * forward[2];
  const u = behind ? (side > 0 ? 1 : -1) : (2 * screen.x) / width - 1;
  const off = behind || Math.abs(u) > 0.91;
  return {
    left: 50 + (width < 600 ? 38 : 44) * clamp(u / 0.88, -1, 1),
    top: off ? 44 : clamp((100 * screen.y) / height, width <= 680 ? 24 : 20, 62),
    angle: off ? -90 * Math.sign(u) : 0,
  };
}
