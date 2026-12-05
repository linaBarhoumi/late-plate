import { Module } from '@nestjs/common';
import { ChatbotController } from './chatbot.controller';
import { ChatbotService } from './chatbot.service';
import { ChatbotKnowledgeService } from './chatbot-knowledge.service';
import { ChatbotEmbeddingService } from './chatbot-embedding.service';
import { ListingsModule } from '../listings/listings.module';
import { ReservationsModule } from '../reservations/reservations.module';
import { ShopsModule } from '../shops/shops.module';

@Module({
  imports: [ListingsModule, ReservationsModule, ShopsModule],
  controllers: [ChatbotController],
  providers: [ChatbotService, ChatbotKnowledgeService, ChatbotEmbeddingService],
})
export class ChatbotModule {}
