import type { MonitorInput } from '@grail-bot/core';

export function parseProductUrl(
  input: MonitorInput,
  storeBase?: string,
): { origin: string; handle?: string; productJsonUrl: string } {
  const raw = input.inputType === 'url' ? input.payload : storeBase ?? '';
  if (input.inputType === 'url' && input.payload.includes('/products/')) {
    const u = new URL(input.payload);
    const handle = u.pathname.split('/products/')[1]?.split('/')[0]?.split('?')[0];
    return {
      origin: u.origin,
      handle,
      productJsonUrl: handle ? `${u.origin}/products/${handle}.js` : `${u.origin}/products.json?limit=1`,
    };
  }
  const origin = (storeBase ?? raw).replace(/\/$/, '');
  return { origin, productJsonUrl: `${origin}/products.json?limit=250` };
}