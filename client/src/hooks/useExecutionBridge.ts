import { useEffect } from 'react';
import type { MonitorUpdatePayload, TaskUpdatePayload } from '@grail-bot/core';
import type { ActivityLog } from '../context/AppContext';

type Handlers = {
  onTaskUpdate: (payload: TaskUpdatePayload) => void;
  onMonitorUpdate?: (payload: MonitorUpdatePayload) => void;
  onCheckoutSuccess?: (payload: { taskId: number; orderId?: string }) => void;
  onCheckoutFailure?: (payload: { taskId: number; code: string; message: string }) => void;
  onActivity?: (activity: Omit<ActivityLog, 'id' | 'timestamp'> & { timestamp?: string }) => void;
};

export function useExecutionBridge(handlers: Handlers) {
  useEffect(() => {
    const api = typeof window !== 'undefined' ? window.api : undefined;
    if (!api?.on) return undefined;

    const unsubs: Array<(() => void) | undefined> = [];

    unsubs.push(
      api.on('task-update', (payload: TaskUpdatePayload) => {
        handlers.onTaskUpdate(payload);
      }),
    );

    if (handlers.onMonitorUpdate) {
      unsubs.push(api.on('monitor-update', handlers.onMonitorUpdate));
    }

    if (handlers.onCheckoutSuccess) {
      unsubs.push(api.on('checkout-success', handlers.onCheckoutSuccess));
    }

    if (handlers.onCheckoutFailure) {
      unsubs.push(api.on('checkout-failure', handlers.onCheckoutFailure));
    }

    return () => {
      unsubs.forEach((u) => u?.());
    };
  }, [handlers]);
}