
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ListingsModule } from './listings/listings.module';
import { UsersModule } from './users/users.module';
import { ShopsModule } from './shops/shops.module';
import { OffersModule } from './offers/offers.module';
import { AuthModule } from './auth/auth.module';
import { ReservationsModule } from './reservations/reservations.module';
import { FavoritesModule } from './favorites/favorites.module';
import { ScheduleModule } from '@nestjs/schedule';
import { createDatabaseConnectionOptions } from './database/database.config';
import { MerchantModule } from './merchant/merchant.module';
import { DeliveriesModule } from './deliveries/deliveries.module';


@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../.env', '.env'],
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
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
