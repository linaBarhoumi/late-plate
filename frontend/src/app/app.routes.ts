import type { Routes } from '@angular/router';
import { WebLayoutComponent } from './layouts/web-layout/web-layout.component';
import { HomeComponent } from './pages/home/home.component';
import { ExploreComponent } from './pages/explore/explore.component';
import { OfferDetailComponent } from './pages/offer-detail/offer-detail.component';
import { AuthPageComponent } from './pages/auth/auth-page.component';
import { HowItWorksComponent } from './pages/how-it-works/how-it-works.component';
import { AboutComponent } from './pages/about/about.component';
import { authGuard } from './core/auth.guard';
import { ProfileComponent } from './pages/profile/profile.component';
import { FavoritesComponent } from './pages/favorites/favorites.component';
import { ReservationsComponent } from './pages/reservations/reservations.component';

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
    canActivate: [authGuard],
    children: [{ path: '', component: ProfileComponent }],
  },
  {
    path: 'favorites',
    component: WebLayoutComponent,
    canActivate: [authGuard],
    children: [{ path: '', component: FavoritesComponent }],
  },
  {
    path: 'reservations',
    component: WebLayoutComponent,
    canActivate: [authGuard],
    children: [{ path: '', component: ReservationsComponent }],
  },
  {
    path: 'tabs',
    canActivate: [authGuard],
    loadChildren: () => import('./tabs/tabs.routes').then((m) => m.routes),
  },
  {
    path: '',
    redirectTo: '/home',
    pathMatch: 'full',
  },
];
