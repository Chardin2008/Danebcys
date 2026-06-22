import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { OrderService } from '../../services/order.service';

@Component({
  selector: 'app-order-invoice-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './order-invoice-page.component.html',
  styleUrl: './order-invoice-page.component.scss'
})
export class OrderInvoicePageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly orderService = inject(OrderService);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly invoiceNumber = signal('');
  readonly totalAmount = signal(0);
  readonly qrDataUrl = signal('');
  readonly createdAt = signal('');
  readonly items = signal<Array<{ title: string; price: number; quantity: number; subtotal: number }>>([]);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.error.set('Commande introuvable');
      this.loading.set(false);
      return;
    }
    this.orderService.getInvoice(id).subscribe({
      next: (data) => {
        this.invoiceNumber.set(data.invoiceNumber);
        this.totalAmount.set(data.totalAmount);
        this.qrDataUrl.set(data.qrDataUrl);
        this.createdAt.set(data.createdAt);
        this.items.set(data.items ?? []);
      },
      error: (err: { error?: { error?: string } }) => {
        this.error.set(err.error?.error || 'Facture introuvable');
      },
      complete: () => this.loading.set(false)
    });
  }

  downloadInvoice(): void {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    const qr = this.qrDataUrl();
    const logoUrl = window.location.origin + '/images/logo_danebcys.png';
    const items = this.items();
    const itemsRows = items
      .map(
        (i) =>
          `<tr><td>${this.escapeHtml(i.title)}</td><td>${i.quantity}</td><td>${i.price.toFixed(2)} €</td><td>${i.subtotal.toFixed(2)} €</td></tr>`
      )
      .join('');
    const itemsTable =
      items.length > 0
        ? `<table style="width:100%;border-collapse:collapse;margin:16px 0">
  <thead><tr style="background:#f3f4f6"><th style="text-align:left;padding:8px;border:1px solid #ddd">Article</th><th style="padding:8px;border:1px solid #ddd">Qté</th><th style="padding:8px;border:1px solid #ddd">Prix unit.</th><th style="padding:8px;border:1px solid #ddd">Sous-total</th></tr></thead>
  <tbody>${itemsRows}</tbody>
</table>`
        : '';
    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"><title>Facture ${this.invoiceNumber()}</title>
      <style>
        body{font-family:Arial,sans-serif;max-width:600px;margin:40px auto;padding:20px}
        h1{color:#232f3e}.qr{margin:20px 0}td{border:1px solid #ddd;padding:8px}
        @page{size:auto;margin:0}
        @media print{a[href]::after{content:none!important}}
      </style></head>
      <body>
        <img src="${logoUrl}" alt="DANEBCYS" style="height:50px" onerror="this.style.display='none';this.nextElementSibling.style.display='block'">
        <h1 style="display:none">DANEBCYS</h1>
        <h2>Facture ${this.invoiceNumber()}</h2>
        <p><strong>Date :</strong> ${new Date(this.createdAt()).toLocaleDateString('fr-FR')}</p>
        ${itemsTable}
        <p style="margin-top:16px"><strong>Montant total :</strong> ${this.totalAmount().toFixed(2)} €</p>
        <div class="qr"><img src="${qr}" alt="QR" style="width:200px;height:200px" /></div>
        <p style="color:#666;font-size:12px">DANEBCYS - Facture générée le ${new Date().toLocaleDateString('fr-FR')}</p>
      </body>
      </html>
    `);
    printWindow.document.close();
    printWindow.print();
    printWindow.close();
  }

  private escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  goHome(): void {
    this.router.navigate(['/home']);
  }
}
