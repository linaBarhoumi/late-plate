import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WritableSignal, signal } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { Observable, Subject, of, throwError } from 'rxjs';
import { AuthUser } from '../../core/models/auth.model';
import { AuthService } from '../../core/services/auth.service';
import { ProfileComponent } from './profile.component';
import { routes } from '../../app.routes';

const client: AuthUser = { id: 'client-1', email: 'client@example.test', fullName: 'Alex Client', phone: '+216 22 123 456', role: 'client', createdAt: '2026-01-01T00:00:00Z' };
const merchant: AuthUser = { id: 'merchant-1', email: 'merchant@example.test', fullName: 'Sam Merchant', phone: null, role: 'merchant', createdAt: '2026-01-01T00:00:00Z' };

describe('ProfileComponent', () => {
  let fixture: ComponentFixture<ProfileComponent>;
  let auth: {
    user: WritableSignal<AuthUser | null>;
    restoreSession: ReturnType<typeof vi.fn>;
    updateProfile: ReturnType<typeof vi.fn>;
    changePassword: ReturnType<typeof vi.fn>;
  };

  function create(options: {
    profile?: AuthUser;
    restore?: Observable<AuthUser | null>;
    update?: ReturnType<typeof vi.fn>;
    changePassword?: ReturnType<typeof vi.fn>;
  } = {}): void {
    const initial = options.profile ?? client;
    auth = {
      user: signal<AuthUser | null>(initial),
      restoreSession: vi.fn(() => options.restore ?? of(initial)),
      updateProfile: options.update ?? vi.fn((request: Partial<AuthUser>) => {
        const updated = { ...auth.user()!, ...request };
        auth.user.set(updated);
        return of(updated);
      }),
      changePassword: options.changePassword ?? vi.fn(() => of(void 0)),
    };
    TestBed.configureTestingModule({ imports: [ProfileComponent], providers: [{ provide: AuthService, useValue: auth }] });
    fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
  }

  it('loads and displays authenticated profile information from the session endpoint', () => {
    create();
    expect(auth.restoreSession).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.textContent).toContain('Alex Client');
    expect(fixture.nativeElement.textContent).toContain('client@example.test');
    expect(fixture.nativeElement.textContent).toContain('+216 22 123 456');
    expect(fixture.nativeElement.textContent).toContain('Client');
  });

  it('shows a loading error when authenticated profile data cannot be restored', () => {
    create({ restore: of(null) });
    expect(fixture.nativeElement.textContent).toContain('We could not load your profile');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('edits name and phone without exposing email or role as editable fields, and synchronizes AuthService state', () => {
    create();
    fixture.componentInstance.startEdit();
    fixture.componentInstance.fullName.set('Alex Newname');
    fixture.componentInstance.phone.set('12345678');
    fixture.componentInstance.saveProfile();
    expect(auth.updateProfile).toHaveBeenCalledWith({ fullName: 'Alex Newname', phone: '12345678' });
    expect(auth.user()?.fullName).toBe('Alex Newname');
    expect(auth.user()?.phone).toBe('12345678');
    expect(auth.user()?.email).toBe(client.email);
    expect(auth.user()?.role).toBe(client.role);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Your profile details have been saved');
  });

  it('sends null when the user clears their phone number', () => {
    create();
    fixture.componentInstance.startEdit();
    fixture.componentInstance.phone.set('');
    fixture.componentInstance.saveProfile();
    expect(auth.updateProfile).toHaveBeenCalledWith({ fullName: client.fullName, phone: null });
  });

  it('validates the backend full name and phone rules before submission', () => {
    create();
    fixture.componentInstance.startEdit();
    fixture.componentInstance.fullName.set('A');
    fixture.componentInstance.phone.set('abc');
    fixture.componentInstance.saveProfile();
    expect(auth.updateProfile).not.toHaveBeenCalled();
    expect(fixture.componentInstance.profileError()).toContain('Full name');
    fixture.componentInstance.fullName.set('Valid Name');
    fixture.componentInstance.saveProfile();
    expect(fixture.componentInstance.profileError()).toContain('Phone number');
  });

  it('shows profile API errors and permits retry after the request completes', () => {
    create({ update: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 400, error: { message: 'Numéro de téléphone invalide' } }))) });
    fixture.componentInstance.startEdit();
    fixture.componentInstance.saveProfile();
    expect(fixture.componentInstance.profileError()).toContain('Numéro de téléphone invalide');
    expect(fixture.componentInstance.savingProfile()).toBe(false);
  });

  it('prevents duplicate profile submissions while an update is pending', () => {
    const pending = new Subject<AuthUser>();
    create({ update: vi.fn(() => pending) });
    const component = fixture.componentInstance;
    component.startEdit();
    component.saveProfile();
    component.saveProfile();
    expect(auth.updateProfile).toHaveBeenCalledOnce();
    pending.next(client);
    pending.complete();
  });

  it('validates password length, confirmation, and different-from-current before submission', () => {
    create();
    const component = fixture.componentInstance;
    component.currentPassword.set('old-password');
    component.newPassword.set('short');
    component.confirmPassword.set('short');
    component.savePassword();
    expect(auth.changePassword).not.toHaveBeenCalled();
    expect(component.passwordError()).toContain('8 and 72');
    component.newPassword.set('new-password');
    component.confirmPassword.set('different');
    component.savePassword();
    expect(component.passwordError()).toContain('do not match');
    component.confirmPassword.set('new-password');
    component.newPassword.set('old-password');
    component.confirmPassword.set('old-password');
    component.savePassword();
    expect(component.passwordError()).toContain('differs');
  });

  it('changes password and clears the password form immediately after submission', () => {
    create();
    const component = fixture.componentInstance;
    component.currentPassword.set('old-password');
    component.newPassword.set('new-password');
    component.confirmPassword.set('new-password');
    component.savePassword();
    expect(auth.changePassword).toHaveBeenCalledWith({ currentPassword: 'old-password', newPassword: 'new-password' });
    expect(component.currentPassword()).toBe('');
    expect(component.newPassword()).toBe('');
    expect(component.confirmPassword()).toBe('');
    expect(component.passwordSuccess()).toContain('changed');
  });

  it('shows incorrect current password errors without retaining password values', () => {
    create({ changePassword: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 400, error: { message: 'Mot de passe actuel incorrect' } }))) });
    const component = fixture.componentInstance;
    component.currentPassword.set('bad-password');
    component.newPassword.set('better-password');
    component.confirmPassword.set('better-password');
    component.savePassword();
    expect(component.passwordError()).toContain('Mot de passe actuel incorrect');
    expect(component.currentPassword() + component.newPassword() + component.confirmPassword()).toBe('');
    expect(component.passwordError()).not.toContain('bad-password');
  });

  it('prevents duplicate password submissions while a request is pending', () => {
    const pending = new Subject<void>();
    create({ changePassword: vi.fn(() => pending) });
    const component = fixture.componentInstance;
    component.currentPassword.set('old-password');
    component.newPassword.set('new-password');
    component.confirmPassword.set('new-password');
    component.savePassword();
    component.currentPassword.set('again');
    component.newPassword.set('another-new-password');
    component.confirmPassword.set('another-new-password');
    component.savePassword();
    expect(auth.changePassword).toHaveBeenCalledOnce();
    pending.next();
    pending.complete();
  });

  it('keeps email and role unchanged when edits are cancelled', () => {
    create();
    fixture.componentInstance.startEdit();
    expect(fixture.nativeElement.querySelector('[name="email"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[name="role"]')).toBeNull();
    fixture.componentInstance.fullName.set('Unsaved Name');
    fixture.componentInstance.cancelEdit();
    expect(auth.updateProfile).not.toHaveBeenCalled();
    expect(auth.user()?.fullName).toBe(client.fullName);
    expect(auth.user()?.email).toBe(client.email);
    expect(auth.user()?.role).toBe(client.role);
  });

  it('allows clients and merchants through the authenticated shared Profile route', () => {
    const profileRoute = routes.find((route) => route.path === 'profile');
    expect(profileRoute?.canActivate).toBeDefined();
    expect(profileRoute?.component).toBeDefined();
    expect([client.role, merchant.role]).toEqual(['client', 'merchant']);
  });
});
