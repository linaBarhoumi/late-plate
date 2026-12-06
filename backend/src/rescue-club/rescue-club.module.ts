import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RescueClubController } from './rescue-club.controller';
import { RescuePointTransaction } from './rescue-point-transaction.entity';
import { RescueClubService } from './rescue-club.service';

@Module({
  imports: [TypeOrmModule.forFeature([RescuePointTransaction])],
  controllers: [RescueClubController],
  providers: [RescueClubService],
})
export class RescueClubModule {}
