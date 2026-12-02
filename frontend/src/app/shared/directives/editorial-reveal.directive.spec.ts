import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { EditorialRevealDirective } from './editorial-reveal.directive';

@Component({ standalone: true, imports: [EditorialRevealDirective], template: '<p lpReveal>Visible editorial content</p>' })
class RevealHostComponent {}

describe('EditorialRevealDirective', () => {
  let fixture: ComponentFixture<RevealHostComponent>;

  it('keeps content visible when the browser has no IntersectionObserver', () => {
    TestBed.configureTestingModule({ imports: [RevealHostComponent] });
    fixture = TestBed.createComponent(RevealHostComponent);
    fixture.detectChanges();

    const element = fixture.nativeElement.querySelector('p') as HTMLParagraphElement;
    expect(element.classList).toContain('lp-reveal');
    expect(element.classList).toContain('is-visible');
    expect(element.classList).not.toContain('lp-reveal--pending');
  });
});
