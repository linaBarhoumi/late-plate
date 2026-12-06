import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { LOYALTY_CONFIG } from '../impact/loyalty-impact.config';
import { getDeliveryFee } from '../reservations/delivery-fee';
import { ReservationPointsEvent, LOYALTY_POINTS_EARNED } from './points-events';

export interface PointsSummary {
  balance: number;
  level: string;
  nextLevel: string | null;
  pointsToNextLevel: number;
  progressPercent: number;
  history: Array<{ id: string; type: string; points: number; reason: string; createdAt: Date }>;
}

export function pointsLevel(balance: number) {
  const levels = LOYALTY_CONFIG.levels;
  const current = [...levels].reverse().find((level) => balance >= level.minimumPoints) ?? levels[0];
  const next = levels.find((level) => level.minimumPoints > current.minimumPoints) ?? null;
  const progressPercent = next
    ? Math.min(100, Math.round(((balance - current.minimumPoints) / (next.minimumPoints - current.minimumPoints)) * 100))
    : 100;
  return { level: current.name, nextLevel: next?.name ?? null, pointsToNextLevel: next ? Math.max(0, next.minimumPoints - balance) : 0, progressPercent };
}

@Injectable()
export class PointsService {
  constructor(private readonly dataSource: DataSource, private readonly events: EventEmitter2) {}

  async getMine(userId: string): Promise<PointsSummary> {
    const [balanceRow] = await this.dataSource.query(
      'SELECT COALESCE(SUM(points), 0)::int AS balance FROM points_transactions WHERE user_id = $1',
      [userId],
    );
    const rows = await this.dataSource.query(
      `SELECT id, type, points, reason, created_at AS "createdAt" FROM points_transactions
       WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2`,
      [userId, LOYALTY_CONFIG.historyLimit],
    );
    const balance = Number(balanceRow?.balance ?? 0);
    return { balance, ...pointsLevel(balance), history: rows };
  }

