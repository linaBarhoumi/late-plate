import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ListingsModule } from './listings/listings.module';
import { UsersModule } from './users/users.module';
import { ShopsModule } from './shops/shops.module';
import { OffersModule } from './offers/offers.module';
import { AuthModule } from './auth/auth.module';
import { ReservationsModule } from './reservations/reservations.module';
import { FavoritesModule } from './favorites/favorites.module';
import { createDatabaseConnectionOptions } from './database/database.config';
import { MerchantModule } from './merchant/merchant.module';
import { DeliveriesModule } from './deliveries/deliveries.module';
import { AdminModule } from './admin/admin.module';
import { NotificationsModule } from './notifications/notifications.module';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ChatbotModule } from './chatbot/chatbot.module';
import { RescueClubModule } from './rescue-club/rescue-club.module';
import { PointsModule } from './points/points.module';
import { ImpactModule } from './impact/impact.module';

@Module({
  imports: [
    EventEmitterModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../.env', '.env'],
    }),
    // Limite générale : 100 requêtes par minute et par adresse IP.
    // Désactivée pendant les tests automatiques.
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 100 }],
      skipIf: () => process.env.NODE_ENV === 'test',
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        ...createDatabaseConnectionOptions(
          (name) => config.get<string>(name) ?? process.env[name],
        ),
        autoLoadEntities: true,
        synchronize: false,
      }),
    }),
    ListingsModule,
    UsersModule,
    ShopsModule,
    OffersModule,
    AuthModule,
    ReservationsModule,
    FavoritesModule,
    ScheduleModule.forRoot(),
    MerchantModule,
    DeliveriesModule,
    AdminModule,
    NotificationsModule,
    ChatbotModule,
    RescueClubModule,
    PointsModule,
    ImpactModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Applique la limite à toutes les routes de l'API
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
