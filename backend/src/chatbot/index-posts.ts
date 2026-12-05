import { NestFactory } from '@nestjs/core';
import { INestApplicationContext } from '@nestjs/common';
import { ChatbotIndexerModule } from './chatbot-indexer.module';
import {
  ChatbotEmbeddingService,
  ChatbotEmbeddingTimeoutError,
} from './chatbot-embedding.service';

const APP_CLOSE_TIMEOUT_MS = 15_000;

function withTimeout<T>(operation: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new ChatbotEmbeddingTimeoutError(label, timeoutMs)),
      timeoutMs,
    );
  });
  return Promise.race([operation, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

async function indexPosts(): Promise<void> {
  let app: INestApplicationContext | undefined;
  let timedOut = false;
  try {
    process.stdout.write('Étape 1/4 : démarrage du contexte Nest (début).\n');
    app = await NestFactory.createApplicationContext(ChatbotIndexerModule, {
      logger: ['warn', 'log'],
    });
    process.stdout.write('Étape 1/4 : contexte Nest prêt, tâches planifiées désactivées.\n');

    process.stdout.write('Étape 2/4 : récupération du service d’indexation (début).\n');
    const embeddingService = app.get(ChatbotEmbeddingService);
    process.stdout.write('Étape 2/4 : service d’indexation prêt.\n');

    process.stdout.write('Étape 3/4 : indexation des FAQ (début).\n');
    const result = await embeddingService.indexFaqs();
    process.stdout.write(`Étape 3/4 : indexation terminée (${JSON.stringify(result)}).\n`);
  } catch (error: unknown) {
    const message = error instanceof ChatbotEmbeddingTimeoutError
      ? error.message
      : 'Erreur pendant l’indexation (détails internes masqués).';
    process.stderr.write(`Échec de l’indexation : ${message}\n`);
    timedOut = error instanceof ChatbotEmbeddingTimeoutError;
    process.exitCode = 1;
  } finally {
    if (app) {
      try {
        process.stdout.write('Étape 4/4 : fermeture du contexte Nest et de la connexion base de données (début).\n');
        await withTimeout(app.close(), APP_CLOSE_TIMEOUT_MS, 'Fermeture de l’application Nest');
        process.stdout.write('Étape 4/4 : fermeture terminée. Aucune tâche planifiée ne doit garder le processus actif.\n');
      } catch (error: unknown) {
        const message = error instanceof ChatbotEmbeddingTimeoutError
          ? error.message
          : 'Erreur pendant la fermeture (détails internes masqués).';
        process.stderr.write(`Échec à la fermeture du contexte Nest : ${message}\n`);
        timedOut ||= error instanceof ChatbotEmbeddingTimeoutError;
        process.exitCode = 1;
      }
    }
  }

  if (timedOut) {
    process.stderr.write('Délai dépassé : le contexte est fermé ; arrêt du processus pour ne pas rester bloqué sur une tâche en arrière-plan.\n');
    const forceExit = setTimeout(() => process.exit(1), 250);
    forceExit.unref();
  }
}

void indexPosts();
