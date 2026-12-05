import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { DataSource } from 'typeorm';

const DEFAULT_MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
const EXPECTED_DIMENSIONS = 384;
const DEFAULT_DTYPE = 'q8';
const DEFAULT_CACHE_DIR = './.cache';
const DEFAULT_MODEL_LOAD_TIMEOUT_MS = 5 * 60_000;
const DEFAULT_EMBEDDING_TIMEOUT_MS = 60_000;
const DATABASE_OPERATION_TIMEOUT_MS = 65_000;

export class ChatbotEmbeddingTimeoutError extends Error {
  constructor(operation: string, timeoutMs: number) {
    super(`${operation} a dépassé le délai de ${timeoutMs} ms.`);
    this.name = 'ChatbotEmbeddingTimeoutError';
  }
}

interface PostsRow {
  id: string | number;
  title: string;
  body: string;
  has_embedding: boolean;
  content_hash: string | null;
}

interface FeatureOutput {
  data: ArrayLike<number>;
}

type FeaturePipeline = (
  text: string,
  options: { pooling: 'mean'; normalize: true },
) => Promise<FeatureOutput>;

interface TransformersRuntime {
  env: { cacheDir: string };
  pipeline(
    task: string,
    model: string,
    options: {
      dtype: string;
    },
  ): Promise<unknown>;
}

export interface FaqIndexingResult {
  total: number;
  indexed: number;
  skipped: number;
}

