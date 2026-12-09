import { DOCUMENT } from '@angular/common';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import type { PluginListenerHandle } from '@capacitor/core';
import {
  BarcodeFormat,
  BarcodeScanner,
  LensFacing,
  type BarcodeScannerPlugin,
} from '@capacitor-mlkit/barcode-scanning';
import { environment } from '../../../environments/environment';

export type PickupQrScanStartResult = 'started' | 'permission-denied' | 'unsupported' | 'busy' | 'cancelled';

export function extractPickupToken(value: string): string | null {
  const rawValue = value.trim();
  let token = rawValue;
  if (/^https?:\/\//i.test(rawValue)) {
    let url: URL;
    try {
      url = new URL(rawValue);
    } catch {
      return null;
    }
    const allowedOrigins = new Set([new URL(environment.appUrl).origin, window.location.origin]);
    if (url.pathname !== '/merchant/reservations' || !allowedOrigins.has(url.origin)) {
      return null;
    }
    token = url.hash.slice(1);
  }
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : null;
}

export const PICKUP_QR_SCANNER = new InjectionToken<BarcodeScannerPlugin>('PICKUP_QR_SCANNER', {
  providedIn: 'root',
  factory: () => BarcodeScanner,
});

@Injectable({ providedIn: 'root' })
export class PickupQrScannerService {
  private readonly scanner = inject(PICKUP_QR_SCANNER);
  private readonly document = inject(DOCUMENT);
  private barcodeListener?: PluginListenerHandle;
  private scanErrorListener?: PluginListenerHandle;
  private onToken?: (token: string) => void;
  private onError?: () => void;
  private starting = false;
  private active = false;
  private handlingBarcode = false;
  private generation = 0;
  private webVideo?: HTMLVideoElement;

  async start(onToken: (token: string) => void, onError: () => void): Promise<PickupQrScanStartResult> {
    if (this.starting || this.active) return 'busy';
    const generation = ++this.generation;
    this.starting = true;
    try {
      // ML Kit is native in the installed app. In browsers the plugin uses
      // BarcodeDetector, which needs a polyfill in browsers without that API.
      const isWeb = Capacitor.getPlatform() === 'web';
      if (isWeb) {
        await import('barcode-detector/polyfill');
      }
      const { supported } = await this.scanner.isSupported();
      if (generation !== this.generation) return 'cancelled';
      if (!supported) return 'unsupported';

      let permission = await this.scanner.checkPermissions();
      if (generation !== this.generation) return 'cancelled';
      if (permission.camera !== 'granted') {
        if (permission.camera === 'prompt' || permission.camera === 'prompt-with-rationale') {
          permission = await this.scanner.requestPermissions();
        }
        if (generation !== this.generation) return 'cancelled';
        if (permission.camera !== 'granted') return 'permission-denied';
      }

      this.onToken = onToken;
      this.onError = onError;
      this.barcodeListener = await this.scanner.addListener('barcodesScanned', (event) => {
        if (this.handlingBarcode) return;
        const value = event.barcodes.find((barcode) => barcode.format === BarcodeFormat.QrCode)?.rawValue;
        const token = value ? extractPickupToken(value) : null;
        if (!token) return;
        this.handlingBarcode = true;
        const callback = this.onToken;
        void this.stop().finally(() => callback?.(token));
      });
      this.scanErrorListener = await this.scanner.addListener('scanError', () => {
        if (this.handlingBarcode) return;
        this.handlingBarcode = true;
        const callback = this.onError;
        void this.stop().finally(() => callback?.());
      });

      if (generation !== this.generation) {
        await this.stop();
        return 'cancelled';
      }
      const videoElement = isWeb ? this.createWebVideoElement() : undefined;
      this.document.body.classList.add('barcode-scanner-active');
      this.active = true;
      await this.scanner.startScan({
        formats: [BarcodeFormat.QrCode],
        lensFacing: LensFacing.Back,
        ...(videoElement ? { videoElement } : {}),
      });
      if (generation !== this.generation) {
        await this.stop();
        return 'cancelled';
      }
      return 'started';
    } catch (error) {
      await this.stop();
      throw error;
    } finally {
      this.starting = false;
    }
  }

  async stop(): Promise<void> {
    this.generation++;
    const shouldStopNativeScanner = this.active;
    this.active = false;
    this.document.body.classList.remove('barcode-scanner-active');
    const listeners = [this.barcodeListener, this.scanErrorListener].filter(
      (listener): listener is PluginListenerHandle => !!listener,
    );
    this.barcodeListener = undefined;
    this.scanErrorListener = undefined;
    this.onToken = undefined;
    this.onError = undefined;
    await Promise.allSettled(listeners.map((listener) => listener.remove()));
    if (shouldStopNativeScanner) {
      try {
        await this.scanner.stopScan();
      } catch {
        // The plugin may already have stopped after a scan or camera error.
      }
    }
    if (this.webVideo) {
      this.webVideo.pause();
      this.webVideo.srcObject = null;
      this.webVideo.remove();
      this.webVideo = undefined;
    }
    this.handlingBarcode = false;
  }

  openSettings(): Promise<void> {
    return this.scanner.openSettings();
  }

  private createWebVideoElement(): HTMLVideoElement {
    const video = this.document.createElement('video');
    video.className = 'barcode-scanner-web-video';
    video.autoplay = true;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('aria-hidden', 'true');
    this.document.body.appendChild(video);
    this.webVideo = video;
    return video;
  }
}
