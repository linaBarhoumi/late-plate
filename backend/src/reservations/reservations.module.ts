
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Reservation } from './reservation.entity';
import { Offer } from '../offers/offer.entity';

import { ReservationsController } from './reservations.controller';
import { ReservationsService } from './reservations.service';
import { Delivery } from '../deliveries/delivery.entity';
import { Payment } from '../payments/payment.entity';
import { RescuePointTransaction } from '../rescue-club/rescue-point-transaction.entity';
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Reservation,
      Offer,
      Delivery,
      Payment,
      RescuePointTransaction,
    ]),
  ],
  controllers: [ReservationsController],
  providers: [ReservationsService],
  exports: [ReservationsService],
})
export class ReservationsModule {}
