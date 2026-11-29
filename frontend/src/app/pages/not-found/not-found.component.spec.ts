import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';
import { routes } from '../../app.routes';
import { NotFoundComponent } from './not-found.component';

describe('NotFoundComponent', () => {
  let fixture: ComponentFixture<NotFoundComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [NotFoundComponent], providers: [provideRouter(routes)] });
    fixture = TestBed.createComponent(NotFoundComponent);
    fixture.detectChanges();
  });

  it('shows a not-found message and a working Home link', () => {
    expect(fixture.nativeElement.textContent).toContain('We couldn’t find that page.');
    expect(fixture.nativeElement.querySelector('a[routerlink="/home"]')).not.toBeNull();
  });

  it('is installed as the final unguarded wildcard route', () => {
    const wildcard = routes.at(-1);
    expect(wildcard?.path).toBe('**');
    expect(wildcard?.component).toBe(NotFoundComponent);
    expect(wildcard?.canActivate).toBeUndefined();
  });
});
