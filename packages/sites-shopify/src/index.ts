import type {
  ExecutionProfile,
  MonitorInput,
  ModuleContext,
  SiteModule,
  TaskRecord,
} from '@grail-bot/core';
import { chromium, type Browser } from 'playwright';

let sharedBrowser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (!sharedBrowser) {
    sharedBrowser = await chromium.launch({ headless: true });
  }
  return sharedBrowser;
}

export async function closeShopifyBrowser() {
  if (sharedBrowser) {
    await sharedBrowser.close();
    sharedBrowser = null;
  }
}

function parseProductUrl(input: MonitorInput, storeBase?: string): { origin: string; handle?: string; productJsonUrl: string } {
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

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'GrailBot-Monitor/1.0' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json() as Promise<T>;
}

export const shopifySiteModule: SiteModule = {
  moduleId: 'shopify',
  supportedModes: ['MonitorOnly', 'MonitorThenCheckout', 'CheckoutOnly'],
  supportedMonitorInputTypes: ['url', 'keyword', 'variant'],
  async checkStock(ctx, input, storeBaseUrl) {
    const { productJsonUrl, handle } = parseProductUrl(input, storeBaseUrl ?? process.env.GRAIL_SHOPIFY_STORE_URL);
    ctx.log('info', `Shopify poll: ${productJsonUrl}`);

    let passwordPageUp = false;
    try {
      const origin = new URL(productJsonUrl).origin;
      const pw = await fetch(`${origin}/password`, { method: 'HEAD' });
      passwordPageUp = pw.status === 200 || pw.redirected;
    } catch {
      /* ignore */
    }

    if (handle) {
      const data = await fetchJson<{ title: string; variants: { available: boolean; title: string }[] }>(productJsonUrl);
      const available = data.variants?.filter((v) => v.available) ?? [];
      return {
        inStock: available.length > 0,
        sizes: available.map((v) => v.title),
        productTitle: data.title,
        passwordPageUp,
        detectedAt: new Date().toISOString(),
      };
    }

    const data = await fetchJson<{ products: { title: string; variants: { available: boolean; title: string }[] }[] }>(
      productJsonUrl,
    );
    const keyword = input.inputType === 'keyword' ? input.payload.toLowerCase() : '';
    for (const p of data.products ?? []) {
      if (keyword && !p.title.toLowerCase().includes(keyword)) continue;
      const available = p.variants?.filter((v) => v.available) ?? [];
      if (available.length > 0) {
        return {
          inStock: true,
          sizes: available.map((v) => v.title),
          productTitle: p.title,
          passwordPageUp,
          detectedAt: new Date().toISOString(),
        };
      }
    }
    return { inStock: false, sizes: [], passwordPageUp, detectedAt: new Date().toISOString() };
  },
  async checkout(ctx, task, profile) {
    const productUrl = task.productUrl || process.env.GRAIL_TEST_PRODUCT_URL;
    if (!productUrl) {
      return { success: false, errorCode: 'NO_URL', message: 'Missing productUrl on task or GRAIL_TEST_PRODUCT_URL' };
    }

    const pay = profile.paymentPlaintext;
    if (!pay?.cardNumber) {
      return { success: false, errorCode: 'NO_PAYMENT', message: 'Payment details not available in vault' };
    }

    ctx.log('info', `Starting Playwright checkout: ${productUrl}`);
    const browser = await getBrowser();
    const launchOptions: Parameters<Browser['newContext']>[0] = {};
    if (ctx.proxy?.server) {
      launchOptions.proxy = {
        server: ctx.proxy.server,
        username: ctx.proxy.username,
        password: ctx.proxy.password,
      };
    }
    const browserContext = await browser.newContext(launchOptions);
    const page = await browserContext.newPage();

    try {
      await page.goto(productUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
      const addBtn = page.locator('form[action*="/cart/add"] button[type="submit"], button[name="add"]').first();
      await addBtn.click({ timeout: 15000 });
      ctx.log('info', 'Added to cart');
      await page.goto(new URL('/checkout', productUrl).toString(), { waitUntil: 'domcontentloaded', timeout: 60000 }).catch(async () => {
        await page.goto(new URL('/cart', productUrl).toString());
        await page.locator('a[href*="/checkout"], button[name="checkout"]').first().click({ timeout: 15000 });
      });

      await page.fill('#email, input[name="email"]', profile.shipping.email, { timeout: 20000 }).catch(() => {});
      await page.fill('input[name="firstName"]', profile.shipping.firstName).catch(() => {});
      await page.fill('input[name="lastName"]', profile.shipping.lastName).catch(() => {});
      await page.fill('input[name="address1"]', profile.shipping.address1).catch(() => {});
      await page.fill('input[name="city"]', profile.shipping.city).catch(() => {});
      await page.fill('input[name="postalCode"], input[name="zip"]', profile.shipping.zip).catch(() => {});
      await page.fill('input[name="phone"]', profile.shipping.phone).catch(() => {});

      await page.fill('input[name="number"], input[name="card_number"]', pay.cardNumber).catch(() => {});
      await page.fill('input[name="name"]', pay.cardholderName).catch(() => {});
      await page.fill('input[name="verification_value"]', pay.cvv).catch(() => {});

      ctx.log('info', 'Submitting checkout (test store may require manual captcha)');
      const payBtn = page.locator('button[type="submit"]:has-text("Pay"), #checkout-pay-button').first();
      await payBtn.click({ timeout: 15000 }).catch(() => {});

      await page.waitForTimeout(3000);
      const url = page.url();
      const success = url.includes('thank') || url.includes('orders');
      return {
        success,
        orderId: success ? `SHOP-${Date.now()}` : undefined,
        message: success ? 'Checkout completed' : 'Checkout incomplete — check captcha or payment on dev store',
        errorCode: success ? undefined : 'CHECKOUT_INCOMPLETE',
      };
    } catch (e) {
      return { success: false, errorCode: 'PLAYWRIGHT', message: (e as Error).message };
    } finally {
      await browserContext.close();
    }
  },
  async healthCheck(ctx) {
    try {
      const base = process.env.GRAIL_SHOPIFY_STORE_URL;
      if (!base) return { ok: true, message: 'No GRAIL_SHOPIFY_STORE_URL set' };
      await fetchJson(`${base.replace(/\/$/, '')}/products.json?limit=1`);
      return { ok: true, message: 'Shopify storefront reachable' };
    } catch (e) {
      ctx.log('warn', (e as Error).message);
      return { ok: false, message: (e as Error).message };
    }
  },
};