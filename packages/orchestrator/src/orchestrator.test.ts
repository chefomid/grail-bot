import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExecutionProfile, TaskRecord, WorkerEvent } from '@grail-bot/core';
import { mockSiteModule } from '@grail-bot/sites-mock';
import { TaskOrchestrator } from './index';

const executionProfile: ExecutionProfile = {
  shipping: {
    id: 's',
    name: 'ship',
    firstName: 'Test',
    lastName: 'User',
    email: 'test@example.com',
    phone: '5555555555',
    address1: '1 Main',
    city: 'City',
    state: 'ST',
    zip: '12345',
    country: 'US',
  },
  paymentPlaintext: {
    cardNumber: '4111111111111111',
    cvv: '123',
    cardholderName: 'Test User',
    expMonth: '12',
    expYear: '30',
  },
};

const baseTask: TaskRecord = {
  id: 1,
  taskGroupId: 'g1',
  siteModuleId: 'mock',
  mode: 'MonitorThenCheckout',
  site: 'mock',
  productUrl: 'https://example.com/products/x',
  sku: '',
  size: 'US 10',
  quantity: 1,
  status: 'idle',
};

function createOrchestrator(events: WorkerEvent[]) {
  return new TaskOrchestrator(
    (e) => events.push(e),
    {
      getSecret: async () => null,
      resolveProfile: async () => executionProfile,
    },
    4,
  );
}

describe('TaskOrchestrator', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    process.env.GRAIL_MOCK_IN_STOCK = '1';
  });

  afterEach(() => {
    vi.useRealTimers();
    delete process.env.GRAIL_MOCK_IN_STOCK;
  });

  it('startMockFlow emits checkout-success', async () => {
    const events: WorkerEvent[] = [];
    const orch = createOrchestrator(events);
    orch.registerModule(mockSiteModule);

    const flow = orch.startMockFlow({ ...baseTask });
    await vi.runAllTimersAsync();
    await flow;

    expect(events.some((e) => e.type === 'checkout-success')).toBe(true);
    expect(
      events.some(
        (e) => e.type === 'task-update' && 'status' in e.payload && e.payload.status === 'success',
      ),
    ).toBe(true);
  });

  it('stopTask emits stopped status', () => {
    const events: WorkerEvent[] = [];
    const orch = createOrchestrator(events);
    orch.stopTask(99);
    expect(events.find((e) => e.type === 'task-update' && e.payload.taskId === 99)?.payload.status).toBe('stopped');
  });

  it('startTaskGroup emits monitor-update from mock module', async () => {
    const events: WorkerEvent[] = [];
    const orch = createOrchestrator(events);
    orch.registerModule(mockSiteModule);

    orch.registerTaskGroup({
      group: {
        id: 'g1',
        name: 'Test',
        siteModuleId: 'mock',
        monitorIntervalMs: 200,
        autoCheckout: false,
      },
      inputs: [
        {
          id: 'in1',
          taskGroupId: 'g1',
          inputType: 'url',
          payload: 'https://example.com/p',
          enabled: true,
        },
      ],
      tasks: [{ ...baseTask, mode: 'MonitorOnly' }],
    });

    await orch.startTaskGroup('g1');
    await vi.advanceTimersByTimeAsync(200);
    orch.stopTaskGroup('g1');

    expect(events.some((e) => e.type === 'monitor-update' && e.payload.groupId === 'g1')).toBe(true);
  });
});

describe.skipIf(!process.env.GRAIL_NETWORK_TESTS)('TaskOrchestrator.testProxy', () => {
  it('hits example.com when network tests enabled', async () => {
    const orch = createOrchestrator([]);
    const result = await orch.testProxy({ host: 'invalid.proxy.example', port: 1 });
    expect(result.success).toBe(false);
  });
});