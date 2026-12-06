import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ChatbotEmbeddingService,
  ChatbotEmbeddingTimeoutError,
} from './chatbot-embedding.service';

describe('ChatbotEmbeddingService', () => {
  let query: jest.Mock;
  let service: ChatbotEmbeddingService;
  const vector = Array.from({ length: 384 }, (_, index) => index / 384);

  beforeEach(() => {
    query = jest.fn();
    service = new ChatbotEmbeddingService(
      { query } as unknown as DataSource,
      { get: () => undefined } as unknown as ConfigService,
    );
    jest.spyOn(service as any, 'createPipeline').mockResolvedValue(
      jest.fn().mockResolvedValue({ data: vector }),
    );
  });

  afterEach(() => jest.restoreAllMocks());

  it('generates normalized mean pooled embeddings and checks their dimension', async () => {
    const result = await service.embed('FAQ Late Plate');
    expect(result).toHaveLength(384);
    expect((service as any).createPipeline).toHaveBeenCalledTimes(1);
  });

  it('creates and uses a writable configured cache directory and q8 dtype', async () => {
    const temporaryDirectory = await mkdtemp(join(tmpdir(), 'late-plate-hf-cache-'));
    const cacheDir = join(temporaryDirectory, 'model-cache');
    const runtime = {
      env: { cacheDir: 'unset' },
      pipeline: jest.fn().mockResolvedValue(jest.fn()),
    };
    const environment: Record<string, string> = {
      HF_CACHE_DIR: cacheDir,
      CHATBOT_EMBEDDING_DTYPE: 'q8',
    };
    const configuredService = new ChatbotEmbeddingService(
      { query } as unknown as DataSource,
      { get: (name: string) => environment[name] } as unknown as ConfigService,
    );
    jest.spyOn(configuredService as any, 'loadTransformersRuntime').mockResolvedValue(runtime);

    try {
      await (configuredService as any).createPipeline();

      expect(runtime.env.cacheDir).toBe(cacheDir);
      expect(runtime.pipeline).toHaveBeenCalledWith(
        'feature-extraction',
        'Xenova/paraphrase-multilingual-MiniLM-L12-v2',
        expect.objectContaining({ dtype: 'q8' }),
      );
      await expect(access(cacheDir)).resolves.toBeUndefined();
    } finally {
      await rm(temporaryDirectory, { recursive: true, force: true });
    }
  });

  it('uses the same cached pipeline and q8 settings for question embeddings', async () => {
    const result = await service.embedQuestion('Comment réserver ?');
    expect(result).toHaveLength(384);
    expect((service as any).createPipeline).toHaveBeenCalledTimes(1);
  });

  it('does not load the embedding model at startup and loads it for the first FAQ embedding', async () => {
    expect((service as any).createPipeline).not.toHaveBeenCalled();
    await service.embedQuestion('Question');
    expect((service as any).createPipeline).toHaveBeenCalledTimes(1);
  });

  it('rejects an embedding with an unexpected dimension', async () => {
    jest.spyOn(service as any, 'createPipeline').mockResolvedValue(
      jest.fn().mockResolvedValue({ data: [0.1, 0.2] }),
    );
    await expect(service.embed('FAQ')).rejects.toThrow('2 valeur(s), 384 attendues');
  });

  it('indexes missing embeddings and skips rows whose content hash is current', async () => {
    query.mockResolvedValueOnce([
      { id: 1, title: 'FAQ', body: 'Réponse', has_embedding: false, content_hash: null },
      { id: 2, title: 'Déjà indexée', body: 'Même texte', has_embedding: true, content_hash: 'old-hash' },
    ]).mockResolvedValueOnce([]).mockResolvedValueOnce([]);

    const result = await service.indexFaqs();
    expect(result).toEqual({ total: 2, indexed: 2, skipped: 0 });
    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls[1][0]).toContain('UPDATE public.posts');
    expect(query.mock.calls[1][1][0]).toMatch(/^\[/);
    expect(query.mock.calls[1][1][1]).toMatch(/^[a-f0-9]{64}$/);
  });

  it('skips rows that already have an embedding for unchanged content', async () => {
    const { createHash } = await import('node:crypto');
    const text = 'FAQ\n\nRéponse';
    const hash = createHash('sha256')
      .update(`Xenova/paraphrase-multilingual-MiniLM-L12-v2\0q8\0${text}`)
      .digest('hex');
    query.mockResolvedValueOnce([{ id: 3, title: 'FAQ', body: 'Réponse', has_embedding: true, content_hash: hash }]);

    await expect(service.indexFaqs()).resolves.toEqual({ total: 1, indexed: 0, skipped: 1 });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('changes the stored hash when dtype changes so embeddings are rebuilt', () => {
    const q8 = (service as any).createContentHash('FAQ texte');
    const environment: Record<string, string> = { CHATBOT_EMBEDDING_DTYPE: 'fp32' };
    const otherDtypeService = new ChatbotEmbeddingService(
      { query } as unknown as DataSource,
      { get: (name: string) => environment[name] } as unknown as ConfigService,
    );
    const otherDtype = (otherDtypeService as any).createContentHash('FAQ texte');
    expect(q8).not.toBe(otherDtype);
  });

  it('reports a clear timeout when a single embedding does not finish', async () => {
    const environment: Record<string, string> = { CHATBOT_EMBEDDING_TIMEOUT_MS: '5' };
    const timeoutService = new ChatbotEmbeddingService(
      { query } as unknown as DataSource,
      { get: (name: string) => environment[name] } as unknown as ConfigService,
    );
    jest.spyOn(timeoutService as any, 'createPipeline').mockResolvedValue(
      () => new Promise(() => undefined),
    );

    await expect(timeoutService.embed('FAQ lente')).rejects.toBeInstanceOf(
      ChatbotEmbeddingTimeoutError,
    );
  });

  it('reports a clear timeout when the model does not load', async () => {
    const environment: Record<string, string> = { CHATBOT_MODEL_LOAD_TIMEOUT_MS: '5' };
    const timeoutService = new ChatbotEmbeddingService(
      { query } as unknown as DataSource,
      { get: (name: string) => environment[name] } as unknown as ConfigService,
    );
    jest.spyOn(timeoutService as any, 'createPipeline').mockReturnValue(
      new Promise(() => undefined),
    );

    await expect(timeoutService.embed('FAQ')).rejects.toBeInstanceOf(
      ChatbotEmbeddingTimeoutError,
    );
  });

  it('fails clearly when the posts table or hash column is unavailable', async () => {
    query.mockRejectedValueOnce(new Error('database detail'));
    await expect(service.indexFaqs()).rejects.toThrow('Vérifie la connexion, la table et la colonne content_hash');
  });
});
