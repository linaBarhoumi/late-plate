import { Component, input } from '@angular/core';

@Component({
  selector: 'app-editorial-section-header',
  standalone: true,
  styles: [':host { display: block; }'],
  template: `
    <header class="lp-editorial-heading">
      @if (eyebrow()) { <p class="lp-editorial-kicker lp-editorial-heading__eyebrow">{{ eyebrow() }}</p> }
      <h2 class="lp-editorial-heading__title">{{ title() }}@if (accent()) { <em>{{ accent() }}</em> }</h2>
      @if (description()) { <p class="lp-editorial-heading__description">{{ description() }}</p> }
      <ng-content select="[editorial-meta]" />
    </header>
  `,
})
export class EditorialSectionHeaderComponent {
  readonly eyebrow = input('');
  readonly title = input.required<string>();
  readonly accent = input('');
  readonly description = input('');
}
