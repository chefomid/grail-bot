import { cpus } from 'os';
import type {
  ExecutionProfile,
  MonitorInput,
  RuntimeTaskGroup,
  SiteModule,
  TaskRecord,
  TaskStatus,
  WorkerEvent,
} from '@grail-bot/core';
import { AlertBus, MonitorRegistry } from '@grail-bot/monitor';

export type EventEmitter = (event: WorkerEvent) => void;

export interface OrchestratorDeps {
  getSecret: (vaultRef: string) => Promise<string | null>;
  resolveProfile: (task: TaskRecord) => Promise<ExecutionProfile | null>;
  resolveProxy?: (task: TaskRecord) => Promise<{ server: string; username?: string; password?: string } | null>;
  storeBaseUrl?: string;
}

export type { RuntimeTaskGroup } from '@grail-bot/core';

export class TaskOrchestrator {
  modules = new Map<string, SiteModule>();
  private running = new Map<number, { abort: AbortController }>();
  private activeCount = 0;
  private readonly maxConcurrent: number;
  public monitorRegistry: MonitorRegistry;
  public alertBus: AlertBus;
  private groupRuntime = new Map<string, import('@grail-bot/core').RuntimeTaskGroup>();

  constructor(
    private emit: EventEmitter,
    private deps: OrchestratorDeps,
    maxConcurrent?: number,
  ) {
    this.maxConcurrent = maxConcurrent ?? Math.max(1, Math.floor(cpus().length / 4));
    this.alertBus = new AlertBus();
    this.monitorRegistry = new MonitorRegistry(this.alertBus);
    this.alertBus.subscribe((payload) => {
      this.emit({ type: 'monitor-update', payload });
      const rt = this.groupRuntime.get(payload.groupId);
      if (!rt?.group.autoCheckout) return;
      for (const task of rt.tasks) {
        if (payload.inStock && (task.mode === 'MonitorThenCheckout' || task.mode === 'MonitorOnly')) {
          if (task.mode === 'MonitorThenCheckout') void this.startTask(task);
        }
      }
    });
  }

  registerModule(mod: SiteModule) {
    this.modules.set(mod.moduleId, mod);
  }

  registerTaskGroup(runtime: import('@grail-bot/core').RuntimeTaskGroup) {
    this.groupRuntime.set(runtime.group.id, runtime);
  }

  private moduleFor(task: TaskRecord): SiteModule | undefined {
    return this.modules.get(task.siteModuleId);
  }

  private log(taskId: number, level: 'info' | 'warn' | 'error', message: string) {
    const line = { taskId, level, message, timestamp: new Date().toISOString() };
    this.emit({ type: 'task-log', payload: line });
  }

  private updateTask(task: TaskRecord, status: TaskStatus, message?: string) {
    task.status = status;
    task.message = message;
    this.emit({ type: 'task-update', payload: { taskId: task.id, status, message } });
  }

  async startTaskGroup(groupId: string) {
    const rt = this.groupRuntime.get(groupId);
    if (!rt) throw new Error(`Unknown task group ${groupId}`);
    const mod = this.modules.get(rt.group.siteModuleId);
    if (!mod) throw new Error(`No module ${rt.group.siteModuleId}`);

    this.monitorRegistry.startGroup({
      groupId,
      intervalMs: rt.group.monitorIntervalMs,
      inputs: rt.inputs,
      module: mod,
      storeBaseUrl: this.deps.storeBaseUrl,
      createContext: () => ({
        log: (level, msg) => {
          for (const t of rt.tasks) this.log(t.id, level, `[group] ${msg}`);
        },
        getSecret: this.deps.getSecret,
      }),
    });

    for (const task of rt.tasks) {
      if (task.mode === 'CheckoutOnly') void this.startTask(task);
      else this.updateTask(task, 'monitoring', 'Group monitor active');
    }
  }

  stopTaskGroup(groupId: string) {
    this.monitorRegistry.stopGroup(groupId);
    const rt = this.groupRuntime.get(groupId);
    if (rt) {
      for (const task of rt.tasks) {
        if (task.status === 'monitoring') this.updateTask(task, 'idle', 'Monitor stopped');
      }
    }
  }

