import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Shop } from '../shops/shop.entity';
import { Offer } from './offer.entity';
import { OffersController } from './offers.controller';
import { OffersService } from './offers.service';
import { OffersExpiryService } from './offers-expiry.service';

@Module({
  imports: [TypeOrmModule.forFeature([Offer, Shop])],
  controllers: [OffersController],
  providers: [OffersService,OffersExpiryService],
  exports: [TypeOrmModule],
})
export class OffersModule {}