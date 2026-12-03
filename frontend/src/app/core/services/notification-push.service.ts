import { HttpBackend, HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';
import { NavigationEnd, Router } from '@angular/router';
import { firstValueFrom, of, retry, Subject, timer, catchError } from 'rxjs';
import { filter } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../environments/environment';
import {
  CAPACITOR_PLATFORM,
  CAPACITOR_PUSH_PLUGIN,
  CapacitorPushPlugin,
  NativePushNotification,
} from './capacitor-push-plugin';
import type { PluginListenerHandle } from '@capacitor/core';

type PushStatus = 'idle' | 'registering' | 'registered' | 'permission-denied' | 'error';

interface PublicShopSummary {
  name: string;
  description?: string | null;
  address?: string;
  category?: string | null;
}

interface PushSession {
  userId: string;
  accessToken: string;
  generation: number;
}

const DEVICE_ID_KEY = 'late-plate.push-device-id';
const DUPLICATE_ACTION_WINDOW_MS = 10_000;

@Injectable({ providedIn: 'root' })
export class NotificationPushService {
  private readonly http = inject(HttpClient);
  private readonly authenticatedHttp = new HttpClient(inject(HttpBackend));
  private readonly router = inject(Router);
  private readonly alerts = inject(AlertController);
  private readonly toasts = inject(ToastController);
  private readonly plugin = inject(CAPACITOR_PUSH_PLUGIN);
  private readonly platform = inject(CAPACITOR_PLATFORM);
  private readonly apiUrl = `${environment.apiUrl.replace(/\/$/, '')}/notifications/devices`;
  private readonly receivedSubject = new Subject<NativePushNotification>();
  readonly received$ = this.receivedSubject.asObservable();
  readonly status = signal<PushStatus>('idle');

  private listenersReady = false;
  private listenersSetup?: Promise<void>;
  private session: PushSession | null = null;
  private generation = 0;
  private nativeRegistrationKey = '';
  private registeredKeys = new Set<string>();
  private inFlight = new Map<string, Promise<void>>();
  private apiQueue: Promise<void> = Promise.resolve();
  private nativeRetryTimer?: ReturnType<typeof setTimeout>;
  private nativeRetryCount = 0;
  private sessionRestored = false;
  private routerReady = false;
  private actionProcessing = false;
  private readonly pendingActions: Array<{ notification: NativePushNotification; key: string }> = [];
  private readonly pendingActionKeys = new Set<string>();
  private readonly processedActionKeys = new Map<string, number>();

  constructor() {
    this.routerReady = this.router.navigated;
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.routerReady = true;
        void this.drainPendingActions();
      });
  }

  async prepareForStartup(): Promise<void> {
    if (this.platform !== 'android') return;
    try {
      await this.ensureListeners();
    } catch {
      this.status.set('error');
    }
  }

  markSessionRestored(): void {
    this.sessionRestored = true;
    void this.drainPendingActions();
  }

  async authenticate(userId: string, accessToken: string, requestPermission: boolean): Promise<void> {
    if (this.platform !== 'android' || !userId || !accessToken) return;

    const previous = this.session;
    const sameSession = previous?.userId === userId && previous.accessToken === accessToken;
    if (!sameSession) {
      this.session = { userId, accessToken, generation: ++this.generation };
      this.nativeRegistrationKey = '';
      this.nativeRetryCount = 0;
      if (previous && previous.userId !== userId) {
        this.enqueue(() => this.deleteDevice(previous));
      }
    }
    const current = this.session!;
    if (sameSession && (!requestPermission || this.nativeRegistrationKey === `${current.userId}:${current.generation}`))
      return;

    try {
      await this.ensureListeners();
      let permission = await this.plugin.checkPermissions();
      if (requestPermission && (permission.receive === 'prompt' || permission.receive === 'prompt-with-rationale')) {
        permission = await this.plugin.requestPermissions();
      }
      if (this.session?.generation !== current.generation) return;
      if (permission.receive !== 'granted') {
        this.status.set('permission-denied');
        return;
      }
      const deviceId = this.getDeviceId();
      if (!deviceId) {
        this.status.set('error');
        return;
      }
      const key = `${current.userId}:${current.generation}`;
      if (this.nativeRegistrationKey === key) return;
      this.nativeRegistrationKey = key;
      this.status.set('registering');
      await this.plugin.register();
    } catch {
      if (this.session?.generation === current.generation) {
        this.status.set('error');
        this.scheduleNativeRetry(current.generation);
      }
    }
  }

  signOut(userId: string | null, accessToken: string | null): void {
    const previous = this.session;
    this.session = null;
    this.generation++;
    this.nativeRegistrationKey = '';
    this.registeredKeys.clear();
    this.nativeRetryCount = 0;
    this.status.set('idle');
    if (this.nativeRetryTimer) clearTimeout(this.nativeRetryTimer);

    const owner =
      previous ??
      (userId && accessToken
        ? {
            userId,
            accessToken,
            generation: this.generation - 1,
          }
        : null);
    if (owner && this.platform === 'android' && this.getDeviceId(false)) {
      this.enqueue(() => this.deleteDevice(owner));
    }
  }

  private async ensureListeners(): Promise<void> {
    if (this.listenersReady) return;
    if (this.listenersSetup) return this.listenersSetup;
    this.listenersSetup = (async () => {
      const handles: PluginListenerHandle[] = [];
      try {
        handles.push(
          await this.plugin.addListener('registration', ({ value }) => {
            if (value) void this.registerToken(value);
          }),
        );
        handles.push(
          await this.plugin.addListener('registrationError', () => {
            this.status.set('error');
            const generation = this.session?.generation;
            if (generation !== undefined) this.scheduleNativeRetry(generation);
          }),
        );
        handles.push(
          await this.plugin.addListener('pushNotificationReceived', (notification) => {
            this.receivedSubject.next(notification);
            void this.showForegroundNotification(notification);
          }),
        );
        handles.push(
          await this.plugin.addListener('pushNotificationActionPerformed', (action) => {
            this.queueNotificationAction(action.notification);
          }),
        );
        this.listenersReady = true;
      } catch (error) {
        await Promise.allSettled(handles.map((handle) => handle.remove()));
        throw error;
      }
    })().finally(() => {
      this.listenersSetup = undefined;
    });
    return this.listenersSetup;
  }

  private registerToken(token: string): Promise<void> {
    const session = this.session;
    const deviceId = this.getDeviceId();
    if (!session || !deviceId || !token) return Promise.resolve();
    const key = `${session.userId}:${token}`;
    if (this.registeredKeys.has(key)) return Promise.resolve();
    const pending = this.inFlight.get(key);
    if (pending) return pending;

    const request = this.enqueue(async () => {
      if (this.session?.generation !== session.generation) return;
      const headers = new HttpHeaders({ Authorization: `Bearer ${session.accessToken}` });
      try {
        await firstValueFrom(
          this.authenticatedHttp
            .post<unknown>(
              this.apiUrl,
              {
                deviceId,
                platform: 'android',
                token,
              },
              { headers },
            )
            .pipe(
              retry({
                count: 2,
                delay: (error: unknown, retryCount: number) => {
                  if (!(error instanceof HttpErrorResponse) || (error.status !== 0 && error.status < 500)) {
                    throw error;
                  }
                  return timer(300 * 2 ** (retryCount - 1));
                },
              }),
            ),
        );
        if (this.session?.generation === session.generation) {
          this.registeredKeys.add(key);
          this.status.set('registered');
          if (this.nativeRetryTimer) clearTimeout(this.nativeRetryTimer);
          this.nativeRetryTimer = undefined;
          this.nativeRetryCount = 0;
        }
      } catch {
        if (this.session?.generation === session.generation) {
          this.status.set('error');
          this.nativeRegistrationKey = '';
          this.scheduleNativeRetry(session.generation);
        }
      }
    }).finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, request);
    return request;
  }

  private deleteDevice(session: PushSession): Promise<void> {
    const deviceId = this.getDeviceId(false);
    if (!deviceId) return Promise.resolve();
    const headers = new HttpHeaders({ Authorization: `Bearer ${session.accessToken}` });
    return firstValueFrom(
      this.authenticatedHttp
        .delete(`${this.apiUrl}/${encodeURIComponent(deviceId)}`, { headers })
        .pipe(catchError(() => of(null))),
    ).then(() => undefined);
  }

  private enqueue(operation: () => Promise<void>): Promise<void> {
    const next = this.apiQueue.then(operation, operation);
    this.apiQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  private getDeviceId(create = true): string | null {
    try {
      if (typeof localStorage === 'undefined') return null;
      const existing = localStorage.getItem(DEVICE_ID_KEY);
      if (existing) return existing;
      if (!create) return null;
      const created = this.createUuid();
      localStorage.setItem(DEVICE_ID_KEY, created);
      return created;
    } catch {
      return null;
    }
  }

  private createUuid(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  private scheduleNativeRetry(generation: number): void {
    if (this.nativeRetryTimer || this.nativeRetryCount >= 2) return;
    this.nativeRetryCount++;
    this.nativeRetryTimer = setTimeout(
      () => {
        this.nativeRetryTimer = undefined;
        const session = this.session;
        if (!session || session.generation !== generation) return;
        this.nativeRegistrationKey = '';
        void this.authenticate(session.userId, session.accessToken, false);
      },
      500 * 2 ** (this.nativeRetryCount - 1),
    );
  }

  private async showForegroundNotification(notification: NativePushNotification): Promise<void> {
    try {
      const toast = await this.toasts.create({
        header: notification.title || 'New Late Plate notification',
        message: notification.body || undefined,
        duration: 4000,
        position: 'top',
      });
      await toast.present();
    } catch {
      // Foreground presentation is optional; do not disrupt the app on UI errors.
    }
  }

  private queueNotificationAction(notification: NativePushNotification): void {
    const key = this.notificationActionKey(notification);
    const now = Date.now();
    for (const [processedKey, timestamp] of this.processedActionKeys) {
      if (now - timestamp > DUPLICATE_ACTION_WINDOW_MS) this.processedActionKeys.delete(processedKey);
    }
    const lastProcessed = this.processedActionKeys.get(key);
    if (this.pendingActionKeys.has(key)) return;
    if (lastProcessed !== undefined && now - lastProcessed <= DUPLICATE_ACTION_WINDOW_MS) return;
    this.pendingActionKeys.add(key);
    while (this.processedActionKeys.size > 100) {
      const oldestKey = this.processedActionKeys.keys().next().value;
      if (oldestKey === undefined) break;
      this.processedActionKeys.delete(oldestKey);
    }
    this.pendingActions.push({ notification, key });
    void this.drainPendingActions();
  }

  private notificationActionKey(notification: NativePushNotification): string {
    const data = notification.data && typeof notification.data === 'object' ? notification.data : {};
    const notificationId = data['notificationId'];
    if (typeof notification.id === 'string' && notification.id) return `id:${notification.id}`;
    if (typeof notificationId === 'string' && notificationId) return `id:${notificationId}`;
    try {
      return `payload:${JSON.stringify({ data, title: notification.title, body: notification.body })}`;
    } catch {
      return `fallback:${notification.title ?? ''}:${notification.body ?? ''}`;
    }
  }

  private async drainPendingActions(): Promise<void> {
    if (!this.sessionRestored || !this.routerReady || this.actionProcessing) return;
    this.actionProcessing = true;
    try {
      while (this.pendingActions.length && this.sessionRestored && this.routerReady) {
        const action = this.pendingActions.shift()!;
        try {
          await this.processNotificationAction(action.notification);
        } finally {
          this.pendingActionKeys.delete(action.key);
          this.processedActionKeys.set(action.key, Date.now());
        }
      }
    } finally {
      this.actionProcessing = false;
      if (this.pendingActions.length && this.sessionRestored && this.routerReady) {
        void this.drainPendingActions();
      }
    }
  }

  private async processNotificationAction(notification: NativePushNotification): Promise<void> {
    const data = notification.data ?? {};
    const type = typeof data['type'] === 'string' ? data['type'] : '';
    const offerId = typeof data['offerId'] === 'string' ? data['offerId'] : '';
    const shopId = typeof data['shopId'] === 'string' ? data['shopId'] : '';

    if ((type === 'new_offer' || type === 'similar_offer') && this.isUuid(offerId)) {
      await this.router.navigate(['/offers', offerId]);
      return;
    }
    if (type === 'new_shop' && this.isUuid(shopId)) {
      await this.openShopFromNotification(shopId);
      return;
    }
    await this.router.navigate(['/explore']);
  }

  private async openShopFromNotification(shopId: string): Promise<void> {
    let shop: PublicShopSummary;
    try {
      shop = await firstValueFrom(
        this.http.get<PublicShopSummary>(
          `${environment.apiUrl.replace(/\/$/, '')}/shops/${encodeURIComponent(shopId)}`,
        ),
      );
    } catch (error) {
      await this.router.navigate(['/explore']);
      const toast = await this.toasts.create({
        message:
          error instanceof HttpErrorResponse && error.status === 404
            ? 'This shop is no longer available. Explore other offers instead.'
            : 'We could not load this shop right now. Please try again from Explore.',
        duration: 3500,
        position: 'top',
      });
      await toast.present();
      return;
    }

    await this.router.navigate(['/explore'], {
      queryParams: shop.category ? { category: shop.category } : {},
    });
    const alert = await this.alerts.create({
      header: shop.name,
      message: [shop.description, shop.address].filter(Boolean).join('\n'),
      buttons: ['Close'],
    });
    await alert.present();
  }

  private isUuid(value: string): boolean {
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  }
}
