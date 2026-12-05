import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatbotService } from '../../core/services/chatbot.service';
import { ChatbotComponent } from './chatbot.component';

describe('ChatbotComponent', () => {
  let fixture: ComponentFixture<ChatbotComponent>;
  let chatbot: { askStream: ReturnType<typeof vi.fn> };

  function create(): void {
    TestBed.configureTestingModule({
      imports: [ChatbotComponent],
      providers: [provideRouter([]), { provide: ChatbotService, useValue: chatbot }],
    });
    fixture = TestBed.createComponent(ChatbotComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    chatbot = { askStream: vi.fn(() => of({ type: 'done' as const, answer: 'Tu peux réserver depuis une offre.' })) };
  });

  it('shows a welcome message and sends recent history with the question', () => {
    create();
    const component = fixture.componentInstance;
    expect(fixture.nativeElement.textContent).toContain('Que souhaites-tu savoir ?');

    component.question.set('Comment réserver ?');
    component.sendMessage();
    fixture.detectChanges();

    expect(chatbot.askStream).toHaveBeenCalledWith('Comment réserver ?', [
      expect.objectContaining({ role: 'assistant' }),
    ]);
    expect(component.question()).toBe('');
    expect(component.messages().at(-1)).toEqual({ role: 'assistant', content: 'Tu peux réserver depuis une offre.' });
  });

  it.each([
    ['bonsoir', 'Bonsoir'],
    ['hi', 'Hello'],
  ])('answers the greeting "%s" immediately without making an HTTP request', (text, expected) => {
    create();
    const component = fixture.componentInstance;
    component.question.set(text);
    component.sendMessage();

    expect(chatbot.askStream).not.toHaveBeenCalled();
    expect(component.loading()).toBe(false);
    expect(component.messages().at(-1)?.content).toContain(expected);
  });

  it('keeps the loading state while waiting for the response', () => {
    const response = new Subject<{ type: 'delta'; delta: string } | { type: 'done'; answer: string }>();
    chatbot.askStream.mockReturnValue(response);
    create();
    const component = fixture.componentInstance;
    component.question.set('Question');
    component.sendMessage();
    expect(component.loading()).toBe(true);
    response.next({ type: 'done', answer: 'Réponse.' });
    response.complete();
    expect(component.loading()).toBe(false);
  });

  it('shows an unexpected error if the failure is not an HTTP response', () => {
    chatbot.askStream.mockReturnValue(throwError(() => new Error('offline')));
    create();
    fixture.componentInstance.question.set('Question');
    fixture.componentInstance.sendMessage();
    expect(fixture.componentInstance.error()).toContain('erreur inattendue');
  });

  it.each([
    [0, 'Connexion impossible'],
    [504, 'trop de temps'],
    [429, 'trop de questions'],
    [503, 'problème'],
  ])('explains HTTP status %i with a matching message', (status, expected) => {
    chatbot.askStream.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
    create();
    fixture.componentInstance.question.set('Question');
    fixture.componentInstance.sendMessage();
    expect(fixture.componentInstance.error()).toContain(expected);
  });

  it('does not send empty or overlong text', () => {
    create();
    const component = fixture.componentInstance;
    component.question.set('   ');
    component.sendMessage();
    component.question.set('x'.repeat(501));
    component.sendMessage();
    expect(chatbot.askStream).not.toHaveBeenCalled();
  });
});
