import { NotFoundException } from '@nestjs/common';
import { ChatbotConversationService } from './chatbot-conversation.service';

describe('ChatbotConversationService', () => {
  const user = { id: 'user-1' } as any;

  it('loads an existing conversation only for its owner', async () => {
    const repository = { findOne: jest.fn().mockResolvedValue({ id: 'conversation-1', history: [] }) };
    const service = new ChatbotConversationService(repository as any);

    await service.load(user, 'conversation-1');

    expect(repository.findOne).toHaveBeenCalledWith({
      where: { id: 'conversation-1', user: { id: 'user-1' } },
    });
  });

  it('does not allow another account to access a conversation', async () => {
    const repository = { findOne: jest.fn().mockResolvedValue(null) };
    const service = new ChatbotConversationService(repository as any);

    await expect(service.getHistory(user, 'foreign-conversation'))
      .rejects.toBeInstanceOf(NotFoundException);
  });

  it('keeps only the latest ten turns (twenty messages)', async () => {
    const conversation = { history: Array.from({ length: 20 }, (_, index) => ({ role: index % 2 ? 'assistant' : 'user', content: String(index) })) };
    const repository = { save: jest.fn().mockResolvedValue(conversation) };
    const service = new ChatbotConversationService(repository as any);

    await service.append(conversation as any, 'new question', 'new answer');

    expect(conversation.history).toHaveLength(20);
    expect(conversation.history[18].content).toBe('new question');
    expect(conversation.history[19].content).toBe('new answer');
  });
});
