import { InjectionToken } from '@angular/core';
import { Capacitor, registerPlugin } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';

export type PushPermission = 'prompt' | 'prompt-with-rationale' | 'granted' | 'denied';

export interface NativePushNotification {
  id?: string;
  title?: string;
  body?: string;
  data?: Record<string, unknown>;
}

export interface CapacitorPushPlugin {
  checkPermissions(): Promise<{ receive: PushPermission }>;
  requestPermissions(): Promise<{ receive: PushPermission }>;
  register(): Promise<void>;
  addListener(eventName: 'registration', listener: (token: { value: string }) => void): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'registrationError',
    listener: (error: { error: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'pushNotificationReceived',
    listener: (notification: NativePushNotification) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'pushNotificationActionPerformed',
    listener: (action: { notification: NativePushNotification; actionId: string }) => void,
  ): Promise<PluginListenerHandle>;
}

const webPushFallback: CapacitorPushPlugin = {
  checkPermissions: async () => ({ receive: 'denied' }),
  requestPermissions: async () => ({ receive: 'denied' }),
  register: async () => undefined,
  addListener: async () => ({ remove: async () => undefined }) as PluginListenerHandle,
};

export const CAPACITOR_PUSH_PLUGIN = new InjectionToken<CapacitorPushPlugin>('CAPACITOR_PUSH_PLUGIN', {
  providedIn: 'root',
  factory: () =>
    registerPlugin<CapacitorPushPlugin>('PushNotifications', {
      web: () =>
        ({
          ...webPushFallback,
          ngOnDestroy: async () => undefined,
        }) as CapacitorPushPlugin,
    }),
});

export const CAPACITOR_PLATFORM = new InjectionToken<string>('CAPACITOR_PLATFORM', {
  providedIn: 'root',
  factory: () => Capacitor.getPlatform(),
});
