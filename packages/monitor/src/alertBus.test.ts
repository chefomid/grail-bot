import { describe, expect, it } from 'vitest';
import { AlertBus } from './index';

describe('AlertBus', () => {
  it('notifies subscribers with metrics', () => {
    const bus = new AlertBus();
    const payloads: unknown[] = [];
    bus.subscribe((p) => payloads.push(p));

    bus.publish({
      groupId: 'g1',
      inStock: true,
      sizes: ['US 10'],
      metrics: { detectedAt: '2020-01-01T00:00:00.000Z', notifiedAt: 'ignored' },
    });

    expect(payloads).toHaveLength(1);
    const p = payloads[0] as { metrics: { detectedAt: string; notifiedAt: string } };
    expect(p.metrics.detectedAt).toBe('2020-01-01T00:00:00.000Z');
    expect(p.metrics.notifiedAt).toMatch(/^\d{4}-/);
  });
});