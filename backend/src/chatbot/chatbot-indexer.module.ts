import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { createDatabaseConnectionOptions } from '../database/database.config';
import { ChatbotEmbeddingService } from './chatbot-embedding.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../.env', '.env'],
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const database = createDatabaseConnectionOptions(
          (name) => config.get<string>(name) ?? process.env[name],
        );
        return {
          ...database,
          extra: {
            ...database.extra,
            connectionTimeoutMillis: 15_000,
            query_timeout: 60_000,
            statement_timeout: 60_000,
          },
          synchronize: false,
          autoLoadEntities: true,
        };
      },
    }),
  ],
  providers: [ChatbotEmbeddingService],
})
export class ChatbotIndexerModule {}
