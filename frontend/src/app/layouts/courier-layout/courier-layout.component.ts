import { Component } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { NavbarComponent } from '../../shared/components/navbar/navbar.component';

@Component({
  selector: 'app-courier-layout',
  standalone: true,
  imports: [NavbarComponent, RouterLink, RouterOutlet],
  template: `
    <div class="courier-shell">
      <app-navbar />
      <main class="courier-main"><router-outlet /></main>
      <footer class="courier-footer"><a routerLink="/courier/available">Late Plate Courier</a><span>Helping good food find its way.</span></footer>
    </div>
  `,
  styles: [`
    .courier-shell { height:100vh; height:100dvh; min-height:0; display:flex; flex-direction:column; overflow-x:hidden; overflow-y:auto; overscroll-behavior-y:contain; background:#f7f8f3; color:#173d2c; }
    .courier-main { flex:1 0 auto; }
    .courier-footer { display:flex; justify-content:space-between; gap:1rem; padding:1.3rem max(6vw,calc((100vw - 1200px)/2)); color:#dce8df; background:#123d2c; font-size:.88rem; }
    .courier-footer a { color:inherit; font-weight:700; text-decoration:none; }
    @media(max-width:600px) { .courier-footer { flex-direction:column; padding:1.2rem 6vw; } }
  `],
})
export class CourierLayoutComponent {}
