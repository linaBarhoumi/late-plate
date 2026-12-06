import { ConfigService } from '@nestjs/config';
import { ChatbotService } from './chatbot.service';
import { ChatbotKnowledgeService } from './chatbot-knowledge.service';
import { ListingsService } from '../listings/listings.service';
import { ReservationsService } from '../reservations/reservations.service';
import { ShopsService } from '../shops/shops.service';
import { FavoritesService } from '../favorites/favorites.service';
import { AdminService } from '../admin/admin.service';
import { UserRole } from '../users/user-role.enum';
import { User } from '../users/user.entity';

describe('ChatbotService tools and plain text answers', () => {
  const values: Record<string, string> = {
    LLM_URL: 'https://llm.example/v1',
    LLM_API_KEY: 'unit-test-key',
    LLM_MODEL: 'unit-test-model',
  };
  const knowledge = { retrieve: jest.fn() };
  const listings = { findAll: jest.fn() };
  const reservations = { findAll: jest.fn() };
  const shops = { findCreatedBetween: jest.fn() };
  const favorites = { findAll: jest.fn() };
  const admin = { getStats: jest.fn() };
  const client = { id: 'client-1', role: UserRole.CLIENT } as User;
  let service: ChatbotService;
  let fetchMock: jest.SpyInstance;

  const user = (role: UserRole, id = 'user-1') => ({ id, role }) as User;
  const toolReply = (name: string, args: Record<string, unknown> = {}) => ({
    choices: [{ message: { tool_calls: [{
      id: 'call-1',
      type: 'function',
      function: { name, arguments: JSON.stringify(args) },
    }] } }],
  });
  const answer = (content = 'Plain response.') => ({
    choices: [{ message: { content } }],
  });
  const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

  beforeEach(() => {
    for (const mock of [knowledge.retrieve, listings.findAll, reservations.findAll,
      shops.findCreatedBetween, favorites.findAll, admin.getStats]) {
      mock.mockReset();
    }
    service = new ChatbotService(
      { get: (key: string) => values[key] } as unknown as ConfigService,
      knowledge as unknown as ChatbotKnowledgeService,
      listings as unknown as ListingsService,
      reservations as unknown as ReservationsService,
      shops as unknown as ShopsService,
      favorites as unknown as FavoritesService,
      admin as unknown as AdminService,
    );
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => jest.restoreAllMocks());

  it('returns only the signed-in user favorites, capped at eight and masked', async () => {
    const rows = Array.from({ length: 11 }, (_, index) => ({
      title: index === 0 ? 'Contact secret@example.com' : `Offer ${index}`,
      shopName: `Shop ${index}`,
      price: index + 1,
      pickupTime: '18:00-19:00',
      email: 'private@example.com',
      pickupCode: 'private-code',
    }));
    favorites.findAll.mockResolvedValue(rows);
    fetchMock
      .mockResolvedValueOnce(reply(toolReply('my_favorites')))
      .mockResolvedValueOnce(reply(answer('Voici tes favoris.')));

    await service.ask('Afficher mes favoris', client);

    expect(favorites.findAll).toHaveBeenCalledWith(client);
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    const toolData = JSON.parse(body.messages.find((message: { role: string }) => message.role === 'tool').content);
    expect(toolData.total).toBe(11);
    expect(toolData.items).toHaveLength(8);
    expect(toolData.items[0]).toEqual({
      offerTitle: 'Contact [e-mail]', shopName: 'Shop 0', priceTnd: 1, pickupTime: '18:00-19:00',
    });
    expect(JSON.stringify(toolData)).not.toContain('private-code');
    expect(JSON.stringify(toolData)).not.toContain('private@example.com');
  });

  it('searches visible offers and attached shops by keyword with an eight-row limit', async () => {
    listings.findAll.mockResolvedValue(Array.from({ length: 12 }, (_, index) => ({
      title: `Offer ${index}`,
      shopName: index === 0 ? 'Market private@example.com' : `Shop ${index}`,
      price: 5,
      pickupTime: '17:00-18:00',
      location: 'private address',
      id: `private-id-${index}`,
    })));
    fetchMock
      .mockResolvedValueOnce(reply(toolReply('find_shop_or_offer', { query: '  market  ' })))
      .mockResolvedValueOnce(reply(answer()));

    await service.ask('Find Market', client);

    expect(listings.findAll).toHaveBeenCalledWith(undefined, undefined, { search: 'market' }, 8);
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    const toolData = JSON.parse(body.messages.find((message: { role: string }) => message.role === 'tool').content);
    expect(toolData.results).toHaveLength(8);
    expect(JSON.stringify(toolData)).toContain('[e-mail]');
    expect(JSON.stringify(toolData)).not.toContain('private-id');
    expect(JSON.stringify(toolData)).not.toContain('private address');
  });

  it('allows an authenticated admin to read aggregate platform counts only', async () => {
    admin.getStats.mockResolvedValue({
      offersByStatus: { active: 7 },
      reservationsByStatus: { PENDING: 2, COMPLETED: 3 },
      shops: 4,
      usersByRole: { client: 9, merchant: 2, courier: 1, admin: 1 },
      suspendedUsers: 5,
      revenue: 9000,
    });
    fetchMock
      .mockResolvedValueOnce(reply(toolReply('platform_stats')))
      .mockResolvedValueOnce(reply(answer()));

    await service.ask('Donne les chiffres de la plateforme', user(UserRole.ADMIN));

    const firstBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(firstBody.tools.map((tool: { function: { name: string } }) => tool.function.name)).toContain('platform_stats');
    const secondBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    const stats = JSON.parse(secondBody.messages.find((message: { role: string }) => message.role === 'tool').content);
    expect(admin.getStats).toHaveBeenCalledTimes(1);
    expect(stats).toEqual({
      activeOffers: 7,
      reservationsByStatus: { PENDING: 2, COMPLETED: 3 },
      shops: 4,
      usersByRole: { client: 9, merchant: 2, courier: 1, admin: 1 },
    });
    expect(JSON.stringify(stats)).not.toContain('revenue');
    expect(JSON.stringify(stats)).not.toContain('suspendedUsers');
  });

  it.each([UserRole.CLIENT, UserRole.MERCHANT, UserRole.COURIER])(
    'refuses platform statistics for role %s, even if Groq requests the tool',
    async (role) => {
      fetchMock
        .mockResolvedValueOnce(reply(toolReply('platform_stats')))
        .mockResolvedValueOnce(reply(answer()));

      await service.ask('Show platform stats', user(role));

      const firstBody = JSON.parse(fetchMock.mock.calls[0][1].body);
      expect(firstBody.tools.map((tool: { function: { name: string } }) => tool.function.name)).not.toContain('platform_stats');
      const secondBody = JSON.parse(fetchMock.mock.calls[1][1].body);
      const toolMessage = secondBody.messages.find((message: { role: string }) => message.role === 'tool');
      expect(JSON.parse(toolMessage.content)).toEqual({ error: 'not allowed' });
      expect(admin.getStats).not.toHaveBeenCalled();
    },
  );

  it('strips Markdown from the final answer and the streaming callback', async () => {
    fetchMock.mockResolvedValueOnce(reply(answer('## **Favorites**\n__saved__ | `offer` |')));
    const onDelta = jest.fn();

    const result = await service.ask('How do I see favorites?', client, [], onDelta);

    expect(result.answer).toBe('Favorites\nsaved offer');
    expect(result.answer).not.toMatch(/[|`#*]/);
    expect(result.answer).not.toContain('__');
    expect(onDelta).toHaveBeenCalledWith(result.answer);
  });

  it('keeps reservation access scoped to the authenticated user and omits private fields', async () => {
    reservations.findAll.mockResolvedValue([{
      id: 'private-reservation-id', status: 'PENDING', quantity: 1, totalPrice: 4,
      pickupCode: 'private-pickup-code', client: { email: 'private@example.com' },
      offer: { title: 'Basket', shop: { name: 'Shop' } },
    }]);
    fetchMock
      .mockResolvedValueOnce(reply(toolReply('my_reservations')))
      .mockResolvedValueOnce(reply(answer()));

    await service.ask('List my bookings', client);

    expect(reservations.findAll).toHaveBeenCalledWith(client);
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    const sent = JSON.stringify(body.messages);
    for (const secret of ['private-reservation-id', 'private-pickup-code', 'private@example.com']) {
      expect(sent).not.toContain(secret);
    }
    expect(sent).toContain('Basket');
  });

  it('sends FAQ context to Groq when search_faq is selected', async () => {
    knowledge.retrieve.mockResolvedValue([{ title: 'Booking', body: 'Reserve from an offer.', similarity: 0.2 }]);
    fetchMock
      .mockResolvedValueOnce(reply(toolReply('search_faq', { query: 'reserve' })))
      .mockResolvedValueOnce(reply(answer()));

    await service.ask('How do I reserve?', client);

    expect(knowledge.retrieve).toHaveBeenCalledWith('reserve');
    const body = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(body.messages.find((message: { role: string }) => message.role === 'tool').content).toContain('Reserve from an offer.');
  });

  it('rejects malformed live offer filters without exposing details', async () => {
    fetchMock
      .mockResolvedValueOnce(reply(toolReply('search_offers', { maxPrice: 'cheap' })))
      .mockResolvedValueOnce(reply(answer()));
    await service.ask('Find a cheap offer', client);
    expect(listings.findAll).not.toHaveBeenCalled();
  });
});
