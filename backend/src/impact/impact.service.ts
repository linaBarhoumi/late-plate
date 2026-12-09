import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { IMPACT_CONFIG } from './loyalty-impact.config';

const round = (value: number, digits: number = IMPACT_CONFIG.decimalPlaces) => Number(value.toFixed(digits));

@Injectable()
export class ImpactService {
  constructor(private readonly dataSource: DataSource) {}

  async getMine(userId: string) {
    const [totals] = await this.dataSource.query(
      `SELECT COALESCE(SUM(r.quantity), 0)::int AS meals,
              COALESCE(SUM(GREATEST(o.original_price - o.discounted_price, 0) * r.quantity), 0)::numeric AS money
       FROM reservations r JOIN offers o ON o.id = r.offer_id
       WHERE r.user_id = $1 AND r.status = 'COMPLETED'`, [userId],
    );
    const monthlyRows = await this.dataSource.query(
      `SELECT to_char(date_trunc('month', COALESCE(r.picked_up_at, d.delivered_at, r.updated_at) AT TIME ZONE 'Africa/Tunis'), 'YYYY-MM') AS month,
              SUM(r.quantity)::int AS meals
       FROM reservations r LEFT JOIN deliveries d ON d.reservation_id = r.id
       WHERE r.user_id = $1 AND r.status = 'COMPLETED'
         AND COALESCE(r.picked_up_at, d.delivered_at, r.updated_at) AT TIME ZONE 'Africa/Tunis' >= date_trunc('month', now() AT TIME ZONE 'Africa/Tunis') - (($2::int - 1) * interval '1 month')
       GROUP BY 1 ORDER BY 1`, [userId, IMPACT_CONFIG.monthsShown],
    );
    const completedWeeks = await this.dataSource.query(
      `SELECT DISTINCT date_trunc('week', COALESCE(r.picked_up_at, d.delivered_at, r.updated_at) AT TIME ZONE 'Africa/Tunis')::date AS week
       FROM reservations r LEFT JOIN deliveries d ON d.reservation_id = r.id
       WHERE r.user_id = $1 AND r.status = 'COMPLETED' ORDER BY week DESC`, [userId],
    );
    const mealsSaved = Number(totals.meals);
    const foodKg = mealsSaved * IMPACT_CONFIG.averageKgFoodPerMeal;
    const co2KgAvoided = foodKg * IMPACT_CONFIG.kgCo2ePerKgFoodWasted;
    const waterLitersSaved = foodKg * IMPACT_CONFIG.litersWaterPerKgFood;
    const weekKeys = new Set<string>(completedWeeks.map((row: { week: Date | string }) => new Date(row.week).toISOString().slice(0, 10)));
    const hasStreak = this.hasConsecutiveWeeks([...weekKeys], IMPACT_CONFIG.fourWeekStreak);
    const currentMonth = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit' }).format(new Date());
    const monthStart = new Date(`${currentMonth}-01T00:00:00+01:00`);
    const monthly = Array.from({ length: IMPACT_CONFIG.monthsShown }, (_, index) => {
      const date = new Date(monthStart);
      date.setMonth(date.getMonth() - (IMPACT_CONFIG.monthsShown - 1 - index));
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      return { month: key, mealsSaved: Number(monthlyRows.find((row: { month: string }) => row.month === key)?.meals ?? 0), isEstimate: true };
    });
    return {
      isEstimate: true,
      totals: {
        mealsSaved,
        foodKg: round(foodKg),
        co2KgAvoided: round(co2KgAvoided),
        waterLitersSaved: round(waterLitersSaved),
        moneySavedTnd: round(Number(totals.money), IMPACT_CONFIG.moneyDecimalPlaces),
      },
      monthly,
      badges: [
        { id: 'first-completed', label: 'Premier panier', unlocked: mealsSaved > 0 },
        { id: 'ten-meals', label: '10 repas sauvés', unlocked: mealsSaved >= IMPACT_CONFIG.tenMealsBadge },
        { id: 'fifty-meals', label: '50 repas sauvés', unlocked: mealsSaved >= IMPACT_CONFIG.fiftyMealsBadge },
        { id: 'four-week-streak', label: '4 semaines consécutives', unlocked: hasStreak },
      ],
      methodology: {
        formulas: [`Repas sauvés = somme des quantités des réservations terminées.`, `Poids estimé = repas × ${IMPACT_CONFIG.averageKgFoodPerMeal} kg.`, `CO₂e estimé = poids × ${IMPACT_CONFIG.kgCo2ePerKgFoodWasted} kg/kg.`, `Eau estimée = poids × ${IMPACT_CONFIG.litersWaterPerKgFood} L/kg.`, `Argent économisé = somme((prix initial − prix réduit) × quantité).`],
        sources: IMPACT_CONFIG.sources,
        assumptions: { averageKgFoodPerMeal: IMPACT_CONFIG.averageKgFoodPerMeal, kgCo2ePerKgFoodWasted: IMPACT_CONFIG.kgCo2ePerKgFoodWasted, litersWaterPerKgFood: IMPACT_CONFIG.litersWaterPerKgFood },
      },
    };
  }

  private hasConsecutiveWeeks(weeks: string[], count: number): boolean {
    const times = weeks.map((week) => new Date(`${week}T00:00:00Z`).getTime()).sort((a, b) => b - a);
    for (let start = 0; start <= times.length - count; start++) {
      if (times.slice(start, start + count).every((time, i, group) => i === 0 || group[i - 1] - time === 7 * 24 * 60 * 60 * 1000)) return true;
    }
    return false;
  }
}
