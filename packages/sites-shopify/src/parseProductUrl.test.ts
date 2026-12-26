import { describe, expect, it } from 'vitest';
import { parseProductUrl } from './parseProductUrl';

describe('parseProductUrl', () => {
  it('builds product .js URL from product page', () => {
    const r = parseProductUrl({
      id: '1',
      taskGroupId: 'g',
      inputType: 'url',
      payload: 'https://shop.test/products/air-max?variant=1',
      enabled: true,
    });
    expect(r.origin).toBe('https://shop.test');
    expect(r.handle).toBe('air-max');
    expect(r.productJsonUrl).toBe('https://shop.test/products/air-max.js');
  });

  it('falls back to products.json when store base only', () => {
    const r = parseProductUrl(
      {
        id: '1',
        taskGroupId: 'g',
        inputType: 'keyword',
        payload: 'sneaker',
        enabled: true,
      },
      'https://shop.test/',
    );
    expect(r.productJsonUrl).toBe('https://shop.test/products.json?limit=250');
  });
});