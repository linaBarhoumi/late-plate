import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { finalize, type Subscription } from 'rxjs';

import { AuthService } from './auth.service';
import { ChatbotService } from './chatbot.service';

export interface ChatMessage {
  role: 'assistant' | 'user';
  content: string;
}

const WELCOME: ChatMessage = {
  role: 'assistant',
  content: "Bonjour ! Je peux t'aider avec les offres et le fonctionnement de Late Plate. Que souhaites-tu savoir ?",
};
const MAX_SAVED_MESSAGES = 50;
const SERVER_WAKE_MESSAGE_DELAY_MS = 5_000;
const LOCAL_GREETINGS = new Map<string, string>([
  ['bonjour', "Bonjour ! Comment puis-je t'aider avec Late Plate ?"],
  ['bonsoir', "Bonsoir ! Comment puis-je t'aider avec Late Plate ?"],
  ['salut', "Salut ! Comment puis-je t'aider avec Late Plate ?"],
  ['hi', 'Hello! How can I help you with Late Plate?'],
  ['hello', 'Hello! How can I help you with Late Plate?'],
  ['hey', 'Hello! How can I help you with Late Plate?'],
]);

function localGreeting(question: string): string | undefined {
  const normalized = question.trim().toLowerCase().replace(/[\s.!?…]+$/u, '');
  return LOCAL_GREETINGS.get(normalized);
}

// Lives as long as the app, so the conversation survives page changes.
@Injectable({ providedIn: 'root' })
export class ChatbotStoreService {
  private readonly chatbot = inject(ChatbotService);
  private readonly auth = inject(AuthService);

  readonly question = signal('');
  readonly loading = signal(false);
  readonly wakingUp = signal(false);
  readonly error = signal('');
  readonly messages = signal<ChatMessage[]>([WELCOME]);

  private key: string | null | undefined;
  private request?: Subscription;
  private wakeMessageTimer?: ReturnType<typeof setTimeout>;

  /** Loads the conversation of the signed-in account. */
  sync(): void {
    const key = this.storageKey();
    if (key === this.key) return;
    this.request?.unsubscribe();
    this.key = key;
    this.question.set('');
    this.error.set('');
    this.messages.set(this.load());
  }

  clear(): void {
    this.request?.unsubscribe();
    this.error.set('');
    this.messages.set([WELCOME]);
    this.save();
  }

  send(): void {
    this.sync();
    const question = this.question().trim();
    if (!question || question.length > 500 || this.loading()) return;

    const greeting = localGreeting(question);
    if (greeting) {
      this.messages.update((messages) => [
        ...messages,
        { role: 'user', content: question },
        { role: 'assistant', content: greeting },
      ]);
      this.question.set('');
      this.error.set('');
      this.save();
      return;
    }

    const history = this.messages()
      .slice(-4)
      .map(({ role, content }) => ({ role, content: content.slice(0, 500) }));
    this.messages.update((messages) => [
      ...messages,
      { role: 'user', content: question },
      { role: 'assistant', content: '' },
    ]);
    this.save();
    this.question.set('');
    this.error.set('');
    this.loading.set(true);
    this.wakingUp.set(false);
    this.wakeMessageTimer = setTimeout(
      () => this.wakingUp.set(true),
      SERVER_WAKE_MESSAGE_DELAY_MS,
    );

    this.request = this.chatbot
      .askStream(question, history)
      .pipe(finalize(() => {
        if (this.wakeMessageTimer) clearTimeout(this.wakeMessageTimer);
        this.wakingUp.set(false);
        this.loading.set(false);
      }))
      .subscribe({
        next: (event) => {
          this.messages.update((messages) => {
            const last = messages.at(-1);
            if (!last || last.role !== 'assistant') return messages;
            const content = event.type === 'done' ? event.answer : last.content + event.delta;
            return [...messages.slice(0, -1), { ...last, content }];
          });
          this.save();
        },
        error: (error: unknown) => {
          this.messages.update((messages) => messages.at(-1)?.role === 'assistant'
            ? messages.slice(0, -1)
            : messages);
          this.save();
          this.error.set(this.describeError(error));
        },
      });
  }

  // One saved conversation per account, identified by the JWT subject.
  private storageKey(): string | null {
    try {
      const part = this.auth.token!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const { sub } = JSON.parse(atob(part));
      return sub ? `late-plate-chat-${sub}` : null;
    } catch {
      return null;
    }
  }

  private load(): ChatMessage[] {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(this.key ?? '') ?? 'null');
      return Array.isArray(saved) && saved.length ? (saved as ChatMessage[]) : [WELCOME];
    } catch {
      return [WELCOME];
    }
  }

  private save(): void {
    if (!this.key) return;
    try {
      const kept = this.messages().filter((m) => m.content).slice(-MAX_SAVED_MESSAGES);
      localStorage.setItem(this.key, JSON.stringify(kept));
    } catch {
      // Storage unavailable: the conversation stays in memory only.
    }
  }

  private describeError(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return "Une erreur inattendue s'est produite. Réessaie.";
    }
    if (error.status === 0) return 'Connexion impossible : vérifie le réseau et que le backend est démarré.';
    if (error.status === 408 || error.status === 504) return 'Le serveur met trop de temps \u00e0 r\u00e9pondre. Il est peut-\u00eatre en train de se r\u00e9veiller ; attends un instant puis r\u00e9essaie.';
    if (error.status === 429) return 'Tu as envoyé trop de questions. Attends un peu avant de réessayer.';
    if (error.status >= 500) return 'Le serveur du chatbot rencontre un problème. Réessaie plus tard.';
    if (error.status === 401) return 'Ta session a expiré. Reconnecte-toi pour continuer.';
    return "La question n'a pas pu être traitée. Vérifie-la puis réessaie.";
  }
}
