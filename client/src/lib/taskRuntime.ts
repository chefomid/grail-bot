import type { ExecutionProfile, SiteModuleId, TaskMode, TaskRecord, TaskStatus } from '@grail-bot/core';
import type { Task } from '../types/models';

export function siteModuleIdFromSite(site: string): SiteModuleId {
  const s = site.toLowerCase();
  if (s === 'mock' || s === 'demo') return 'mock';
  if (s.includes('shopify') || s === 'shopify') return 'shopify';
  if (s.includes('nike') || s === 'nike-snkrs') return 'nike-snkrs';
  return 'shopify';
}

export function toTaskRecord(task: Task): TaskRecord {
  return {
    id: task.id,
    taskGroupId: task.taskGroupId ?? 'default',
    siteModuleId: task.siteModuleId ?? siteModuleIdFromSite(task.site),
    mode: (task.mode ?? 'MonitorThenCheckout') as TaskMode,
    name: task.name,
    site: task.site,
    productUrl: task.productUrl,
    sku: task.sku ?? '',
    size: task.size,
    quantity: task.quantity ?? 1,
    status: (task.status as TaskStatus) ?? 'idle',
    message: task.message,
    profileId: task.profile,
    proxyGroupId: task.proxyGroupId,
    retailAccountId: task.retailAccountId,
  };
}

type ProfileLike = {
  shippingInfo: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    address1: string;
    address2?: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
  };
  billingInfo: {
    cardholderName: string;
    cardNumber: string;
    expiryMonth: string;
    expiryYear: string;
    cvv: string;
  };
};

export function buildExecutionProfile(profile: ProfileLike): ExecutionProfile {
  const s = profile.shippingInfo;
  const b = profile.billingInfo;
  return {
    shipping: {
      id: 'runtime',
      name: 'checkout',
      firstName: s.firstName,
      lastName: s.lastName,
      email: s.email,
      phone: s.phone,
      address1: s.address1,
      address2: s.address2,
      city: s.city,
      state: s.state,
      zip: s.zipCode,
      country: s.country,
    },
    paymentPlaintext: {
      cardholderName: b.cardholderName,
      cardNumber: b.cardNumber,
      cvv: b.cvv,
      expMonth: b.expiryMonth,
      expYear: b.expiryYear,
    },
  };
}