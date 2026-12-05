import { ChatbotContextService } from './chatbot-context.service';

describe('ChatbotContextService', () => {
  const user = { id: 'private-user', role: 'client' } as any;

  it('returns only public fields for offers and masks sensitive text', async () => {
    const listings = { findAll: jest.fn().mockResolvedValue([{
      id: 'private-offer-id', title: 'Panier contact demo@example.com',
      shopName: 'Boulangerie', shopCategory: 'Boulangerie', price: 7,
      quantityAvailable: 2, pickupTime: '16h-18h', location: 'private address',
    }]) };
    const service = new ChatbotContextService(listings as any, {} as any, {} as any, {} as any);
    const context = await service.retrieve({ intent: 'SEARCH_OFFERS' }, user);

    expect(context).toContain('Panier contact [e-mail masqué]');
    expect(context).not.toContain('private-offer-id');
    expect(context).not.toContain('private address');
  });

  it('uses the authenticated user for favorites and reservations', async () => {
    const favorites = { findAll: jest.fn().mockResolvedValue([]) };
    const reservations = { findAll: jest.fn().mockResolvedValue([]) };
    const service = new ChatbotContextService({} as any, favorites as any, {} as any, reservations as any);

    await service.retrieve({ intent: 'LIST_FAVORITES' }, user);
    await service.retrieve({ intent: 'LIST_RESERVATIONS' }, user);

    expect(favorites.findAll).toHaveBeenCalledWith(user);
    expect(reservations.findAll).toHaveBeenCalledWith(user);
  });

  it('turns service authorization failures into a safe response', async () => {
    const reservations = { findAll: jest.fn().mockRejectedValue(new Error('forbidden details')) };
    const service = new ChatbotContextService({} as any, {} as any, {} as any, reservations as any);

    const context = await service.retrieve({ intent: 'LIST_RESERVATIONS' }, user);
    expect(context).toContain('non accessibles pour ce rôle');
    expect(context).not.toContain('forbidden details');
  });
});
