import type {
  ExecutionProfile,
  MonitorInput,
  ModuleContext,
  RetailAccount,
  SiteModule,
  TaskRecord,
} from '@grail-bot/core';

export const mockSiteModule: SiteModule = {
  moduleId: 'mock',
  supportedModes: ['MonitorOnly', 'MonitorThenCheckout', 'CheckoutOnly'],
  supportedMonitorInputTypes: ['url', 'keyword'],
  async checkStock(ctx: ModuleContext, input: MonitorInput) {
    ctx.log('info', `Mock monitor check: ${input.payload}`);
    const forced = process.env.GRAIL_MOCK_IN_STOCK;
    const inStock =
      forced === '1' ? true : forced === '0' ? false : Math.random() > 0.85;
    return {
      inStock,
      sizes: inStock ? ['US 10'] : [],
      productTitle: 'Mock Product',
      detectedAt: new Date().toISOString(),
    };
  },
  async checkout(ctx: ModuleContext, task: TaskRecord, _profile: ExecutionProfile) {
    ctx.log('info', `Mock checkout for task ${task.id}`);
    await new Promise((r) => setTimeout(r, 800));
    return { success: true, orderId: `MOCK-${task.id}`, message: 'Mock order placed' };
  },
  async healthCheck() {
    return { ok: true, message: 'Mock module healthy' };
  },
};