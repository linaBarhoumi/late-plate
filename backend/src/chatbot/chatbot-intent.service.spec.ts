import { ChatbotIntentService } from './chatbot-intent.service';

describe('ChatbotIntentService', () => {
  const service = new ChatbotIntentService();

  it('recognizes offer searches and a maximum budget', () => {
    expect(service.classify('Je cherche un panier avec un budget de 10 DT')).toMatchObject({
      intent: 'SEARCH_OFFERS', maxPrice: 10,
    });
  });

  it('recognizes favorites, shops, reservations, and unrelated questions', () => {
    expect(service.classify('Montre mes favoris').intent).toBe('LIST_FAVORITES');
    expect(service.classify('Quelles boutiques sont nouvelles ?').intent).toBe('SEARCH_SHOPS');
    expect(service.classify('Quel est le statut de ma réservation ?').intent).toBe('LIST_RESERVATIONS');
    expect(service.classify('Quelle est la météo ?').intent).toBe('UNRELATED');
  });
});
