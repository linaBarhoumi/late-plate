import { ChatbotService } from './chatbot.service';
import { ChatbotController } from './chatbot.controller';
import { UserRole } from '../users/user-role.enum';

describe('ChatbotController', () => {
  it('forwards the question and recent conversation history', async () => {
    const service = { ask: jest.fn().mockResolvedValue({ answer: 'Réponse.' }) };
    const controller = new ChatbotController(service as unknown as ChatbotService);
    const user = { id: 'client-one', role: UserRole.CLIENT } as any;
    const history = [{ role: 'user' as const, content: 'Comment réserver ?' }];

    await expect(controller.ask({ question: 'Et le retrait ?', history }, user)).resolves.toEqual({ answer: 'Réponse.' });
    expect(service.ask).toHaveBeenCalledWith('Et le retrait ?', user, history);
  });
});
