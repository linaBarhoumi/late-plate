import {
  GatewayTimeoutException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  ChatbotEmbeddingService,
  ChatbotEmbeddingTimeoutError,
} from './chatbot-embedding.service';

const FAQ_LIMIT = 3;
const FAQ_QUERY_TIMEOUT_MS = 15_000;

export interface RetrievedFaq {
  title: string;
  body: string;
  similarity: number;
}

interface FaqRow {
  title: string;
  body: string;
  similarity: number | string;
}

@Injectable()
export class ChatbotKnowledgeService {
  private readonly logger = new Logger(ChatbotKnowledgeService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly embeddings: ChatbotEmbeddingService,
  ) {}

  async retrieve(question: string): Promise<RetrievedFaq[]> {
    const embeddingStarted = performance.now();
    let embedding: number[];
    try {
      embedding = await this.embeddings.embedQuestion(question);
      this.logger.log(`step=question_embedding duration_ms=${this.elapsed(embeddingStarted)} result=ok`);
    } catch (error) {
      this.logger.warn(`step=question_embedding duration_ms=${this.elapsed(embeddingStarted)} result=error`);
      if (error instanceof ChatbotEmbeddingTimeoutError) {
        throw new GatewayTimeoutException('La préparation de la recherche FAQ a dépassé son délai.');
      }
      this.logger.error('La génération de l’embedding de recherche a échoué.');
      throw new ServiceUnavailableException('La recherche dans les FAQ est momentanément indisponible.');
    }

    const vector = `[${embedding.join(',')}]`;
    const sql = `
      SELECT title,
             body,
             1 - (embedding <=> $1::vector(384)) AS similarity
      FROM public.posts
      WHERE embedding IS NOT NULL
      ORDER BY embedding <=> $1::vector(384)
      LIMIT $2
    `;

    const databaseStarted = performance.now();
    let rows: FaqRow[];
    try {
      rows = await this.withTimeout(
        this.dataSource.query(sql, [vector, FAQ_LIMIT]),
        FAQ_QUERY_TIMEOUT_MS,
      );
      this.logger.log(`step=faq_database duration_ms=${this.elapsed(databaseStarted)} result=ok rows=${rows.length}`);
    } catch (error) {
      this.logger.warn(`step=faq_database duration_ms=${this.elapsed(databaseStarted)} result=error`);
      if (error instanceof GatewayTimeoutException) throw error;
      this.logger.error('La recherche des FAQ a échoué. Détails internes masqués.');
      throw new ServiceUnavailableException('La recherche dans les FAQ est momentanément indisponible.');
    }

    const scored = rows
      .map((row) => ({
        title: this.removePrivateData(row.title ?? ''),
        body: this.removePrivateData(row.body ?? ''),
        similarity: Number(row.similarity),
      }))
      .filter((faq) => Number.isFinite(faq.similarity));
    this.logger.log(
      `faq_cosine_scores=${scored.map((faq, index) => `#${index + 1}:${faq.similarity.toFixed(4)}`).join(',') || 'none'} threshold=disabled`,
    );
    return scored;
  }

  private elapsed(started: number): number {
    return Math.round(performance.now() - started);
  }

  private removePrivateData(value: string): string {
    return value
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[e-mail masqué]')
      .replace(/\b(?:\+?\d[\d\s().-]{7,}\d)\b/g, '[numéro masqué]')
      .replace(/\b(?:\d[ -]*?){13,19}\b/g, '[numéro masqué]')
      .replace(/\b(je m'appelle|mon nom est|my name is)\s+[\p{L}][\p{L}'’-]*(?:\s+[\p{L}][\p{L}'’-]*){0,2}/giu, '$1 [nom masqué]')
      .replace(/\u0627\u0633\u0645\u064a\s+[\p{L}]+(?:\s+[\p{L}]+){0,2}/giu, '[nom masqué]')
      .replace(/\b(mon adresse est|my address is)\s+[^,.;!?]+/giu, '$1 [adresse masquée]')
      .replace(/\u0639\u0646\u0648\u0627\u0646\u064a\s+[^,.;!?]+/giu, '[adresse masquée]')
      .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/gi, '[identifiant masqué]')
      .replace(/\b(?:gsk_[A-Za-z0-9_-]{12,}|sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{12,}|AKIA[A-Z0-9]{12,})\b/gi, '[secret masqué]')
      .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[jeton masqué]');
  }

  private async withTimeout<T>(operation: Promise<T>, timeoutMs: number): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(
        () => reject(new GatewayTimeoutException('La recherche dans les FAQ a dépassé son délai.')),
        timeoutMs,
      );
    });
    return Promise.race([operation, timeout]).finally(() => {
      if (timer) clearTimeout(timer);
    });
  }
}
