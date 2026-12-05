import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../users/user.entity';
import { ChatbotConversation, ChatbotHistoryMessage } from './chatbot-conversation.entity';

@Injectable()
export class ChatbotConversationService {
  constructor(
    @InjectRepository(ChatbotConversation)
    private readonly conversations: Repository<ChatbotConversation>,
  ) {}

  async load(user: User, conversationId?: string): Promise<ChatbotConversation> {
    if (!conversationId) {
      return this.conversations.save(this.conversations.create({
        user: { id: user.id } as User,
        history: [],
      }));
    }
    const conversation = await this.conversations.findOne({
      where: { id: conversationId, user: { id: user.id } },
    });
    if (!conversation) throw new NotFoundException('Conversation introuvable.');
    return conversation;
  }

  async append(
    conversation: ChatbotConversation,
    userMessage: string,
    assistantMessage: string,
  ): Promise<void> {
    const history: ChatbotHistoryMessage[] = [
      ...(conversation.history ?? []),
      { role: 'user', content: userMessage },
      { role: 'assistant', content: assistantMessage },
    ];
    conversation.history = history.slice(-20);
    await this.conversations.save(conversation);
  }

  async getHistory(user: User, conversationId: string) {
    const conversation = await this.load(user, conversationId);
    return {
      conversationId: conversation.id,
      messages: conversation.history ?? [],
    };
  }
}
