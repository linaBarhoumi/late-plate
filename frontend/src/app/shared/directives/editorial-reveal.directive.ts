import { AfterViewInit, Directive, ElementRef, NgZone, OnDestroy, PLATFORM_ID, Renderer2, inject, input } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

@Directive({
  selector: '[lpReveal]',
  standalone: true,
  host: { class: 'lp-reveal' },
})
export class EditorialRevealDirective implements AfterViewInit, OnDestroy {
  readonly lpRevealDelay = input(0);
  private readonly element = inject(ElementRef<HTMLElement>).nativeElement;
  private readonly renderer = inject(Renderer2);
  private readonly zone = inject(NgZone);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private observer?: IntersectionObserver;

  ngAfterViewInit(): void {
    if (!this.isBrowser || typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.renderer.addClass(this.element, 'is-visible');
      return;
    }

    const delay = Number(this.lpRevealDelay());
    if (Number.isFinite(delay) && delay > 0) this.renderer.setStyle(this.element, '--lp-reveal-delay', `${delay}ms`);
    this.renderer.addClass(this.element, 'lp-reveal--pending');

    this.zone.runOutsideAngular(() => {
      this.observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          this.renderer.removeClass(this.element, 'lp-reveal--pending');
          this.renderer.addClass(this.element, 'is-visible');
          this.observer?.unobserve(this.element);
        }
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
      this.observer.observe(this.element);
    });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}
