import { describe, expect, it } from 'vitest';
import { buildExecutionProfile, siteModuleIdFromSite, toTaskRecord } from './taskRuntime';
import type { Task } from '../types/models';

describe('taskRuntime', () => {
  it('maps site strings to module ids', () => {
    expect(siteModuleIdFromSite('mock')).toBe('mock');
    expect(siteModuleIdFromSite('shopify')).toBe('shopify');
    expect(siteModuleIdFromSite('nike-snkrs')).toBe('nike-snkrs');
  });

  it('converts Task to TaskRecord', () => {
    const task: Task = {
      id: 5,
      site: 'shopify',
      siteModuleId: 'shopify',
      taskGroupId: 'grp-1',
      mode: 'MonitorOnly',
      quantity: 2,
      productUrl: 'https://store.test/products/x',
      sku: 'SKU',
      size: '10',
      status: 'idle',
      createdAt: new Date(),
      updatedAt: new Date(),
      profile: 'prof-1',
    };
    const record = toTaskRecord(task);
    expect(record.id).toBe(5);
    expect(record.taskGroupId).toBe('grp-1');
    expect(record.siteModuleId).toBe('shopify');
    expect(record.mode).toBe('MonitorOnly');
    expect(record.quantity).toBe(2);
    expect(record.profileId).toBe('prof-1');
  });

  it('buildExecutionProfile maps shipping zip field', () => {
    const profile = buildExecutionProfile({
      shippingInfo: {
        firstName: 'A',
        lastName: 'B',
        email: 'a@b.com',
        phone: '1',
        address1: '123 St',
        city: 'C',
        state: 'S',
        zipCode: '99999',
        country: 'US',
      },
      billingInfo: {
        cardholderName: 'A B',
        cardNumber: '4111',
        expiryMonth: '01',
        expiryYear: '30',
        cvv: '999',
        useShippingAsBilling: true,
      },
    });
    expect(profile.shipping.zip).toBe('99999');
    expect(profile.paymentPlaintext?.cardNumber).toBe('4111');
  });
});