  async estimate(userId: string, offerId: string, quantity: number, fulfillmentType: string) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > LOYALTY_CONFIG.estimateMaxQuantity) {
      throw new BadRequestException('Quantité invalide');
    }
    const [row] = await this.dataSource.query(
      `SELECT o.type, o.discounted_price, o.status, o.quantity_available, o.pickup_end,
              (SELECT COUNT(*) FROM reservations r JOIN offers ro ON ro.id = r.offer_id
               WHERE r.user_id = $1 AND r.status = 'COMPLETED') AS completed_count
       FROM offers o JOIN shops s ON s.id = o.shop_id JOIN users owner ON owner.id = s.owner_id
       WHERE o.id = $2 AND o.status = 'active' AND owner.is_active = true`, [userId, offerId],
    );
    if (!row || Number(row.quantity_available) < quantity || new Date(row.pickup_end) <= new Date()) {
      throw new NotFoundException('Offre indisponible');
    }
    // Preview only: final points use the paid amount when the reservation is completed.
    if (!['pickup', 'delivery'].includes(fulfillmentType)) throw new BadRequestException('Mode de retrait invalide');
    const delivery = fulfillmentType === 'delivery' ? getDeliveryFee() : 0;
    const base = Math.round((Number(row.discounted_price) * quantity + delivery) * LOYALTY_CONFIG.pointsPerTndPaid);
    const bonus = row.type === 'surprise_basket' ? LOYALTY_CONFIG.surpriseBasketBonus : 0;
    const first = Number(row.completed_count) === 0 ? LOYALTY_CONFIG.firstCompletedReservationBonus : 0;
    const [balanceRow] = await this.dataSource.query(
      'SELECT COALESCE(SUM(points), 0)::int AS balance FROM points_transactions WHERE user_id = $1',
      [userId],
    );
    const balance = Math.max(0, Number(balanceRow?.balance ?? 0));
    const pointsPerRedemption = LOYALTY_CONFIG.redemptionPoints;
    const discountPerRedemption = LOYALTY_CONFIG.redemptionDiscountTnd;
    const affordableRedemptions = Math.floor(balance / pointsPerRedemption);
    const basketRedemptions = Math.floor((Number(row.discounted_price) * quantity) / discountPerRedemption);
    const redeemablePoints = Math.min(affordableRedemptions, basketRedemptions) * pointsPerRedemption;
    return {
      estimatedPoints: base + bonus + first,
      redemption: {
        balance,
        pointsPerRedemption,
        discountPerRedemption,
        redeemablePoints,
        maxDiscountTnd: (redeemablePoints / pointsPerRedemption) * discountPerRedemption,
      },
      isEstimate: true,
    };
  }

  async awardReservation(event: ReservationPointsEvent): Promise<void> {
    const earned = await this.dataSource.transaction(async (manager) => {
      const rows = await manager.query(
        `SELECT r.id, r.user_id, r.status, o.type, COALESCE(r.picked_up_at, d.delivered_at, r.updated_at) AS completed_at
         FROM reservations r JOIN offers o ON o.id = r.offer_id
         LEFT JOIN deliveries d ON d.reservation_id = r.id
         WHERE r.id = $1 AND r.status = 'COMPLETED'`, [event.reservationId],
      );
      const r = rows[0];
      if (!r) return null;
      await manager.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [r.user_id]);
      const [existing] = await manager.query(
        `SELECT id FROM points_transactions WHERE reservation_id = $1 AND type = 'earn'`, [r.id],
      );
      if (existing) return null;
      const [paid] = await manager.query(
        `SELECT COALESCE(SUM(amount), 0)::numeric AS amount FROM payments WHERE reservation_id = $1 AND status = 'paid'`, [r.id],
      );
      const base = Math.round(Number(paid.amount) * LOYALTY_CONFIG.pointsPerTndPaid);
      const inserted: number[] = [];
      const add = async (type: 'earn' | 'bonus', points: number, reason: string) => {
        if (points <= 0) return;
        const result = await manager.query(
          `INSERT INTO points_transactions (user_id, reservation_id, type, points, reason)
           VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING points`,
          [r.user_id, r.id, type, points, reason],
        );
        if (result.length) inserted.push(points);
      };
      await add('earn', base, 'completed-reservation');
      if (r.type === 'surprise_basket') await add('bonus', LOYALTY_CONFIG.surpriseBasketBonus, 'surprise-basket');
      const [first] = await manager.query(
        `SELECT r.id FROM reservations r LEFT JOIN deliveries d ON d.reservation_id = r.id
         WHERE r.user_id = $1 AND r.status = 'COMPLETED'
         ORDER BY COALESCE(r.picked_up_at, d.delivered_at, r.updated_at), r.id LIMIT 1`, [r.user_id],
      );
      if (first?.id === r.id) await add('bonus', LOYALTY_CONFIG.firstCompletedReservationBonus, 'first-completed-reservation');
      const week = new Date(r.completed_at);
      const weekKey = `${week.toISOString().slice(0, 10)}`;
      const streak = await manager.query(
        `SELECT COUNT(DISTINCT date_trunc('week', COALESCE(r.picked_up_at, d.delivered_at, r.updated_at) AT TIME ZONE 'Africa/Tunis'))::int AS weeks,
                to_char(date_trunc('week', $2::timestamptz AT TIME ZONE 'Africa/Tunis'), 'YYYY-MM-DD') AS week_start
         FROM reservations r LEFT JOIN deliveries d ON d.reservation_id = r.id
         WHERE r.user_id = $1 AND r.status = 'COMPLETED'
         AND date_trunc('week', COALESCE(r.picked_up_at, d.delivered_at, r.updated_at) AT TIME ZONE 'Africa/Tunis')
             BETWEEN date_trunc('week', $2::timestamptz AT TIME ZONE 'Africa/Tunis') - (($3::int - 1) * interval '1 week')
                 AND date_trunc('week', $2::timestamptz AT TIME ZONE 'Africa/Tunis')`,
        [r.user_id, r.completed_at, LOYALTY_CONFIG.streakWeeksForBonus],
      );
      if (Number(streak[0]?.weeks) >= LOYALTY_CONFIG.streakWeeksForBonus) {
        await add('bonus', LOYALTY_CONFIG.threeWeekStreakBonus, `streak-3-weeks:${streak[0].week_start ?? weekKey}`);
      }
      const total = inserted.reduce((sum, points) => sum + points, 0);
      return total > 0 ? { userId: r.user_id as string, points: total } : null;
    });
    if (earned) this.events.emit(LOYALTY_POINTS_EARNED, earned);
  }

  async reverseReservation(reservationId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const [r] = await manager.query('SELECT user_id FROM reservations WHERE id = $1', [reservationId]);
      if (!r) return;
      await manager.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [r.user_id]);
      await manager.query(
        `INSERT INTO points_transactions (user_id, reservation_id, type, points, reason)
         SELECT $1, $2, 'reversal', -SUM(points), 'reservation-cancelled'
         FROM points_transactions WHERE reservation_id = $2 AND points > 0
         HAVING SUM(points) > 0
         ON CONFLICT DO NOTHING`, [r.user_id, reservationId],
      );
      await manager.query(
        `INSERT INTO points_transactions (user_id, reservation_id, type, points, reason)
         SELECT $1, $2, 'bonus', -SUM(points), 'redemption-refund'
         FROM points_transactions WHERE reservation_id = $2 AND type = 'redeem' AND points < 0
         HAVING SUM(points) < 0
         ON CONFLICT DO NOTHING`, [r.user_id, reservationId],
      );
    });
  }

}
