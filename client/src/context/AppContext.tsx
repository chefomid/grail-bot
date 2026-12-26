import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { supabase, isDemoMode } from '../lib/supabaseClient';
import { useAuth } from './AuthContext';
import {
  demoGetData,
  demoInsertTask,
  demoUpdateTask,
  demoDeleteTask,
  demoInsertProfile,
  demoUpdateProfile,
  demoDeleteProfile,
  demoInsertProxy,
  demoUpdateProxy,
  demoDeleteProxy,
  demoUpsertSettings,
  demoGetTask,
  demoLogActivity,
  demoInsertTaskGroup,
  demoInsertMonitorInput,
  demoDeleteMonitorInput,
  demoInsertRetailAccount,
  demoDeleteRetailAccount,
  demoSetVaultSecret,
  demoAppendTaskLog,
  demoDefaultTaskGroupId,
} from '../lib/demoStore';
import { Task } from '../types/models';
import { useExecutionBridge } from '../hooks/useExecutionBridge';
import { buildExecutionProfile, toTaskRecord } from '../lib/taskRuntime';
import type { RuntimeTaskGroup, SiteModuleId } from '@grail-bot/core';
import { toast } from 'sonner';

export interface RetailAccountRow {
  id: string;
  label: string;
  siteModuleId: string;
  email: string;
  vaultRef: string;
  sessionStatus: string;
}

export interface TaskGroupRow {
  id: string;
  name: string;
  siteModuleId: string;
  monitorIntervalMs: number;
  autoCheckout: boolean;
}

export interface MonitorInputRow {
  id: string;
  taskGroupId: string;
  inputType: string;
  payload: string;
  enabled: boolean;
}

interface Profile {
  id: string;
  name: string;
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
    useShippingAsBilling: boolean;
  };
}

interface Proxy {
  id: string;
  name: string;
  host: string;
  port: number;
  username?: string;
  password?: string;
  type: 'http' | 'https' | 'socks4' | 'socks5';
  status: 'untested' | 'working' | 'failed' | 'Healthy' | 'Slow' | 'Banned' | 'Unknown';
  lastTested?: Date;
  responseTime?: number;
}

interface Settings {
  captchaProvider: 'manual' | 'provider_a' | 'provider_b' | 'provider_c';
  captchaApiKey?: string;
  discordWebhook?: string;
  slackWebhook?: string;
  defaultCheckoutDelay: number;
  riskMode: 'safe' | 'balanced' | 'fast';
  autoUpdateEnabled: boolean;
}

interface DashboardStats {
  totalCheckouts: number;
  successRate: number;
  activeTasks: number;
  failedAttempts: number;
}

export interface ActivityLog {
  id: string;
  type: 'checkout_success' | 'checkout_failure' | 'task_created' | 'task_started' | 'task_stopped' | 'proxy_failed' | 'proxy_success' | 'profile_updated' | 'settings_changed' | 'stock_detected' | 'info' | 'warning';
  content: string;
  details?: string;
  timestamp: string;
  relatedId?: string;
}

