import { BadGatewayException, GatewayTimeoutException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ListingsService } from '../listings/listings.service';
import { ReservationsService } from '../reservations/reservations.service';
import { ShopsService } from '../shops/shops.service';
import { UserRole } from '../users/user-role.enum';
import { User } from '../users/user.entity';
import { ChatbotKnowledgeService } from './chatbot-knowledge.service';
import { ChatbotService } from './chatbot.service';
import { FavoritesService } from '../favorites/favorites.service';
import { AdminService } from '../admin/admin.service';

describe('ChatbotService', () => {
  const configValues: Record<string, string> = {
    LLM_URL: 'https://llm.example/v1',
    LLM_API_KEY: 'test-key-never-logged',
    LLM_MODEL: 'test-model',
  };
  const knowledge = { retrieve: jest.fn() };
  const listings = { findAll: jest.fn() };
  const reservations = { findAll: jest.fn() };
  const shops = { findCreatedBetween: jest.fn(), searchForChatbot: jest.fn() };
  const favorites = { findAll: jest.fn() };
  const admin = { getPlatformCounts: jest.fn() };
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
    shops.searchForChatbot.mockReset();
    favorites.findAll.mockReset();
    admin.getPlatformCounts.mockReset();
    service = new ChatbotService(
      { get: (key: string) => configValues[key] } as unknown as ConfigService,
      knowledge as unknown as ChatbotKnowledgeService,
      listings as unknown as ListingsService,
      reservations as unknown as ReservationsService,
      shops as unknown as ShopsService,
      favorites as unknown as FavoritesService,
      undefined,
      undefined,
      admin as unknown as AdminService,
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

  it('allows platform statistics only when the authenticated role is admin', async () => {
    admin.getPlatformCounts.mockResolvedValue({ usersByRole: { client: 4 }, shops: 2, activeOffers: 3, reservationsByStatus: {} });
    fetchMock
      .mockResolvedValueOnce(completion(toolCall('platform_stats')))
      .mockResolvedValueOnce(completion({ role: 'assistant', content: 'Voici les statistiques.' }));
    await service.ask('Combien de comptes ?', { id: 'client-1', role: UserRole.CLIENT } as User);
    const clientToolResult = JSON.parse(JSON.parse(fetchMock.mock.calls[1][1].body).messages.at(-1).content);
    expect(clientToolResult).toEqual({ error: 'not allowed' });
    expect(admin.getPlatformCounts).not.toHaveBeenCalled();

    fetchMock.mockReset();
    fetchMock
      .mockResolvedValueOnce(completion(toolCall('platform_stats')))
      .mockResolvedValueOnce(completion({ role: 'assistant', content: 'Voici les statistiques.' }));
    await service.ask('Combien de comptes ?', { id: 'admin-1', role: UserRole.ADMIN } as User);
    const adminToolResult = JSON.parse(JSON.parse(fetchMock.mock.calls[1][1].body).messages.at(-1).content);
    expect(admin.getPlatformCounts).toHaveBeenCalledTimes(1);
    expect(adminToolResult.activeOffers).toBe(3);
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

  it('returns only the authenticated client favorites and limits them to eight safe items', async () => {
    fetchMock
      .mockResolvedValueOnce(completion(toolCall('my_favorites')))
      .mockResolvedValueOnce(completion({ role: 'assistant', content: 'Voici vos favoris.' }));
    favorites.findAll.mockResolvedValue(Array.from({ length: 11 }, (_, index) => ({
      id: `private-id-${index}`,
      title: `Offer ${index}`,
      shopName: `Shop ${index}`,
      price: 4 + index,
      pickupTime: '18:00',
      isAvailable: true,
      privateEmail: 'secret@example.com',
    })));

    await service.ask('Afficher mes favoris', user);

    expect(favorites.findAll).toHaveBeenCalledWith(user);
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    const result = JSON.parse(body.messages.find((message: { role: string }) => message.role === 'tool').content);
    expect(result.total).toBe(11);
    expect(result.items).toHaveLength(8);
    expect(result.items[7].title).toBe('Offer 7');
    expect(JSON.stringify(result)).not.toContain('private-id');
    expect(JSON.stringify(result)).not.toContain('secret@example.com');
  });

  it('searches shops and sends only safe fields from at most eight results', async () => {
    fetchMock
      .mockResolvedValueOnce(completion(toolCall('search_shops', { query: 'Dar' })))
      .mockResolvedValueOnce(completion({ role: 'assistant', content: 'Voici les boutiques.' }));
    shops.searchForChatbot.mockResolvedValue(Array.from({ length: 10 }, (_, index) => ({
      name: `Dar Shop ${index}`,
      category: 'bakery',
      address: 'Tunis',
      description: 'Bread and pastries',
      availableOffers: 2,
      email: 'private@example.com',
      ownerId: 'private-owner-id',
    })));

    await service.ask('Quelles boutiques disponibles ?', user);

    expect(shops.searchForChatbot).toHaveBeenCalledWith('Dar', undefined);
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    const result = JSON.parse(body.messages.find((message: { role: string }) => message.role === 'tool').content);
    expect(result.items).toHaveLength(8);
    expect(result.items[7].name).toBe('Dar Shop 7');
    expect(Object.keys(result.items[0]).sort()).toEqual(['address', 'availableOffers', 'category', 'description', 'name']);
    expect(JSON.stringify(result)).not.toContain('private@example.com');
    expect(JSON.stringify(result)).not.toContain('private-owner-id');
  });

  it('searches offers at a named shop and returns only safe offer fields', async () => {
    fetchMock
      .mockResolvedValueOnce(completion(toolCall('shop_offers', { query: 'Dar Zitouna' })))
      .mockResolvedValueOnce(completion({ role: 'assistant', content: 'Offres disponibles.' }));
    listings.findAll.mockResolvedValue(Array.from({ length: 10 }, (_, index) => ({
      title: `Basket ${index}`,
      shopName: 'Dar Zitouna',
      price: 5,
      pickupTime: '18:00',
      quantityAvailable: 2,
      customerEmail: 'private@example.com',
    })));

    await service.ask('Quelles offres a Dar Zitouna ?', user);

    expect(listings.findAll).toHaveBeenCalledWith(undefined, undefined, { search: 'Dar Zitouna' }, 100);
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    const result = JSON.parse(body.messages.find((message: { role: string }) => message.role === 'tool').content);
    expect(result.items).toHaveLength(8);
    expect(result.items[7].title).toBe('Basket 7');
    expect(Object.keys(result.items[0]).sort()).toEqual(['pickupTime', 'priceTnd', 'quantity', 'title']);
    expect(JSON.stringify(result)).not.toContain('private@example.com');
  });

  it('does not leak a favorites service error to the model', async () => {
    fetchMock
      .mockResolvedValueOnce(completion(toolCall('my_favorites')))
      .mockResolvedValueOnce(completion({ role: 'assistant', content: 'Je ne peux pas charger les favoris maintenant.' }));
    favorites.findAll.mockRejectedValue(new Error('database-secret@example.com internal failure'));

    await service.ask('Mes favoris', user);

    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    const result = JSON.parse(body.messages.find((message: { role: string }) => message.role === 'tool').content);
    expect(result.error).toContain('This information is not available');
    expect(JSON.stringify(result)).not.toContain('database-secret@example.com');
    expect(JSON.stringify(result)).not.toContain('internal failure');
  });

  it('strips Markdown from the final answer before returning and streaming it', async () => {
    fetchMock.mockResolvedValueOnce(completion({ role: 'assistant', content: '**Bonjour** | # titre __important__ `texte`' }));
    const onDelta = jest.fn();

    await expect(service.ask('Bonjour', user, [], onDelta)).resolves.toEqual({ answer: 'Bonjour titre important texte' });
    expect(onDelta).toHaveBeenCalledWith('Bonjour titre important texte');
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
