import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { AuthPageComponent } from './auth-page.component';

describe('AuthPageComponent registration', () => {
  let fixture: ComponentFixture<AuthPageComponent>;
  let authService: {
    register: ReturnType<typeof vi.fn>;
    login: ReturnType<typeof vi.fn>;
  };
  let router: Router;

  beforeEach(async () => {
    authService = {
      register: vi.fn().mockReturnValue(of({})),
      login: vi.fn().mockReturnValue(of({})),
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
});
