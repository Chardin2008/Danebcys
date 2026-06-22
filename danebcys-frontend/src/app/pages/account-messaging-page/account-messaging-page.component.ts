import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy, inject, signal, ViewChild, ElementRef, AfterViewChecked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { InboxThread, Message, MessagingService } from '../../services/messaging.service';
import { AuthService } from '../../services/auth.service';
import { I18nService } from '../../services/i18n.service';

const POLL_INTERVAL_MS = 4000;

@Component({
  selector: 'app-account-messaging-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './account-messaging-page.component.html',
  styleUrl: './account-messaging-page.component.scss'
})
export class AccountMessagingPageComponent implements OnInit, OnDestroy, AfterViewChecked {
  private readonly messagingService = inject(MessagingService);
  private readonly authService = inject(AuthService);
  readonly i18n = inject(I18nService);

  @ViewChild('messagesContainer') messagesContainer!: ElementRef<HTMLDivElement>;
  private shouldScrollToBottom = false;
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  readonly threads = signal<InboxThread[]>([]);
  readonly selectedThread = signal<InboxThread | null>(null);
  readonly messages = signal<Message[]>([]);
  readonly loading = signal(true);
  readonly messagesLoading = signal(false);
  readonly sendLoading = signal(false);
  readonly error = signal<string | null>(null);
  readonly sendError = signal<string | null>(null);
  newMessage = '';

  ngOnInit(): void {
    this.loadInbox();
  }

  ngOnDestroy(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  ngAfterViewChecked(): void {
    if (this.shouldScrollToBottom) {
      this.scrollToBottom();
      this.shouldScrollToBottom = false;
    }
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  loadInbox(): void {
    this.loading.set(true);
    this.error.set(null);
    this.messagingService.getInbox(1, 50).subscribe({
      next: (r) => this.threads.set(r.threads ?? []),
      error: () => this.error.set(this.t('auth.error')),
      complete: () => this.loading.set(false)
    });
  }

  selectThread(thread: InboxThread): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.selectedThread.set(thread);
    this.sendError.set(null);
    this.newMessage = '';
    this.loadMessages(thread.thread_code);
    this.pollTimer = setInterval(() => {
      const t = this.selectedThread();
      if (t) this.loadMessagesSilent(t.thread_code);
    }, POLL_INTERVAL_MS);
  }

  loadMessages(threadCode: string): void {
    this.messagesLoading.set(true);
    this.messagingService.getThread(threadCode).subscribe({
      next: (r) => {
        this.messages.set(r.messages ?? []);
        this.shouldScrollToBottom = true;
      },
      error: () => this.messages.set([]),
      complete: () => this.messagesLoading.set(false)
    });
  }

  /** Recharge les messages sans indicateur de chargement (pour le polling). */
  private loadMessagesSilent(threadCode: string): void {
    this.messagingService.getThread(threadCode).subscribe({
      next: (r) => this.messages.set(r.messages ?? [])
    });
  }

  isSentByMe(msg: Message): boolean {
    const userId = this.authService.user()?.id;
    return !!userId && msg.sender_id === userId;
  }

  sendMessage(): void {
    const thread = this.selectedThread();
    const content = this.newMessage.trim();
    if (!thread || !content) return;

    this.sendLoading.set(true);
    this.sendError.set(null);
    const send$ = thread.ad_id === 'admin'
      ? this.messagingService.sendMessageInThread(thread.thread_code, content)
      : this.messagingService.sendMessage(thread.ad_id, content);

    send$.subscribe({
      next: (res) => {
        this.messages.update((msgs) => [...msgs, res.message]);
        this.newMessage = '';
        this.shouldScrollToBottom = true;
        this.loadInbox();
      },
      error: (err) => this.sendError.set(err.error?.error ?? this.t('auth.error')),
      complete: () => this.sendLoading.set(false)
    });
  }

  private scrollToBottom(): void {
    const el = this.messagesContainer?.nativeElement;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }

  /** Libellé d’affichage pour une conversation : uniquement "Conversation admin" si ad_id === 'admin', sinon titre annonce ou "Annonce {id}". */
  /** Le client ne peut que recevoir les messages (assistance/admin), pas envoyer. Le vendeur peut discuter. */
  get isClientReadOnly(): boolean {
    return this.authService.user()?.role === 'user';
  }

  getThreadTitle(thread: InboxThread): string {
    if (thread.ad_id === 'admin') {
      const name = thread.other_participant_name?.trim() || 'Support';
      return this.t('messaging.conversationWith') + name;
    }
    if (thread.ad_title && thread.ad_title.trim()) {
      return thread.ad_title.trim();
    }
    return thread.ad_id ? `${this.t('messaging.announce')} ${thread.ad_id}` : this.t('messaging.conversation');
  }
}
