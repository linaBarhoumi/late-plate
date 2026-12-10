import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { RESERVATION_COMPLETED } from '../points/points-events';
import type { ReservationPointsEvent } from '../points/points-events';
import { RescueClubService } from './rescue-club.service';

@Injectable()
export class RescueClubListener {
  private readonly logger = new Logger(RescueClubListener.name);

  constructor(private readonly rescueClub: RescueClubService) {}

  @OnEvent(RESERVATION_COMPLETED, { async: true })
  async completed(event: ReservationPointsEvent): Promise<void> {
    try {
      await this.rescueClub.awardPickupCompletion(event.reservationId);
    } catch (error) {
      this.logger.error(
        `Could not award Rescue Club points; reservationId=${event.reservationId}; step=award_pickup_points`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
