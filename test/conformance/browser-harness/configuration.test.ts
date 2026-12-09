import { expect, it, vi } from 'vitest';
import {
  browserConfiguration,
  resolveDownloadPath,
  softwareFlags,
  validateNativeAdapter,
  windowsPathToLinux,
} from '../../../scripts/browser-session.mjs';
it('[RND-R074] selects native by default and rejects invalid modes before launch', () => {
  expect(browserConfiguration({}).mode).toBe('native');
  expect(browserConfiguration({ MODELER_BROWSER: 'swiftshader' }).mode).toBe('swiftshader');
  for (const mode of ['', 'auto', 'chromium'])
    expect(() => browserConfiguration({ MODELER_BROWSER: mode })).toThrow(/MODELER_BROWSER/);
});
it('[RND-R075] verifies actual NVIDIA hardware and separates software flags', () => {
  expect(() => validateNativeAdapter({ vendor: 'nvidia', isFallbackAdapter: false })).not.toThrow();
  for (const info of [
    null,
    { vendor: 'intel', isFallbackAdapter: false },
    { vendor: 'nvidia', isFallbackAdapter: true },
    { vendor: 'nvidia' },
  ])
    expect(() => validateNativeAdapter(info)).toThrow(/NVIDIA/);
  expect(softwareFlags()).toContain('--use-angle=swiftshader');
});
it('[RND-R077] resolves only completed GUID exports into the owned Windows directory', async () => {
  expect(windowsPathToLinux('C:\\Users\\test user\\Temp\\downloads')).toBe(
    '/mnt/c/Users/test user/Temp/downloads',
  );
  const guid = '12345678-abcd-abcd-abcd-123456789abc';
  const download = { failure: async () => null, path: async () => `/tmp/artifacts/${guid}` };
  const access = vi.fn().mockResolvedValue({ isFile: () => true });
  expect(await resolveDownloadPath(download as never, 'C:\\Temp\\owned\\downloads', access)).toBe(
    `/mnt/c/Temp/owned/downloads/${guid}`,
  );
  expect(await resolveDownloadPath(download as never, null, access)).toBe(`/tmp/artifacts/${guid}`);
  await expect(
    resolveDownloadPath({ failure: async () => 'failed' } as never, 'C:\\Temp', access),
  ).rejects.toThrow(/failed/);
  await expect(
    resolveDownloadPath(
      { failure: async () => null, path: async () => '/tmp/..' } as never,
      'C:\\Temp',
      access,
    ),
  ).rejects.toThrow(/artifact/);
  await expect(
    resolveDownloadPath(
      download as never,
      'C:\\Temp',
      vi.fn().mockResolvedValue({ isFile: () => false }),
    ),
  ).rejects.toThrow(/regular file/);
});
