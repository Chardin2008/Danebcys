import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Message, MessagingService } from '../../services/messaging.service';
import { AuthService } from '../../services/auth.service';
import { AdminRole, AdminUser, DashboardService } from '../../services/dashboard.service';
import { I18nService } from '../../services/i18n.service';

const CHAT_POLL_INTERVAL_MS = 4000;

@Component({
  selector: 'app-admin-users-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './admin-users-page.component.html',
  styleUrl: './admin-users-page.component.scss'
})
export class AdminUsersPageComponent implements OnInit, OnDestroy {
  private readonly dashboardService = inject(DashboardService);
  private readonly messagingService = inject(MessagingService);
  readonly authService = inject(AuthService);
  readonly i18n = inject(I18nService);

  readonly users = signal<AdminUser[]>([]);
  readonly roles = signal<AdminRole[]>([]);
  readonly pagination = signal<{ page: number; limit: number; total: number; pages: number }>({ page: 1, limit: 20, total: 0, pages: 0 });
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly processingUserId = signal<string | null>(null);

  readonly chatUser = signal<AdminUser | null>(null);
  readonly chatThreadCode = signal<string | null>(null);
  readonly chatMessages = signal<Message[]>([]);
  readonly chatLoading = signal(false);
  readonly chatMessagesLoading = signal(false);
  readonly chatError = signal<string | null>(null);
  private chatPollTimer: ReturnType<typeof setInterval> | null = null;
  chatMessage = '';

  readonly broadcastOpen = signal(false);
  readonly broadcastSelectedIds = signal<Set<string>>(new Set());
  broadcastMessageText = '';
  readonly broadcastSending = signal(false);
  readonly broadcastError = signal<string | null>(null);
  readonly broadcastSuccess = signal<string | null>(null);

  search = '';
  roleFilter = '';
  deletedFilter = 'false';

  readonly page = computed(() => this.pagination().page);
  readonly totalPages = computed(() => this.pagination().pages);
  readonly isAdmin = computed(() => this.authService.user()?.role === 'admin');
  readonly usersEligibleForBroadcast = computed(() =>
    this.users().filter((u) => !u.deleted && u.role !== 'admin')
  );

  ngOnInit(): void {
    this.loadRoles();
    this.loadUsers();
  }

