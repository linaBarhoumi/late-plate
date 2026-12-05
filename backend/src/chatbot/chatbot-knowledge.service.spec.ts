import { ChatbotKnowledgeService } from './chatbot-knowledge.service';

describe('ChatbotKnowledgeService', () => {
  const embedding = Array.from({ length: 384 }, (_, i) => i / 384);
  const embedder = { embedQuestion: jest.fn() };
  const dataSource = { query: jest.fn() };
  let service: ChatbotKnowledgeService;

  beforeEach(() => {
    embedder.embedQuestion.mockReset().mockResolvedValue(embedding);
    dataSource.query.mockReset();
    service = new ChatbotKnowledgeService(dataSource as any, embedder as any);
  });

  it('returns the three nearest FAQ even when their similarity is low', async () => {
    dataSource.query.mockResolvedValue([
      { title: 'Réserver', body: 'Texte FAQ', similarity: '0.12' },
      { title: 'Prix', body: 'Prix indiqué dans l’offre', similarity: '0.05' },
    ]);

    await expect(service.retrieve('Comment réserver ?')).resolves.toEqual([
      { title: 'Réserver', body: 'Texte FAQ', similarity: 0.12 },
      { title: 'Prix', body: 'Prix indiqué dans l’offre', similarity: 0.05 },
    ]);
    expect(embedder.embedQuestion).toHaveBeenCalledWith('Comment réserver ?');
    const [sql, params] = dataSource.query.mock.calls[0];
    expect(sql).toContain('embedding <=> $1::vector(384)');
    expect(sql).toContain('LIMIT $2');
    expect(params).toEqual([`[${embedding.join(',')}]`, 3]);
  });

  it('masks personal data and secrets in FAQ text before returning it', async () => {
    dataSource.query.mockResolvedValue([
      { title: 'Contact', body: "sara@example.com gsk_abcdefghijklmnopqrstuv. My name is Sara Ben Ali.", similarity: 0.9 },
    ]);
    const [faq] = await service.retrieve('contact');
    expect(faq.body).not.toContain('sara@example.com');
    expect(faq.body).not.toContain('gsk_');
    expect(faq.body).not.toContain('Sara Ben Ali');
  });
});
