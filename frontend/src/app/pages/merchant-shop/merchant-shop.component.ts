import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { MerchantService, CreateShopRequest, UpdateShopRequest } from '../../core/services/merchant.service';
import { Shop } from '../../models/shop.model';

interface ShopFormValue {
  name: string;
  description: string;
  category: string;
  address: string;
  latitude: string | number;
  longitude: string | number;
  imageUrl: string;
}

const emptyForm = (): ShopFormValue => ({
  name: '', description: '', category: '', address: '', latitude: '', longitude: '', imageUrl: '',
});

@Component({
  selector: 'app-merchant-shop',
  standalone: true,
  imports: [DatePipe, FormsModule],
  templateUrl: './merchant-shop.component.html',
  styleUrl: './merchant-shop.component.scss',
})
export class MerchantShopComponent {
  private readonly merchantService = inject(MerchantService);
  readonly loading = signal(true);
  readonly loadError = signal(false);
  readonly shops = signal<Shop[]>([]);
  readonly formVisible = signal(false);
  readonly creating = signal(false);
  readonly editingShopId = signal<string | null>(null);
  readonly saving = signal(false);
  readonly formError = signal('');
  readonly successMessage = signal('');
  formValue: ShopFormValue = emptyForm();

  constructor() { this.load(); }

  load(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.merchantService.getMyShops().subscribe({
      next: (shops) => { this.shops.set(shops); this.loading.set(false); },
      error: () => { this.loadError.set(true); this.loading.set(false); },
    });
  }

  startCreate(): void {
    this.formValue = emptyForm();
    this.creating.set(true);
    this.editingShopId.set(null);
    this.formVisible.set(true);
    this.clearFeedback();
  }

  startEdit(shop: Shop): void {
    this.formValue = {
      name: shop.name,
      description: shop.description ?? '',
      category: shop.category ?? '',
      address: shop.address,
      latitude: shop.latitude === null ? '' : String(shop.latitude),
      longitude: shop.longitude === null ? '' : String(shop.longitude),
      imageUrl: shop.imageUrl ?? '',
    };
    this.creating.set(false);
    this.editingShopId.set(shop.id);
    this.formVisible.set(true);
    this.clearFeedback();
  }

  closeForm(): void {
    this.formVisible.set(false);
    this.creating.set(false);
    this.editingShopId.set(null);
    this.formError.set('');
  }

  save(form: NgForm): void {
    if (!form.valid) {
      form.control.markAllAsTouched();
      this.formError.set('Check the required fields and make sure each value meets its displayed limits.');
      return;
    }
    this.clearFeedback();
    const trimmedName = this.formValue.name.trim();
    const trimmedAddress = this.formValue.address.trim();
    const description = this.formValue.description.trim();
    const category = this.formValue.category.trim();
    const imageUrl = this.formValue.imageUrl.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      this.formError.set('Shop name must be between 2 and 100 characters.');
      return;
    }
    if (trimmedAddress.length < 5 || trimmedAddress.length > 255) {
      this.formError.set('Address must be between 5 and 255 characters.');
      return;
    }
    if (description.length > 500 || category.length > 50) {
      this.formError.set('Description or category exceeds the allowed length.');
      return;
    }
    if (imageUrl && !this.isValidImageUrl(imageUrl)) {
      this.formError.set('Enter a valid shop image URL.');
      return;
    }
    const latText = String(this.formValue.latitude ?? '').trim();
    const lngText = String(this.formValue.longitude ?? '').trim();
    const needsCoordinates = this.creating();
    if ((needsCoordinates && (!latText || !lngText)) || Boolean(latText) !== Boolean(lngText)) {
      this.formError.set(needsCoordinates
        ? 'Enter both latitude and longitude to create a shop.'
        : 'Latitude and longitude must be provided together. Leave both blank to keep the current location.');
      return;
    }

    let coordinates: { latitude: number; longitude: number } | undefined;
    if (latText && lngText) {
      const latitude = Number(latText);
      const longitude = Number(lngText);
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
        this.formError.set('Latitude must be between -90 and 90.');
        return;
      }
      if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        this.formError.set('Longitude must be between -180 and 180.');
        return;
      }
      coordinates = { latitude, longitude };
    }

    const sharedFields = {
      name: trimmedName,
      address: trimmedAddress,
      description: description || null,
      category: category || null,
      imageUrl: imageUrl || null,
    };
    this.saving.set(true);

    if (this.creating()) {
      const payload: CreateShopRequest = { ...sharedFields, ...coordinates! };
      this.merchantService.createShop(payload).subscribe({
        next: (shop) => {
          this.shops.update((shops) => [shop, ...shops]);
          this.successMessage.set('Your shop has been created.');
          this.closeForm();
          this.saving.set(false);
        },
        error: (error: unknown) => this.handleSaveError(error),
      });
      return;
    }

    const shopId = this.editingShopId();
    if (!shopId) {
      this.saving.set(false);
      this.formError.set('Choose a shop to edit, then try again.');
      return;
    }
    const payload: UpdateShopRequest = { ...sharedFields, ...(coordinates ?? {}) };
    this.merchantService.updateShop(shopId, payload).subscribe({
      next: (updatedShop) => {
        this.shops.update((shops) => shops.map((shop) => shop.id === updatedShop.id ? updatedShop : shop));
        this.successMessage.set('Your shop details have been saved.');
        this.closeForm();
        this.saving.set(false);
      },
      error: (error: unknown) => this.handleSaveError(error),
    });
  }

  private clearFeedback(): void {
    this.formError.set('');
    this.successMessage.set('');
  }

  private isValidImageUrl(value: string): boolean {
    try {
      const url = new URL(value);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  }

  private handleSaveError(error: unknown): void {
    const status = error instanceof HttpErrorResponse ? error.status : 0;
    this.formError.set(status === 403
      ? 'You are not allowed to manage this shop.'
      : status === 404
        ? 'This shop could not be found. Refresh the page and try again.'
        : status === 400
          ? 'Some shop details are invalid. Check the fields and try again.'
          : 'We couldn’t save these shop details. Please try again.');
    this.saving.set(false);
  }
}