interface AppContextType {
  tasks: Task[];
  profiles: Profile[];
  proxies: Proxy[];
  taskGroups: TaskGroupRow[];
  monitorInputs: MonitorInputRow[];
  retailAccounts: RetailAccountRow[];
  lastMonitorUpdateAt: string | null;
  settings: Settings;
  stats: DashboardStats | null;
  activities: ActivityLog[];
  loading: {
    tasks: boolean;
    profiles: boolean;
    proxies: boolean;
    settings: boolean;
    stats: boolean;
    activities: boolean;
  };
  addTask: (task: Omit<Task, 'id' | 'status' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateTask: (id: number, updates: Partial<Task>) => Promise<Task | undefined>;
  deleteTask: (id: number) => Promise<void>;
  startTask: (id: number) => Promise<void>;
  stopTask: (id: number) => Promise<void>;
  addTaskGroup: (input: { name: string; siteModuleId: string; monitorIntervalMs?: number; autoCheckout?: boolean }) => Promise<void>;
  addMonitorInput: (input: { taskGroupId: string; inputType: string; payload: string }) => Promise<void>;
  deleteMonitorInput: (id: string) => Promise<void>;
  startTaskGroup: (groupId: string) => Promise<void>;
  stopTaskGroup: (groupId: string) => Promise<void>;
  addRetailAccount: (input: { label: string; email: string; siteModuleId: string; password: string }) => Promise<void>;
  deleteRetailAccount: (id: string) => Promise<void>;
  addProfile: (profile: Omit<Profile, 'id'>) => Promise<void>;
  updateProfile: (id: string, updates: Partial<Profile>) => Promise<void>;
  deleteProfile: (id: string) => Promise<void>;
  addProxy: (proxy: Omit<Proxy, 'id' | 'status' | 'lastTested'>) => Promise<void>;
  updateProxy: (id: string, updates: Partial<Proxy>) => Promise<void>;
  deleteProxy: (id: string) => Promise<void>;
  testProxy: (id: string) => Promise<void>;
  updateSettings: (updates: Partial<Settings>) => Promise<void>;
  getTask: (id: number) => Promise<Task | undefined>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const getDefaultSettings = (): Settings => ({
  captchaProvider: 'manual',
  defaultCheckoutDelay: 3000,
  riskMode: 'balanced',
  autoUpdateEnabled: true,
});

// Map Supabase task row → Task
const mapTask = (row: any): Task => ({
  id: row.id,
  name: row.name,
  site: row.site,
  siteModuleId: row.site_module_id,
  taskGroupId: row.task_group_id,
  mode: row.mode,
  quantity: row.quantity,
  productUrl: row.product_url,
  sku: row.sku,
  size: row.size,
  status: row.status,
  message: row.message,
  profile: row.profile_id,
  retailAccountId: row.retail_account_id,
  proxyGroupId: row.proxy_group_id,
  createdAt: new Date(row.created_at),
  updatedAt: new Date(row.updated_at),
  logs: row.logs ?? [],
});

const mapTaskGroup = (row: any): TaskGroupRow => ({
  id: row.id,
  name: row.name,
  siteModuleId: row.site_module_id,
  monitorIntervalMs: row.monitor_interval_ms ?? 3000,
  autoCheckout: !!row.auto_checkout,
});

const mapMonitorInput = (row: any): MonitorInputRow => ({
  id: row.id,
  taskGroupId: row.task_group_id,
  inputType: row.input_type,
  payload: row.payload,
  enabled: row.enabled !== false,
});

const mapRetailAccount = (row: any): RetailAccountRow => ({
  id: row.id,
  label: row.label,
  siteModuleId: row.site_module_id,
  email: row.email,
  vaultRef: row.vault_ref,
  sessionStatus: row.session_status ?? 'unknown',
});

// Map Supabase profile row → Profile
const mapProfile = (row: any): Profile => ({
  id: row.id,
  name: row.name,
  shippingInfo: {
    firstName: row.first_name ?? '',
    lastName: row.last_name ?? '',
    email: row.email,
    phone: row.phone ?? '',
    address1: row.address,
    address2: row.address2,
    city: row.city,
    state: row.state,
    zipCode: row.zip,
    country: row.country,
  },
  billingInfo: {
    cardholderName: row.card_holder,
    cardNumber: row.card_number_encrypted,
    expiryMonth: (row.card_expiry ?? '/').split('/')[0] ?? '',
    expiryYear: (row.card_expiry ?? '/').split('/')[1] ?? '',
    cvv: row.card_cvv_encrypted,
    useShippingAsBilling: false,
  },
});

// Map Supabase proxy row → Proxy
const mapProxy = (row: any): Proxy => ({
  id: row.id,
  name: row.name,
  host: row.host,
  port: row.port,
  username: row.username,
  password: row.password,
  type: row.type,
  status: row.status,
  lastTested: row.last_tested ? new Date(row.last_tested) : undefined,
  responseTime: row.response_time,
});

// Map Supabase activity row → ActivityLog
const mapActivity = (row: any): ActivityLog => ({
  id: row.id,
  type: row.type,
  content: row.content,
  details: row.details,
  timestamp: row.created_at,
  relatedId: row.related_id,
});

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppContextProvider');
  }
  return context;
};

const resetLoading = {
  tasks: false,
  profiles: false,
  proxies: false,
  settings: false,
  stats: false,
  activities: false,
};

const computeStats = (taskRows: { status?: string }[]): DashboardStats => {
  const totalCheckouts = taskRows.filter((t) => t.status === 'success').length;
  const failedAttempts = taskRows.filter((t) => t.status === 'error').length;
  const activeTasks = taskRows.filter((t) => t.status === 'running' || t.status === 'monitoring').length;
  const total = totalCheckouts + failedAttempts;
  return {
    totalCheckouts,
    successRate: total > 0 ? Math.round((totalCheckouts / total) * 100) : 0,
    activeTasks,
    failedAttempts,
  };
};

