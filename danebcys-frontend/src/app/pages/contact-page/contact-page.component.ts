import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { AssistanceService, ChatButton, ChatResponse } from '../../services/assistance.service';
import { I18nService } from '../../services/i18n.service';

interface ChatEntry {
  from: 'bot' | 'user';
  message: string;
  buttons?: ChatButton[];
  suggestion?: string;
}

@Component({
  selector: 'app-contact-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './contact-page.component.html',
  styleUrl: './contact-page.component.scss'
})
export class ContactPageComponent implements OnInit {
  private readonly assistanceService = inject(AssistanceService);
  readonly authService = inject(AuthService);
  readonly i18n = inject(I18nService);

  readonly chatHistory = signal<ChatEntry[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly showTicketForm = signal(false);
  ticketSubject = '';
  ticketMessage = '';
  readonly ticketLoading = signal(false);
  readonly ticketSuccess = signal(false);

  private step = 'start';
  private categoryId = '';
  private topicId = '';

  ngOnInit(): void {
    this.loadChatStart();
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  loadChatStart(): void {
    this.loading.set(true);
    this.error.set(null);
    this.assistanceService.getChatStart().subscribe({
      next: (res) => {
        this.chatHistory.set([
          { from: 'bot', message: res.message, buttons: res.buttons }
        ]);
      },
      error: () => this.error.set(this.t('auth.error')),
      complete: () => this.loading.set(false)
    });
  }

  onButtonClick(btn: ChatButton): void {
    if (btn.type === 'category') {
      this.sendChat({ step: 'category', categoryId: btn.id });
    } else if (btn.type === 'topic') {
      this.sendChat({ step: 'topic', topicId: btn.id });
    } else if (btn.type === 'satisfied') {
      this.sendChat({ step: 'satisfied', satisfied: true });
    } else if (btn.type === 'not_satisfied') {
      this.sendChat({ step: 'satisfied', satisfied: false });
    } else if (btn.type === 'not_listed') {
      this.sendChat({ step: 'not_listed' });
    }
  }

  private sendChat(body: Record<string, unknown>): void {
    this.loading.set(true);
    this.assistanceService.chat(body).subscribe({
      next: (res: ChatResponse) => {
        const history = [...this.chatHistory()];
        history.push({
          from: 'bot',
          message: res.message,
          buttons: res.buttons,
          suggestion: res.suggestion
        });
        this.chatHistory.set(history);
        if (res.suggestion === 'create_ticket') {
          this.showTicketForm.set(true);
        }
      },
      error: () => this.error.set(this.t('auth.error')),
      complete: () => this.loading.set(false)
    });
  }

  submitTicket(): void {
    if (!this.ticketSubject.trim() || !this.ticketMessage.trim()) return;
    if (!this.authService.isAuthenticated()) return;

    this.ticketLoading.set(true);
    this.assistanceService.createTicket(this.ticketSubject.trim(), this.ticketMessage.trim()).subscribe({
      next: () => {
        this.ticketSuccess.set(true);
        this.ticketSubject = '';
        this.ticketMessage = '';
        this.showTicketForm.set(false);
      },
      error: (err) => this.error.set(err.error?.error ?? this.t('auth.error')),
      complete: () => this.ticketLoading.set(false)
    });
  }
}
