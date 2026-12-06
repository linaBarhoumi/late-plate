import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

const CHATBOT_REQUEST_TIMEOUT_MS = 60_000;

export interface ChatbotResponse {
  answer: string;
}

export interface ChatbotHistoryMessage {
  role: 'assistant' | 'user';
  content: string;
}

@Injectable({ providedIn: 'root' })
export class ChatbotService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly apiUrl = `${environment.apiUrl.replace(/\/$/, '')}/chatbot`;

  ask(question: string, history: ChatbotHistoryMessage[] = []) {
    return this.http.post<ChatbotResponse>(this.apiUrl, { question, history });
  }

  askStream(question: string, history: ChatbotHistoryMessage[] = []): Observable<{ type: 'delta'; delta: string } | { type: 'done'; answer: string }> {
    return new Observable((subscriber) => {
      const token = this.auth.token;
      if (!token) {
        subscriber.error(new HttpErrorResponse({ status: 401 }));
        return;
      }
      if (typeof ReadableStream === 'undefined' || typeof fetch !== 'function') {
        this.ask(question, history).subscribe({
          next: ({ answer }) => { subscriber.next({ type: 'done', answer }); subscriber.complete(); },
          error: (error: unknown) => subscriber.error(error),
        });
        return;
      }

      const abort = new AbortController();
      const timeout = setTimeout(() => abort.abort(), CHATBOT_REQUEST_TIMEOUT_MS);
      void fetch(`${this.apiUrl}/stream`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ question, history }),
        signal: abort.signal,
      }).then(async (response) => {
        if (!response.ok) throw new HttpErrorResponse({ status: response.status });
        if (!response.body) throw new HttpErrorResponse({ status: 0 });
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let pending = '';
        while (true) {
          const { value, done } = await reader.read();
          pending += decoder.decode(value, { stream: !done });
          const events = pending.split(/\r?\n\r?\n/);
          pending = events.pop() ?? '';
          for (const event of events) {
            const kind = event.match(/^event:\s*(\w+)/m)?.[1];
            const data = event.match(/^data:\s*(.+)$/m)?.[1];
            if (!kind || !data) continue;
            const payload = JSON.parse(data) as { delta?: string; answer?: string; status?: number };
            if (kind === 'delta' && payload.delta) subscriber.next({ type: 'delta', delta: payload.delta });
            if (kind === 'done' && typeof payload.answer === 'string') subscriber.next({ type: 'done', answer: payload.answer });
            if (kind === 'error') throw new HttpErrorResponse({ status: payload.status ?? 500 });
          }
          if (done) break;
        }
        subscriber.complete();
      }).catch((error: unknown) => {
        if (!abort.signal.aborted) subscriber.error(error);
        else if (!subscriber.closed) subscriber.error(new HttpErrorResponse({ status: 504 }));
      }).finally(() => {
        clearTimeout(timeout);
      });
      return () => { clearTimeout(timeout); abort.abort(); };
    });
  }
}
