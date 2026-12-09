import type { Routes } from '@angular/router';
import { WebLayoutComponent } from './layouts/web-layout/web-layout.component';
import { HomeComponent } from './pages/home/home.component';
import { ExploreComponent } from './pages/explore/explore.component';
import { OfferDetailComponent } from './pages/offer-detail/offer-detail.component';
import { AuthPageComponent } from './pages/auth/auth-page.component';
import { HowItWorksComponent } from './pages/how-it-works/how-it-works.component';
import { AboutComponent } from './pages/about/about.component';
import { authGuard, roleGuard } from './core/auth.guard';
import { ProfileComponent } from './pages/profile/profile.component';
import { FavoritesComponent } from './pages/favorites/favorites.component';
import { ReservationsComponent } from './pages/reservations/reservations.component';
import { MerchantLayoutComponent } from './layouts/merchant-layout/merchant-layout.component';
import { MerchantDashboardComponent } from './pages/merchant-dashboard/merchant-dashboard.component';
import { MerchantPlaceholderComponent } from './pages/merchant-placeholder/merchant-placeholder.component';
import { MerchantShopComponent } from './pages/merchant-shop/merchant-shop.component';
import { MerchantOffersComponent } from './pages/merchant-offers/merchant-offers.component';
import { MerchantReservationsComponent } from './pages/merchant-reservations/merchant-reservations.component';
import { CourierLayoutComponent } from './layouts/courier-layout/courier-layout.component';
import { CourierAvailableComponent } from './pages/courier-available/courier-available.component';
import { CourierMineComponent } from './pages/courier-mine/courier-mine.component';
import { NotFoundComponent } from './pages/not-found/not-found.component';

export const routes: Routes = [
  {
    path: 'home',
    component: WebLayoutComponent,
    children: [{ path: '', component: HomeComponent }],
  },
  {
    path: 'explore',
    component: WebLayoutComponent,
    children: [{ path: '', component: ExploreComponent }],
  },
  {
    path: 'how-it-works',
    component: WebLayoutComponent,
    children: [{ path: '', component: HowItWorksComponent }],
  },
  {
    path: 'about',
    component: WebLayoutComponent,
    children: [{ path: '', component: AboutComponent }],
  },
  {
    path: 'prototype/3d-aubergine',
    loadComponent: () =>
      import('./pages/prototypes/aubergine-3d/aubergine-3d.component').then((module) => module.Aubergine3dComponent),
  },
  {
    path: 'prototype/3d-assets',
    loadComponent: () =>
      import('./pages/prototypes/asset-showcase/three-asset-showcase.component').then(
        (module) => module.ThreeAssetShowcaseComponent,
      ),
  },
  {
    path: 'prototype/floating-world',
    loadComponent: () =>
      import('./pages/prototypes/floating-world/floating-world.component').then(
        (module) => module.FloatingWorldComponent,
      ),
  },
  {
    path: 'offers/:id',
    component: WebLayoutComponent,
    children: [{ path: '', component: OfferDetailComponent }],
  },
  {
    path: 'login',
    component: WebLayoutComponent,
    data: { mode: 'login' },
    children: [{ path: '', component: AuthPageComponent }],
  },
  {
    path: 'register',
    component: WebLayoutComponent,
    data: { mode: 'register' },
    children: [{ path: '', component: AuthPageComponent }],
  },
  {
    path: 'profile',
    component: WebLayoutComponent,
    canActivate: [roleGuard(['client', 'merchant', 'courier'])],
    children: [{ path: '', component: ProfileComponent }],
  },
  {
    path: 'favorites',
    component: WebLayoutComponent,
    canActivate: [roleGuard(['client'])],
    children: [{ path: '', component: FavoritesComponent }],
  },
  {
    path: 'reservations',
    component: WebLayoutComponent,
    canActivate: [roleGuard(['client'])],
    children: [{ path: '', component: ReservationsComponent }],
  },
  {
    path: 'impact',
    component: WebLayoutComponent,
    canActivate: [roleGuard(['client'])],
    children: [{ path: '', loadComponent: () => import('./pages/impact/impact.component').then((module) => module.ImpactComponent) }],
  },
  {
    path: 'chatbot',
    component: WebLayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./pages/chatbot/chatbot.component').then(
            (module) => module.ChatbotComponent,
          ),
      },
    ],
  },
  {
    path: 'merchant',
    component: MerchantLayoutComponent,
    canActivate: [roleGuard(['merchant'])],
    children: [
      { path: 'dashboard', component: MerchantDashboardComponent },
      { path: 'shop', component: MerchantShopComponent },
      { path: 'offers', component: MerchantOffersComponent },
      { path: 'reservations', component: MerchantReservationsComponent },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
    ],
  },
  {
    path: 'courier',
    component: CourierLayoutComponent,
    canActivate: [roleGuard(['courier'])],
    canActivateChild: [roleGuard(['courier'])],
    children: [
      { path: 'available', component: CourierAvailableComponent },
      { path: 'mine', component: CourierMineComponent },
      { path: '', redirectTo: 'available', pathMatch: 'full' },
    ],
  },
  {
    path: 'admin',
    loadComponent: () => import('./layouts/admin-layout/admin-layout.component').then((m) => m.AdminLayoutComponent),
    canActivate: [roleGuard(['admin'])],
    canActivateChild: [roleGuard(['admin'])],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      ...(['dashboard', 'users', 'shops', 'offers', 'reservations'] as const).map((section) => ({
        path: section,
        loadComponent: () => import('./pages/admin-workspace/admin-workspace-page.component').then((m) => m.AdminWorkspacePageComponent),
        data: { section },
      })),
      { path: 'profile', loadComponent: () => import('./pages/profile/profile.component').then((m) => m.ProfileComponent) },
    ],
  },
  {
    path: 'tabs',
    canActivate: [roleGuard(['client'])],
    loadChildren: () => import('./tabs/tabs.routes').then((m) => m.routes),
  },
  {
    path: '',
    redirectTo: '/home',
    pathMatch: 'full',
  },
  {
    path: '**',
    component: NotFoundComponent,
  },
];
