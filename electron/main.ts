import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import { autoUpdater } from 'electron-updater';
import * as path from 'path';
import * as url from 'url';
import type { WorkerEvent, TaskRecord, RuntimeTaskGroup } from '@grail-bot/core';

let mainWindow: BrowserWindow | null = null;
let workerRuntime: Awaited<ReturnType<typeof loadWorker>> | null = null;

type WorkerRuntime = {
  orchestrator: {
    startTask: (t: TaskRecord) => Promise<void>;
    startMockFlow: (t: TaskRecord) => Promise<void>;
    stopTask: (id: number) => void;
    registerTaskGroup: (b: RuntimeTaskGroup) => void;
    startTaskGroup: (id: string) => Promise<void>;
    stopTaskGroup: (id: string) => void;
    testProxy: (proxy: { host: string; port: number; username?: string; password?: string; type?: string }) => Promise<{ success: boolean; responseTime?: number; error?: string }>;
  };
  vault: { setSecret: (ref: string, v: string) => void; createRef: () => string };
};

async function loadWorker(): Promise<WorkerRuntime | null> {
  try {
    const workerPath = path.join(__dirname, '../packages/worker/dist/index.js');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { createWorkerRuntime } = require(workerPath) as typeof import('../packages/worker/dist/index');
    const vaultPath = path.join(app.getPath('userData'), 'vault.enc.json');
    const profileCache = new Map<string, any>();

    ipcMain.handle('cache-execution-profile', (_e, taskId: number, profile: unknown) => {
      profileCache.set(String(taskId), profile);
    });

    const runtime = createWorkerRuntime({
      vaultPath,
      emit: (event: WorkerEvent) => broadcast(event),
      resolveProfile: async (task: TaskRecord) => {
        const cached = profileCache.get(String(task.id));
        if (cached) return cached;
        return null;
      },
    });
    return runtime;
  } catch (err) {
    console.error('Worker load failed — run npm run build:packages', err);
    return null;
  }
}

function broadcast(event: WorkerEvent) {
  if (!mainWindow) return;
  switch (event.type) {
    case 'task-update':
      mainWindow.webContents.send('task-update', event.payload);
      break;
    case 'monitor-update':
      mainWindow.webContents.send('monitor-update', event.payload);
      break;
    case 'checkout-success':
      mainWindow.webContents.send('checkout-success', event.payload);
      break;
    case 'checkout-failure':
      mainWindow.webContents.send('checkout-failure', event.payload);
      break;
    case 'task-log':
      mainWindow.webContents.send('task-update', {
        taskId: event.payload.taskId,
        status: 'running',
        message: event.payload.message,
        logs: [event.payload],
      });
      break;
    case 'proxy-status-change':
      mainWindow.webContents.send('proxy-status-change', event.payload);
      break;
  }
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 900,
    minHeight: 700,
    backgroundColor: '#000000',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
    show: false,
  });

  if (process.env.NODE_ENV === 'development') {
    await mainWindow.loadURL('http://localhost:3000');
    mainWindow.webContents.openDevTools();
  } else {
    await mainWindow.loadURL(
      url.format({
        pathname: path.join(__dirname, '../client/dist/index.html'),
        protocol: 'file:',
        slashes: true,
      }),
    );
  }

  mainWindow.once('ready-to-show', () => mainWindow?.show());
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (process.env.NODE_ENV !== 'development') {
    autoUpdater.checkForUpdatesAndNotify();
  }
}

app.whenReady().then(async () => {
  workerRuntime = await loadWorker();
  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('vault-set-secret', async (_e, ref: string, plaintext: string) => {
  if (!workerRuntime?.vault) throw new Error('Vault unavailable');
  workerRuntime.vault.setSecret(ref, plaintext);
  return { ok: true };
});

ipcMain.handle('vault-create-ref', async () => {
  if (!workerRuntime?.vault) throw new Error('Vault unavailable');
  return workerRuntime.vault.createRef();
});

ipcMain.handle('start-task-group', async (_e, bundle: RuntimeTaskGroup) => {
  const orch = workerRuntime?.orchestrator;
  if (!orch) return { success: false, error: 'Worker not loaded' };
  orch.registerTaskGroup(bundle);
  await orch.startTaskGroup(bundle.group.id);
  return { success: true };
});

ipcMain.handle('stop-task-group', async (_e, groupId: string) => {
  workerRuntime?.orchestrator.stopTaskGroup(groupId);
  return { success: true };
});

ipcMain.handle('start-task', async (_e, payload: { task: TaskRecord; useMockFlow?: boolean }) => {
  const orch = workerRuntime?.orchestrator;
  if (!orch) return { success: false, error: 'Worker not loaded — build packages and use Electron' };
  if (payload.useMockFlow || payload.task.siteModuleId === 'mock') {
    await orch.startMockFlow(payload.task);
  } else {
    await orch.startTask(payload.task);
  }
  return { success: true, taskId: payload.task.id };
});

ipcMain.handle('stop-task', async (_e, taskId: number) => {
  workerRuntime?.orchestrator.stopTask(taskId);
  return { success: true };
});

ipcMain.handle('test-proxy', async (_e, proxy: { host: string; port: number; username?: string; password?: string; type?: string }) => {
  const orch = workerRuntime?.orchestrator;
  if (!orch) return { success: false, error: 'Worker not loaded' };
  return orch.testProxy(proxy);
});

ipcMain.handle('get-task-status', async () => ({ running: true }));
ipcMain.handle('get-all-tasks', async () => []);

autoUpdater.on('update-available', () => mainWindow?.webContents.send('update-available'));
autoUpdater.on('update-downloaded', () => {
  mainWindow?.webContents.send('update-downloaded');
  dialog
    .showMessageBox({
      type: 'info',
      title: 'Update Available',
      message: 'Restart to apply updates.',
      buttons: ['Restart', 'Later'],
    })
    .then(({ response }) => {
      if (response === 0) autoUpdater.quitAndInstall();
    });
});