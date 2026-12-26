import type { ExecutionProfile, TaskRecord, WorkerEvent } from '@grail-bot/core';
import { TaskOrchestrator } from '@grail-bot/orchestrator';
import { LocalSecretsVault } from '@grail-bot/vault';
import { mockSiteModule } from '@grail-bot/sites-mock';
import { shopifySiteModule, closeShopifyBrowser } from '@grail-bot/sites-shopify';
import { nikeSiteModule } from '@grail-bot/sites-nike';

export interface WorkerRuntime {
  orchestrator: TaskOrchestrator;
  vault: LocalSecretsVault;
}

export function createWorkerRuntime(options: {
  vaultPath: string;
  emit: (event: WorkerEvent) => void;
  storeBaseUrl?: string;
  resolveProfile: (task: TaskRecord) => Promise<ExecutionProfile | null>;
}): WorkerRuntime {
  const vault = new LocalSecretsVault({ filePath: options.vaultPath });

  const orchestrator = new TaskOrchestrator(
    options.emit,
    {
      getSecret: async (ref) => vault.getSecret(ref),
      resolveProfile: options.resolveProfile,
      storeBaseUrl: options.storeBaseUrl ?? process.env.GRAIL_SHOPIFY_STORE_URL,
    },
  );

  orchestrator.registerModule(mockSiteModule);
  orchestrator.registerModule(shopifySiteModule);
  orchestrator.registerModule(nikeSiteModule);

  return { orchestrator, vault };
}

export { closeShopifyBrowser, TaskOrchestrator, mockSiteModule, shopifySiteModule };