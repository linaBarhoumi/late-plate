import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { finalize, TimeoutError } from 'rxjs';
import { AdminService, AdminUserRow } from '../../core/services/admin.service';
import { AuthService } from '../../core/services/auth.service';
import { environment } from '../../../environments/environment';

type Section = 'dashboard' | 'users' | 'shops' | 'offers' | 'reservations';

@Component({
  selector: 'app-admin-workspace-page', standalone: true, imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <div class="page-heading"><div><p class="kicker">ADMINISTRATION</p><h1>{{ titles[section] }}</h1><p>{{ subtitles[section] }}</p></div><button class="refresh" type="button" (click)="load()" [disabled]="loading">↻ Refresh</button></div>
    @if (error) { <div class="alert" role="alert">{{ error }}</div> }
    @if (loading) { <div class="state">Loading platform data…</div> }

    @if (!loading && !error && section === 'dashboard' && data) {
      <div class="stats-grid">
        <article class="stat-card"><span>Users</span><strong>{{ countUsers() }}</strong><small>registered accounts</small></article>
        <article class="stat-card"><span>Shops</span><strong>{{ data.shops }}</strong><small>across the platform</small></article>
        <article class="stat-card"><span>Active offers</span><strong>{{ data.offersByStatus?.active || 0 }}</strong><small>{{ data.offersByStatus?.sold_out || 0 }} sold out</small></article>
        <article class="stat-card"><span>Reservations this month</span><strong>{{ data.reservationsMonth }}</strong><small>{{ comparison(data.reservationsMonth, data.reservationsPreviousMonth) }} vs previous month</small></article>
        <article class="stat-card"><span>Completed reservations</span><strong>{{ data.completedMonth }}</strong><small>{{ data.completedWeek }} completed in the last 7 days</small></article>
        <article class="stat-card"><span>Completed revenue this month</span><strong>{{ data.revenueMonth | number:'1.3-3' }} <small>TND</small></strong><small>{{ data.revenueWeek | number:'1.3-3' }} TND in the last 7 days</small></article>
      </div>
      <div class="dashboard-grid">
        <section class="panel trend"><div class="panel-head"><div><h2>Reservations</h2><p>Daily activity · last 7 days</p></div><strong>{{ reservationTotal() }} total</strong></div><div class="chart" role="img" aria-label="Reservations over the last seven days">@for (point of data.reservationTrend || []; track point.date) { <div class="bar-col"><span>{{ point.count }}</span><i [style.height.%]="barHeight(point.count)"></i><small>{{ point.date | date:'EEE' }}</small></div> }</div></section>
        <section class="panel"><div class="panel-head"><div><h2>By status</h2><p>Reservations</p></div></div><div class="status-list">@for (entry of entries(data.reservationsByStatus); track entry.key) { <div><span class="status-dot" [class]="'status-dot '+entry.key.toLowerCase()"></span><span>{{ entry.key }}</span><b>{{ entry.value }}</b></div> }</div><h3 class="subheading">Offer status</h3><div class="status-list">@for (entry of entries(data.offersByStatus); track entry.key) { <div><span>{{ entry.key }}</span><b>{{ entry.value }}</b></div> }</div></section>
      </div>
      <div class="dashboard-grid lower-grid">
        <section class="panel"><div class="panel-head"><div><h2>Recent reservations</h2><p>Latest activity across Late Plate</p></div><a routerLink="/admin/reservations">View all →</a></div><div class="compact-list">@for (row of data.recentReservations || []; track row.id) { <div><span class="list-icon">▤</span><span><b>{{ row.offerTitle || 'Reservation' }}</b><small>{{ row.customerName }} · {{ row.shopName }}</small></span><strong>{{ row.totalPrice | number:'1.3-3' }} TND</strong></div> } @empty { <p class="empty">No reservations yet.</p> }</div></section>
        <section class="panel"><div class="panel-head"><div><h2>Recent offers</h2><p>Recently added to the marketplace</p></div><a routerLink="/admin/offers">View all →</a></div><div class="compact-list">@for (row of data.recentOffers || []; track row.id) { <div><span class="list-icon">◈</span><span><b>{{ row.title }}</b><small>{{ row.shopName }} · {{ row.createdAt | date:'mediumDate' }}</small></span><span class="pill" [class.off]="row.status!=='active'">{{ row.status }}</span></div> } @empty { <p class="empty">No offers yet.</p> }</div></section>
        <section class="panel"><div class="panel-head"><div><h2>Recent admin actions</h2><p>Audit history</p></div></div><div class="compact-list">@for (row of data.recentActions || []; track row.id) { <div><span class="list-icon audit">✓</span><span><b>{{ actionLabel(row.action) }}</b><small>{{ row.admin?.fullName }} · {{ row.targetType }} · {{ row.createdAt | date:'medium' }}</small></span></div> } @empty { <p class="empty">No administrative actions recorded.</p> }</div></section>
      </div>
    }

    @if (!loading && !error && section === 'users') {
      <section class="panel filters"><input aria-label="Search users" placeholder="Search name or email" [(ngModel)]="search" (keyup.enter)="page=1;load()"><select aria-label="Filter by role" [(ngModel)]="role" (change)="page=1;load()"><option value="">All roles</option><option value="client">Client</option><option value="merchant">Merchant</option><option value="courier">Courier</option><option value="admin">Admin</option></select><select aria-label="Filter account status" [(ngModel)]="active" (change)="page=1;load()"><option value="">All accounts</option><option value="true">Active</option><option value="false">Suspended</option></select><button type="button" (click)="page=1;load()">Search</button></section>
      <section class="panel table-panel"><div class="table-wrap"><table><thead><tr><th>User</th><th>Role</th><th>Joined</th><th>Status</th><th>Action</th></tr></thead><tbody>@for (row of users; track row.id) { <tr><td><b>{{ row.fullName }}</b><small>{{ row.email }}</small></td><td><span class="role-tag">{{ row.role }}</span></td><td>{{ row.createdAt | date:'mediumDate' }}</td><td><span class="pill" [class.off]="!row.isActive">{{ row.isActive ? 'Active' : 'Suspended' }}</span></td><td><button class="row-action" [disabled]="row.id===currentAdminId" (click)="toggleUser(row)">{{ row.isActive ? 'Suspend' : 'Reactivate' }}</button></td></tr> } @empty { <tr><td colspan="5" class="empty">No users found.</td></tr> }</tbody></table></div><div class="pagination"><span>{{ total }} users · page {{ page }}</span><div><button type="button" (click)="changePage(-1)" [disabled]="page<=1">← Previous</button><button type="button" (click)="changePage(1)" [disabled]="page*limit>=total">Next →</button></div></div></section>
    }

    @if (!loading && !error && section === 'shops') {
      <section class="panel filters"><input aria-label="Search shops" placeholder="Search shop or address" [(ngModel)]="search" (keyup.enter)="page=1;load()"><button type="button" (click)="page=1;load()">Search shops</button></section>
      <section class="panel table-panel"><div class="table-wrap"><table><thead><tr><th>Shop</th><th>Category</th><th>Address</th><th>Merchant</th><th>Created</th></tr></thead><tbody>@for (row of shops; track row.id) { <tr class="click-row" (click)="selected=selected?.id===row.id?null:row"><td><b>{{ row.name }}</b><small>{{ row.id }}</small></td><td>{{ row.category || '—' }}</td><td>{{ row.address }}</td><td>{{ row.owner?.fullName }}<small>{{ row.owner?.isActive ? 'Active account' : 'Suspended account' }}</small></td><td>{{ row.createdAt | date:'mediumDate' }}</td></tr>@if (selected?.id===row.id) { <tr><td colspan="5" class="detail-row"><b>{{ row.name }}</b> · {{ row.category || 'Uncategorized' }} · {{ row.address }}<br>{{ row.description || 'No description' }}<br>{{ row.owner?.fullName }} · {{ row.owner?.isActive ? 'Merchant active' : 'Merchant suspended' }}</td></tr> } } @empty { <tr><td colspan="5" class="empty">No shops found.</td></tr> }</tbody></table></div><div class="pagination"><span>{{ total }} shops · page {{ page }}</span><div><button (click)="changePage(-1)" [disabled]="page<=1">← Previous</button><button (click)="changePage(1)" [disabled]="page*limit>=total">Next →</button></div></div></section>
    }

    @if (!loading && !error && section === 'offers') {
      <section class="panel filters"><input aria-label="Search offers" placeholder="Search offer or shop" [(ngModel)]="search" (keyup.enter)="page=1;load()"><select aria-label="Filter offers" [(ngModel)]="status" (change)="page=1;load()"><option value="">All statuses</option><option value="active">Active</option><option value="sold_out">Sold out</option><option value="expired">Expired</option><option value="cancelled">Cancelled</option></select><button (click)="page=1;load()">Search</button></section>
      <section class="panel table-panel"><div class="table-wrap"><table><thead><tr><th>Offer</th><th>Shop / merchant</th><th>Price</th><th>Available</th><th>Pickup</th><th>Status</th><th></th></tr></thead><tbody>@for (row of offers; track row.id) { <tr><td><b>{{ row.title }}</b><small>{{ row.type }} · {{ row.diet || 'No diet tag' }}</small><small>{{ row.description || '' }}</small></td><td>{{ row.shop?.name }}<small>{{ row.owner?.fullName }}</small></td><td>{{ row.discountedPrice | number:'1.3-3' }} TND<small>Original {{ row.originalPrice | number:'1.3-3' }} TND</small></td><td>{{ row.quantityAvailable }}</td><td>{{ row.pickupStart | date:'short' }} – {{ row.pickupEnd | date:'shortTime' }}</td><td><span class="pill" [class.off]="row.status!=='active'">{{ row.status }}</span></td><td><button class="row-action danger" [disabled]="row.status!=='active'&&row.status!=='sold_out'" (click)="cancelOffer(row)">Cancel</button></td></tr> } @empty { <tr><td colspan="7" class="empty">No offers found.</td></tr> }</tbody></table></div><div class="pagination"><span>{{ total }} offers · page {{ page }}</span><div><button (click)="changePage(-1)" [disabled]="page<=1">← Previous</button><button (click)="changePage(1)" [disabled]="page*limit>=total">Next →</button></div></div></section>
    }

    @if (!loading && !error && section === 'reservations') {
      <section class="panel filters"><input aria-label="Search reservations" placeholder="Search customer, offer or shop" [(ngModel)]="search" (keyup.enter)="page=1;load()"><select aria-label="Filter reservation status" [(ngModel)]="status" (change)="page=1;load()"><option value="">All statuses</option><option value="PENDING">Pending</option><option value="CONFIRMED">Confirmed</option><option value="COMPLETED">Completed</option><option value="CANCELLED">Cancelled</option></select><label>From <input type="date" [(ngModel)]="from"></label><label>To <input type="date" [(ngModel)]="to"></label><button (click)="page=1;load()">Filter</button></section>
      <section class="panel table-panel"><div class="table-wrap"><table><thead><tr><th>Reservation</th><th>Customer</th><th>Offer / shop</th><th>Qty</th><th>Total</th><th>Fulfillment</th><th>Status</th><th>Created</th><th></th></tr></thead><tbody>@for (row of reservations; track row.id) { <tr class="click-row" (click)="selected=selected?.id===row.id?null:row"><td><b>{{ row.id | slice:0:8 }}</b></td><td>{{ row.customerName }}<small>{{ row.customerEmail }}</small></td><td>{{ row.offerTitle }}<small>{{ row.shopName }}</small></td><td>{{ row.quantity }}</td><td>{{ row.totalPrice | number:'1.3-3' }} TND</td><td>{{ row.fulfillmentType }}</td><td><span class="pill">{{ row.status }}</span></td><td>{{ row.createdAt | date:'short' }}</td><td><button class="row-action danger" [disabled]="row.status==='CANCELLED'||row.status==='COMPLETED'" (click)="$event.stopPropagation();cancelReservation(row)">Cancel</button></td></tr>@if (selected?.id===row.id) { <tr><td colspan="9" class="detail-row">Reservation {{ row.id }} · payment: {{ row.paymentMethod || '—' }} / {{ row.paymentStatus || '—' }} ({{ row.paymentAmount || '—' }} TND)<br>Delivery: {{ row.deliveryStatus || 'not applicable' }} · fee {{ row.deliveryFee || '—' }} TND · {{ row.deliveryAddress || '—' }}<br>Customer: {{ row.customerName }} · {{ row.customerEmail }} · Offer: {{ row.offerTitle }} at {{ row.shopName }} · {{ row.quantity }} unit(s) · {{ row.totalPrice }} TND · {{ row.fulfillmentType }} · {{ row.status }}</td></tr> } } @empty { <tr><td colspan="9" class="empty">No reservations found.</td></tr> }</tbody></table></div><div class="pagination"><span>{{ total }} reservations · page {{ page }}</span><div><button (click)="changePage(-1)" [disabled]="page<=1">← Previous</button><button (click)="changePage(1)" [disabled]="page*limit>=total">Next →</button></div></div></section>
    }
  `,
  styles: [`
    :host{--green:#24543c;--ink:#26372d;--muted:#77847b;--line:#e6eae3;display:block;color:var(--ink)}.page-heading{display:flex;align-items:center;justify-content:space-between;gap:20px;margin:2px 0 26px}.kicker{font-size:10px;letter-spacing:.16em;color:#7b8d7e;font-weight:800;margin:0 0 9px}.page-heading h1{font:500 clamp(28px,4vw,39px)/1.1 Georgia,serif;margin:0}.page-heading p:not(.kicker){color:var(--muted);margin:9px 0 0;font-size:13px}.refresh,.filters button{border:0;background:var(--green);color:white;border-radius:8px;padding:10px 15px;font-weight:700;cursor:pointer}.refresh:disabled{opacity:.6}.alert{padding:12px 15px;border:1px solid #f1e8d1;border-radius:9px;color:#66501f;background:#f1e8d1;margin-bottom:16px}.state{padding:42px;text-align:center;color:var(--muted)}.stats-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:14px;margin-bottom:16px}.stat-card,.panel{background:white;border:1px solid var(--line);border-radius:13px;box-shadow:0 3px 12px #1b332408}.stat-card{padding:18px 20px}.stat-card span,.stat-card small{display:block;color:var(--muted);font-size:12px}.stat-card strong{display:block;font:500 31px Georgia,serif;margin:11px 0 6px}.dashboard-grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(270px,1fr);gap:15px;margin-bottom:15px}.dashboard-grid.lower-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.panel{padding:19px 20px}.panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px}.panel-head h2{font-size:15px;margin:0}.panel-head p{font-size:11px;color:var(--muted);margin:5px 0 0}.panel-head>strong{font-size:11px;color:var(--green)}.panel-head a{font-size:11px;color:var(--green);font-weight:700;text-decoration:none}.chart{height:175px;display:flex;align-items:flex-end;justify-content:space-around;gap:8px;padding:20px 4px 0}.bar-col{height:100%;min-width:26px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px;flex:1}.bar-col span,.bar-col small{font-size:10px;color:var(--muted)}.bar-col i{display:block;width:min(30px,75%);min-height:3px;border-radius:5px 5px 2px 2px;background:#86a68a}.status-list{display:grid;gap:10px;margin-top:17px}.status-list>div{display:flex;align-items:center;gap:8px;font-size:12px;text-transform:capitalize}.status-list b{margin-left:auto}.status-dot{width:8px;height:8px;border-radius:50%;background:#93aa95}.status-dot.cancelled{background:#806121}.status-dot.completed{background:#5d9b71}.subheading{font-size:11px;color:var(--muted);margin:21px 0 -8px}.compact-list{display:grid;margin-top:10px}.compact-list>div{display:flex;align-items:center;gap:10px;border-top:1px solid #eef0eb;padding:11px 0;min-width:0}.compact-list>div>span:nth-child(2){min-width:0;flex:1}.compact-list b,.compact-list small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.compact-list b{font-size:11px}.compact-list small{font-size:10px;color:var(--muted);margin-top:4px}.compact-list strong{font-size:10px;white-space:nowrap}.list-icon{display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:#eef3eb;color:var(--green)}.list-icon.audit{background:#eef3eb}.empty{padding:20px!important;text-align:center;color:var(--muted);font-size:12px}.filters{display:flex;align-items:center;gap:10px;margin-bottom:14px;flex-wrap:wrap}.filters input,.filters select{border:1px solid var(--line);background:#fff;border-radius:8px;padding:10px 11px;color:var(--ink);font:inherit;font-size:12px}.filters>input{min-width:250px;flex:1}.filters label{font-size:10px;color:var(--muted);display:flex;align-items:center;gap:5px}.filters label input{width:125px}.table-panel{padding:0;overflow:hidden}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;min-width:740px}th{text-align:left;text-transform:uppercase;letter-spacing:.08em;color:#859087;font-size:9px;background:#fafbf8;padding:13px 15px;border-bottom:1px solid var(--line)}td{padding:13px 15px;border-bottom:1px solid #eef0ec;font-size:11px;white-space:nowrap}td b,td small{display:block}td b{font-size:11px}td small{font-size:10px;color:var(--muted);margin-top:4px}.pill,.role-tag{display:inline-block;background:#e9f2e8;color:#347047;border-radius:30px;padding:5px 9px;font-size:10px}.pill.off{background:#f1e8d1;color:#66501f}.role-tag{background:#f0f2ee;color:#56665a}.row-action{border:1px solid #d7e0d7;border-radius:7px;background:white;color:var(--green);font-size:10px;font-weight:700;padding:7px 9px;cursor:pointer}.row-action:disabled{opacity:.45;cursor:not-allowed}.row-action.danger{color:#66501f;border-color:#e2d6bb}.click-row{cursor:pointer}.click-row:hover{background:#f8faf6}.detail-row{white-space:normal!important;background:#f8faf6;color:#536158;line-height:1.7}.pagination{display:flex;align-items:center;justify-content:space-between;padding:13px 16px;color:var(--muted);font-size:11px}.pagination div{display:flex;gap:7px}.pagination button{border:1px solid var(--line);border-radius:7px;background:white;color:var(--ink);padding:7px 9px;font-size:10px;cursor:pointer}.pagination button:disabled{opacity:.45;cursor:not-allowed}@media(max-width:1100px){.stats-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.dashboard-grid.lower-grid{grid-template-columns:1fr 1fr}}@media(max-width:900px){.stats-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.dashboard-grid,.dashboard-grid.lower-grid{grid-template-columns:1fr}}@media(max-width:580px){.page-heading{align-items:flex-start}.refresh{padding:9px}.stats-grid{gap:8px}.stat-card{padding:14px}.stat-card strong{font-size:25px}.panel{padding:15px}.filters>input{min-width:100%;flex-basis:100%}.pagination{align-items:flex-start;gap:10px;flex-direction:column}}
  `, `
    @media (max-width: 767px) {
      :host {
        min-width: 0;
        max-width: 100%;
      }

      .page-heading {
        flex-direction: column;
        align-items: stretch;
        gap: 12px;
        margin-bottom: 20px;
      }

      .page-heading > div {
        min-width: 0;
      }

      .page-heading h1 {
        font-size: clamp(25px, 7vw, 32px);
        overflow-wrap: anywhere;
      }

      .refresh {
        align-self: flex-start;
        max-width: 100%;
      }

      .stats-grid {
        grid-template-columns: minmax(0, 1fr);
        gap: 10px;
      }

      .stat-card,
      .panel {
        min-width: 0;
      }

      .dashboard-grid,
      .dashboard-grid.lower-grid {
        grid-template-columns: minmax(0, 1fr);
      }

      .panel-head {
        min-width: 0;
        flex-wrap: wrap;
      }

      .filters,
      .table-panel {
        width: 100%;
        min-width: 0;
        max-width: 100%;
      }

      .filters > input,
      .filters select,
      .filters button,
      .filters label {
        min-width: 0;
        max-width: 100%;
      }

      .filters > input,
      .filters > select {
        width: 100%;
        flex: 1 1 100%;
      }

      .filters label {
        flex: 1 1 100%;
        justify-content: space-between;
      }

      .filters label input {
        width: min(65%, 180px);
      }

      .table-wrap {
        width: 100%;
        min-width: 0;
        max-width: 100%;
        overflow-x: auto;
        overscroll-behavior-x: contain;
        -webkit-overflow-scrolling: touch;
        scrollbar-width: thin;
      }

      .pagination {
        min-width: 0;
        flex-wrap: wrap;
        gap: 10px;
      }

      .pagination > div {
        max-width: 100%;
        flex-wrap: wrap;
      }
    }

    @media (max-width: 380px) {
      .page-heading h1 {
        font-size: clamp(24px, 8vw, 29px);
      }

      .page-heading p:not(.kicker) {
        font-size: 12px;
        line-height: 1.45;
      }

      .stat-card {
        padding: 13px 14px;
      }

      .stat-card strong {
        font-size: 24px;
        overflow-wrap: anywhere;
      }

      .panel {
        padding: 13px;
      }

      .state {
        padding: 32px 12px;
      }
    }
  `],
})
export class AdminWorkspacePageComponent implements OnInit {
  private readonly api = inject(AdminService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly changeDetector = inject(ChangeDetectorRef);
  get currentAdminId(): string { return this.auth.user()?.id || ''; }
  section: Section = 'dashboard';
  readonly titles: Record<Section, string> = { dashboard: 'Platform overview', users: 'Users', shops: 'Shops', offers: 'Offers', reservations: 'Reservations' };
  readonly subtitles: Record<Section, string> = { dashboard: 'A clear view of Late Plate activity and operations.', users: 'Review accounts, roles and access status.', shops: 'Browse every shop and its merchant account.', offers: 'Review offer status and manage cancellations.', reservations: 'Inspect customer, basket, shop and fulfillment details.' };
  loading = false; error = ''; data: any = null; users: AdminUserRow[] = []; shops: any[] = []; offers: any[] = []; reservations: any[] = []; selected: any = null;
  total = 0; page = 1; readonly limit = 20; search = ''; role = ''; active = ''; status = ''; from = ''; to = '';
  ngOnInit(): void { this.section = (this.route.snapshot.data['section'] || 'dashboard') as Section; this.load(); }

  load(): void {
    this.loading = true; this.error = '';
    const done = (next: (value: any) => void) => ({
      next: (value: any) => { next(value); this.loading = false; this.changeDetector.markForCheck(); },
      error: (error: unknown) => { this.loading = false; this.error = this.loadErrorMessage(error); this.changeDetector.markForCheck(); },
    });
    if (this.section === 'dashboard') { this.api.dashboard().subscribe(done((value) => this.data = value)); return; }
    const base: Record<string, string | number> = { page: this.page, limit: this.limit };
    if (this.search.trim()) base['search'] = this.search.trim();
    if (this.section === 'users') {
      const filters: Record<string, string | number | boolean> = { ...base };
      if (this.role) filters['role'] = this.role;
      if (this.active) filters['isActive'] = this.active;
      this.api.users(filters).subscribe(done((value) => { this.users = value.items; this.total = value.total; })); return;
    }
    if (this.section === 'shops') {
      this.api.shops(base).pipe(finalize(() => {
        this.loading = false;
        this.changeDetector.markForCheck();
      })).subscribe({
        next: (value) => { this.shops = value.items; this.total = value.total; },
        error: (error: unknown) => { this.error = this.loadErrorMessage(error); },
      });
      return;
    }
    if (this.section === 'offers') {
      if (this.status) base['status'] = this.status;
      this.api.offers(base).subscribe(done((value) => { this.offers = value.items; this.total = value.total; })); return;
    }
    const filters: Record<string, string | number> = { ...base };
    if (this.status) filters['status'] = this.status;
    if (this.from) filters['from'] = new Date(`${this.from}T00:00:00+01:00`).toISOString();
    if (this.to) filters['to'] = new Date(`${this.to}T23:59:59.999+01:00`).toISOString();
    this.api.reservations(filters).subscribe(done((value) => { this.reservations = value.items; this.total = value.total; }));
  }
  changePage(delta: number): void { this.page += delta; this.load(); }
  toggleUser(row: AdminUserRow): void {
    const action = row.isActive ? 'suspend' : 'reactivate';
    if (!window.confirm(`Are you sure you want to ${action} ${row.fullName}?`)) return;
    this.api.setUserActive(row.id, !row.isActive).subscribe({ next: () => this.load(), error: (e) => this.error = e?.error?.message || 'Could not update this account.' });
  }
  cancelOffer(row: any): void {
    if (!window.confirm(`Cancel “${row.title}”? This will also cancel eligible reservations.`)) return;
    this.api.cancelOffer(row.id).subscribe({ next: () => this.load(), error: (e) => this.error = e?.error?.message || 'Could not cancel this offer.' });
  }
  cancelReservation(row: any): void {
    if (!window.confirm(`Cancel reservation ${row.id.slice(0, 8)} for ${row.customerName}?`)) return;
    this.api.cancelReservation(row.id).subscribe({ next: () => this.load(), error: (e) => this.error = e?.error?.message || 'Could not cancel this reservation.' });
  }
  countUsers(): number { return Object.values(this.data?.usersByRole || {}).reduce((sum: number, count: any) => sum + Number(count), 0); }
  reservationTotal(): number { return Object.values(this.data?.reservationsByStatus || {}).reduce((sum: number, count: any) => sum + Number(count), 0); }
  entries(record: Record<string, number> | undefined): { key: string; value: number }[] { return Object.entries(record || {}).map(([key, value]) => ({ key, value })); }
  barHeight(count: number): number { const highest = Math.max(1, ...(this.data?.reservationTrend || []).map((point: any) => point.count)); return Math.max(4, count / highest * 100); }
  comparison(current: number, previous: number): string { if (!previous) return current ? 'Up from 0' : 'No change'; const percent = Math.round(((current - previous) / previous) * 100); return `${percent > 0 ? '+' : ''}${percent}%`; }
  actionLabel(action: string): string { return action === 'user.suspended' ? 'Account suspended' : action === 'user.reactivated' ? 'Account reactivated' : action === 'offer.cancelled' ? 'Offer cancelled' : action; }
  private loadErrorMessage(error: unknown): string {
    if (error instanceof TimeoutError) return 'The backend did not respond within 20 seconds. Check its connection to Supabase and the backend terminal logs.';
    if (!(error instanceof HttpErrorResponse)) return 'Unexpected error while loading this page.';
    if (error.status === 0) return `The frontend cannot reach the API at ${environment.apiUrl}. On a phone, localhost points to the phone itself; use a reachable backend URL.`;
    if (error.status === 401) return 'Your session is no longer valid. Sign in again with your administrator account.';
    if (error.status === 403) return 'The API refused access. Confirm that this account has the admin role.';
    if (error.status === 404) return 'This endpoint is missing on the backend you reached. Restart or deploy the backend version that contains the admin routes.';
    if (error.status >= 500) return `The API returned HTTP ${error.status}. The request reached the backend, but it failed while loading data. Check the backend log; the dashboard also needs the admin audit migration.`;
    return `The API returned HTTP ${error.status}. Check the request and backend response.`;
  }
}