@Injectable()
export class ChatbotEmbeddingService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ChatbotEmbeddingService.name);
  private readonly modelName: string;
  private readonly dimensions: number;
  private readonly dtype: string;
  private readonly cacheDir: string;
  private readonly modelLoadTimeoutMs: number;
  private readonly embeddingTimeoutMs: number;
  private pipelinePromise?: Promise<FeaturePipeline>;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    config: ConfigService,
  ) {
    this.modelName = config.get<string>('CHATBOT_EMBEDDING_MODEL')?.trim() || DEFAULT_MODEL;
    this.dimensions = Number(config.get<string>('CHATBOT_EMBEDDING_DIMENSIONS') || EXPECTED_DIMENSIONS);
    this.dtype = config.get<string>('CHATBOT_EMBEDDING_DTYPE')?.trim() || DEFAULT_DTYPE;
    this.cacheDir = config.get<string>('HF_CACHE_DIR')?.trim() || DEFAULT_CACHE_DIR;
    this.modelLoadTimeoutMs = this.readPositiveInteger(
      config.get<string>('CHATBOT_MODEL_LOAD_TIMEOUT_MS'),
      DEFAULT_MODEL_LOAD_TIMEOUT_MS,
    );
    this.embeddingTimeoutMs = this.readPositiveInteger(
      config.get<string>('CHATBOT_EMBEDDING_TIMEOUT_MS'),
      DEFAULT_EMBEDDING_TIMEOUT_MS,
    );
    if (this.dimensions !== EXPECTED_DIMENSIONS) {
      throw new Error(`CHATBOT_EMBEDDING_DIMENSIONS must be ${EXPECTED_DIMENSIONS} for the configured posts.embedding column.`);
    }
  }

  onApplicationBootstrap(): void {
    const started = performance.now();
    void this.loadPipeline()
      .then(() => this.logger.log(`step=embedding_model_preload duration_ms=${Math.round(performance.now() - started)} result=ready`))
      .catch(() => this.logger.error(`step=embedding_model_preload duration_ms=${Math.round(performance.now() - started)} result=failed`));
  }

  async indexFaqs(): Promise<FaqIndexingResult> {
    let rows: PostsRow[];
    try {
      rows = await this.withTimeout(
        this.dataSource.query(`
          SELECT id, title, body, embedding IS NOT NULL AS has_embedding, content_hash
          FROM public.posts
          ORDER BY id
        `),
        DATABASE_OPERATION_TIMEOUT_MS,
        'Lecture des FAQ dans public.posts',
      );
    } catch (error) {
      if (error instanceof ChatbotEmbeddingTimeoutError) throw error;
      throw new Error('Lecture de public.posts impossible ou expirée. Vérifie la connexion, la table et la colonne content_hash.');
    }

    const result: FaqIndexingResult = { total: rows.length, indexed: 0, skipped: 0 };
    for (const row of rows) {
      const title = typeof row.title === 'string' ? row.title.trim() : '';
      const body = typeof row.body === 'string' ? row.body.trim() : '';
      const text = [title, body].filter(Boolean).join('\n\n');
      if (!text) {
        result.skipped += 1;
        continue;
      }

      const contentHash = this.createContentHash(text);
      if (row.has_embedding && row.content_hash === contentHash) {
        result.skipped += 1;
        continue;
      }

      let vector: number[];
      try {
        vector = await this.embed(text);
      } catch (error) {
        this.logger.error(`FAQ id=${row.id} : génération de l’embedding échouée.`);
        throw error;
      }
      const vectorLiteral = `[${vector.join(',')}]`;
      try {
        await this.withTimeout(
          this.dataSource.query(
            `UPDATE public.posts
             SET embedding = $1::vector(384), content_hash = $2
             WHERE id = $3`,
            [vectorLiteral, contentHash, row.id],
          ),
          DATABASE_OPERATION_TIMEOUT_MS,
          `Écriture de l’embedding FAQ id=${row.id}`,
        );
      } catch (error) {
        this.logger.error(`FAQ id=${row.id} : enregistrement échoué.`);
        if (error instanceof ChatbotEmbeddingTimeoutError) throw error;
        throw new Error(`Écriture de l’embedding pour la FAQ id=${row.id} impossible ou expirée.`);
      }
      result.indexed += 1;
    }

    this.logger.log(`Indexation terminée : ${result.indexed} créée(s), ${result.skipped} ignorée(s), ${result.total} FAQ.`);
    return result;
  }

  async embed(text: string): Promise<number[]> {
    const pipeline = await this.loadPipeline();
    const embeddingStarted = performance.now();
    const output = await this.withTimeout(
      pipeline(text, { pooling: 'mean', normalize: true }),
      this.embeddingTimeoutMs,
      'Génération d’un embedding',
    );
    this.logger.log(`step=embedding_inference duration_ms=${Math.round(performance.now() - embeddingStarted)} result=ok`);
    const vector = Array.from(output.data, Number);
    if (vector.length !== this.dimensions || vector.some((value) => !Number.isFinite(value))) {
      throw new Error(`Le modèle a produit un vecteur invalide : ${vector.length} valeur(s), ${this.dimensions} attendues.`);
    }
    return vector;
  }

  async embedQuestion(question: string): Promise<number[]> {
    return this.embed(question);
  }

  protected async createPipeline(): Promise<FeaturePipeline> {
    const modelStarted = performance.now();
    const transformers = await this.loadTransformersRuntime();
    transformers.env.cacheDir = this.cacheDir;
    const pipeline = await transformers.pipeline('feature-extraction', this.modelName, {
      dtype: this.dtype,
    });
    this.logger.log(`step=embedding_model_load duration_ms=${Math.round(performance.now() - modelStarted)} result=ready`);
    return pipeline as FeaturePipeline;
  }

  protected async loadTransformersRuntime(): Promise<TransformersRuntime> {
    return import('@huggingface/transformers') as unknown as Promise<TransformersRuntime>;
  }

  private createContentHash(text: string): string {
    return createHash('sha256')
      .update(`${this.modelName}\0${this.dtype}\0${text}`, 'utf8')
      .digest('hex');
  }

  private loadPipeline(): Promise<FeaturePipeline> {
    if (!this.pipelinePromise) {
      const modelStarted = performance.now();
      this.pipelinePromise = this.withTimeout(
        this.createPipeline(),
        this.modelLoadTimeoutMs,
        'Chargement du modèle d’embeddings',
      ).catch((error: unknown) => {
          this.logger.warn(`step=embedding_model_load duration_ms=${Math.round(performance.now() - modelStarted)} result=error`);
          this.pipelinePromise = undefined;
          throw error;
        });
    }
    return this.pipelinePromise;
  }

  private withTimeout<T>(operation: Promise<T>, timeoutMs: number, label: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new ChatbotEmbeddingTimeoutError(label, timeoutMs)), timeoutMs);
    });
    return Promise.race([operation, timeout]).finally(() => {
      if (timer) clearTimeout(timer);
    });
  }

  private readPositiveInteger(value: string | undefined, fallback: number): number {
    if (!value) return fallback;
    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      throw new Error('Les délais CHATBOT_MODEL_LOAD_TIMEOUT_MS et CHATBOT_EMBEDDING_TIMEOUT_MS doivent être des entiers positifs.');
    }
    return parsed;
  }
}
