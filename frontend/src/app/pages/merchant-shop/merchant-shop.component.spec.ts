import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { MerchantService } from '../../core/services/merchant.service';
import { Shop } from '../../models/shop.model';
import { MerchantShopComponent } from './merchant-shop.component';

const shop: Shop = {
  id: 'shop-1', name: 'Green Bakery', description: 'Fresh bread', category: 'Bakery', address: '1 Market Street',
  imageUrl: null, latitude: 36.8, longitude: 10.18, ownerId: 'merchant-1', createdAt: '2026-01-01T00:00:00Z',
};

describe('MerchantShopComponent', () => {
  let fixture: ComponentFixture<MerchantShopComponent>;
  let merchant: {
    getMyShops: ReturnType<typeof vi.fn>;
    createShop: ReturnType<typeof vi.fn>;
    updateShop: ReturnType<typeof vi.fn>;
  };

  function create(): void {
    TestBed.configureTestingModule({
      imports: [MerchantShopComponent],
      providers: [provideRouter([]), { provide: MerchantService, useValue: merchant }],
    });
    fixture = TestBed.createComponent(MerchantShopComponent);
    fixture.detectChanges();
  }

  it('shows loading state until the merchant shops are returned', () => {
    const shops = new Subject<Shop[]>();
    merchant = { getMyShops: vi.fn(() => shops), createShop: vi.fn(), updateShop: vi.fn() };
    create();
    expect(fixture.nativeElement.textContent).toContain('Loading your shop details');
    shops.next([shop]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Green Bakery');
  });

  it('displays real shop information and saves edits through the shop API', () => {
    merchant = { getMyShops: vi.fn(() => of([shop])), createShop: vi.fn(), updateShop: vi.fn(() => of({ ...shop, name: 'Updated Bakery' })) };
    create();
    expect(fixture.nativeElement.textContent).toContain('1 Market Street');
    expect(fixture.nativeElement.textContent).toContain('36.8, 10.18');

    fixture.componentInstance.startEdit(shop);
    fixture.componentInstance.formValue.name = 'Updated Bakery';
    fixture.componentInstance.save({ valid: true, control: { markAllAsTouched: vi.fn() } } as never);
    expect(merchant.updateShop).toHaveBeenCalledWith('shop-1', expect.objectContaining({ name: 'Updated Bakery', latitude: 36.8, longitude: 10.18 }));
    expect(fixture.componentInstance.shops()[0].name).toBe('Updated Bakery');
    expect(fixture.componentInstance.successMessage()).toContain('saved');
  });

  it('shows an empty state and creates a shop with the backend create contract', () => {
    merchant = { getMyShops: vi.fn(() => of([])), createShop: vi.fn(() => of(shop)), updateShop: vi.fn() };
    create();
    expect(fixture.nativeElement.textContent).toContain('No shop is linked to your account yet');
    fixture.componentInstance.startCreate();
    fixture.componentInstance.formValue = {
      name: 'Green Bakery', address: '1 Market Street', latitude: '36.8', longitude: '10.18',
      description: 'Fresh bread', category: 'Bakery', imageUrl: '',
    };
    fixture.componentInstance.save({ valid: true, control: { markAllAsTouched: vi.fn() } } as never);
    expect(merchant.createShop).toHaveBeenCalledWith(expect.objectContaining({ name: 'Green Bakery', latitude: 36.8, longitude: 10.18, imageUrl: null }));
    expect(fixture.componentInstance.shops()).toEqual([shop]);
  });

  it('rejects a partial coordinate pair before sending an update', () => {
    merchant = { getMyShops: vi.fn(() => of([shop])), createShop: vi.fn(), updateShop: vi.fn() };
    create();
    fixture.componentInstance.startEdit(shop);
    fixture.componentInstance.formValue.latitude = '36.8';
    fixture.componentInstance.formValue.longitude = '';
    fixture.componentInstance.save({ valid: true, control: { markAllAsTouched: vi.fn() } } as never);
    expect(merchant.updateShop).not.toHaveBeenCalled();
    expect(fixture.componentInstance.formError()).toContain('provided together');
  });

  it('shows a clear error when the shop update is rejected by the API', () => {
    merchant = {
      getMyShops: vi.fn(() => of([shop])), createShop: vi.fn(),
      updateShop: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 403 }))),
    };
    create();
    fixture.componentInstance.startEdit(shop);
    fixture.componentInstance.save({ valid: true, control: { markAllAsTouched: vi.fn() } } as never);
    expect(fixture.componentInstance.formError()).toContain('not allowed');
    expect(fixture.componentInstance.saving()).toBe(false);
  });

  it('shows a retry option when loading fails', () => {
    merchant = { getMyShops: vi.fn(() => throwError(() => new Error('offline'))), createShop: vi.fn(), updateShop: vi.fn() };
    create();
    expect(fixture.nativeElement.textContent).toContain('We couldn’t load your shops');
    expect(fixture.nativeElement.querySelector('button').textContent).toContain('Try again');
  });
});
