import { afterEach, describe, expect, it, vi } from 'vitest';

const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');

function restore(name: string, descriptor: PropertyDescriptor | undefined): void {
  if (descriptor === undefined) {
    Reflect.deleteProperty(globalThis, name);
  } else {
    Object.defineProperty(globalThis, name, descriptor);
  }
}

afterEach(() => {
  restore('document', originalDocument);
  restore('window', originalWindow);
});

describe('public api import safety', () => {
  it('[API-R010] imports without touching DOM globals', async () => {
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      get() {
        throw new Error('document accessed during import');
      },
    });
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      get() {
        throw new Error('window accessed during import');
      },
    });

    vi.resetModules();
    const module = await import('../../../src/index.js');
    expect(module.VERSION).toMatch(/^\d+\.\d+\.\d+/);
    expect(typeof module.createModeler).toBe('function');
  });
});
