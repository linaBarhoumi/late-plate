import { Body, Controller, HttpCode, HttpStatus, Post, Res, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../users/user.entity';
import type { Response } from 'express';
import { AskChatbotDto } from './dto/ask-chatbot.dto';
import { ChatbotService } from './chatbot.service';

@ApiTags('Chatbot')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('chatbot')
export class ChatbotController {
  constructor(private readonly chatbotService: ChatbotService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Poser une question sur Late Plate' })
  @ApiOkResponse({ schema: { example: { answer: 'Consultez les FAQ pour les informations disponibles.' } } })
  @ApiBadRequestResponse({ description: 'Question invalide ou trop longue' })
  @ApiUnauthorizedResponse({ description: 'Connexion requise' })
  @ApiTooManyRequestsResponse({ description: 'Limite de requêtes atteinte' })
  ask(@Body() dto: AskChatbotDto, @CurrentUser() user: User): Promise<{ answer: string }> {
    return this.chatbotService.ask(dto.question, user, dto.history);
  }

  @Post('stream')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async stream(
    @Body() dto: AskChatbotDto,
    @CurrentUser() user: User,
    @Res() response: Response,
  ): Promise<void> {
    response.status(HttpStatus.OK);
    response.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    response.setHeader('Cache-Control', 'no-cache, no-transform');
    response.setHeader('Connection', 'keep-alive');
    response.setHeader('X-Accel-Buffering', 'no');
    response.flushHeaders();
    response.write(': connected\n\n');
    try {
      const result = await this.chatbotService.ask(dto.question, user, dto.history, (delta) => {
        response.write(`event: delta\ndata: ${JSON.stringify({ delta })}\n\n`);
      });
      response.write(`event: done\ndata: ${JSON.stringify(result)}\n\n`);
    } catch (error) {
      const status = error && typeof error === 'object' && 'getStatus' in error
        && typeof error.getStatus === 'function' ? error.getStatus() : 500;
      response.write(`event: error\ndata: ${JSON.stringify({ status })}\n\n`);
    } finally {
      response.end();
    }
  }
}
