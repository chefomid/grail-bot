import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import type { SiteModule } from '@grail-bot/core';
import { AlertBus, GroupMonitor } from './index';

describe('GroupMonitor', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('publishes when mock module reports in stock', async () => {
    const bus = new AlertBus();
    const received: unknown[] = [];
    bus.subscribe((p) => received.push(p));

    const mod: Pick<SiteModule, 'checkStock'> = {
      checkStock: async () => ({
        inStock: true,
        sizes: ['US 10'],
        detectedAt: new Date().toISOString(),
      }),
    };

    const mon = new GroupMonitor(
      {
        groupId: 'grp',
        intervalMs: 500,
        inputs: [
          { id: '1', taskGroupId: 'grp', inputType: 'url', payload: 'https://x.test/products/a', enabled: true },
        ],
        module: mod as SiteModule,
        createContext: () => ({ log: () => {}, getSecret: async () => null }),
      },
      bus,
    );

    mon.start();
    await vi.advanceTimersByTimeAsync(0);
    mon.stop();

    expect(received.length).toBeGreaterThan(0);
    expect((received[0] as { inStock: boolean }).inStock).toBe(true);
  });
});