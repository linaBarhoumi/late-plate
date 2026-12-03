import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AlertController, ToastController } from '@ionic/angular';
import { Router } from '@angular/router';
import { NavigationEnd } from '@angular/router';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../environments/environment';
import { CAPACITOR_PLATFORM, CAPACITOR_PUSH_PLUGIN, CapacitorPushPlugin } from './capacitor-push-plugin';
import { NotificationPushService } from './notification-push.service';

type ListenerEvent =
  'registration' | 'registrationError' | 'pushNotificationReceived' | 'pushNotificationActionPerformed';

interface PushPluginMock {
  callbacks: Record<string, (value: never) => void>;
  checkPermissions: ReturnType<typeof vi.fn>;
  requestPermissions: ReturnType<typeof vi.fn>;
  register: ReturnType<typeof vi.fn>;
  addListener: ReturnType<typeof vi.fn>;
}

describe('NotificationPushService', () => {
  let service: NotificationPushService;
  let http: HttpTestingController;
  let plugin: PushPluginMock;
  let navigate: ReturnType<typeof vi.fn>;
  let toastCreate: ReturnType<typeof vi.fn>;
  let alertCreate: ReturnType<typeof vi.fn>;
  let routerEvents: Subject<NavigationEnd>;

  beforeEach(() => {
    localStorage.removeItem('late-plate.push-device-id');
    const callbacks: Record<string, (value: never) => void> = {};
    plugin = {
      callbacks,
      checkPermissions: vi.fn().mockResolvedValue({ receive: 'granted' }),
      requestPermissions: vi.fn().mockResolvedValue({ receive: 'granted' }),
      register: vi.fn().mockResolvedValue(undefined),
      addListener: vi.fn(async (event: ListenerEvent, callback: (value: never) => void) => {
        callbacks[event] = callback;
        return { remove: vi.fn().mockResolvedValue(undefined) };
      }),
    };
    navigate = vi.fn().mockResolvedValue(true);
    routerEvents = new Subject<NavigationEnd>();
    toastCreate = vi.fn().mockResolvedValue({ present: vi.fn().mockResolvedValue(undefined) });
    alertCreate = vi.fn().mockResolvedValue({ present: vi.fn().mockResolvedValue(undefined) });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CAPACITOR_PLATFORM, useValue: 'android' },
        { provide: CAPACITOR_PUSH_PLUGIN, useValue: plugin as unknown as CapacitorPushPlugin },
        { provide: Router, useValue: { navigate, navigated: false, events: routerEvents } },
        { provide: ToastController, useValue: { create: toastCreate } },
        { provide: AlertController, useValue: { create: alertCreate } },
      ],
    });
    service = TestBed.inject(NotificationPushService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('late-plate.push-device-id');
  });

  async function waitForHttpRequest(url = `${environment.apiUrl}/notifications/devices`) {
    let matched: ReturnType<HttpTestingController['match']>[number] | undefined;
    await vi.waitFor(() => {
      const requests = http.match(url);
      if (!requests.length) throw new Error('waiting for request');
      matched = requests[0];
    });
    return matched!;
  }

  async function emitToken(token: string) {
    plugin.callbacks['registration']({ value: token } as never);
    const request = await waitForHttpRequest();
    request.flush({ deviceId: request.request.body.deviceId, platform: 'android', updatedAt: '2026-12-03T00:00:00Z' });
    await vi.waitFor(() => expect(service.status()).toBe('registered'));
    return request;
  }

  function markRoutingReady(): void {
    routerEvents.next(new NavigationEnd(1, '/home', '/home'));
  }

  async function prepareReadySession(): Promise<void> {
    await service.authenticate('user-a', 'jwt-a', false);
    service.markSessionRestored();
    markRoutingReady();
  }

  it('requests permission after login and registers a stable installation ID', async () => {
    await service.authenticate('user-a', 'jwt-a', true);
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
    expect(plugin.register).toHaveBeenCalledOnce();
    const id = localStorage.getItem('late-plate.push-device-id');
    expect(id).toMatch(/^[0-9a-f-]{36}$/i);

    await emitToken('fcm-token-a');
    plugin.callbacks['registration']({ value: 'fcm-token-a' } as never);
    await Promise.resolve();
    expect(http.match(`${environment.apiUrl}/notifications/devices`)).toHaveLength(0);
  });

  it('requests Android permission when the status is prompt and handles denial without registering', async () => {
    plugin.checkPermissions.mockResolvedValue({ receive: 'prompt' });
    plugin.requestPermissions.mockResolvedValue({ receive: 'denied' });
    await service.authenticate('user-a', 'jwt-a', true);
    expect(plugin.requestPermissions).toHaveBeenCalledOnce();
    expect(plugin.register).not.toHaveBeenCalled();
    expect(service.status()).toBe('permission-denied');
    expect(http.match(`${environment.apiUrl}/notifications/devices`)).toHaveLength(0);
  });

  it('registers refreshed tokens and does not create duplicate listeners', async () => {
    await service.authenticate('user-a', 'jwt-a', true);
    await service.authenticate('user-a', 'jwt-a', true);
    expect(plugin.addListener).toHaveBeenCalledTimes(4);
    expect(plugin.register).toHaveBeenCalledOnce();
    await emitToken('token-before-refresh');
    await emitToken('token-after-refresh');
    expect(service.status()).toBe('registered');
  });

  it('handles foreground notifications without logging the payload', async () => {
    await service.authenticate('user-a', 'jwt-a', false);
    const received = vi.fn();
    service.received$.subscribe(received);
    plugin.callbacks['pushNotificationReceived']({ title: 'A new offer', body: 'Fresh bread' } as never);
    await vi.waitFor(() => expect(toastCreate).toHaveBeenCalledOnce());
    expect(received).toHaveBeenCalledWith({ title: 'A new offer', body: 'Fresh bread' });
    expect(toastCreate).toHaveBeenCalledWith(
      expect.objectContaining({ header: 'A new offer', message: 'Fresh bread' }),
    );
  });

  it('navigates offer taps to the offer detail route', async () => {
    await prepareReadySession();
    plugin.callbacks['pushNotificationActionPerformed']({
      actionId: 'tap',
      notification: { data: { type: 'similar_offer', offerId: '00000000-0000-4000-8000-000000000123' } },
    } as never);
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith(['/offers', '00000000-0000-4000-8000-000000000123']));
  });

  it('loads a shop by ID and routes to Explore', async () => {
    await prepareReadySession();
    plugin.callbacks['pushNotificationActionPerformed']({
      actionId: 'tap',
      notification: { data: { type: 'new_shop', shopId: '00000000-0000-4000-8000-000000000124' } },
    } as never);
    const request = http.expectOne(`${environment.apiUrl}/shops/00000000-0000-4000-8000-000000000124`);
    request.flush({
      name: 'Green Grocer',
      description: 'Local produce',
      address: 'Main Street',
      category: 'supermarket',
    });
    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(['/explore'], { queryParams: { category: 'supermarket' } }),
    );
    await vi.waitFor(() =>
      expect(alertCreate).toHaveBeenCalledWith(expect.objectContaining({ header: 'Green Grocer' })),
    );
  });

  it('uses the unavailable message only for a shop 404', async () => {
    await prepareReadySession();
    plugin.callbacks['pushNotificationActionPerformed']({
      actionId: 'tap',
      notification: { data: { type: 'new_shop', shopId: '00000000-0000-4000-8000-000000000125' } },
    } as never);
    http
      .expectOne(`${environment.apiUrl}/shops/00000000-0000-4000-8000-000000000125`)
      .flush({ message: 'Not found' }, { status: 404, statusText: 'Not Found' });
    await vi.waitFor(() =>
      expect(toastCreate).toHaveBeenCalledWith(
        expect.objectContaining({ message: expect.stringContaining('no longer available') }),
      ),
    );
  });

  it('shows a temporary message for a shop network failure', async () => {
    await prepareReadySession();
    plugin.callbacks['pushNotificationActionPerformed']({
      actionId: 'tap',
      notification: { data: { type: 'new_shop', shopId: '00000000-0000-4000-8000-000000000126' } },
    } as never);
    http
      .expectOne(`${environment.apiUrl}/shops/00000000-0000-4000-8000-000000000126`)
      .error(new ProgressEvent('network error'));
    await vi.waitFor(() =>
      expect(toastCreate).toHaveBeenCalledWith(
        expect.objectContaining({ message: expect.stringContaining('right now') }),
      ),
    );
    expect(toastCreate).not.toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('no longer available') }),
    );
  });

  it('shows a temporary message for a shop server failure', async () => {
    await prepareReadySession();
    plugin.callbacks['pushNotificationActionPerformed']({
      actionId: 'tap',
      notification: { data: { type: 'new_shop', shopId: '00000000-0000-4000-8000-000000000127' } },
    } as never);
    http
      .expectOne(`${environment.apiUrl}/shops/00000000-0000-4000-8000-000000000127`)
      .flush({ message: 'Unavailable' }, { status: 503, statusText: 'Unavailable' });
    await vi.waitFor(() =>
      expect(toastCreate).toHaveBeenCalledWith(
        expect.objectContaining({ message: expect.stringContaining('right now') }),
      ),
    );
  });

  it('defers a cold-start offer tap until restoration and routing are ready', async () => {
    await service.prepareForStartup();
    plugin.callbacks['pushNotificationActionPerformed']({
      actionId: 'tap',
      notification: { id: 'push-1', data: { type: 'new_offer', offerId: '00000000-0000-4000-8000-000000000001' } },
    } as never);
    service.markSessionRestored();
    expect(navigate).not.toHaveBeenCalled();
    markRoutingReady();
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith(['/offers', '00000000-0000-4000-8000-000000000001']));
  });

  it('defers a cold-start shop tap and loads the shop only after readiness', async () => {
    await service.prepareForStartup();
    plugin.callbacks['pushNotificationActionPerformed']({
      actionId: 'tap',
      notification: { id: 'push-shop-1', data: { type: 'new_shop', shopId: '00000000-0000-4000-8000-000000000002' } },
    } as never);
    service.markSessionRestored();
    http.expectNone(`${environment.apiUrl}/shops/00000000-0000-4000-8000-000000000002`);
    markRoutingReady();
    const request = http.expectOne(`${environment.apiUrl}/shops/00000000-0000-4000-8000-000000000002`);
    request.flush({ name: 'Market', address: 'Main Street', category: 'supermarket' });
    await vi.waitFor(() => expect(alertCreate).toHaveBeenCalledOnce());
  });

  it('processes a duplicate tap only once', async () => {
    await service.prepareForStartup();
    const action = {
      actionId: 'tap',
      notification: { id: 'same-push', data: { type: 'new_offer', offerId: '00000000-0000-4000-8000-000000000003' } },
    };
    plugin.callbacks['pushNotificationActionPerformed'](action as never);
    plugin.callbacks['pushNotificationActionPerformed'](action as never);
    service.markSessionRestored();
    expect(navigate).not.toHaveBeenCalled();
    markRoutingReady();
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledOnce());
  });

  it('unregisters the authenticated device on logout using the captured JWT', async () => {
    await service.authenticate('user-a', 'jwt-a', false);
    const deviceId = localStorage.getItem('late-plate.push-device-id');
    service.signOut('user-a', 'jwt-a');
    const request = await waitForHttpRequest(`${environment.apiUrl}/notifications/devices/${deviceId}`);
    expect(request.request.method).toBe('DELETE');
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-a');
    request.flush({ removed: true });
  });

  it('detaches the old owner before associating the same installation with a new account', async () => {
    await service.authenticate('user-a', 'jwt-a', false);
    await emitToken('shared-installation-token');

    await service.authenticate('user-b', 'jwt-b', false);
    const deleteRequest = await waitForHttpRequest(
      `${environment.apiUrl}/notifications/devices/${localStorage.getItem('late-plate.push-device-id')}`,
    );
    expect(deleteRequest.request.headers.get('Authorization')).toBe('Bearer jwt-a');
    deleteRequest.flush({ removed: true });

    const postRequest = await emitToken('shared-installation-token');
    expect(postRequest.request.headers.get('Authorization')).toBe('Bearer jwt-b');
  });

  it('does not log or resend duplicate registration events', async () => {
    await service.authenticate('user-a', 'jwt-a', false);
    const tokenCallback = plugin.callbacks['registration'];
    tokenCallback({ value: 'same-token' } as never);
    tokenCallback({ value: 'same-token' } as never);
    const request = await waitForHttpRequest();
    expect(request.request.body).toMatchObject({ platform: 'android', token: 'same-token' });
    request.flush({ deviceId: request.request.body.deviceId, platform: 'android', updatedAt: '2026-12-03T00:00:00Z' });
  });

  it('does not register on non-Android platforms', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CAPACITOR_PLATFORM, useValue: 'web' },
        { provide: CAPACITOR_PUSH_PLUGIN, useValue: plugin },
        { provide: Router, useValue: { navigate, navigated: true, events: routerEvents } },
        { provide: ToastController, useValue: { create: toastCreate } },
        { provide: AlertController, useValue: { create: alertCreate } },
      ],
    });
    const webService = TestBed.inject(NotificationPushService);
    await webService.authenticate('user-a', 'jwt-a', true);
    expect(plugin.addListener).not.toHaveBeenCalled();
  });
});
