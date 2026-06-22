import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { DashboardService, DashboardTicket } from '../../services/dashboard.service';

@Component({
  selector: 'app-assistance-dashboard-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './assistance-dashboard-page.component.html',
  styleUrl: './assistance-dashboard-page.component.scss'
})
export class AssistanceDashboardPageComponent implements OnInit {
  private readonly dashboardService = inject(DashboardService);

  readonly tickets = signal<DashboardTicket[]>([]);
  readonly logs = signal<Array<{ _id: string; action?: string; details?: string; timestamp: string }>>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly processingTicketId = signal<string | null>(null);

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.loading.set(true);
    this.error.set(null);
    this.dashboardService.getAdminTickets(1, 50).subscribe({
      next: (r) => this.tickets.set(r.tickets),
      error: () => this.error.set('Erreur chargement'),
      complete: () => this.loading.set(false)
    });
    this.dashboardService.getAdminLogs(1, 20).subscribe({
      next: (r) => this.logs.set(r.logs ?? []),
      error: () => {}
    });
  }

  updateStatus(ticket: DashboardTicket, status: string): void {
    const id = ticket.ticket_id;
    if (!id) return;
    this.processingTicketId.set(id);
    this.dashboardService.updateTicketStatus(id, status).subscribe({
      next: () => this.loadData(),
      error: () => this.error.set('Erreur mise à jour'),
      complete: () => this.processingTicketId.set(null)
    });
  }
}
