import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly url = `${environment.apiUrl.replace(/\/$/, '')}/health`;

  /** Starts the hosted backend during app startup without blocking the UI. */
  wake(): void {
    const started = performance.now();
    void fetch(this.url, { method: 'GET', cache: 'no-store' })
      .then((response) => {
        console.info(`backend_health status=${response.status} duration_ms=${Math.round(performance.now() - started)}`);
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : 'network_error';
        console.info(`backend_health result=unavailable duration_ms=${Math.round(performance.now() - started)} message=${message}`);
      });
  }
}
