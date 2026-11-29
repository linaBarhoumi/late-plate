import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Offer } from '../offers/offer.entity';
import { Reservation } from '../reservations/reservation.entity';
import { MerchantController } from './merchant.controller';
import { MerchantService } from './merchant.service';

@Module({
  imports: [TypeOrmModule.forFeature([Offer, Reservation])],
  controllers: [MerchantController],
  providers: [MerchantService],
})
export class MerchantModule {}