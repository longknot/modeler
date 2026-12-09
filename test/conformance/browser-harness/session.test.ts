import { expect, it, vi } from 'vitest';
import {
  browserConfiguration,
  createBrowserLauncher,
  launchNativeChrome,
} from '../../../scripts/browser-session.mjs';
function dependencies() {
  const browser = {
    newBrowserCDPSession: vi.fn().mockResolvedValue({ send: vi.fn().mockResolvedValue({}) }),
    close: vi.fn().mockResolvedValue(undefined),
  };
  return {
    browser,
    launchNative: vi.fn().mockResolvedValue({
      profile: 'C:\\Temp\\modeler-native-test-12345678901234567890123456789012',
      pid: 123,
      port: 9000,
    }),
    connect: vi.fn().mockResolvedValue(browser),
    launchSoftware: vi.fn().mockResolvedValue(browser),
    cleanupNative: vi.fn().mockResolvedValue({ profileRemoved: true }),
    verifyGpu: vi.fn().mockResolvedValue({ vendor: 'nvidia', isFallbackAdapter: false }),
    log: vi.fn(),
  };
}
it('[RND-R076] cleans owned launch on connection/probe failure and closes idempotently', async () => {
  for (const field of ['connect', 'verifyGpu'] as const) {
    const d = dependencies();
    d[field].mockRejectedValue(new Error(field));
    await expect(createBrowserLauncher(d as never)()).rejects.toThrow(field);
    expect(d.cleanupNative).toHaveBeenCalledOnce();
  }
  const d = dependencies();
  const session = await createBrowserLauncher(d as never)();
  await Promise.all([session.close(), session.close()]);
  expect(d.cleanupNative).toHaveBeenCalledOnce();
  expect(d.browser.close).toHaveBeenCalledOnce();
});
it('[RND-R076] cleans a launch timeout before metadata', async () => {
  const run = vi
    .fn()
    .mockResolvedValueOnce('C:\\Temp\\')
    .mockRejectedValueOnce(new Error('launch timeout'))
    .mockResolvedValueOnce({ profileRemoved: true });
  await expect(launchNativeChrome(browserConfiguration({}), run)).rejects.toThrow(/timeout/);
  expect(run).toHaveBeenCalledTimes(3);
  expect(run.mock.calls[2]?.[0]).toContain('modeler-native-test-');
});
it('[RND-R075] software is explicit and does not invoke Windows operations', async () => {
  const d = dependencies();
  const session = await createBrowserLauncher(d as never)({
    environment: { MODELER_BROWSER: 'swiftshader' },
  });
  expect(d.launchNative).not.toHaveBeenCalled();
  expect(d.launchSoftware).toHaveBeenCalledOnce();
  await session.close();
});

it('[RND-R076] preserves both primary and cleanup errors', async () => {
  const d = dependencies();
  d.verifyGpu.mockRejectedValue(new Error('probe failed'));
  d.cleanupNative.mockRejectedValue(new Error('cleanup failed'));
  const error = await createBrowserLauncher(d as never)().catch((error) => error);
  expect(error.message).toContain('probe failed');
  expect(error.cause).toBeInstanceOf(AggregateError);
});

it('[RND-R076] rejects foreign profiles before cleanup and guards the Windows TEMP parent', async () => {
  const { cleanupNativeChrome } = await import('../../../scripts/browser-session.mjs');
  const run = vi.fn().mockResolvedValue({ profileRemoved: true });
  await expect(
    cleanupNativeChrome({ profile: 'C:\\Users\\personal' }, browserConfiguration({}), run),
  ).rejects.toThrow(/foreign/);
  expect(run).not.toHaveBeenCalled();
  await cleanupNativeChrome(
    { profile: 'C:\\Temp\\modeler-native-test-12345678901234567890123456789012' },
    browserConfiguration({}),
    run,
  );
  expect(run.mock.calls[0]?.[0]).toContain('[IO.Path]::GetTempPath()');
  expect(run.mock.calls[0]?.[0]).toContain('Refusing foreign profile');
});

it('[RND-R076] preserves callback and teardown failures together', async () => {
  const { withCleanup } = await import('../../../scripts/browser-session.mjs');
  const primary = new Error('callback');
  const cleanup = new Error('teardown');
  const error = await withCleanup(
    async () => {
      throw primary;
    },
    async () => {
      throw cleanup;
    },
  ).catch((error) => error);
  expect(error).toBeInstanceOf(AggregateError);
  expect(error.errors).toEqual([primary, cleanup]);
});
