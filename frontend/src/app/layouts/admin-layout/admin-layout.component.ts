import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-admin-layout', standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <div class="admin-shell">
      <aside class="admin-sidebar">
        <a class="brand" routerLink="/admin/dashboard"><span class="brand-mark">L</span><span>Late Plate<small>ADMIN WORKSPACE</small></span></a>
        <div class="side-label">PLATFORM</div>
        <nav aria-label="Administration">
          <a routerLink="/admin/dashboard" routerLinkActive="active"><span>▦</span> Dashboard</a>
          <a routerLink="/admin/users" routerLinkActive="active"><span>♙</span> Users</a>
          <a routerLink="/admin/shops" routerLinkActive="active"><span>⌂</span> Shops</a>
          <a routerLink="/admin/offers" routerLinkActive="active"><span>◈</span> Offers</a>
          <a routerLink="/admin/reservations" routerLinkActive="active"><span>▤</span> Reservations</a>
        </nav>
        <div class="sidebar-bottom"><a routerLink="/admin/profile" routerLinkActive="active">⚙ Account profile</a><button type="button" (click)="auth.logout()">↪ Log out</button></div>
      </aside>
      <main class="admin-main">
        <header class="topbar"><div><span class="eyebrow">LATE PLATE / ADMIN</span><strong>Platform control</strong></div><div class="admin-identity"><span class="avatar">{{ initials }}</span><span>{{ auth.user()?.fullName || 'Administrator' }}<small>Administrator</small></span></div></header>
        <section class="admin-content"><router-outlet /></section>
      </main>
    </div>
  `,
  styles: [`
    :host{--forest:#183d2e;--ink:#25352c;--muted:#77837a;--line:#e5e9e2;display:block;color:var(--ink);font-family:inherit}.admin-shell{height:100vh;height:100dvh;min-height:0;overflow-x:hidden;overflow-y:auto;overscroll-behavior-y:contain;display:grid;grid-template-columns:248px minmax(0,1fr);background:#f5f6f1}.admin-sidebar{position:sticky;top:0;height:100vh;height:100dvh;padding:25px 16px;background:var(--forest);color:#edf2eb;display:flex;flex-direction:column}.brand{display:flex;align-items:center;gap:11px;color:white;text-decoration:none;font-weight:750;font-size:17px;padding:2px 8px 32px}.brand-mark{display:grid;place-items:center;width:39px;height:39px;border-radius:13px;background:#e8efdf;color:var(--forest);font:700 23px Georgia,serif}.brand small,.admin-identity small{display:block;font-size:9px;letter-spacing:.14em;color:#b7c7bb;margin-top:5px}.side-label,.eyebrow{font-size:10px;letter-spacing:.15em;color:#a8bcae;font-weight:750;padding:0 12px 10px}.admin-sidebar nav{display:grid;gap:5px}.admin-sidebar nav a,.sidebar-bottom a,.sidebar-bottom button{display:flex;align-items:center;gap:12px;padding:12px;color:#d5e0d8;text-decoration:none;border:0;border-radius:9px;background:transparent;font:inherit;font-size:13px;cursor:pointer}.admin-sidebar nav a span{width:18px;color:#a7c09f;font-size:17px}.admin-sidebar nav a.active,.admin-sidebar nav a:hover,.sidebar-bottom a.active{background:#ffffff16;color:white}.sidebar-bottom{margin-top:auto;border-top:1px solid #ffffff25;padding-top:13px}.admin-main{min-width:0;min-height:100%}.topbar{height:77px;background:white;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;padding:0 clamp(20px,4vw,54px)}.topbar .eyebrow{display:block;padding:0;color:#849086}.topbar strong{display:block;font-size:16px;margin-top:4px}.admin-identity{display:flex;align-items:center;gap:10px;font-size:12px;font-weight:700}.admin-identity small{color:#839087;font-size:10px;letter-spacing:0}.avatar{display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:#e3ecdd;color:var(--forest);font-weight:800}.admin-content{padding:clamp(20px,4vw,48px);max-width:1500px;margin:auto}@media(max-width:800px){.admin-shell{grid-template-columns:1fr}.admin-sidebar{position:relative;height:auto;padding:12px;gap:8px}.brand{padding:0 4px 8px}.side-label,.sidebar-bottom{display:none}.admin-sidebar nav{display:flex;overflow:auto}.admin-sidebar nav a{white-space:nowrap;padding:9px 11px}.admin-sidebar nav a span{display:none}.topbar{height:65px}}
  `, `
    @media (max-width: 767px) {
      .admin-shell {
        width: 100%;
        max-width: 100%;
        grid-template-columns: minmax(0, 1fr);
      }

      .admin-sidebar,
      .admin-main {
        width: 100%;
        min-width: 0;
      }

      .admin-sidebar {
        box-sizing: border-box;
      }

      .admin-sidebar nav {
        width: 100%;
        min-width: 0;
        flex-wrap: nowrap;
        gap: 4px;
        overflow-x: auto;
        overflow-y: hidden;
        white-space: nowrap;
        overscroll-behavior-x: contain;
        scroll-padding-inline: 12px;
        scroll-snap-type: x proximity;
        touch-action: pan-x;
        -webkit-overflow-scrolling: touch;
        scrollbar-width: thin;
      }

      .admin-sidebar nav a {
        flex: 0 0 auto;
        width: max-content;
        padding: 8px 10px;
        scroll-snap-align: start;
      }

      .sidebar-bottom {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 4px;
        margin-top: 0;
        border-top: 0;
        padding-top: 0;
      }

      .sidebar-bottom a,
      .sidebar-bottom button {
        flex: 0 0 auto;
        padding: 8px 10px;
        font-size: 12px;
      }

      .topbar {
        height: auto;
        min-height: 0;
        flex-direction: column;
        align-items: flex-start;
        gap: 10px;
        padding: 14px 16px;
      }

      .topbar > div:first-child {
        width: 100%;
        min-width: 0;
      }

      .topbar strong {
        font-size: clamp(14px, 4vw, 16px);
        overflow-wrap: anywhere;
      }

      .admin-identity {
        min-width: 0;
        max-width: 100%;
        gap: 9px;
      }

      .admin-identity > span:last-child {
        min-width: 0;
        overflow-wrap: anywhere;
      }

      .avatar {
        flex: 0 0 36px;
      }

      .admin-content {
        width: 100%;
        max-width: 100%;
        min-width: 0;
        padding: 16px;
        box-sizing: border-box;
      }
    }

    @media (max-width: 359px) {
      .admin-sidebar {
        padding: 10px;
      }

      .brand {
        gap: 8px;
        font-size: 15px;
      }

      .brand-mark {
        width: 34px;
        height: 34px;
      }

      .admin-sidebar nav a {
        padding: 8px 9px;
        font-size: 11px;
      }
    }
  `],
})
export class AdminLayoutComponent {
  readonly auth = inject(AuthService);
  get initials() { return (this.auth.user()?.fullName || 'A').split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase(); }
}
