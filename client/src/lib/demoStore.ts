import type { Task } from '../types/models';

type ActivityType =
  | 'checkout_success'
  | 'checkout_failure'
  | 'task_created'
  | 'task_started'
  | 'task_stopped'
  | 'proxy_failed'
  | 'proxy_success'
  | 'profile_updated'
  | 'settings_changed'
  | 'stock_detected'
  | 'info'
  | 'warning';

const STORAGE_KEY = 'grail-bot-demo-v2';
const DEMO_VAULT_KEY = 'grail-bot-demo-vault-insecure';

export interface DemoUser {
  id: string;
  email: string;
}

interface DemoData {
  tasks: Record<string, unknown>[];
  profiles: Record<string, unknown>[];
  proxies: Record<string, unknown>[];
  taskGroups: Record<string, unknown>[];
  monitorInputs: Record<string, unknown>[];
  retailAccounts: Record<string, unknown>[];
  settings: Record<string, unknown> | null;
  activities: Record<string, unknown>[];
  nextTaskId: number;
}

interface DemoRoot {
  user: DemoUser | null;
  data: DemoData;
}

const defaultGroupId = 'demo-group-shopify';

const emptyData = (): DemoData => ({
  tasks: [],
  profiles: [],
  proxies: [],
  taskGroups: [
    {
      id: defaultGroupId,
      user_id: 'demo-user',
      name: 'Shopify dev group',
      site_module_id: 'shopify',
      monitor_interval_ms: 3000,
      auto_checkout: false,
      created_at: new Date().toISOString(),
    },
  ],
  monitorInputs: [],
  retailAccounts: [],
  settings: null,
  activities: [],
  nextTaskId: 1,
});

function readRoot(): DemoRoot {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { user: null, data: emptyData() };
    return JSON.parse(raw) as DemoRoot;
  } catch {
    return { user: null, data: emptyData() };
  }
}

function writeRoot(root: DemoRoot) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(root));
}

export function demoGetSession(): DemoUser | null {
  return readRoot().user;
}

export function demoSignIn(email: string, password: string): { error?: { message: string } } {
  if (!email?.trim() || !password) {
    return { error: { message: 'Email and password are required.' } };
  }
  const root = readRoot();
  root.user = { id: 'demo-user', email: email.trim() };
  writeRoot(root);
  return {};
}

export function demoSignUp(email: string, password: string): { error?: { message: string } } {
  return demoSignIn(email, password);
}

export function demoSignOut() {
  const root = readRoot();
  root.user = null;
  writeRoot(root);
}

export function demoGetData(): DemoData {
  const data = readRoot().data;
  if (!data.taskGroups) {
    const seeded = emptyData();
    data.taskGroups = seeded.taskGroups;
    data.monitorInputs = data.monitorInputs ?? [];
    data.retailAccounts = data.retailAccounts ?? [];
    persistData((d) => {
      d.taskGroups = data.taskGroups;
      d.monitorInputs = data.monitorInputs!;
      d.retailAccounts = data.retailAccounts!;
    });
  }
  return data;
}

