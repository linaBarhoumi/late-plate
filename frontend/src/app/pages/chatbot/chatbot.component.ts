import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChatbotStoreService } from '../../core/services/chatbot-store.service';

@Component({
  selector: 'app-chatbot',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './chatbot.component.html',
  styleUrl: './chatbot.component.scss',
})
export class ChatbotComponent {
  private readonly store = inject(ChatbotStoreService);

  readonly question = this.store.question;
  readonly loading = this.store.loading;
  readonly wakingUp = this.store.wakingUp;
  readonly error = this.store.error;
  readonly messages = this.store.messages;

  constructor() {
    this.store.sync();
  }

  ionViewWillEnter(): void {
    this.store.sync();
  }

  sendMessage(): void {
    this.store.send();
  }

  clearConversation(): void {
    this.store.clear();
  }
}
