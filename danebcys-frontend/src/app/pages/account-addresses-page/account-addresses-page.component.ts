import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Address, AddressService } from '../../services/address.service';
import { I18nService } from '../../services/i18n.service';

@Component({
  selector: 'app-account-addresses-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './account-addresses-page.component.html',
  styleUrl: './account-addresses-page.component.scss'
})
export class AccountAddressesPageComponent implements OnInit {
  private readonly addressService = inject(AddressService);
  readonly i18n = inject(I18nService);

  readonly addresses = signal<Address[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly showForm = signal(false);
  street = '';
  city = '';
  zipCode = '';
  country = 'France';
  label = '';

  ngOnInit(): void {
    this.loadAddresses();
  }

  t(key: string): string {
    return this.i18n.t(key);
  }

  loadAddresses(): void {
    this.loading.set(true);
    this.addressService.list().subscribe({
      next: (r) => this.addresses.set(r.addresses ?? []),
      error: () => this.error.set(this.t('auth.error')),
      complete: () => this.loading.set(false)
    });
  }

  openForm(): void {
    this.showForm.set(true);
  }

  cancelForm(): void {
    this.showForm.set(false);
    this.street = this.city = this.zipCode = this.country = 'France';
    this.label = '';
  }

  submitAdd(): void {
    if (!this.street.trim() || !this.city.trim() || !this.zipCode.trim() || !this.country.trim()) {
      this.error.set('Veuillez remplir tous les champs obligatoires.');
      return;
    }
    this.error.set(null);
    this.addressService
      .create({
        street: this.street.trim(),
        city: this.city.trim(),
        zipCode: this.zipCode.trim(),
        country: this.country.trim(),
        label: this.label.trim() || undefined
      })
      .subscribe({
        next: () => {
          this.cancelForm();
          this.loadAddresses();
        },
        error: (err) => this.error.set(err.error?.error ?? this.t('auth.error'))
      });
  }

  setDefault(addr: Address): void {
    this.addressService.setDefault(addr.id).subscribe({
      next: () => this.loadAddresses(),
      error: (err) => this.error.set(err.error?.error ?? this.t('auth.error'))
    });
  }

  deleteAddress(addr: Address): void {
    if (!confirm('Supprimer cette adresse ?')) return;
    this.addressService.delete(addr.id).subscribe({
      next: () => this.loadAddresses(),
      error: (err) => this.error.set(err.error?.error ?? this.t('auth.error'))
    });
  }
}
