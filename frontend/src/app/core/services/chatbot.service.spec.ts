import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { firstValueFrom, toArray } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ChatbotService } from './chatbot.service';
import { AuthService } from './auth.service';

describe('ChatbotService', () => {
  let service: ChatbotService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useValue: { token: 'test-token' } }],
    });
    service = TestBed.inject(ChatbotService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('posts the question and recent conversation turns', () => {
    const history = [{ role: 'user' as const, content: 'Je cherche un panier.' }];
    service.ask('Comment réserver ?', history).subscribe((response) => {
      expect(response.answer).toBe('Tu peux réserver depuis une offre.');
    });

    const request = http.expectOne(`${environment.apiUrl.replace(/\/$/, '')}/chatbot`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ question: 'Comment réserver ?', history });
    request.flush({ answer: 'Tu peux réserver depuis une offre.' });
  });

  it('streams response events with the signed-in token', async () => {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('event: delta\ndata: {"delta":"Hello."}\n\n'));
        controller.enqueue(encoder.encode('event: done\ndata: {"answer":"Hello."}\n\n'));
        controller.close();
      },
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const events = await firstValueFrom(service.askStream('Hi').pipe(toArray()));

    expect(fetchMock).toHaveBeenCalledWith(
      `${environment.apiUrl.replace(/\/$/, '')}/chatbot/stream`,
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer test-token' }) }),
    );
    expect(events).toEqual([
      { type: 'delta', delta: 'Hello.' },
      { type: 'done', answer: 'Hello.' },
    ]);
    vi.unstubAllGlobals();
  });

});
