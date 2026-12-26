import { afterEach, describe, expect, it } from 'vitest';
import { mockSiteModule } from './index';

const ctx = { log: () => {}, getSecret: async () => null };

describe('mockSiteModule', () => {
  afterEach(() => {
    delete process.env.GRAIL_MOCK_IN_STOCK;
  });

  it('checkStock is always in stock when GRAIL_MOCK_IN_STOCK=1', async () => {
    process.env.GRAIL_MOCK_IN_STOCK = '1';
    const result = await mockSiteModule.checkStock(ctx, {
      id: '1',
      taskGroupId: 'g',
      inputType: 'url',
      payload: 'https://example.com',
      enabled: true,
    });
    expect(result.inStock).toBe(true);
    expect(result.sizes).toContain('US 10');
  });

  it('checkout succeeds with mock order id', async () => {
    const result = await mockSiteModule.checkout(
      ctx,
      {
        id: 42,
        taskGroupId: 'g',
        siteModuleId: 'mock',
        mode: 'CheckoutOnly',
        site: 'mock',
        productUrl: 'https://example.com',
        sku: '',
        size: '10',
        quantity: 1,
        status: 'idle',
      },
      {
        shipping: {
          id: 's',
          name: 'n',
          firstName: 'A',
          lastName: 'B',
          email: 'a@b.com',
          phone: '1',
          address1: '1',
          city: 'c',
          state: 's',
          zip: 'z',
          country: 'US',
        },
      },
    );
    expect(result.success).toBe(true);
    expect(result.orderId).toBe('MOCK-42');
  });
});