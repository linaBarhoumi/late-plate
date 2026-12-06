import { BadGatewayException, GatewayTimeoutException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ListingsService } from '../listings/listings.service';
import { ReservationsService } from '../reservations/reservations.service';
import { ShopsService } from '../shops/shops.service';
import { UserRole } from '../users/user-role.enum';
import { User } from '../users/user.entity';
import { ChatbotKnowledgeService } from './chatbot-knowledge.service';
import { ChatbotService } from './chatbot.service';

describe('ChatbotService', () => {
  const configValues: Record<string, string> = {
    LLM_URL: 'https://llm.example/v1',
    LLM_API_KEY: 'test-key-never-logged',
    LLM_MODEL: 'test-model',
  };
  const knowledge = { retrieve: jest.fn() };
  const listings = { findAll: jest.fn() };
  const reservations = { findAll: jest.fn() };
  const shops = { findCreatedBetween: jest.fn() };
  const user = { id: 'client-1', role: UserRole.CLIENT } as User;
  let service: ChatbotService;
  let fetchMock: jest.SpyInstance;

  const completion = (message: Record<string, unknown>) =>
    new Response(JSON.stringify({ choices: [{ message }] }), { status: 200 });
  const toolCall = (name: string, args: Record<string, unknown> = {}) => ({
    role: 'assistant',
    content: null,
    tool_calls: [{
      id: 'call-1',
      type: 'function',
      function: { name, arguments: JSON.stringify(args) },
    }],
  });

  beforeEach(() => {
    knowledge.retrieve.mockReset();
    listings.findAll.mockReset();
    reservations.findAll.mockReset();
    shops.findCreatedBetween.mockReset();
    service = new ChatbotService(
      { get: (key: string) => configValues[key] } as unknown as ConfigService,
      knowledge as unknown as ChatbotKnowledgeService,
      listings as unknown as ListingsService,
      reservations as unknown as ReservationsService,
      shops as unknown as ShopsService,
    );
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => jest.restoreAllMocks());

  it('sends Bonjour to Groq and never starts the FAQ embedding path when Groq answers directly', async () => {
    fetchMock.mockResolvedValueOnce(completion({ role: 'assistant', content: 'Bonjour ! Comment puis-je vous aider ?' }));
    const onDelta = jest.fn();

    await expect(service.ask('Bonjour', user, [], onDelta)).resolves.toEqual({ answer: 'Bonjour ! Comment puis-je vous aider ?' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(knowledge.retrieve).not.toHaveBeenCalled();
    expect(onDelta).toHaveBeenCalledWith('Bonjour ! Comment puis-je vous aider ?');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.tools.map((tool: { function: { name: string } }) => tool.function.name)).toContain('search_faq');
    expect(body.messages[0].content).toContain('Application guide:');
  });

  it('loads FAQ data only when Groq selects search_faq, then asks Groq to answer from it', async () => {
    fetchMock
      .mockResolvedValueOnce(completion(toolCall('search_faq', { query: 'Comment reserver ?' })))
      .mockResolvedValueOnce(completion({ role: 'assistant', content: 'Ouvre Explore puis choisis une offre.' }));
    knowledge.retrieve.mockResolvedValue([{ title: 'Reservation', body: 'Depuis une offre.' }]);

    await expect(service.ask('Comment reserver ?', user)).resolves.toEqual({ answer: 'Ouvre Explore puis choisis une offre.' });

    expect(knowledge.retrieve).toHaveBeenCalledWith('Comment reserver ?');
    const answerBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(answerBody.messages.some((message: { role: string; content: string }) => message.role === 'tool' && message.content.includes('Reservation'))).toBe(true);
  });

  it('uses the authenticated user for reservation access and strips private fields before Groq sees tool output', async () => {
    fetchMock
      .mockResolvedValueOnce(completion(toolCall('my_reservations')))
      .mockResolvedValueOnce(completion({ role: 'assistant', content: 'Votre reservation est en attente.' }));
    reservations.findAll.mockResolvedValue([{
      id: 'private-reservation-id', status: 'PENDING', quantity: 1, totalPrice: 5,
      pickupCode: 'private-pickup-code', client: { email: 'client@example.com' },
      delivery: { address: 'private address' }, payment: { card: 'private card' },
      offer: { title: 'Panier', shop: { name: 'Commerce' } },
    }]);

    await service.ask('liste mes reservations', user);

    expect(reservations.findAll).toHaveBeenCalledWith(user);
    const answerRequest = JSON.stringify(JSON.parse(fetchMock.mock.calls[1][1].body));
    for (const privateValue of ['private-reservation-id', 'private-pickup-code', 'client@example.com', 'private address', 'private card']) {
      expect(answerRequest).not.toContain(privateValue);
    }
    expect(answerRequest).toContain('Panier');
  });

  it('logs the exact Groq status and response message without logging the configured key', async () => {
    const responseBody = JSON.stringify({ error: { message: 'Invalid model identifier' } });
    fetchMock.mockResolvedValueOnce(new Response(responseBody, { status: 400 }));
    const loggerError = jest.spyOn((service as any).logger, 'error');

    await expect(service.ask('Question', user)).rejects.toBeInstanceOf(BadGatewayException);

    expect(loggerError).toHaveBeenCalledWith(`groq error status=400 message=${JSON.stringify(responseBody)}`);
    expect(loggerError.mock.calls.join(' ')).not.toContain(configValues.LLM_API_KEY);
  });

  it('maps Groq network timeouts to a gateway timeout', async () => {
    const timeout = new Error('request timed out');
    timeout.name = 'TimeoutError';
    fetchMock.mockRejectedValueOnce(timeout);

    await expect(service.ask('Question', user)).rejects.toBeInstanceOf(GatewayTimeoutException);
  });
});