export const AppContextProvider = ({ children }: { children: ReactNode }): JSX.Element => {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [proxies, setProxies] = useState<Proxy[]>([]);
  const [settings, setSettings] = useState<Settings>(getDefaultSettings());
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [taskGroups, setTaskGroups] = useState<TaskGroupRow[]>([]);
  const [monitorInputs, setMonitorInputs] = useState<MonitorInputRow[]>([]);
  const [retailAccounts, setRetailAccounts] = useState<RetailAccountRow[]>([]);
  const [lastMonitorUpdateAt, setLastMonitorUpdateAt] = useState<string | null>(null);
  const [loading, setLoading] = useState({
    tasks: true,
    profiles: true,
    proxies: true,
    settings: true,
    stats: true,
    activities: true,
  });

  useEffect(() => {
    const loadData = async () => {
      if (!user) {
        setTasks([]);
        setProfiles([]);
        setProxies([]);
        setSettings(getDefaultSettings());
        setStats(null);
        setActivities([]);
        setTaskGroups([]);
        setMonitorInputs([]);
        setRetailAccounts([]);
        setLoading(resetLoading);
        return;
      }

      if (isDemoMode) {
        const data = demoGetData();
        setTasks(data.tasks.map(mapTask));
        setProfiles(data.profiles.map(mapProfile));
        setProxies(data.proxies.map(mapProxy));
        setTaskGroups((data.taskGroups ?? []).map(mapTaskGroup));
        setMonitorInputs((data.monitorInputs ?? []).map(mapMonitorInput));
        setRetailAccounts((data.retailAccounts ?? []).map(mapRetailAccount));
        if (data.settings) {
          const s = data.settings;
          setSettings({
            captchaProvider: (s.captcha_provider as Settings['captchaProvider']) ?? 'manual',
            captchaApiKey: s.captcha_api_key as string | undefined,
            discordWebhook: s.discord_webhook as string | undefined,
            slackWebhook: s.slack_webhook as string | undefined,
            defaultCheckoutDelay: (s.checkout_delay as number) ?? 3000,
            riskMode: (s.risk_mode as Settings['riskMode']) ?? 'balanced',
            autoUpdateEnabled: (s.auto_update_enabled as boolean) ?? true,
          });
        } else {
          setSettings(getDefaultSettings());
        }
        setStats(computeStats(data.tasks));
        setActivities(data.activities.map(mapActivity));
        setLoading(resetLoading);
        return;
      }

      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) return;

      // Tasks
      const { data: tasksData } = await supabase
        .from('tasks')
        .select('*')
        .eq('user_id', authUser.id)
        .order('created_at', { ascending: false });
      setTasks((tasksData ?? []).map(mapTask));
      setLoading(prev => ({ ...prev, tasks: false }));

      // Profiles
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', authUser.id)
        .order('created_at', { ascending: false });
      setProfiles((profilesData ?? []).map(mapProfile));
      setLoading(prev => ({ ...prev, profiles: false }));

      // Proxies
      const { data: proxiesData } = await supabase
        .from('proxies')
        .select('*')
        .eq('user_id', authUser.id)
        .order('created_at', { ascending: false });
      setProxies((proxiesData ?? []).map(mapProxy));
      setLoading(prev => ({ ...prev, proxies: false }));

      // Settings
      const { data: settingsData } = await supabase
        .from('settings')
        .select('*')
        .eq('user_id', authUser.id)
        .single();
      if (settingsData) {
        setSettings({
          captchaProvider: settingsData.captcha_provider ?? 'manual',
          captchaApiKey: settingsData.captcha_api_key,
          discordWebhook: settingsData.discord_webhook,
          slackWebhook: settingsData.slack_webhook,
          defaultCheckoutDelay: settingsData.checkout_delay ?? 3000,
          riskMode: settingsData.risk_mode ?? 'balanced',
          autoUpdateEnabled: settingsData.auto_update_enabled ?? true,
        });
      }
      setLoading(prev => ({ ...prev, settings: false }));

      // Stats (computed from tasks + activity_logs)
      const { data: allTasks } = await supabase
        .from('tasks')
        .select('status')
        .eq('user_id', authUser.id);
      setStats(computeStats(allTasks ?? []));
      setLoading(prev => ({ ...prev, stats: false }));

      // Activity logs
      const { data: logsData } = await supabase
        .from('activity_logs')
        .select('*')
        .eq('user_id', authUser.id)
        .order('created_at', { ascending: false })
        .limit(50);
      setActivities((logsData ?? []).map(mapActivity));
      setLoading(prev => ({ ...prev, activities: false }));

      const { data: groupsData } = await supabase.from('task_groups').select('*').eq('user_id', authUser.id);
      setTaskGroups((groupsData ?? []).map(mapTaskGroup));

      const { data: inputsData } = await supabase
        .from('monitor_inputs')
        .select('*, task_groups!inner(user_id)')
        .eq('task_groups.user_id', authUser.id);
      setMonitorInputs((inputsData ?? []).map(mapMonitorInput));

      const { data: accountsData } = await supabase.from('retail_accounts').select('*').eq('user_id', authUser.id);
      setRetailAccounts((accountsData ?? []).map(mapRetailAccount));
    };

    loadData();
  }, [user]);

  const onTaskUpdate = useCallback((payload: { taskId: number; status?: Task['status']; message?: string; logs?: { message: string; timestamp: string; level: string }[] }) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== payload.taskId) return t;
        const logLines = payload.logs?.map((l) => ({
          timestamp: l.timestamp,
          message: l.message,
          type: (l.level === 'error' ? 'error' : l.level === 'warn' ? 'warning' : 'info') as 'info' | 'error' | 'warning',
        }));
        return {
          ...t,
          status: (payload.status ?? t.status) as Task['status'],
          message: payload.message ?? t.message,
          logs: logLines ? [...(t.logs ?? []), ...logLines] : t.logs,
          updatedAt: new Date(),
        };
      }),
    );
    if (isDemoMode && payload.logs?.length) {
      payload.logs.forEach((l) => demoAppendTaskLog(payload.taskId, l.level, l.message));
    }
  }, []);

  useExecutionBridge({
    onTaskUpdate,
    onMonitorUpdate: (p) => {
      setLastMonitorUpdateAt(p.metrics?.detectedAt ?? new Date().toISOString());
      if (p.inStock) {
        setActivities((prev) => [
          {
            id: crypto.randomUUID(),
            type: 'stock_detected',
            content: `Stock detected (${p.groupId})`,
            timestamp: new Date().toISOString(),
          },
          ...prev,
        ]);
      }
    },
    onCheckoutSuccess: ({ taskId, orderId }) => {
      onTaskUpdate({ taskId, status: 'success', message: orderId ? `Order ${orderId}` : 'Checkout success' });
      setActivities((prev) => [
        { id: crypto.randomUUID(), type: 'checkout_success', content: `Checkout success`, relatedId: String(taskId), timestamp: new Date().toISOString() },
        ...prev,
      ]);
    },
    onCheckoutFailure: ({ taskId, message }) => {
      onTaskUpdate({ taskId, status: 'error', message });
    },
  });

  const addTask = async (task: Omit<Task, 'id' | 'status' | 'createdAt' | 'updatedAt'>) => {
    if (isDemoMode) {
      const row = demoInsertTask({
        name: task.name,
        site: task.site,
        siteModuleId: task.siteModuleId,
        taskGroupId: task.taskGroupId ?? demoDefaultTaskGroupId,
        mode: task.mode,
        quantity: task.quantity,
        productUrl: task.productUrl,
        sku: task.sku,
        size: task.size,
        profile: task.profile,
      });
      setTasks((prev) => [mapTask(row), ...prev]);
      setStats(computeStats(demoGetData().tasks));
      setActivities((prev) => [
        mapActivity({
          id: crypto.randomUUID(),
          type: 'task_created',
          content: `Task created: ${task.name ?? task.site}`,
          created_at: new Date().toISOString(),
        }),
        ...prev,
      ]);
      return;
    }
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) return;
    const { data, error } = await supabase.from('tasks').insert({
      user_id: authUser.id,
      name: task.name,
      site: task.site,
      site_module_id: task.siteModuleId ?? 'shopify',
      task_group_id: task.taskGroupId ?? null,
      mode: task.mode ?? 'MonitorThenCheckout',
      quantity: task.quantity ?? 1,
      product_url: task.productUrl,
      sku: task.sku,
      size: task.size,
      status: 'idle',
      profile_id: task.profile ?? null,
    }).select().single();
    if (error) throw error;
    setTasks(prev => [mapTask(data), ...prev]);
    await supabase.from('activity_logs').insert({ user_id: authUser.id, type: 'task_created', content: `Task created: ${task.name ?? task.site}` });
  };

  const updateTask = async (id: number, updates: Partial<Task>) => {
    if (isDemoMode) {
      const row = demoUpdateTask(id, updates);
      if (!row) throw new Error('Task not found');
      const updated = mapTask(row);
      setTasks((prev) => prev.map((t) => (t.id === id ? updated : t)));
      return updated;
    }
    const { data, error } = await supabase.from('tasks').update({
      ...(updates.status && { status: updates.status }),
      ...(updates.message !== undefined && { message: updates.message }),
      updated_at: new Date().toISOString(),
    }).eq('id', id).select().single();
    if (error) throw error;
    const updated = mapTask(data);
    setTasks(prev => prev.map(t => t.id === id ? updated : t));
    return updated;
  };

  const deleteTask = async (id: number) => {
    if (isDemoMode) {
      demoDeleteTask(id);
      setTasks((prev) => prev.filter((t) => t.id !== id));
      return;
    }
    const { error } = await supabase.from('tasks').delete().eq('id', id);
    if (error) throw error;
    setTasks(prev => prev.filter(t => t.id !== id));
  };

  const startTask = async (id: number) => {
    const task = tasks.find((t) => t.id === id) ?? (await getTask(id));
    if (!task) return;

    if (!window.api?.startTask) {
      toast.info('Desktop required', { description: 'Start tasks from the Electron app after building packages.' });
      await updateTask(id, { status: 'idle' });
      return;
    }

    const profile = task.profile ? profiles.find((p) => p.id === task.profile) : profiles[0];
    if (profile && window.api.cacheExecutionProfile) {
      await window.api.cacheExecutionProfile(id, buildExecutionProfile(profile));
    }

    await updateTask(id, { status: 'running' });
    const record = toTaskRecord({ ...task, status: 'running' });
    const useMockFlow = record.siteModuleId === 'mock';
    const result = await window.api.startTask({ task: record, useMockFlow });
    if (result && typeof result === 'object' && 'success' in result && !result.success) {
      await updateTask(id, { status: 'error', message: (result as { error?: string }).error });
      return;
    }

    if (isDemoMode) {
      demoLogActivity('task_started', 'Task started', String(id));
      return;
    }
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (authUser) await supabase.from('activity_logs').insert({ user_id: authUser.id, type: 'task_started', content: `Task started`, related_id: String(id) });
  };

  const stopTask = async (id: number) => {
    await updateTask(id, { status: 'idle' });
    if (window.api?.stopTask) await window.api.stopTask(id);
    if (isDemoMode) {
      demoLogActivity('task_stopped', 'Task stopped', String(id));
      return;
    }
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (authUser) await supabase.from('activity_logs').insert({ user_id: authUser.id, type: 'task_stopped', content: `Task stopped`, related_id: String(id) });
  };

  const addProfile = async (profile: Omit<Profile, 'id'>) => {
    if (isDemoMode) {
      const s = profile.shippingInfo;
      const b = profile.billingInfo;
      const row = {
        name: profile.name,
        first_name: s.firstName,
        last_name: s.lastName,
        email: s.email,
        phone: s.phone,
        address: s.address1,
        address2: s.address2,
        city: s.city,
        state: s.state,
        zip: s.zipCode,
        country: s.country,
        card_holder: b.cardholderName,
        card_number_encrypted: b.cardNumber,
        card_expiry: `${b.expiryMonth}/${b.expiryYear}`,
        card_cvv_encrypted: b.cvv,
        created_at: new Date().toISOString(),
      };
      demoInsertProfile(row);
      const data = demoGetData().profiles[0];
      setProfiles((prev) => [mapProfile(data), ...prev]);
      return;
    }
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) return;
    const s = profile.shippingInfo;
    const b = profile.billingInfo;
    const { data, error } = await supabase.from('profiles').insert({
      user_id: authUser.id,
      name: profile.name,
      first_name: s.firstName,
      last_name: s.lastName,
      email: s.email,
      phone: s.phone,
      address: s.address1,
      address2: s.address2,
      city: s.city,
      state: s.state,
      zip: s.zipCode,
      country: s.country,
      card_holder: b.cardholderName,
      card_number_encrypted: b.cardNumber,
      card_expiry: `${b.expiryMonth}/${b.expiryYear}`,
      card_cvv_encrypted: b.cvv,
    }).select().single();
    if (error) throw error;
    setProfiles(prev => [mapProfile(data), ...prev]);
  };

  const updateProfile = async (id: string, updates: Partial<Profile>) => {
    if (isDemoMode) {
      const patch: Record<string, unknown> = {};
      if (updates.name) patch.name = updates.name;
      if (updates.shippingInfo) {
        const s = updates.shippingInfo;
        if (s.firstName) patch.first_name = s.firstName;
        if (s.lastName) patch.last_name = s.lastName;
        if (s.email) patch.email = s.email;
        if (s.phone) patch.phone = s.phone;
        if (s.address1) patch.address = s.address1;
        if (s.address2 !== undefined) patch.address2 = s.address2;
        if (s.city) patch.city = s.city;
        if (s.state) patch.state = s.state;
        if (s.zipCode) patch.zip = s.zipCode;
        if (s.country) patch.country = s.country;
      }
      if (updates.billingInfo) {
        const b = updates.billingInfo;
        if (b.cardholderName) patch.card_holder = b.cardholderName;
        if (b.cardNumber) patch.card_number_encrypted = b.cardNumber;
        if (b.expiryMonth || b.expiryYear) {
          const existing = profiles.find((p) => p.id === id);
          patch.card_expiry = `${b.expiryMonth ?? existing?.billingInfo.expiryMonth ?? ''}/${b.expiryYear ?? existing?.billingInfo.expiryYear ?? ''}`;
        }
        if (b.cvv) patch.card_cvv_encrypted = b.cvv;
      }
      demoUpdateProfile(id, patch);
      const data = demoGetData().profiles.find((p) => p.id === id);
      if (data) setProfiles((prev) => prev.map((p) => (p.id === id ? mapProfile(data) : p)));
      return;
    }
    const patch: any = {};
    if (updates.name) patch.name = updates.name;
    if (updates.shippingInfo) {
      const s = updates.shippingInfo;
      if (s.firstName) patch.first_name = s.firstName;
      if (s.lastName) patch.last_name = s.lastName;
      if (s.email) patch.email = s.email;
      if (s.phone) patch.phone = s.phone;
      if (s.address1) patch.address = s.address1;
      if (s.address2 !== undefined) patch.address2 = s.address2;
      if (s.city) patch.city = s.city;
      if (s.state) patch.state = s.state;
      if (s.zipCode) patch.zip = s.zipCode;
      if (s.country) patch.country = s.country;
    }
    if (updates.billingInfo) {
      const b = updates.billingInfo;
      if (b.cardholderName) patch.card_holder = b.cardholderName;
      if (b.cardNumber) patch.card_number_encrypted = b.cardNumber;
      if (b.expiryMonth || b.expiryYear) {
        const existing = profiles.find(p => p.id === id);
        patch.card_expiry = `${b.expiryMonth ?? existing?.billingInfo.expiryMonth ?? ''}/${b.expiryYear ?? existing?.billingInfo.expiryYear ?? ''}`;
      }
      if (b.cvv) patch.card_cvv_encrypted = b.cvv;
    }
    const { data, error } = await supabase.from('profiles').update(patch).eq('id', id).select().single();
    if (error) throw error;
    setProfiles(prev => prev.map(p => p.id === id ? mapProfile(data) : p));
  };

  const deleteProfile = async (id: string) => {
    if (isDemoMode) {
      demoDeleteProfile(id);
      setProfiles((prev) => prev.filter((p) => p.id !== id));
      return;
    }
    const { error } = await supabase.from('profiles').delete().eq('id', id);
    if (error) throw error;
    setProfiles(prev => prev.filter(p => p.id !== id));
  };

  const addProxy = async (proxy: Omit<Proxy, 'id' | 'status' | 'lastTested'>) => {
    if (isDemoMode) {
      demoInsertProxy({
        name: proxy.name,
        host: proxy.host,
        port: proxy.port,
        username: proxy.username,
        password: proxy.password,
        type: proxy.type,
      });
      const data = demoGetData().proxies[0];
      setProxies((prev) => [mapProxy(data), ...prev]);
      return;
    }
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) return;
    const { data, error } = await supabase.from('proxies').insert({
      user_id: authUser.id,
      name: proxy.name,
      host: proxy.host,
      port: proxy.port,
      username: proxy.username,
      password: proxy.password,
      type: proxy.type,
      status: 'untested',
    }).select().single();
    if (error) throw error;
    setProxies(prev => [mapProxy(data), ...prev]);
  };

  const updateProxy = async (id: string, updates: Partial<Proxy>) => {
    if (isDemoMode) {
      const patch: Record<string, unknown> = {};
      if (updates.status) patch.status = updates.status.toLowerCase();
      if (updates.responseTime !== undefined) patch.response_time = updates.responseTime;
      if (updates.lastTested) patch.last_tested = updates.lastTested.toISOString();
      demoUpdateProxy(id, patch);
      const data = demoGetData().proxies.find((p) => p.id === id);
      if (data) setProxies((prev) => prev.map((p) => (p.id === id ? mapProxy(data) : p)));
      return;
    }
    const patch: any = {};
    if (updates.status) patch.status = updates.status.toLowerCase();
    if (updates.responseTime !== undefined) patch.response_time = updates.responseTime;
    if (updates.lastTested) patch.last_tested = updates.lastTested.toISOString();
    const { data, error } = await supabase.from('proxies').update(patch).eq('id', id).select().single();
    if (error) throw error;
    setProxies(prev => prev.map(p => p.id === id ? mapProxy(data) : p));
  };

  const deleteProxy = async (id: string) => {
    if (isDemoMode) {
      demoDeleteProxy(id);
      setProxies((prev) => prev.filter((p) => p.id !== id));
      return;
    }
    const { error } = await supabase.from('proxies').delete().eq('id', id);
    if (error) throw error;
    setProxies(prev => prev.filter(p => p.id !== id));
  };

  const buildRuntimeBundle = (groupId: string): RuntimeTaskGroup | null => {
    const group = taskGroups.find((g) => g.id === groupId);
    if (!group) return null;
    return {
      group: {
        id: group.id,
        name: group.name,
        siteModuleId: group.siteModuleId as SiteModuleId,
        monitorIntervalMs: group.monitorIntervalMs,
        autoCheckout: group.autoCheckout,
      },
      inputs: monitorInputs
        .filter((m) => m.taskGroupId === groupId && m.enabled)
        .map((m) => ({
          id: m.id,
          taskGroupId: m.taskGroupId,
          inputType: m.inputType as 'url',
          payload: m.payload,
          enabled: m.enabled,
        })),
      tasks: tasks.filter((t) => t.taskGroupId === groupId).map((t) => toTaskRecord(t)),
    };
  };

  const addTaskGroup = async (input: { name: string; siteModuleId: string; monitorIntervalMs?: number; autoCheckout?: boolean }) => {
    if (isDemoMode) {
      const row = demoInsertTaskGroup(input);
      setTaskGroups((prev) => [mapTaskGroup(row), ...prev]);
      return;
    }
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) return;
    const { data, error } = await supabase.from('task_groups').insert({
      user_id: authUser.id,
      name: input.name,
      site_module_id: input.siteModuleId,
      monitor_interval_ms: input.monitorIntervalMs ?? 3000,
      auto_checkout: input.autoCheckout ?? false,
    }).select().single();
    if (error) throw error;
    setTaskGroups((prev) => [mapTaskGroup(data), ...prev]);
  };

  const addMonitorInput = async (input: { taskGroupId: string; inputType: string; payload: string }) => {
    if (isDemoMode) {
      const row = demoInsertMonitorInput(input);
      setMonitorInputs((prev) => [mapMonitorInput(row), ...prev]);
      return;
    }
    const { data, error } = await supabase.from('monitor_inputs').insert({
      task_group_id: input.taskGroupId,
      input_type: input.inputType,
      payload: input.payload,
      enabled: true,
    }).select().single();
    if (error) throw error;
    setMonitorInputs((prev) => [mapMonitorInput(data), ...prev]);
  };

  const deleteMonitorInput = async (id: string) => {
    if (isDemoMode) {
      demoDeleteMonitorInput(id);
      setMonitorInputs((prev) => prev.filter((m) => m.id !== id));
      return;
    }
    const { error } = await supabase.from('monitor_inputs').delete().eq('id', id);
    if (error) throw error;
    setMonitorInputs((prev) => prev.filter((m) => m.id !== id));
  };

  const startTaskGroup = async (groupId: string) => {
    if (!window.api?.startTaskGroup) {
      toast.info('Desktop required', { description: 'Group monitoring runs in the Electron worker.' });
      return;
    }
    const bundle = buildRuntimeBundle(groupId);
    if (!bundle) return;
    for (const t of bundle.tasks) {
      const profile = t.profileId ? profiles.find((p) => p.id === t.profileId) : profiles[0];
      if (profile) await window.api.cacheExecutionProfile?.(t.id, buildExecutionProfile(profile));
    }
    await window.api.startTaskGroup(bundle);
  };

  const stopTaskGroup = async (groupId: string) => {
    await window.api?.stopTaskGroup?.(groupId);
  };

  const addRetailAccount = async (input: { label: string; email: string; siteModuleId: string; password: string }) => {
    let vaultRef: string = crypto.randomUUID();
    if (window.api?.vaultCreateRef) {
      vaultRef = String(await window.api.vaultCreateRef());
      await window.api.vaultSetSecret?.(vaultRef, input.password);
    } else {
      demoSetVaultSecret(vaultRef, input.password);
    }
    if (isDemoMode) {
      const row = demoInsertRetailAccount({ label: input.label, email: input.email, siteModuleId: input.siteModuleId, vaultRef });
      setRetailAccounts((prev) => [mapRetailAccount(row), ...prev]);
      return;
    }
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) return;
    const { data, error } = await supabase.from('retail_accounts').insert({
      user_id: authUser.id,
      label: input.label,
      email: input.email,
      site_module_id: input.siteModuleId,
      vault_ref: vaultRef,
    }).select().single();
    if (error) throw error;
    setRetailAccounts((prev) => [mapRetailAccount(data), ...prev]);
  };

  const deleteRetailAccount = async (id: string) => {
    if (isDemoMode) {
      demoDeleteRetailAccount(id);
      setRetailAccounts((prev) => prev.filter((a) => a.id !== id));
      return;
    }
    const { error } = await supabase.from('retail_accounts').delete().eq('id', id);
    if (error) throw error;
    setRetailAccounts((prev) => prev.filter((a) => a.id !== id));
  };

  const testProxy = async (id: string) => {
    await updateProxy(id, { status: 'untested' });
    if (window.api?.testProxy) {
      const proxy = proxies.find((p) => p.id === id);
      if (!proxy) return;
      const result = await window.api.testProxy({
        host: proxy.host,
        port: proxy.port,
        username: proxy.username,
        password: proxy.password,
        type: proxy.type,
      });
      await updateProxy(id, {
        status: result.success ? 'working' : 'failed',
        lastTested: new Date(),
        responseTime: result.responseTime,
      });
    } else {
      // Web mode: mark as untested (real testing requires Electron)
      await updateProxy(id, { status: 'untested', lastTested: new Date() });
    }
  };

  const updateSettings = async (updates: Partial<Settings>) => {
    const next = { ...settings, ...updates };
    if (isDemoMode) {
      demoUpsertSettings({
        captcha_provider: next.captchaProvider,
        captcha_api_key: next.captchaApiKey,
        discord_webhook: next.discordWebhook,
        slack_webhook: next.slackWebhook,
        checkout_delay: next.defaultCheckoutDelay,
        risk_mode: next.riskMode,
        auto_update_enabled: next.autoUpdateEnabled,
      });
      setSettings(next);
      return;
    }
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) return;
    await supabase.from('settings').upsert({
      user_id: authUser.id,
      captcha_provider: next.captchaProvider,
      captcha_api_key: next.captchaApiKey,
      discord_webhook: next.discordWebhook,
      slack_webhook: next.slackWebhook,
      checkout_delay: next.defaultCheckoutDelay,
      risk_mode: next.riskMode,
      auto_update_enabled: next.autoUpdateEnabled,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
    setSettings(next);
  };

  const getTask = async (id: number): Promise<Task | undefined> => {
    if (isDemoMode) {
      const data = demoGetTask(id);
      if (!data) return undefined;
      const task = mapTask(data);
      setTasks((prev) => {
        const idx = prev.findIndex((t) => t.id === id);
        if (idx !== -1) {
          const n = [...prev];
          n[idx] = task;
          return n;
        }
        return [...prev, task];
      });
      return task;
    }
    const { data, error } = await supabase.from('tasks').select('*').eq('id', id).single();
    if (error) return undefined;
    const task = mapTask(data);
    setTasks(prev => {
      const idx = prev.findIndex(t => t.id === id);
      if (idx !== -1) { const n = [...prev]; n[idx] = task; return n; }
      return [...prev, task];
    });
    return task;
  };

  return (
    <AppContext.Provider value={{
      tasks, profiles, proxies, taskGroups, monitorInputs, retailAccounts, lastMonitorUpdateAt,
      settings, stats, activities, loading,
      addTask, updateTask, deleteTask, startTask, stopTask,
      addTaskGroup, addMonitorInput, deleteMonitorInput, startTaskGroup, stopTaskGroup,
      addRetailAccount, deleteRetailAccount,
      addProfile, updateProfile, deleteProfile,
      addProxy, updateProxy, deleteProxy, testProxy,
      updateSettings, getTask,
    }}>
      {children}
    </AppContext.Provider>
  );
};
