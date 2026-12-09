import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { UserRole } from '../../../core/models/auth.model';

import { NavbarComponent } from './navbar.component';

describe('NavbarComponent', () => {
  let component: NavbarComponent;
  let fixture: ComponentFixture<NavbarComponent>;
  const user = signal<{ fullName: string; role: UserRole } | null>(null);

  beforeEach(() => {
    user.set(null);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { user, logout: () => undefined } }],
    });
    fixture = TestBed.createComponent(NavbarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('keeps the client navigation and reservations link', () => {
    user.set({ fullName: 'Client User', role: 'client' });
    fixture.detectChanges();
    const links = Array.from(fixture.nativeElement.querySelectorAll('nav a') as NodeListOf<HTMLAnchorElement>).map((link) => link.textContent?.trim());
    expect(links).toEqual(['Home', 'Explore', 'Favorites', 'My Reservations', 'My Impact', 'Help assistant', 'Profile']);
  });

  it('shows merchant links without client-only navigation', () => {
    user.set({ fullName: 'Merchant User', role: 'merchant' });
    fixture.detectChanges();
    const links = Array.from(fixture.nativeElement.querySelectorAll('nav a') as NodeListOf<HTMLAnchorElement>).map((link) => link.textContent?.trim());
    expect(links).toEqual(['Dashboard', 'My Shop', 'My Offers', 'Incoming Reservations', 'Help assistant', 'Profile']);
    expect(fixture.nativeElement.querySelector('a[routerlink="/favorites"]')).toBeNull();
  });

  it('shows general account navigation for admin without client reservations or merchant workspace links', () => {
    user.set({ fullName: 'Account User', role: 'admin' });
    fixture.detectChanges();
    const links = Array.from(fixture.nativeElement.querySelectorAll('nav a') as NodeListOf<HTMLAnchorElement>).map((link) => link.textContent?.trim());
    expect(links).toContain('Profile');
    expect(links).toContain('Help assistant');
    expect(links).toEqual(['Dashboard', 'Users', 'Shops', 'Offers', 'Reservations', 'Help assistant', 'Profile']);
    expect(links).not.toContain('Favorites');
    expect(links).not.toContain('My Reservations');
  });

  it('shows dedicated courier navigation without client or merchant links', () => {
    user.set({ fullName: 'Courier User', role: 'courier' });
    fixture.detectChanges();
    const links = Array.from(fixture.nativeElement.querySelectorAll('nav a') as NodeListOf<HTMLAnchorElement>).map((link) => link.textContent?.trim());
    expect(links).toEqual(['Available Deliveries', 'My Deliveries', 'Help assistant', 'Profile']);
    expect(fixture.nativeElement.querySelector('.navbar-logo')?.getAttribute('href')).toContain('/courier/available');
  });

  it('switches to public navigation after logout clears the user', () => {
    user.set({ fullName: 'Merchant User', role: 'merchant' });
    fixture.detectChanges();
    user.set(null);
    fixture.detectChanges();
    const links = Array.from(fixture.nativeElement.querySelectorAll('nav a') as NodeListOf<HTMLAnchorElement>).map((link) => link.textContent?.trim());
    expect(links).toContain('How it works');
    expect(links).not.toContain('Dashboard');
  });
});
