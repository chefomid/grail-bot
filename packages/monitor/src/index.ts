import type { MonitorInput, MonitorUpdatePayload, SiteModule, StockResult } from '@grail-bot/core';

export type MonitorSubscriber = (payload: MonitorUpdatePayload) => void;

export class AlertBus {
  private subscribers: MonitorSubscriber[] = [];
  private maxDepth = 50;

  subscribe(fn: MonitorSubscriber) {
    this.subscribers.push(fn);
    return () => {
      this.subscribers = this.subscribers.filter((s) => s !== fn);
    };
  }

  publish(payload: MonitorUpdatePayload) {
    const notifiedAt = new Date().toISOString();
    const enriched = {
      ...payload,
      metrics: { detectedAt: payload.metrics?.detectedAt ?? notifiedAt, notifiedAt },
    };
    for (const fn of this.subscribers) fn(enriched);
  }
}

export interface GroupMonitorConfig {
  groupId: string;
  intervalMs: number;
  inputs: MonitorInput[];
  module: SiteModule;
  storeBaseUrl?: string;
  createContext: () => Parameters<SiteModule['checkStock']>[0];
}

export class GroupMonitor {
  private timer: ReturnType<typeof setInterval> | null = null;
  private lastInStock = false;

  constructor(
    private config: GroupMonitorConfig,
    private bus: AlertBus,
  ) {}

  start() {
    if (this.timer) return;
    const tick = async () => {
      const ctx = this.config.createContext();
      for (const input of this.config.inputs) {
        if (!input.enabled) continue;
        try {
          const result: StockResult = await this.config.module.checkStock(
            ctx,
            input,
            this.config.storeBaseUrl,
          );
          const changed = result.inStock && !this.lastInStock;
          this.lastInStock = result.inStock;
          if (changed || result.inStock) {
            this.bus.publish({
              groupId: this.config.groupId,
              productUrl: input.inputType === 'url' ? input.payload : undefined,
              inStock: result.inStock,
              sizes: result.sizes,
              metrics: { detectedAt: result.detectedAt, notifiedAt: new Date().toISOString() },
            });
          }
        } catch (e) {
          ctx.log('error', `Monitor tick failed: ${(e as Error).message}`);
        }
      }
    };
    void tick();
    this.timer = setInterval(tick, this.config.intervalMs);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

export class MonitorRegistry {
  private monitors = new Map<string, GroupMonitor>();

  constructor(public bus: AlertBus) {}

  startGroup(config: GroupMonitorConfig) {
    this.stopGroup(config.groupId);
    const mon = new GroupMonitor(config, this.bus);
    mon.start();
    this.monitors.set(config.groupId, mon);
  }

  stopGroup(groupId: string) {
    this.monitors.get(groupId)?.stop();
    this.monitors.delete(groupId);
  }

  stopAll() {
    for (const id of this.monitors.keys()) this.stopGroup(id);
  }
}