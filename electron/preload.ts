import { contextBridge, ipcRenderer } from 'electron';

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld(
  'api', {
    // Task Management
    startTask: (payload: { task: any; useMockFlow?: boolean }) => ipcRenderer.invoke('start-task', payload),
    stopTask: (taskId: number) => ipcRenderer.invoke('stop-task', taskId),
    startTaskGroup: (bundle: any) => ipcRenderer.invoke('start-task-group', bundle),
    stopTaskGroup: (groupId: string) => ipcRenderer.invoke('stop-task-group', groupId),
    vaultSetSecret: (ref: string, plaintext: string) => ipcRenderer.invoke('vault-set-secret', ref, plaintext),
    vaultCreateRef: () => ipcRenderer.invoke('vault-create-ref'),
    cacheExecutionProfile: (taskId: number, profile: any) => ipcRenderer.invoke('cache-execution-profile', taskId, profile),
    getTaskStatus: (taskId: number) => ipcRenderer.invoke('get-task-status', taskId),
    getAllTasks: () => ipcRenderer.invoke('get-all-tasks'),
    
    // Profile Management
    saveProfile: (profile: any) => ipcRenderer.invoke('save-profile', profile),
    deleteProfile: (profileId: string) => ipcRenderer.invoke('delete-profile', profileId),
    getProfiles: () => ipcRenderer.invoke('get-profiles'),
    
    // Proxy Management
    saveProxy: (proxy: any) => ipcRenderer.invoke('save-proxy', proxy),
    deleteProxy: (proxyId: string) => ipcRenderer.invoke('delete-proxy', proxyId),
    testProxy: (proxy: any) => ipcRenderer.invoke('test-proxy', proxy),
    getProxies: () => ipcRenderer.invoke('get-proxies'),
    
    // Product Monitor
    monitorProduct: (url: string, interval: number) => ipcRenderer.invoke('monitor-product', url, interval),
    stopMonitor: (monitorId: string) => ipcRenderer.invoke('stop-monitor', monitorId),
    
    // Settings
    getSettings: () => ipcRenderer.invoke('get-settings'),
    updateSettings: (settings: any) => ipcRenderer.invoke('update-settings', settings),
    
    // App Updates
    checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
    
    // Listeners
    on: (channel: string, callback: (...args: any[]) => void) => {
      // Whitelist channels that can be listened to
      const validChannels = [
        'task-update', 
        'monitor-update', 
        'checkout-success',
        'checkout-failure',
        'proxy-status-change',
        'update-available',
        'update-downloaded'
      ];
      if (validChannels.includes(channel)) {
        // Deliberately strip event as it includes `sender` 
        const subscription = (_event: any, ...args: any[]) => callback(...args);
        ipcRenderer.on(channel, subscription);
        
        // Return a function to remove the event listener
        return () => {
          ipcRenderer.removeListener(channel, subscription);
        };
      }
      return undefined;
    }
  }
);
