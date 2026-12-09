import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface PointsData {
  balance: number; level: string; nextLevel: string | null; pointsToNextLevel: number; progressPercent: number;
  history: Array<{ id: string; type: string; points: number; reason: string; createdAt: string }>;
}
export interface ImpactData {
  isEstimate: true;
  totals: { mealsSaved: number; foodKg: number; co2KgAvoided: number; waterLitersSaved: number; moneySavedTnd: number };
  monthly: Array<{ month: string; mealsSaved: number; isEstimate: true }>;
  badges: Array<{ id: string; label: string; unlocked: boolean }>;
  methodology: { formulas: string[]; sources: Array<{ name: string; url: string }> };
}

@Injectable({ providedIn: 'root' })
export class LoyaltyImpactService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl.replace(/\/$/, '');
  getPoints(): Observable<PointsData> { return this.http.get<PointsData>(`${this.base}/points/me`); }
  getImpact(): Observable<ImpactData> { return this.http.get<ImpactData>(`${this.base}/impact/me`); }
  estimate(offerId: string, quantity: number, fulfillmentType: 'pickup' | 'delivery') {
    const params = new HttpParams().set('offerId', offerId).set('quantity', quantity).set('fulfillmentType', fulfillmentType);
    return this.http.get<{
      estimatedPoints: number;
      redemption: { balance: number; pointsPerRedemption: number; discountPerRedemption: number; redeemablePoints: number; maxDiscountTnd: number };
      isEstimate: boolean;
    }>(`${this.base}/points/estimate`, { params });
  }
}
