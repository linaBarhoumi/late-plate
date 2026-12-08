import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminService } from '../../core/services/admin.service';
import { AuthService } from '../../core/services/auth.service';
import { AdminWorkspacePageComponent } from './admin-workspace-page.component';

describe('AdminWorkspacePageComponent shops', () => {
  let fixture: ComponentFixture<AdminWorkspacePageComponent>;
  let response$: Subject<any>;
  let shops: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    response$ = new Subject();
    shops = vi.fn(() => response$.asObservable());
    await TestBed.configureTestingModule({
      imports: [AdminWorkspacePageComponent],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { data: { section: 'shops' } } } },
        { provide: AdminService, useValue: { shops } },
        { provide: AuthService, useValue: { user: () => ({ id: 'admin-1' }) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminWorkspacePageComponent);
    fixture.detectChanges();
  });

  it('shows the shops after success, handles empty results, and refreshes', async () => {
    expect(fixture.nativeElement.textContent).toContain('Loading platform data');
    expect(shops).toHaveBeenCalledOnce();
    response$.next({ items: [{ id: 'shop-1', name: 'Test bakery', category: 'bakery', address: 'Tunis', owner: { fullName: 'Merchant', isActive: true } }], total: 1 });
    response$.complete();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.shops[0].name).toBe('Test bakery');
    expect(fixture.componentInstance.loading).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Test bakery');
    expect(fixture.nativeElement.textContent).not.toContain('Loading platform data');

    response$ = new Subject();
    shops.mockImplementation(() => response$.asObservable());
    fixture.componentInstance.load();
    expect(shops).toHaveBeenCalledTimes(2);
    response$.next({ items: [], total: 0 });
    response$.complete();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.shops).toEqual([]);
    expect(fixture.componentInstance.total).toBe(0);
    expect(fixture.componentInstance.loading).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('No shops found.');
    expect(fixture.nativeElement.textContent).not.toContain('Loading platform data');
  });

  it('stops loading and shows an error when the request fails', async () => {
    response$.error(new HttpErrorResponse({ status: 503 }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.error).toContain('HTTP 503');
    expect(fixture.componentInstance.loading).toBe(false);
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('HTTP 503');
    expect(fixture.nativeElement.textContent).not.toContain('Loading platform data');
  });
});
