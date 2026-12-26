import type { ExecutionProfile, MonitorInput, ModuleContext, SiteModule, TaskRecord } from '@grail-bot/core';

export const nikeSiteModule: SiteModule = {
  moduleId: 'nike-snkrs',
  supportedModes: ['RefreshSession', 'DrawBrowser', 'DrawRequest', 'FlowRequest', 'SetDefaults', 'MonitorOnly'],
  supportedMonitorInputTypes: ['url', 'pid'],
  async checkStock() {
    throw new Error('Nike/SNKRS monitor not implemented (Phase 6)');
  },
  async checkout() {
    return { success: false, errorCode: 'NOT_IMPL', message: 'Nike/SNKRS checkout not implemented (Phase 6)' };
  },
  async refreshSession() {
    return { ok: false, message: 'Not implemented' };
  },
  async healthCheck() {
    return { ok: true, message: 'Nike/SNKRS stub — Phase 6' };
  },
};