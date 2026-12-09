import { TestBed } from '@angular/core/testing';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { BarcodeFormat, type BarcodeScannerPlugin } from '@capacitor-mlkit/barcode-scanning';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { extractPickupToken, PICKUP_QR_SCANNER, PickupQrScannerService } from './pickup-qr-scanner.service';

const TOKEN = 'uHxuVzuXgLpyT0H7Xz3l9bLt5gZrwrzrYBS7Wv3HqYo';

describe('PickupQrScannerService', () => {
  let service: PickupQrScannerService;
  let scanner: Record<string, ReturnType<typeof vi.fn>>;
  let listeners: Record<string, (event: never) => void>;

  beforeEach(() => {
    listeners = {};
    scanner = {
      isSupported: vi.fn().mockResolvedValue({ supported: true }),
      checkPermissions: vi.fn().mockResolvedValue({ camera: 'prompt' }),
      requestPermissions: vi.fn().mockResolvedValue({ camera: 'granted' }),
      addListener: vi.fn(async (event: string, callback: (payload: never) => void) => {
        listeners[event] = callback;
        return { remove: vi.fn().mockResolvedValue(undefined) } as unknown as PluginListenerHandle;
      }),
      startScan: vi.fn().mockResolvedValue(undefined),
      stopScan: vi.fn().mockResolvedValue(undefined),
      openSettings: vi.fn().mockResolvedValue(undefined),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: PICKUP_QR_SCANNER, useValue: scanner as unknown as BarcodeScannerPlugin }],
    });
    service = TestBed.inject(PickupQrScannerService);
  });

  afterEach(async () => {
    await service.stop();
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('accepts a same-app pickup deep link and rejects unrelated URLs', () => {
    const appUrl = new URL('http://localhost:8100/merchant/reservations');
    appUrl.hash = TOKEN;
    expect(extractPickupToken(appUrl.toString())).toBe(TOKEN);
    expect(extractPickupToken('https://example.com/merchant/reservations#' + TOKEN)).toBeNull();
    expect(extractPickupToken('https://late-plate.vercel.app/home#' + TOKEN)).toBeNull();
  });

  it('requests camera access after the merchant starts scanning and starts a QR-only back camera', async () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('web');
    const result = await service.start(vi.fn(), vi.fn());
    expect(result).toBe('started');
    expect(scanner['requestPermissions']).toHaveBeenCalledOnce();
    expect(scanner['startScan']).toHaveBeenCalledWith(
      expect.objectContaining({
        formats: [BarcodeFormat.QrCode],
        lensFacing: 'BACK',
        videoElement: expect.any(HTMLVideoElement),
      }),
    );
    expect(document.querySelector('.barcode-scanner-web-video')).not.toBeNull();
    expect(document.body.classList.contains('barcode-scanner-active')).toBe(true);
  });

  it('does not attach a browser video element to native scanner options', async () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');

    expect(await service.start(vi.fn(), vi.fn())).toBe('started');
    expect(scanner['startScan']).toHaveBeenCalledWith({
      formats: [BarcodeFormat.QrCode],
      lensFacing: 'BACK',
    });
    expect(document.querySelector('.barcode-scanner-web-video')).toBeNull();
  });

  it('handles camera permission denial without starting the scanner', async () => {
    scanner['requestPermissions'].mockResolvedValue({ camera: 'denied' });
    const result = await service.start(vi.fn(), vi.fn());
    expect(result).toBe('permission-denied');
    expect(scanner['startScan']).not.toHaveBeenCalled();
    expect(document.body.classList.contains('barcode-scanner-active')).toBe(false);
  });

  it('does not start the camera if the merchant cancels while permission is pending', async () => {
    let resolvePermission!: (permission: { camera: 'granted' }) => void;
    scanner['checkPermissions'].mockReturnValue(
      new Promise((resolve) => {
        resolvePermission = resolve;
      }),
    );
    const starting = service.start(vi.fn(), vi.fn());
    await vi.waitFor(() => expect(scanner['checkPermissions']).toHaveBeenCalledOnce());
    await service.stop();
    resolvePermission({ camera: 'granted' });
    expect(await starting).toBe('cancelled');
    expect(scanner['startScan']).not.toHaveBeenCalled();
  });

  it('extracts the raw QR token once and stops scanning before forwarding it', async () => {
    const onToken = vi.fn();
    const result = await service.start(onToken, vi.fn());
    expect(result).toBe('started');
    const event = { barcodes: [{ format: BarcodeFormat.QrCode, rawValue: `  ${TOKEN}  ` }] } as never;
    listeners['barcodesScanned'](event);
    listeners['barcodesScanned'](event);
    await vi.waitFor(() => expect(onToken).toHaveBeenCalledOnce());
    expect(onToken).toHaveBeenCalledWith(TOKEN);
    expect(scanner['stopScan']).toHaveBeenCalledOnce();
    expect(document.body.classList.contains('barcode-scanner-active')).toBe(false);
  });

  it('reports unsupported cameras without requesting permission', async () => {
    scanner['isSupported'].mockResolvedValue({ supported: false });
    expect(await service.start(vi.fn(), vi.fn())).toBe('unsupported');
    expect(scanner['checkPermissions']).not.toHaveBeenCalled();
  });
});
