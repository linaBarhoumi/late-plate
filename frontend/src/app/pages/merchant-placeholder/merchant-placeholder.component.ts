import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

@Component({
  selector: 'app-merchant-placeholder',
  standalone: true,
  imports: [RouterLink],
  template: `
    <main class="placeholder-page">
      <section class="placeholder-card">
        <span class="icon" aria-hidden="true">✦</span>
        <p class="eyebrow">MERCHANT WORKSPACE</p>
        <h1>{{ title }}</h1>
        <p class="description">{{ description }}</p>
        <p class="status">This workspace is not available yet.</p>
        <a routerLink="/merchant/dashboard">Back to dashboard</a>
      </section>
    </main>
  `,
  styles: [`
    .placeholder-page { display:grid; place-items:center; min-height:65vh; padding:2rem 5vw; background:#f7f8f3; }
    .placeholder-card { width:min(100%,560px); padding:clamp(2rem,6vw,3.5rem); border:1px solid #e5e9e2; border-radius:1.4rem; background:#fff; text-align:center; box-shadow:0 12px 42px #243f2c0b; }
    .icon { display:grid; place-items:center; width:3rem; height:3rem; margin:0 auto 1.2rem; border-radius:1rem; background:#edf5e4; color:#50814c; font-size:1.4rem; }
    .eyebrow { color:#668173; font-size:.7rem; font-weight:800; letter-spacing:.13em; }
    h1 { margin:.5rem 0; color:#173d2c; font-size:2rem; letter-spacing:-.05em; }
    .description { color:#68776d; line-height:1.6; }
    .status { margin:1.3rem 0; color:#77847a; font-size:.85rem; }
    a { display:inline-block; padding:.8rem 1.1rem; border-radius:999px; background:#173d2c; color:#fff; font-weight:700; text-decoration:none; }
  `],
})
export class MerchantPlaceholderComponent {
  private readonly route = inject(ActivatedRoute);
  readonly title = String(this.route.snapshot.data['title'] ?? 'Merchant page');
  readonly description = String(this.route.snapshot.data['description'] ?? 'This merchant feature is still being prepared.');
}