function readDemoVault(): Record<string, string> {
  try {
    const raw = localStorage.getItem(DEMO_VAULT_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeDemoVault(map: Record<string, string>) {
  localStorage.setItem(DEMO_VAULT_KEY, JSON.stringify(map));
}

/** Insecure demo-only secret store when Electron vault IPC is unavailable. */
export function demoSetVaultSecret(ref: string, plaintext: string) {
  const map = readDemoVault();
  map[ref] = plaintext;
  writeDemoVault(map);
}

function persistData(mutator: (data: DemoData) => void) {
  const root = readRoot();
  mutator(root.data);
  writeRoot(root);
}

function newActivity(type: ActivityType, content: string, relatedId?: string) {
  persistData((data) => {
    data.activities.unshift({
      id: crypto.randomUUID(),
      type,
      content,
      related_id: relatedId ?? null,
      created_at: new Date().toISOString(),
    });
    data.activities = data.activities.slice(0, 50);
  });
}

export function demoInsertTask(input: {
  name?: string;
  site: string;
  siteModuleId?: string;
  taskGroupId?: string;
  mode?: string;
  quantity?: number;
  productUrl: string;
  sku?: string;
  size: string;
  profile?: string;
}): Record<string, unknown> {
  let row: Record<string, unknown> = {};
  persistData((data) => {
    const id = data.nextTaskId++;
    const now = new Date().toISOString();
    row = {
      id,
      user_id: 'demo-user',
      name: input.name ?? input.site,
      site: input.site,
      site_module_id: input.siteModuleId ?? 'shopify',
      task_group_id: input.taskGroupId ?? defaultGroupId,
      mode: input.mode ?? 'MonitorThenCheckout',
      quantity: input.quantity ?? 1,
      product_url: input.productUrl,
      sku: input.sku ?? '',
      size: input.size,
      status: 'idle',
      profile_id: input.profile ?? null,
      created_at: now,
      updated_at: now,
      logs: [],
    };
    data.tasks.unshift(row);
    data.activities.unshift({
      id: crypto.randomUUID(),
      type: 'task_created',
      content: `Task created: ${row.name}`,
      created_at: now,
    });
  });
  return row;
}

export function demoUpdateTask(id: number, updates: Partial<Task>): Record<string, unknown> | null {
  let row: Record<string, unknown> | null = null;
  persistData((data) => {
    const idx = data.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return;
    const current = data.tasks[idx];
    row = {
      ...current,
      ...(updates.status && { status: updates.status }),
      ...(updates.message !== undefined && { message: updates.message }),
      updated_at: new Date().toISOString(),
    };
    data.tasks[idx] = row;
  });
  return row;
}

export function demoDeleteTask(id: number) {
  persistData((data) => {
    data.tasks = data.tasks.filter((t) => t.id !== id);
  });
}

export function demoInsertProfile(row: Record<string, unknown>) {
  persistData((data) => {
    data.profiles.unshift({ ...row, id: crypto.randomUUID(), user_id: 'demo-user' });
  });
}

export function demoUpdateProfile(id: string, patch: Record<string, unknown>) {
  persistData((data) => {
    data.profiles = data.profiles.map((p) => (p.id === id ? { ...p, ...patch } : p));
  });
}

export function demoDeleteProfile(id: string) {
  persistData((data) => {
    data.profiles = data.profiles.filter((p) => p.id !== id);
  });
}

export function demoInsertProxy(row: Record<string, unknown>) {
  persistData((data) => {
    data.proxies.unshift({
      ...row,
      id: crypto.randomUUID(),
      user_id: 'demo-user',
      status: 'untested',
    });
  });
}

export function demoUpdateProxy(id: string, patch: Record<string, unknown>) {
  persistData((data) => {
    data.proxies = data.proxies.map((p) => (p.id === id ? { ...p, ...patch } : p));
  });
}

export function demoDeleteProxy(id: string) {
  persistData((data) => {
    data.proxies = data.proxies.filter((p) => p.id !== id);
  });
}

export function demoUpsertSettings(settings: Record<string, unknown>) {
  persistData((data) => {
    data.settings = { ...settings, user_id: 'demo-user', updated_at: new Date().toISOString() };
  });
}

export function demoGetTask(id: number): Record<string, unknown> | undefined {
  return demoGetData().tasks.find((t) => t.id === id);
}

export function demoInsertTaskGroup(input: {
  name: string;
  siteModuleId: string;
  monitorIntervalMs?: number;
  autoCheckout?: boolean;
}): Record<string, unknown> {
  let row: Record<string, unknown> = {};
  persistData((data) => {
    row = {
      id: crypto.randomUUID(),
      user_id: 'demo-user',
      name: input.name,
      site_module_id: input.siteModuleId,
      monitor_interval_ms: input.monitorIntervalMs ?? 3000,
      auto_checkout: input.autoCheckout ?? false,
      created_at: new Date().toISOString(),
    };
    data.taskGroups.unshift(row);
  });
  return row;
}

export function demoUpdateTaskGroup(id: string, patch: Record<string, unknown>) {
  persistData((data) => {
    data.taskGroups = data.taskGroups.map((g) => (g.id === id ? { ...g, ...patch } : g));
  });
}

export function demoDeleteTaskGroup(id: string) {
  persistData((data) => {
    data.taskGroups = data.taskGroups.filter((g) => g.id !== id);
    data.monitorInputs = data.monitorInputs.filter((m) => m.task_group_id !== id);
    data.tasks = data.tasks.map((t) =>
      t.task_group_id === id ? { ...t, task_group_id: defaultGroupId } : t,
    );
  });
}

export function demoInsertMonitorInput(input: {
  taskGroupId: string;
  inputType: string;
  payload: string;
}): Record<string, unknown> {
  let row: Record<string, unknown> = {};
  persistData((data) => {
    row = {
      id: crypto.randomUUID(),
      task_group_id: input.taskGroupId,
      input_type: input.inputType,
      payload: input.payload,
      enabled: true,
      created_at: new Date().toISOString(),
    };
    data.monitorInputs.unshift(row);
  });
  return row;
}

export function demoDeleteMonitorInput(id: string) {
  persistData((data) => {
    data.monitorInputs = data.monitorInputs.filter((m) => m.id !== id);
  });
}

export function demoInsertRetailAccount(input: {
  label: string;
  siteModuleId: string;
  email: string;
  vaultRef: string;
}): Record<string, unknown> {
  let row: Record<string, unknown> = {};
  persistData((data) => {
    row = {
      id: crypto.randomUUID(),
      user_id: 'demo-user',
      label: input.label,
      site_module_id: input.siteModuleId,
      email: input.email,
      vault_ref: input.vaultRef,
      session_status: 'unknown',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    data.retailAccounts.unshift(row);
  });
  return row;
}

export function demoDeleteRetailAccount(id: string) {
  persistData((data) => {
    data.retailAccounts = data.retailAccounts.filter((a) => a.id !== id);
  });
}

export function demoAppendTaskLog(taskId: number, level: string, message: string) {
  persistData((data) => {
    const idx = data.tasks.findIndex((t) => t.id === taskId);
    if (idx === -1) return;
    const logs = (data.tasks[idx].logs as Record<string, unknown>[]) ?? [];
    logs.push({ timestamp: new Date().toISOString(), message, type: level });
    data.tasks[idx] = { ...data.tasks[idx], logs };
  });
}

export { newActivity as demoLogActivity, defaultGroupId as demoDefaultTaskGroupId };