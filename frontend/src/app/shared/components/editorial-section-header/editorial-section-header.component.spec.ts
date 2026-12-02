import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { EditorialSectionHeaderComponent } from './editorial-section-header.component';

describe('EditorialSectionHeaderComponent', () => {
  let fixture: ComponentFixture<EditorialSectionHeaderComponent>;

  it('renders the editorial title and optional supporting copy', () => {
    TestBed.configureTestingModule({ imports: [EditorialSectionHeaderComponent] });
    fixture = TestBed.createComponent(EditorialSectionHeaderComponent);
    fixture.componentRef.setInput('eyebrow', 'From nearby kitchens');
    fixture.componentRef.setInput('title', 'The good things,');
    fixture.componentRef.setInput('accent', 'today.');
    fixture.componentRef.setInput('description', 'A short introduction to this collection.');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('h2')?.textContent).toContain('The good things,');
    expect(fixture.nativeElement.querySelector('h2 em')?.textContent).toBe('today.');
    expect(fixture.nativeElement.textContent).toContain('From nearby kitchens');
    expect(fixture.nativeElement.textContent).toContain('A short introduction to this collection.');
  });
});
