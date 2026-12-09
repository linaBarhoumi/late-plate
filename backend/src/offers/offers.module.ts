import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Shop } from '../shops/shop.entity';
import { Reservation } from '../reservations/reservation.entity';
import { Offer } from './offer.entity';
import { OffersController } from './offers.controller';
import { OffersService } from './offers.service';
import { OffersExpiryService } from './offers-expiry.service';

@Module({
  imports: [TypeOrmModule.forFeature([Offer, Shop, Reservation])],
  controllers: [OffersController],
  providers: [OffersService, OffersExpiryService],
  exports: [TypeOrmModule, OffersService],
})
export class OffersModule {}
