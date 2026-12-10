import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RescueClubController } from './rescue-club.controller';
import { RescuePointTransaction } from './rescue-point-transaction.entity';
import { RescueClubService } from './rescue-club.service';
import { RescueClubListener } from './rescue-club.listener';
import { Reservation } from '../reservations/reservation.entity';

@Module({
  imports: [TypeOrmModule.forFeature([RescuePointTransaction, Reservation])],
  controllers: [RescueClubController],
  providers: [RescueClubService, RescueClubListener],
})
export class RescueClubModule {}
