import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { PENDING_AUTH_REDIRECT_KEY } from '../../core/auth.guard';
import { AuthPageComponent } from './auth-page.component';

describe('AuthPageComponent registration', () => {
  let fixture: ComponentFixture<AuthPageComponent>;
  let authService: {
    register: ReturnType<typeof vi.fn>;
    login: ReturnType<typeof vi.fn>;
    signInWithGoogle: ReturnType<typeof vi.fn>;
    user: () => { role: 'client' };
  };
  let router: Router;

  beforeEach(async () => {
    sessionStorage.removeItem(PENDING_AUTH_REDIRECT_KEY);
    authService = {
      register: vi.fn().mockReturnValue(of({})),
      login: vi.fn().mockReturnValue(of({})),
      signInWithGoogle: vi.fn().mockReturnValue(of({})),
      user: () => ({ role: 'client' }),
    };

    await TestBed.configureTestingModule({
      imports: [AuthPageComponent],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { parent: { data: { mode: 'register' } } } },
        },
        { provide: AuthService, useValue: authService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AuthPageComponent);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.detectChanges();
  });

  it('does not render an account-type selector', () => {
    expect(fixture.nativeElement.querySelector('select[name="role"]')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Account type');
  });

  it('submits the usual registration fields without a role', () => {
    const component = fixture.componentInstance;
    component.name.set('Sara Ben Ali');
    component.email.set(' sara@example.com ');
    component.password.set('MotDePasse123');
    component.confirmPassword.set('MotDePasse123');
    component.phone.set('+21612345678');

    component.submit();

    expect(authService.register).toHaveBeenCalledWith({
      email: 'sara@example.com',
      password: 'MotDePasse123',
      fullName: 'Sara Ben Ali',
      phone: '+21612345678',
    });
    expect(authService.login).not.toHaveBeenCalled();
  });

  it('completes Google sign-in through the same post-login navigation', () => {
    const component = fixture.componentInstance;
    component.handleGoogleCredential('google-id-token');

    expect(authService.signInWithGoogle).toHaveBeenCalledWith('google-id-token');
    expect(component.submitting()).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/home']);
  });

  it('returns to the saved pickup deep link after authentication', () => {
    const returnUrl = '/merchant/reservations#uHxuVzuXgLpyT0H7Xz3l9bLt5gZrwrzrYBS7Wv3HqYo';
    sessionStorage.setItem(PENDING_AUTH_REDIRECT_KEY, returnUrl);
    fixture.componentInstance.handleGoogleCredential('google-id-token');
    expect(router.navigateByUrl).toHaveBeenCalledWith(returnUrl);
    expect(sessionStorage.getItem(PENDING_AUTH_REDIRECT_KEY)).toBeNull();
  });

  it('keeps Google authentication busy and ignores duplicate credentials in flight', () => {
    const response = new Subject<unknown>();
    authService.signInWithGoogle.mockReturnValue(response);
    const component = fixture.componentInstance;

    component.handleGoogleCredential('first-token');
    component.handleGoogleCredential('duplicate-token');

    expect(component.submitting()).toBe(true);
    expect(authService.signInWithGoogle).toHaveBeenCalledTimes(1);
    response.next({});
    expect(component.submitting()).toBe(false);
  });

  it.each([
    [409, 'existing method before linking Google'],
    [503, 'not configured on the service'],
    [401, 'Please try again'],
    [0, 'Check your connection'],
  ])('shows an appropriate Google sign-in message for HTTP %i', (status, text) => {
    authService.signInWithGoogle.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status })),
    );

    fixture.componentInstance.handleGoogleCredential('google-id-token');

    expect(fixture.componentInstance.submitting()).toBe(false);
    expect(fixture.componentInstance.error()).toContain(text);
  });
});
