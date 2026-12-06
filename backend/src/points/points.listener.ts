import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PointsService } from './points.service';
import { RESERVATION_CANCELLED, RESERVATION_COMPLETED } from './points-events';
import type { ReservationPointsEvent } from './points-events';

@Injectable()
export class PointsListener {
  private readonly logger = new Logger(PointsListener.name);
  constructor(private readonly points: PointsService) {}

  @OnEvent(RESERVATION_COMPLETED, { async: true })
  async completed(event: ReservationPointsEvent) {
    try { await this.points.awardReservation(event); }
    catch (error) { this.logger.error(`Could not award points for reservation ${event.reservationId}`, error instanceof Error ? error.stack : String(error)); }
  }

  @OnEvent(RESERVATION_CANCELLED, { async: true })
  async cancelled(event: ReservationPointsEvent) {
    try { await this.points.reverseReservation(event.reservationId); }
    catch (error) { this.logger.error(`Could not reverse points for reservation ${event.reservationId}`, error instanceof Error ? error.stack : String(error)); }
  }
}
