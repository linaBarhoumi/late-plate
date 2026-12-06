import { Module } from '@nestjs/common';
import { PointsController } from './points.controller';
import { PointsService } from './points.service';
import { PointsListener } from './points.listener';

@Module({ controllers: [PointsController], providers: [PointsService, PointsListener], exports: [PointsService] })
export class PointsModule {}
