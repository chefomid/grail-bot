export type SiteModuleId = 'shopify' | 'mock' | 'nike-snkrs';

export type TaskMode =
  | 'MonitorOnly'
  | 'CheckoutOnly'
  | 'MonitorThenCheckout'
  | 'RefreshSession'
  | 'DrawBrowser'
  | 'DrawRequest'
  | 'FlowRequest'
  | 'SetDefaults';

export type TaskStatus =
  | 'idle'
  | 'queued_capacity'
  | 'monitoring'
  | 'carted'
  | 'running'
  | 'submitting'
  | 'success'
  | 'error'
  | 'stopped';

export type MonitorInputType = 'keyword' | 'url' | 'variant' | 'pid';

export interface MonitorInput {
  id: string;
  taskGroupId: string;
  inputType: MonitorInputType;
  payload: string;
  enabled: boolean;
}

export interface TaskGroup {
  id: string;
  name: string;
  siteModuleId: SiteModuleId;
  monitorIntervalMs: number;
  autoCheckout: boolean;
}

export interface RuntimeTaskGroup {
  group: TaskGroup;
  inputs: MonitorInput[];
  tasks: TaskRecord[];
}

export interface RetailAccount {
  id: string;
  siteModuleId: SiteModuleId;
  label: string;
  email: string;
  vaultRef: string;
  loginProxyId?: string;
  sessionStatus: 'unknown' | 'valid' | 'expired' | 'banned';
}

export interface PaymentMethodMeta {
  id: string;
  label: string;
  cardholderName: string;
  last4: string;
  expMonth: string;
  expYear: string;
  vaultRef: string;
}

export interface ShippingProfile {
  id: string;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address1: string;
  address2?: string;
  city: string;
  state: string;
  zip: string;
  country: string;
}

export interface TaskRecord {
  id: number;
  taskGroupId: string;
  siteModuleId: SiteModuleId;
  mode: TaskMode;
  name?: string;
  site: string;
  productUrl: string;
  sku: string;
  size: string;
  quantity: number;
  status: TaskStatus;
  message?: string;
  profileId?: string;
  retailAccountId?: string;
  proxyGroupId?: string;
}

export interface StockResult {
  inStock: boolean;
  sizes: string[];
  productTitle?: string;
  price?: string;
  passwordPageUp?: boolean;
  detectedAt: string;
}

export interface CheckoutResult {
  success: boolean;
  orderId?: string;
  errorCode?: string;
  message: string;
}

export interface TaskLogLine {
  taskId: number;
  level: 'info' | 'warn' | 'error';
  message: string;
  timestamp: string;
}

export interface TaskUpdatePayload {
  taskId: number;
  status: TaskStatus;
  message?: string;
  logs?: TaskLogLine[];
}

export interface MonitorUpdatePayload {
  groupId: string;
  productUrl?: string;
  inStock: boolean;
  sizes?: string[];
  metrics?: { detectedAt: string; notifiedAt: string };
}

export interface CheckoutSuccessPayload {
  taskId: number;
  orderId?: string;
}

export interface CheckoutFailurePayload {
  taskId: number;
  code: string;
  message: string;
}

export type WorkerEvent =
  | { type: 'task-update'; payload: TaskUpdatePayload }
  | { type: 'monitor-update'; payload: MonitorUpdatePayload }
  | { type: 'checkout-success'; payload: CheckoutSuccessPayload }
  | { type: 'checkout-failure'; payload: CheckoutFailurePayload }
  | { type: 'task-log'; payload: TaskLogLine }
  | { type: 'proxy-status-change'; payload: { proxyId: string; status: string; latencyMs?: number } };

export interface ExecutionProfile {
  shipping: ShippingProfile;
  paymentVaultRef?: string;
  paymentPlaintext?: { cardNumber: string; cvv: string; cardholderName: string; expMonth: string; expYear: string };
}

export interface ModuleContext {
  log: (level: 'info' | 'warn' | 'error', message: string) => void;
  getSecret: (vaultRef: string) => Promise<string | null>;
  proxy?: { server: string; username?: string; password?: string };
}

export interface SiteModule {
  moduleId: SiteModuleId;
  supportedModes: TaskMode[];
  supportedMonitorInputTypes: MonitorInputType[];
  checkStock: (ctx: ModuleContext, input: MonitorInput, storeBaseUrl?: string) => Promise<StockResult>;
  checkout: (ctx: ModuleContext, task: TaskRecord, profile: ExecutionProfile) => Promise<CheckoutResult>;
  refreshSession?: (ctx: ModuleContext, account: RetailAccount) => Promise<{ ok: boolean; message: string }>;
  healthCheck: (ctx: ModuleContext) => Promise<{ ok: boolean; message: string }>;
}