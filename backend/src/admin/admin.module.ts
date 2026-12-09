import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Offer } from '../offers/offer.entity';
import { Reservation } from '../reservations/reservation.entity';
import { Shop } from '../shops/shop.entity';
import { User } from '../users/user.entity';
import { OffersModule } from '../offers/offers.module';
import { ReservationsModule } from '../reservations/reservations.module';
import { AdminAuditLog } from './admin-audit-log.entity';
import { AdminCatalogController } from './admin-catalog.controller';
import { AdminCatalogService } from './admin-catalog.service';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

@Module({
  imports: [TypeOrmModule.forFeature([User, Shop, Offer, Reservation, AdminAuditLog]), OffersModule, ReservationsModule],
  controllers: [AdminController, AdminCatalogController],
  providers: [AdminService, AdminCatalogService],
  exports: [AdminService],
})
export class AdminModule {}