  async startTask(task: TaskRecord) {
    if (this.running.has(task.id)) return;
    if (this.activeCount >= this.maxConcurrent) {
      this.updateTask(task, 'queued_capacity', 'Waiting for browser slot');
      return;
    }

    const mod = this.moduleFor(task);
    if (!mod) {
      this.updateTask(task, 'error', 'Site module not found');
      return;
    }

    const abort = new AbortController();
    this.running.set(task.id, { abort });
    this.activeCount++;

    const profile = await this.deps.resolveProfile(task);
    if (!profile) {
      this.updateTask(task, 'error', 'Profile not resolved');
      this.activeCount--;
      this.running.delete(task.id);
      return;
    }

    const proxy = (await this.deps.resolveProxy?.(task)) ?? null;
    if (profile.paymentVaultRef && !profile.paymentPlaintext) {
      const secret = await this.deps.getSecret(profile.paymentVaultRef);
      if (secret) {
        try {
          profile.paymentPlaintext = JSON.parse(secret) as ExecutionProfile['paymentPlaintext'];
        } catch {
          profile.paymentPlaintext = {
            cardNumber: secret,
            cvv: '',
            cardholderName: profile.shipping.firstName,
            expMonth: '12',
            expYear: '30',
          };
        }
      }
    }

    const ctx = {
      log: (level: 'info' | 'warn' | 'error', message: string) => this.log(task.id, level, message),
      getSecret: this.deps.getSecret,
      proxy: proxy ?? undefined,
    };

    try {
      this.updateTask(task, 'submitting', 'Checkout running');
      const result = await mod.checkout(ctx, task, profile);
      if (result.success) {
        this.updateTask(task, 'success', result.message);
        this.emit({ type: 'checkout-success', payload: { taskId: task.id, orderId: result.orderId } });
      } else {
        this.updateTask(task, 'error', result.message);
        this.emit({
          type: 'checkout-failure',
          payload: { taskId: task.id, code: result.errorCode ?? 'FAILED', message: result.message },
        });
      }
    } catch (e) {
      const msg = (e as Error).message;
      this.updateTask(task, 'error', msg);
      this.emit({ type: 'checkout-failure', payload: { taskId: task.id, code: 'EXCEPTION', message: msg } });
    } finally {
      this.activeCount--;
      this.running.delete(task.id);
    }
  }

  async startMockFlow(task: TaskRecord) {
    const mod = this.modules.get('mock');
    if (!mod) return this.startTask(task);

    this.updateTask(task, 'monitoring', 'Mock flow started');
    this.log(task.id, 'info', 'Simulating monitor...');
    await new Promise((r) => setTimeout(r, 1200));
    this.updateTask(task, 'carted', 'Stock detected (mock)');
    await new Promise((r) => setTimeout(r, 800));
    return this.startTask({ ...task, status: 'carted' });
  }

  stopTask(taskId: number) {
    const r = this.running.get(taskId);
    if (r) r.abort.abort();
    this.running.delete(taskId);
    this.emit({ type: 'task-update', payload: { taskId, status: 'stopped', message: 'Stopped by user' } });
  }

  async testProxy(proxy: {
    host: string;
    port: number;
    username?: string;
    password?: string;
    type?: string;
  }): Promise<{ success: boolean; responseTime?: number; error?: string }> {
    const start = Date.now();
    try {
      const { ProxyAgent, fetch: undiciFetch } = await import('undici');
      const auth =
        proxy.username && proxy.password ? `${encodeURIComponent(proxy.username)}:${encodeURIComponent(proxy.password)}@` : '';
      const scheme = proxy.type === 'socks5' ? 'socks5' : 'http';
      const dispatcher = new ProxyAgent(`${scheme}://${auth}${proxy.host}:${proxy.port}`);
      await undiciFetch('https://example.com', { dispatcher, signal: AbortSignal.timeout(15000) });
      const ms = Date.now() - start;
      return { success: true, responseTime: ms };
    } catch (e) {
      return { success: false, error: (e as Error).message };
    }
  }
}