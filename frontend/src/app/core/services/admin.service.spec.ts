import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { AdminService } from './admin.service';

describe('AdminService shops', () => {
  let service: AdminService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AdminService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('requests fresh paginated shops and returns the API page', () => {
    let result: unknown;
    service.shops({ page: 1, limit: 20 }).subscribe((page) => { result = page; });

    const request = http.expectOne(`${environment.apiUrl}/admin/shops?page=1&limit=20`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Cache-Control')).toBe('no-cache, no-store');
    const page = { items: [{ id: 'shop-1', name: 'Test shop' }], total: 1, page: 1, limit: 20 };
    request.flush(page);

    expect(result).toEqual(page);
  });
});
