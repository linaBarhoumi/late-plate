import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Offer } from '../offers/offer.entity';
import { Reservation } from '../reservations/reservation.entity';
import { Shop } from '../shops/shop.entity';
import { User } from '../users/user.entity';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [TypeOrmModule.forFeature([User, Shop, Offer, Reservation])],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}