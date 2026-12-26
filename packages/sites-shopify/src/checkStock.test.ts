import { readFileSync } from 'fs';
import { join } from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { shopifySiteModule } from './index';

const fixtureDir = join(process.cwd(), 'packages', 'sites-shopify', 'fixtures');
const productFixture = JSON.parse(readFileSync(join(fixtureDir, 'product-handle.json'), 'utf8'));

const ctx = { log: () => {}, getSecret: async () => null };

describe('shopifySiteModule.checkStock', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('parses variant availability from fixture JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        const u = String(url);
        if (u.includes('/password')) {
          return new Response('', { status: 404 });
        }
        if (u.endsWith('.js')) {
          return new Response(JSON.stringify(productFixture), { status: 200 });
        }
        return new Response('', { status: 404 });
      }),
    );

    const result = await shopifySiteModule.checkStock(
      ctx,
      {
        id: '1',
        taskGroupId: 'g',
        inputType: 'url',
        payload: 'https://dev.myshopify.com/products/test-sneaker',
        enabled: true,
      },
      'https://dev.myshopify.com',
    );

    expect(result.inStock).toBe(true);
    expect(result.sizes).toEqual(['US 10']);
    expect(result.productTitle).toBe('Test Sneaker');
  });
});