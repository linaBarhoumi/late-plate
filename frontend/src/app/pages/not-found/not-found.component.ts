import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [RouterLink],
  template: `
    <main class="not-found-page">
      <section class="not-found-card" aria-labelledby="not-found-title">
        <span class="mark" aria-hidden="true">404</span>
        <p class="eyebrow">A LITTLE DETOUR</p>
        <h1 id="not-found-title">We couldn’t find that page.</h1>
        <p>The page may have moved, or the address may be incorrect. Let’s get you back to something good.</p>
        <a class="home-button" routerLink="/home">Back to Home</a>
      </section>
    </main>
  `,
  styles: [`
    :host { display:block; }
    .not-found-page { display:grid; place-items:center; min-height:60vh; padding:2.5rem 5vw; background:#f7f8f3; color:#173d2c; }
    .not-found-card { width:min(100%,560px); padding:clamp(2rem,6vw,3.5rem); border:1px solid #e5e9e2; border-radius:1.3rem; background:#fffefa; text-align:center; box-shadow:0 12px 42px #243f2c0b; }
    .mark { display:grid; place-items:center; width:4rem; height:4rem; margin:0 auto 1.2rem; border-radius:1.2rem; background:#edf5e4; color:#477449; font-size:1.2rem; font-weight:800; }
    .eyebrow { margin:0 0 .5rem; color:#668173; font-size:.7rem; font-weight:800; letter-spacing:.13em; }
    h1 { margin:.4rem 0 .7rem; font-size:clamp(1.7rem,5vw,2.3rem); letter-spacing:-.05em; }
    .not-found-card > p:not(.eyebrow) { margin:0 auto 1.4rem; max-width:390px; color:#68776d; line-height:1.6; }
    .home-button { display:inline-flex; align-items:center; justify-content:center; min-height:44px; padding:.75rem 1.2rem; border-radius:999px; background:#173d2c; color:#fff; font-weight:700; text-decoration:none; }
    .home-button:hover { background:#285c40; }
  `],
})
export class NotFoundComponent {}