  ngOnDestroy(): void {
    this.clearChatPoll();
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  loadRoles(): void {
    this.dashboardService.getRoles().subscribe({
      next: (roles) => this.roles.set(roles),
      error: () => {}
    });
  }

  loadUsers(): void {
    this.loading.set(true);
    this.error.set(null);
    this.dashboardService
      .listUsers({
        page: this.pagination().page,
        limit: this.pagination().limit,
        search: this.search || undefined,
        role: this.roleFilter || undefined,
        deleted: this.deletedFilter
      })
      .subscribe({
        next: ({ users, pagination }) => {
          this.users.set(users);
          this.pagination.set(pagination);
        },
        error: (err) => this.error.set(err.error?.error ?? 'Erreur chargement'),
        complete: () => this.loading.set(false)
      });
  }

  onSearch(): void {
    this.pagination.update((p) => ({ ...p, page: 1 }));
    this.loadUsers();
  }

  goToPage(p: number): void {
    if (p < 1 || p > this.totalPages()) return;
    this.pagination.update((prev) => ({ ...prev, page: p }));
    this.loadUsers();
  }

  openChat(user: AdminUser): void {
    this.clearChatPoll();
    this.chatUser.set(user);
    this.chatError.set(null);
    this.chatMessage = '';
    this.chatMessages.set([]);
    this.chatMessagesLoading.set(true);
    this.messagingService.adminStartConversation(user.id).subscribe({
      next: (res) => {
        this.chatThreadCode.set(res.thread_code);
        this.loadChatMessages(res.thread_code);
        this.chatPollTimer = setInterval(() => {
          const code = this.chatThreadCode();
          if (code) this.loadChatMessagesSilent(code);
        }, CHAT_POLL_INTERVAL_MS);
      },
      error: (err) => {
        this.chatError.set(err.error?.error ?? 'Erreur');
        this.chatMessagesLoading.set(false);
      }
    });
  }

  private loadChatMessages(threadCode: string): void {
    this.messagingService.getThread(threadCode).subscribe({
      next: (r) => this.chatMessages.set(r.messages ?? []),
      error: () => this.chatMessages.set([]),
      complete: () => this.chatMessagesLoading.set(false)
    });
  }

  private loadChatMessagesSilent(threadCode: string): void {
    this.messagingService.getThread(threadCode).subscribe({
      next: (r) => this.chatMessages.set(r.messages ?? [])
    });
  }

  private clearChatPoll(): void {
    if (this.chatPollTimer) {
      clearInterval(this.chatPollTimer);
      this.chatPollTimer = null;
    }
  }

  closeChat(): void {
    this.clearChatPoll();
    this.chatUser.set(null);
    this.chatThreadCode.set(null);
  }

  isChatMessageSentByMe(msg: Message): boolean {
    const userId = this.authService.user()?.id;
    return !!userId && msg.sender_id === userId;
  }

  sendAdminMessage(): void {
    const user = this.chatUser();
    const content = this.chatMessage.trim();
    if (!user || !content) return;

    this.chatLoading.set(true);
    this.chatError.set(null);
    this.messagingService.adminSendMessage(user.id, content).subscribe({
      next: (res) => {
        this.chatMessages.update((msgs) => [...msgs, res.message]);
        this.chatMessage = '';
      },
      error: (err) => this.chatError.set(err.error?.error ?? 'Erreur'),
      complete: () => this.chatLoading.set(false)
    });
  }

  changeRole(user: AdminUser, roleId: string): void {
    if (!roleId) return;
    const newRoleName = this.getRoleName(roleId);
    if (newRoleName === user.role) return;
    const confirmed = confirm(`Voulez-vous vraiment changer le rôle de ${user.email} en "${newRoleName}" ?`);
    if (!confirmed) return;
    this.processingUserId.set(user.id);
    this.dashboardService.updateUserRole(user.id, roleId).subscribe({
      next: ({ user: updated }) => {
        this.users.update((list) => list.map((u) => (u.id === updated.id ? { ...u, role: updated.role } : u)));
      },
      error: (err) => this.error.set(err.error?.error ?? 'Erreur mise à jour rôle'),
      complete: () => this.processingUserId.set(null)
    });
  }

  banUser(user: AdminUser): void {
    if (!confirm(`Bannir ${user.email} ?`)) return;
    this.processingUserId.set(user.id);
    this.dashboardService.deleteUser(user.id).subscribe({
      next: () => {
        this.users.update((list) => list.map((u) => (u.id === user.id ? { ...u, deleted: true } : u)));
      },
      error: (err) => this.error.set(err.error?.error ?? 'Erreur bannissement'),
      complete: () => this.processingUserId.set(null)
    });
  }

  restoreUser(user: AdminUser): void {
    this.processingUserId.set(user.id);
    this.dashboardService.restoreUser(user.id).subscribe({
      next: ({ user: updated }) => {
        this.users.update((list) => list.map((u) => (u.id === updated.id ? { ...u, deleted: false } : u)));
      },
      error: (err) => this.error.set(err.error?.error ?? 'Erreur restauration'),
      complete: () => this.processingUserId.set(null)
    });
  }

  getRoleName(roleId: string): string {
    return this.roles().find((r) => r.id === roleId)?.name ?? roleId;
  }

  getRoleIdForUser(user: AdminUser): string {
    const role = this.roles().find((r) => (r.name || '').toLowerCase() === (user.role || '').toLowerCase());
    return role?.id != null ? String(role.id) : '';
  }

  /** Pour le template : conversion en chaîne pour [value] du select. */
  getRoleIdStr(id: string | number): string {
    return id != null ? String(id) : '';
  }

  openBroadcast(): void {
    this.broadcastOpen.set(true);
    this.broadcastSelectedIds.set(new Set());
    this.broadcastMessageText = '';
    this.broadcastError.set(null);
    this.broadcastSuccess.set(null);
  }

  closeBroadcast(): void {
    this.broadcastOpen.set(false);
  }

  toggleBroadcastUser(userId: string): void {
    this.broadcastSelectedIds.update((set) => {
      const next = new Set(set);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  }

  selectAllBroadcast(): void {
    const ids = this.usersEligibleForBroadcast().map((u) => u.id);
    this.broadcastSelectedIds.set(new Set(ids));
  }

  isBroadcastSelected(userId: string): boolean {
    return this.broadcastSelectedIds().has(userId);
  }

  sendBroadcast(): void {
    const ids = Array.from(this.broadcastSelectedIds());
    const content = this.broadcastMessageText.trim();
    if (ids.length === 0 || !content) {
      this.broadcastError.set('Sélectionnez au moins un destinataire et saisissez un message.');
      return;
    }
    this.broadcastSending.set(true);
    this.broadcastError.set(null);
    this.broadcastSuccess.set(null);
    this.messagingService.adminBroadcast(ids, content).subscribe({
      next: (res) => {
        this.broadcastSuccess.set(`Message envoyé à ${res.sent}/${res.total} destinataire(s).`);
        if (res.sent === res.total) {
          setTimeout(() => this.closeBroadcast(), 2000);
        }
      },
      error: (err) => this.broadcastError.set(err.error?.error ?? 'Erreur lors de l\'envoi'),
      complete: () => this.broadcastSending.set(false)
    });
  }
}
