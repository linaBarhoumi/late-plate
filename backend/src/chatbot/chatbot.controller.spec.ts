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

  it('flushes proxy-friendly SSE headers immediately and streams the answer', async () => {
    const service = {
      ask: jest.fn().mockImplementation(async (
        _question: string,
        _user: unknown,
        _history: unknown,
        onDelta: (delta: string) => void,
      ) => {
        onDelta('Hello.');
        return { answer: 'Hello.' };
      }),
    };
    const controller = new ChatbotController(service as unknown as ChatbotService);
    const user = { id: 'client-one', role: UserRole.CLIENT } as any;
    const response = {
      status: jest.fn(),
      setHeader: jest.fn(),
      flushHeaders: jest.fn(),
      write: jest.fn(),
      end: jest.fn(),
    };

    await controller.stream({ question: 'Hello.' }, user, response as any);

    expect(response.setHeader).toHaveBeenCalledWith('Content-Type', 'text/event-stream; charset=utf-8');
    expect(response.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-cache, no-transform');
    expect(response.setHeader).toHaveBeenCalledWith('Connection', 'keep-alive');
    expect(response.setHeader).toHaveBeenCalledWith('X-Accel-Buffering', 'no');
    expect(response.flushHeaders.mock.invocationCallOrder[0]).toBeLessThan(response.write.mock.invocationCallOrder[0]);
    expect(response.write).toHaveBeenCalledWith(': connected\n\n');
    expect(response.end).toHaveBeenCalled();
  });
});
