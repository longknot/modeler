import { expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => {
  const page = {
    goto: vi.fn().mockResolvedValue(undefined),
    waitForFunction: vi.fn().mockResolvedValue(undefined),
    locator: vi.fn(),
  };
  const session = {
    browser: { newPage: vi.fn().mockResolvedValue(page) },
    close: vi.fn().mockResolvedValue(undefined),
  };
  return { page, session, launch: vi.fn().mockResolvedValue(session) };
});
vi.mock('../../../scripts/browser-session.mjs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../scripts/browser-session.mjs')>()),
  browserConfiguration: () => ({ mode: 'native' }),
  launchTestBrowser: mocks.launch,
}));
import { browsers, runBrowserPage } from '../../../scripts/browser-harness.js';
it('[RND-R078] waits for CLI output and closes the shared session on success or failure', async () => {
  mocks.page.locator.mockReturnValue({ innerText: async () => '{"ok":true}' });
  expect(browsers()).toEqual(['native-nvidia']);
  expect(await runBrowserPage('native-nvidia', 'http://127.0.0.1/')).toBe('{"ok":true}');
  expect(mocks.page.waitForFunction).toHaveBeenCalledOnce();
  expect(mocks.session.close).toHaveBeenCalledOnce();
  mocks.page.goto.mockRejectedValueOnce(new Error('navigation'));
  await expect(runBrowserPage('native-nvidia', 'http://127.0.0.1/')).rejects.toThrow('navigation');
  expect(mocks.session.close).toHaveBeenCalledTimes(2);
});
