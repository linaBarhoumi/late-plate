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
      <footer class="courier-footer"><a class="workspace-brand" routerLink="/courier/available"><span aria-hidden="true">L</span> Late Plate <small>Courier workspace</small></a><span>Helping good food find its way.</span></footer>
    </div>
  `,
  styles: [`
    .courier-shell { height:100vh; height:100dvh; min-height:0; display:flex; flex-direction:column; overflow-x:hidden; overflow-y:auto; overscroll-behavior-y:contain; background:var(--lp-ivory,#faf8f2); color:var(--lp-ink,#25352c); }
    .courier-main { flex:1 0 auto; width:100%; }
    .courier-footer { display:flex; align-items:center; justify-content:space-between; gap:1rem; padding:1.25rem var(--lp-page-gutter,5vw); border-top:1px solid rgb(255 255 255 / 12%); color:#d9e3db; background:var(--lp-forest,#183d2e); font-size:.84rem; }
    .workspace-brand { display:flex; align-items:center; gap:.65rem; color:#fffdf8; font-weight:750; text-decoration:none; }
    .workspace-brand > span { display:grid; place-items:center; width:2rem; height:2rem; border-radius:.65rem; background:var(--lp-pale-sage,#e7eee1); color:var(--lp-forest,#183d2e); font:700 1.1rem Georgia,serif; }
    .workspace-brand small { margin-left:.15rem; color:#c5d2c8; font-size:.75rem; font-weight:450; }
    @media(max-width:600px) { .courier-footer { align-items:flex-start; flex-direction:column; padding:1.1rem 1.25rem; } .workspace-brand { flex-wrap:wrap; } }
  `],
})
export class CourierLayoutComponent {}
