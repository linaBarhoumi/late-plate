import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { NavbarComponent } from '../../shared/components/navbar/navbar.component';

@Component({
  selector: 'app-merchant-layout',
  standalone: true,
  imports: [NavbarComponent, RouterLink, RouterOutlet],
  template: `
    <div class="merchant-shell">
      <app-navbar />
      <main class="merchant-main"><router-outlet /></main>
      <footer class="merchant-footer">
        <a routerLink="/merchant/dashboard">Late Plate Merchant</a>
        <span>Helping good food find a home.</span>
      </footer>
    </div>
  `,
  styles: [`
    /* Ionic's root app owns the viewport and locks document scrolling. Keep the
       merchant shell as the single scroll container, matching the web layout. */
    .merchant-shell { height:100vh; height:100dvh; min-height:0; display:flex; flex-direction:column; overflow-x:hidden; overflow-y:auto; overscroll-behavior-y:contain; background:#f7f8f3; color:#173d2c; }
    .merchant-main { flex:1 0 auto; }
    .merchant-footer { display:flex; justify-content:space-between; gap:1rem; padding:1.3rem max(6vw, calc((100vw - 1200px)/2)); color:#dce8df; background:#123d2c; font-size:.88rem; }
    .merchant-footer a { color:inherit; font-weight:700; text-decoration:none; }
    @media(max-width:600px) { .merchant-footer { flex-direction:column; padding:1.2rem 6vw; } }
  `],
})
export class MerchantLayoutComponent {}
